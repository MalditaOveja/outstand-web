// Puerta de la API del panel: se ejecuta delante de TODAS las rutas /api/admin/*
// (especificación §13.3). Si algo no cuadra, la petición no llega a la base de datos.
//
//  1. Token de Cloudflare Access verificado (firma con las claves del equipo,
//     buscando por «kid»; iss, aud, exp y nbf). Sin token o no válido: 401.
//  2. El correo del token, en minúsculas, activo en la tabla «admins». Si no: 403.
//     Se anota last_seen_at (como mucho una vez por hora).
//  3. No depende de que Access esté delante: también cerrada en *.pages.dev.
//  4. Escrituras (POST, PUT, PATCH, DELETE): Origin del propio dominio,
//     X-Outstand-Panel: 1 y Content-Type: application/json (salvo la subida de
//     imágenes: POST /api/admin/media con multipart/form-data). Si no: 403.
//  5–9. Validación, SQL con parámetros, 409, registro y errores genéricos: en
//     cada ruta (src/server/admin/) y en functions/_middleware.js.
// 10. Modo local: con ENVIRONMENT=local y SOLO en localhost o 127.0.0.1, se usa
//     la identidad de desarrollo DEV_ADMIN_EMAIL (que también tiene que estar en
//     «admins»). Fuera de local, sin ACCESS_TEAM_DOMAIN o ACCESS_AUD: 503.
//     Para probar «dos personas a la vez» en local hay una segunda identidad,
//     DEV_ADMIN_2_EMAIL: la usa el navegador que tenga la cookie
//     os_identidad_local=2 (la pone el panel al abrir /admin/?identidad=2).
//     Igual que la primera, solo con ENVIRONMENT=local y en localhost.
// 11. La API no ofrece gestionar administradoras, leer secretos ni SQL libre.
import { error } from '../../../src/server/http.js'
import { verificarTokenAccess, normalizarEquipo } from '../../../src/server/access.js'

const ESCRITURAS = ['POST', 'PUT', 'PATCH', 'DELETE']
const LECTURAS = ['GET', 'HEAD']
const HOSTS_LOCALES = ['localhost', '127.0.0.1']
const UNA_HORA_MS = 60 * 60 * 1000

const NO_CONFIGURADO = 'El panel no está disponible en este momento.'
const SIN_SESION = 'Tienes que entrar para usar el panel.'
const NO_AUTORIZADO = 'Acceso no autorizado.'
const PETICION_RECHAZADA = 'Petición rechazada.'

/** Cookie que elige la segunda identidad de desarrollo (solo en local). */
const COOKIE_IDENTIDAD = 'os_identidad_local'

/** Valor de una cookie de la petición (o null). */
function cookieDe(request, nombre) {
  for (const parte of (request.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...v] = parte.trim().split('=')
    if (k === nombre) return v.join('=')
  }
  return null
}

/** La única ruta que recibe archivos (subir una imagen) en lugar de JSON. */
const RUTA_SUBIDA = '/api/admin/media'

/** ¿Es una petición de escritura legítima del propio panel? (regla 4) */
function escrituraDelPanel(request, url) {
  if (request.headers.get('Origin') !== url.origin) return false
  if (request.headers.get('X-Outstand-Panel') !== '1') return false
  const tipo = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase()
  if (tipo === 'application/json') return true
  // Salvo la subida de imágenes: POST /api/admin/media con multipart/form-data.
  return tipo === 'multipart/form-data' && request.method.toUpperCase() === 'POST' && url.pathname.replace(/\/+$/, '') === RUTA_SUBIDA
}

/** Identidad de la persona (reglas 1, 3 y 10). Devuelve { email } o una respuesta de error. */
async function identidad(request, env, url) {
  if (env.ENVIRONMENT === 'local' && HOSTS_LOCALES.includes(url.hostname)) {
    const segunda = String(env.DEV_ADMIN_2_EMAIL ?? '').trim().toLowerCase()
    if (segunda && cookieDe(request, COOKIE_IDENTIDAD) === '2') return { email: segunda }
    const email = String(env.DEV_ADMIN_EMAIL ?? '').trim().toLowerCase()
    if (!email) {
      console.error('[api admin] ENVIRONMENT=local sin DEV_ADMIN_EMAIL (revisa .dev.vars)')
      return { respuesta: error(503, NO_CONFIGURADO) }
    }
    return { email }
  }

  const equipo = normalizarEquipo(env.ACCESS_TEAM_DOMAIN)
  const aud = String(env.ACCESS_AUD ?? '').trim()
  if (!equipo || !aud) {
    // Mejor cerrada que abierta: sin la configuración de Access no se atiende nada.
    console.error('[api admin] faltan ACCESS_TEAM_DOMAIN o ACCESS_AUD (o no tienen el formato esperado)')
    return { respuesta: error(503, NO_CONFIGURADO) }
  }

  const token = request.headers.get('Cf-Access-Jwt-Assertion')
  if (!token) return { respuesta: error(401, SIN_SESION) }
  const r = await verificarTokenAccess(token, { equipo, aud })
  if (!r.ok) {
    console.warn('[api admin] token de Access rechazado:', r.motivo)
    return { respuesta: error(401, SIN_SESION) }
  }
  if (!r.email) return { respuesta: error(403, NO_AUTORIZADO) } // p. ej. un token de servicio, sin correo
  return { email: r.email }
}

export async function onRequest(context) {
  const { request, env } = context
  const url = new URL(request.url)
  const metodo = request.method.toUpperCase()

  const id = await identidad(request, env, url)
  if (id.respuesta) return id.respuesta

  if (ESCRITURAS.includes(metodo)) {
    if (!escrituraDelPanel(request, url)) return error(403, PETICION_RECHAZADA)
  } else if (!LECTURAS.includes(metodo)) {
    return error(405, 'Método no permitido.')
  }

  const admin = await env.DB.prepare(`SELECT email, name, active, last_seen_at FROM admins WHERE email = ?`).bind(id.email).first()
  if (!admin || admin.active !== 1) return error(403, NO_AUTORIZADO)

  // Último acceso, como mucho una vez por hora (y queda en el registro de actividad).
  const ultimo = admin.last_seen_at ? Date.parse(admin.last_seen_at) : 0
  if (!(Date.now() - ultimo < UNA_HORA_MS)) {
    await env.DB.batch([
      env.DB.prepare(`UPDATE admins SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE email = ?`).bind(admin.email),
      env.DB.prepare(`INSERT INTO audit_log (actor, action, entity, entity_id, detail) VALUES (?, 'acceso', 'sesion', NULL, '{}')`).bind(admin.email),
    ])
  }

  context.data = context.data ?? {}
  context.data.admin = { email: admin.email, name: admin.name }
  return context.next()
}
