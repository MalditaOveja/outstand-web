// Se ejecuta delante de todas las funciones (API y /media/).
// La web estática NO pasa por aquí (ver public/_routes.json): así las visitas
// normales no gastan peticiones de funciones.
//
// - Añade las cabeceras de seguridad (§13.7).
// - Si una función falla, devuelve un error genérico y deja el detalle solo en
//   los registros de Cloudflare (§13.3, regla 9).
import { CABECERAS_SEGURIDAD, error } from '../src/server/http.js'

export async function onRequest(context) {
  let respuesta
  try {
    respuesta = await context.next()
  } catch (e) {
    console.error('[funciones] error no controlado:', e?.stack || e)
    respuesta = error(500, 'Se ha producido un error. Inténtalo de nuevo más tarde.')
  }
  // Las respuestas pueden ser inmutables: se copian para poder añadir cabeceras.
  respuesta = new Response(respuesta.body, respuesta)
  for (const [nombre, valor] of Object.entries(CABECERAS_SEGURIDAD)) {
    if (!respuesta.headers.has(nombre)) respuesta.headers.set(nombre, valor)
  }
  return respuesta
}
