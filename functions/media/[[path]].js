// Imágenes desde R2, SOLO en local y en pruebas (§13.2 y §13.6).
// En producción las imágenes salen de media.outstandesign.com y esta ruta da 404.
//
// - Solo claves con la forma media/<id>/<nombre>.<webp|jpg|jpeg|png|svg>.
// - Nunca lista el contenido del bucket.
// - Solo lectura (GET y HEAD).
import { error, noEncontrado } from '../../src/server/http.js'

const CLAVE = /^media\/[a-z0-9]{1,64}\/[a-z0-9-]{1,40}\.(webp|jpg|jpeg|png|svg)$/
const TIPOS = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' }
const ENTORNOS = ['local', 'pruebas']

export async function onRequest({ request, env, params }) {
  if (!ENTORNOS.includes(env.ENVIRONMENT)) return noEncontrado()
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return error(405, 'Método no permitido.')
  }

  const partes = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean)
  const clave = ['media', ...partes].join('/')
  if (!CLAVE.test(clave)) return noEncontrado()

  const objeto = await env.MEDIA.get(clave, { onlyIf: request.headers })
  if (!objeto) return noEncontrado()

  const extension = clave.slice(clave.lastIndexOf('.') + 1)
  const cabeceras = new Headers({
    'Content-Type': TIPOS[extension],
    'Cache-Control': 'public, max-age=31536000, immutable',
    ETag: objeto.httpEtag,
  })
  // Un SVG abierto directamente no puede ejecutar nada.
  if (extension === 'svg') cabeceras.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")

  // Con If-None-Match y el mismo ETag, R2 no devuelve el cuerpo: 304.
  if (!('body' in objeto) || !objeto.body) return new Response(null, { status: 304, headers: cabeceras })
  return new Response(request.method === 'HEAD' ? null : objeto.body, { headers: cabeceras })
}
