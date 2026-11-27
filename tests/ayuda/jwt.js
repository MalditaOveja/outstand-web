// Tokens de Cloudflare Access de mentira para las pruebas: se crean claves RSA
// en el momento, se firman tokens con ellas y se simula la dirección de las
// claves públicas del equipo (…/cdn-cgi/access/certs). Nada sale a Internet.
import { vi } from 'vitest'

export const EQUIPO = 'outstand-test.cloudflareaccess.com'
export const AUD = 'aud-de-la-aplicacion-de-pruebas-0123456789abcdef'
export const URL_CLAVES = `https://${EQUIPO}/cdn-cgi/access/certs`

/** Variables de un entorno «pruebas» con Access configurado. */
export const ENTORNO_PRUEBAS = { ENVIRONMENT: 'pruebas', ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD, DEV_ADMIN_EMAIL: undefined }
export const ORIGEN_PRUEBAS = 'https://pruebas.outstand-web.pages.dev'

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const b64urlTexto = (texto) => b64url(new TextEncoder().encode(texto))

/** Par de claves RSA con su «kid». */
export async function crearClave(kid) {
  const par = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify'],
  )
  const jwk = await crypto.subtle.exportKey('jwk', par.publicKey)
  return { kid, privada: par.privateKey, publica: { kty: 'RSA', n: jwk.n, e: jwk.e, kid, alg: 'RS256', use: 'sig' } }
}

/** Datos de un token válido (se pueden cambiar con `cambios`). */
export function datosToken(cambios = {}) {
  const ahora = Math.floor(Date.now() / 1000)
  return { iss: `https://${EQUIPO}`, aud: [AUD], email: 'silvana@outstand.test', type: 'app', iat: ahora - 10, nbf: ahora - 10, exp: ahora + 3600, ...cambios }
}

/** Firma un token con una clave. */
export async function firmar(clave, datos = datosToken(), cabecera = {}) {
  const c = b64urlTexto(JSON.stringify({ alg: 'RS256', kid: clave.kid, typ: 'JWT', ...cabecera }))
  const p = b64urlTexto(JSON.stringify(datos))
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', clave.privada, new TextEncoder().encode(`${c}.${p}`))
  return `${c}.${p}.${b64url(firma)}`
}

/** Token sin firmar (alg «none»). */
export function sinFirma(datos = datosToken(), kid = 'k1') {
  return `${b64urlTexto(JSON.stringify({ alg: 'none', kid }))}.${b64urlTexto(JSON.stringify(datos))}.`
}

/**
 * Simula la dirección de claves públicas de Access. Devuelve el espía de fetch
 * para poder contar las descargas. `claves` puede cambiarse después (rotación).
 */
export function servirClaves(estado) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    if (String(url) === URL_CLAVES) {
      if (estado.caido) return new Response('caído', { status: 503 })
      return Response.json({ keys: estado.claves.map((c) => c.publica) })
    }
    return new Response('sin red en las pruebas', { status: 599 })
  })
}
