// Atajos para probar la API del panel tal como la ejecuta Cloudflare: la
// petición pasa por functions/_middleware.js (cabeceras y errores), por
// functions/api/admin/_middleware.js (Access, administradoras, escrituras) y
// llega a functions/api/admin/[[path]].js.
import { env, createPagesEventContext } from 'cloudflare:test'
import * as raiz from '../../functions/_middleware.js'
import * as puerta from '../../functions/api/admin/_middleware.js'
import * as rutas from '../../functions/api/admin/[[path]].js'
import { construirSentencias } from '../../seed/construir.js'

export const ORIGEN_LOCAL = 'http://localhost:8788'
export const DEV = 'dev@outstand.local'

/** Carga los datos iniciales de seed/ (con la identidad de desarrollo como administradora). */
export async function cargarDatos() {
  const s = construirSentencias({ devAdmin: { email: DEV, name: 'Desarrollo' } })
  await env.DB.batch(s.map(({ sql, params }) => env.DB.prepare(sql).bind(...params)))
}

/**
 * Llama a la API del panel.
 * @param {string} metodo
 * @param {string} ruta  lo que va detrás de /api/admin (p. ej. '/paginas')
 * @param {{ cuerpo?: unknown, cabeceras?: Record<string, string|null>, origen?: string, entorno?: object, crudo?: string }} [o]
 *   - cabeceras: se añaden a las del panel; con valor null se quita una.
 *   - entorno: variables que sustituyen a las de las pruebas (ENVIRONMENT…).
 */
export async function api(metodo, ruta, { cuerpo, cabeceras = {}, origen = ORIGEN_LOCAL, entorno, crudo } = {}) {
  const escritura = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(metodo)
  const headers = new Headers()
  if (escritura) {
    headers.set('Origin', origen)
    headers.set('X-Outstand-Panel', '1')
    headers.set('Content-Type', 'application/json')
  }
  for (const [k, v] of Object.entries(cabeceras)) {
    if (v === null) headers.delete(k)
    else headers.set(k, v)
  }
  const body = crudo !== undefined ? crudo : cuerpo !== undefined ? JSON.stringify(cuerpo) : escritura && metodo !== 'DELETE' ? '{}' : undefined
  const request = new Request(`${origen}/api/admin${ruta}`, { method: metodo, headers, body })
  const r = await ejecutar(request, entorno)
  const texto = await r.text()
  let json = null
  try { json = texto ? JSON.parse(texto) : null } catch { json = texto }
  return { status: r.status, cuerpo: json, headers: r.headers }
}

/**
 * Pasa una petición por la misma cadena que en Cloudflare:
 * functions/_middleware.js → functions/api/admin/_middleware.js → la ruta.
 * Devuelve la Response tal cual.
 */
export async function ejecutar(request, entorno) {
  const base = createPagesEventContext({ request, params: { path: new URL(request.url).pathname.split('/').slice(3).filter(Boolean) }, data: {} })
  const variables = entorno ? { ...env, ...entorno } : env
  const c3 = { ...base, env: variables }
  const c2 = { ...base, env: variables, next: () => rutas.onRequest(c3) }
  const c1 = { ...base, env: variables, next: () => puerta.onRequest(c2) }
  // Los tres comparten el mismo objeto «data», como en Cloudflare.
  c3.data = c2.data = c1.data = base.data ?? {}
  return raiz.onRequest(c1)
}

/**
 * Un «fetch» como el del navegador del panel en http://localhost:8788: en las
 * escrituras añade la cabecera Origin (la pone el navegador, no el código) y
 * envía la petición a la API local. Sirve para probar src/admin/api.js de
 * principio a fin.
 */
export function fetchDelNavegador({ origen = ORIGEN_LOCAL, entorno, registro } = {}) {
  return async (url, opciones = {}) => {
    const metodo = (opciones.method ?? 'GET').toUpperCase()
    const headers = new Headers(opciones.headers ?? {})
    headers.delete('Origin') // JavaScript no puede ponerla: la pone el navegador
    if (!['GET', 'HEAD'].includes(metodo)) headers.set('Origin', origen)
    const request = new Request(new URL(url, origen), { method: metodo, headers, body: opciones.body })
    registro?.push({ metodo, url: String(url), headers: Object.fromEntries(headers), body: opciones.body })
    return ejecutar(request, entorno)
  }
}

/** Atajos. */
export const get = (ruta, o) => api('GET', ruta, o)
export const post = (ruta, cuerpo, o = {}) => api('POST', ruta, { ...o, cuerpo })
export const put = (ruta, cuerpo, o = {}) => api('PUT', ruta, { ...o, cuerpo })
export const del = (ruta, cuerpo, o = {}) => api('DELETE', ruta, { ...o, cuerpo })

/** Número de líneas del registro de actividad. */
export async function lineasRegistro(accion) {
  const sql = accion ? `SELECT count(*) AS n FROM audit_log WHERE action = ?` : `SELECT count(*) AS n FROM audit_log WHERE action <> 'acceso'`
  return (await (accion ? env.DB.prepare(sql).bind(accion) : env.DB.prepare(sql)).first()).n
}
