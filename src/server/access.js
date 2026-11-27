// Verificación del token de Cloudflare Access (especificación §13.3, regla 1).
// Solo se usa en el servidor (funciones de Cloudflare).
//
// Cloudflare Access, al dejar pasar a alguien, añade a la petición la cabecera
// «Cf-Access-Jwt-Assertion» con un token firmado (JWT, algoritmo RS256). Aquí se
// comprueba que ese token es auténtico ANTES de usar cualquier dato suyo:
//   1. La firma, con las claves públicas del equipo de Access
//      (https://<equipo>.cloudflareaccess.com/cdn-cgi/access/certs). La clave se
//      busca por su «kid» y no se fija en el código, porque Cloudflare la rota.
//   2. iss = https://<equipo>.cloudflareaccess.com (el emisor es nuestro equipo).
//   3. aud contiene el identificador de NUESTRA aplicación de Access.
//   4. exp (no ha caducado) y nbf (ya es válido).

const MARGEN_SEGUNDOS = 30 // tolerancia de reloj
const DURACION_CACHE_MS = 60 * 60 * 1000 // las claves se guardan en memoria 1 hora
const ESPERA_ENTRE_DESCARGAS_MS = 30 * 1000 // un «kid» desconocido no fuerza descargas sin límite
const MAX_LONGITUD_TOKEN = 8192

// Claves en memoria (por instancia de la función).
let cache = { equipo: null, claves: new Map(), descargadas: 0 }

/** Solo para las pruebas: olvida las claves guardadas. */
export function _vaciarCacheClaves() {
  cache = { equipo: null, claves: new Map(), descargadas: 0 }
}

/**
 * Normaliza el dominio del equipo («outstand.cloudflareaccess.com», con o sin
 * https:// y barra final). Devuelve null si no tiene la forma esperada: así una
 * configuración errónea no puede apuntar las claves a otra web.
 */
export function normalizarEquipo(valor) {
  const d = String(valor ?? '').trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/+$/, '')
  return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/.test(d) ? d : null
}

function base64urlABytes(texto) {
  if (!/^[A-Za-z0-9_-]*$/.test(texto)) throw new Error('base64url no válido')
  const b64 = texto.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (texto.length % 4)) % 4)
  const binario = atob(b64)
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  return bytes
}

const decodificarJson = (parte) => JSON.parse(new TextDecoder().decode(base64urlABytes(parte)))

async function descargarClaves(equipo, fetchClaves) {
  const respuesta = await fetchClaves(`https://${equipo}/cdn-cgi/access/certs`, { headers: { Accept: 'application/json' } })
  if (!respuesta.ok) throw new Error(`Access respondió ${respuesta.status} al pedir las claves`)
  const { keys } = await respuesta.json()
  const claves = new Map()
  for (const jwk of Array.isArray(keys) ? keys : []) {
    if (!jwk || jwk.kty !== 'RSA' || typeof jwk.kid !== 'string') continue
    if (jwk.use && jwk.use !== 'sig') continue
    if (jwk.alg && jwk.alg !== 'RS256') continue
    try {
      const clave = await crypto.subtle.importKey(
        'jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
      )
      claves.set(jwk.kid, clave)
    } catch {
      // clave con formato no válido: se ignora
    }
  }
  return claves
}

async function claveDe(kid, equipo, fetchClaves, ahoraMs) {
  if (cache.equipo !== equipo) cache = { equipo, claves: new Map(), descargadas: 0 }
  const caducada = ahoraMs - cache.descargadas > DURACION_CACHE_MS
  if (!caducada && cache.claves.has(kid)) return cache.claves.get(kid)
  // Clave desconocida (o caché vieja): se vuelve a descargar, como mucho cada 30 s.
  if (caducada || ahoraMs - cache.descargadas >= ESPERA_ENTRE_DESCARGAS_MS) {
    cache.claves = await descargarClaves(equipo, fetchClaves)
    cache.descargadas = ahoraMs
  }
  return cache.claves.get(kid) ?? null
}

/**
 * Comprueba un token de Access.
 * @param {string} token
 * @param {{ equipo: string, aud: string, fetchClaves?: typeof fetch, ahoraMs?: number }} opciones
 * @returns {Promise<{ ok: true, email: string | null, payload: object } | { ok: false, motivo: string }>}
 */
export async function verificarTokenAccess(token, { equipo, aud, fetchClaves = fetch, ahoraMs = Date.now() }) {
  const no = (motivo) => ({ ok: false, motivo })
  if (typeof token !== 'string' || !token || token.length > MAX_LONGITUD_TOKEN) return no('sin token')
  const partes = token.split('.')
  if (partes.length !== 3) return no('formato')

  let cabecera, payload, firma
  try {
    cabecera = decodificarJson(partes[0])
    payload = decodificarJson(partes[1])
    firma = base64urlABytes(partes[2])
  } catch {
    return no('formato')
  }
  if (!cabecera || cabecera.alg !== 'RS256') return no('algoritmo')
  if (typeof cabecera.kid !== 'string' || !cabecera.kid) return no('sin kid')

  // 1. Firma
  let clave
  try {
    clave = await claveDe(cabecera.kid, equipo, fetchClaves, ahoraMs)
  } catch (e) {
    console.error('[access] no se pudieron descargar las claves:', e?.message || e)
    return no('claves')
  }
  if (!clave) return no('kid desconocido')
  const datos = new TextEncoder().encode(`${partes[0]}.${partes[1]}`)
  const valida = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', clave, firma, datos)
  if (!valida) return no('firma')

  // 2–4. Datos del token (solo ahora, con la firma comprobada)
  if (!payload || typeof payload !== 'object') return no('payload')
  if (payload.iss !== `https://${equipo}`) return no('iss')
  const audiencias = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
  if (!audiencias.includes(aud)) return no('aud')
  const ahora = ahoraMs / 1000
  if (typeof payload.exp !== 'number' || payload.exp + MARGEN_SEGUNDOS < ahora) return no('caducado')
  if (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || payload.nbf - MARGEN_SEGUNDOS > ahora)) return no('nbf')

  const email = typeof payload.email === 'string' && payload.email.trim() ? payload.email.trim().toLowerCase() : null
  return { ok: true, email, payload }
}
