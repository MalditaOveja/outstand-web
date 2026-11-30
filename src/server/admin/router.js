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
import * as turnos from './turnos.js'

// Turno de edición (decisión 30): las rutas con { turno } solo cambian algo si
// ninguna OTRA pestaña tiene el turno de esa página o bloque (src/server/admin/turnos.js).
const T_PAGINA = { turno: turnos.turnoDe.pagina }
const T_SECCION = { turno: turnos.turnoDe.seccion }
const T_BLOQUE = { turno: turnos.turnoDe.bloque }

const PARAMETROS = {
  id: /^[a-z0-9_]{1,64}$/,
  clave: /^[a-z0-9_]{1,40}$/,
  codigo: /^(es|en|ca)$/,
  tipo: /^(pagina|bloque)$/,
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
  ['PUT', '/paginas/:id', paginas.guardar, T_PAGINA],
  ['DELETE', '/paginas/:id', paginas.borrar, T_PAGINA],
  ['POST', '/paginas/:id/duplicar', paginas.duplicar],
  // «Descartar cambios de esta página» (§7.3): qué se perdería y descartar.
  ['GET', '/paginas/:id/descartar', descartar.leer],
  ['POST', '/paginas/:id/descartar', descartar.descartar, T_PAGINA],
  ['POST', '/paginas/:id/secciones', secciones.crear, T_PAGINA],
  ['PUT', '/paginas/:id/secciones/orden', secciones.ordenar, T_PAGINA],

  ['PUT', '/secciones/:id', secciones.guardar, T_SECCION],
  ['DELETE', '/secciones/:id', secciones.borrar, T_SECCION],
  ['POST', '/secciones/:id/duplicar', secciones.duplicar, T_SECCION],
  // Copiar cambia la página de destino; la de origen no se toca.
  ['POST', '/secciones/:id/copiar', secciones.copiar, { turno: turnos.turnoDe.copiar }],
  ['POST', '/secciones/:id/convertir-en-bloque', secciones.convertirEnBloque, T_SECCION],
  ['POST', '/secciones/:id/desvincular', secciones.desvincular, T_SECCION],

  ['GET', '/bloques', bloques.listar],
  ['POST', '/bloques', bloques.crear],
  ['GET', '/bloques/:id', bloques.leer],
  ['PUT', '/bloques/:id', bloques.guardar, T_BLOQUE],
  ['DELETE', '/bloques/:id', bloques.borrar, T_BLOQUE],

  // Turno de edición: señal (y coger si está suelto), «Editar yo» y soltar.
  ['PUT', '/turnos/:tipo/:id', turnos.senal],
  ['POST', '/turnos/:tipo/:id/pedir', turnos.pedir],
  ['DELETE', '/turnos/:tipo/:id', turnos.soltar],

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
    const admin = context.data.admin
    let db = env.DB
    if (encontrada.ruta.opciones.turno) {
      // Turno de edición: antes del lote, mensaje claro; dentro del lote, guarda.
      const token = turnos.tokenDe(request)
      const recursos = await encontrada.ruta.opciones.turno({ db, params: encontrada.params, cuerpo })
      await turnos.exigirTurno(db, recursos, token, admin)
      if (recursos.length) db = turnos.dbConTurno(db, recursos, token, admin)
    }
    return await encontrada.ruta.funcion({
      request, env, url, db, params: encontrada.params, cuerpo, admin,
    })
  } catch (e) {
    if (e instanceof ErrorApi) return new Response(JSON.stringify({ ok: false, error: e.message, ...e.extra }), {
      status: e.status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    })
    throw e // functions/_middleware.js responde 500 genérico y deja el detalle en los registros
  }
}
