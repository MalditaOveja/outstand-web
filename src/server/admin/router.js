// Rutas de la API del panel (/api/admin/*). Se llega aquí SOLO después de
// pasar functions/api/admin/_middleware.js (Access, lista de administradoras y
// cabeceras de las escrituras).
//
// Cada ruta: [método, patrón, función]. Los parámetros (:id, :clave…) se
// comprueban con una expresión regular antes de llamar a la función, y nunca
// se usan como nombres de tabla o columna.
import { error } from '../http.js'
import { ErrorApi, leerCuerpo } from './comun.js'
import * as paginas from './paginas.js'
import * as secciones from './secciones.js'
import * as bloques from './bloques.js'
import * as ajustes from './ajustes.js'
import * as legal from './legal.js'
import * as cookies from './cookies.js'
import * as mensajes from './mensajes.js'
import * as actividad from './actividad.js'
import * as blog from './blog.js'
import * as medios from './medios.js'
import * as vistaPrevia from './vista-previa.js'
import * as publicar from './publicar.js'
import * as historial from './historial.js'
import * as redirecciones from './redirecciones.js'
import * as descartar from './descartar.js'

const PARAMETROS = {
  id: /^[a-z0-9_]{1,64}$/,
  clave: /^[a-z0-9_]{1,40}$/,
  codigo: /^(es|en|ca)$/,
}

// Las rutas con texto fijo van antes que las que tienen parámetros
// (/paginas/orden antes que /paginas/:id).
export const RUTAS = [
  ['GET', '/yo', actividad.yo],
  ['GET', '/estado', actividad.estado],
  ['GET', '/actividad', actividad.listarActividad],
  ['GET', '/administradoras', actividad.listarAdministradoras],

  ['GET', '/paginas', paginas.listar],
  ['POST', '/paginas', paginas.crear],
  ['PUT', '/paginas/orden', paginas.ordenar],
  ['GET', '/paginas/:id', paginas.leer],
  ['PUT', '/paginas/:id', paginas.guardar],
  ['DELETE', '/paginas/:id', paginas.borrar],
  ['POST', '/paginas/:id/duplicar', paginas.duplicar],
  // «Descartar cambios de esta página» (§7.3): qué se perdería y descartar.
  ['GET', '/paginas/:id/descartar', descartar.leer],
  ['POST', '/paginas/:id/descartar', descartar.descartar],
  ['POST', '/paginas/:id/secciones', secciones.crear],
  ['PUT', '/paginas/:id/secciones/orden', secciones.ordenar],

  ['PUT', '/secciones/:id', secciones.guardar],
  ['DELETE', '/secciones/:id', secciones.borrar],
  ['POST', '/secciones/:id/duplicar', secciones.duplicar],
  ['POST', '/secciones/:id/copiar', secciones.copiar],
  ['POST', '/secciones/:id/convertir-en-bloque', secciones.convertirEnBloque],
  ['POST', '/secciones/:id/desvincular', secciones.desvincular],

  ['GET', '/bloques', bloques.listar],
  ['POST', '/bloques', bloques.crear],
  ['GET', '/bloques/:id', bloques.leer],
  ['PUT', '/bloques/:id', bloques.guardar],
  ['DELETE', '/bloques/:id', bloques.borrar],

  ['GET', '/ajustes', ajustes.listarAjustes],
  ['PUT', '/ajustes/:clave', ajustes.guardarAjuste],
  ['GET', '/marca/colores', ajustes.listarColores],
  ['PUT', '/marca/colores/:clave', ajustes.guardarColor],
  ['GET', '/idiomas', ajustes.listarIdiomas],
  ['PUT', '/idiomas/:codigo', ajustes.guardarIdioma],

  ['GET', '/legal/titulares', legal.listarTitulares],
  ['POST', '/legal/titulares', legal.crearTitular],
  ['PUT', '/legal/titulares/:id', legal.guardarTitular],
  ['DELETE', '/legal/titulares/:id', legal.borrarTitular],
  ['GET', '/legal/paginas', legal.listarPaginasLegales],
  ['PUT', '/legal/paginas/:clave', legal.guardarPaginaLegal],

  ['GET', '/cookies', cookies.listar],
  ['POST', '/cookies', cookies.crearCookie],
  ['PUT', '/cookies/:id', cookies.guardarCookie],
  ['DELETE', '/cookies/:id', cookies.borrarCookie],
  ['POST', '/servicios-externos', cookies.crearServicio],
  ['PUT', '/servicios-externos/:id', cookies.guardarServicio],
  ['DELETE', '/servicios-externos/:id', cookies.borrarServicio],

  ['GET', '/blog', blog.listar],
  ['GET', '/media', medios.listar],
  // La subida llega como multipart/form-data, no como JSON (§13.3, regla 4).
  ['POST', '/media', medios.subir, { formulario: true }],
  ['GET', '/media/:id', medios.leer],
  ['PUT', '/media/:id', medios.guardar],
  ['DELETE', '/media/:id', medios.borrar],
  ['GET', '/vista-previa', vistaPrevia.leer],

  // Publicar (§8.3 y §8.4).
  ['GET', '/revision', publicar.revision],
  ['POST', '/publicar', publicar.publicar],
  // Historial de publicaciones (solo lectura; volver a una versión es POST /publicar con «from»).
  ['GET', '/historial', historial.listar],
  ['GET', '/historial/:id', historial.leer],
  // Redirecciones: las de a mano se añaden y se quitan; las automáticas no se tocan.
  ['GET', '/redirecciones', redirecciones.listar],
  ['POST', '/redirecciones', redirecciones.crear],
  ['DELETE', '/redirecciones/:id', redirecciones.borrar],

  ['GET', '/mensajes', mensajes.listar],
  ['PUT', '/mensajes/:id', mensajes.marcar],
  ['DELETE', '/mensajes/:id', mensajes.borrar],
]

const COMPILADAS = RUTAS.map(([metodo, patron, funcion, opciones = {}]) => ({ metodo, partes: patron.split('/').filter(Boolean), funcion, opciones }))

/** Busca la ruta. Devuelve { ruta, params } o { existeOtroMetodo } o null. */
export function buscarRuta(metodo, segmentos) {
  let otroMetodo = false
  for (const r of COMPILADAS) {
    if (r.partes.length !== segmentos.length) continue
    const params = {}
    let coincide = true
    for (let i = 0; i < r.partes.length; i++) {
      const p = r.partes[i]
      const s = segmentos[i]
      if (p.startsWith(':')) {
        if (!PARAMETROS[p.slice(1)].test(s)) { coincide = false; break }
        params[p.slice(1)] = s
      } else if (p !== s) { coincide = false; break }
    }
    if (!coincide) continue
    if (r.metodo === metodo || (metodo === 'HEAD' && r.metodo === 'GET')) return { ruta: r, params }
    otroMetodo = true
  }
  return otroMetodo ? { existeOtroMetodo: true } : null
}

/** Atiende una petición ya autorizada por el middleware. */
export async function atender(context) {
  const { request, env } = context
  const url = new URL(request.url)
  const resto = url.pathname.replace(/^\/api\/admin\/?/, '')
  const segmentos = resto.split('/').filter(Boolean)
  const metodo = request.method.toUpperCase()

  const encontrada = buscarRuta(metodo, segmentos)
  if (!encontrada) return error(404, 'No encontrado.')
  if (encontrada.existeOtroMetodo) return error(405, 'Método no permitido.')

  try {
    // La subida de imágenes lee su propio formulario (src/server/admin/medios.js).
    const cuerpo = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(metodo) && !encontrada.ruta.opciones.formulario ? await leerCuerpo(request) : {}
    return await encontrada.ruta.funcion({
      request, env, url, db: env.DB, params: encontrada.params, cuerpo, admin: context.data.admin,
    })
  } catch (e) {
    if (e instanceof ErrorApi) return new Response(JSON.stringify({ ok: false, error: e.message, ...e.extra }), {
      status: e.status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    })
    throw e // functions/_middleware.js responde 500 genérico y deja el detalle en los registros
  }
}
