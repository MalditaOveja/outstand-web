// Redirecciones 301 automáticas al publicar (especificación §7.3, paso 4, y D4).
// JavaScript puro, sin base de datos: lo usa la API al publicar y se prueba aparte.
//
// Por cada dirección publicada que cambia o desaparece:
//  - si la página sigue, a su dirección nueva;
//  - si ya no está (borrada u oculta), a su madre o, si no tiene, a Inicio del
//    mismo idioma;
//  - si se apaga un idioma, a la página equivalente en español.
// Después se acortan las cadenas (A→B→C pasa a A→C), se quitan los bucles y
// se borran las redirecciones cuyo origen vuelve a ser una página real.
import { IDIOMA_POR_DEFECTO } from './i18n.js'

const inicioDe = (idioma) => (idioma === IDIOMA_POR_DEFECTO ? '/' : `/${idioma}`)

/**
 * @param {{
 *   antes: Record<string, { path: object, madre: string|null }>,     lo publicado ahora (shared/snapshot.js direcciones)
 *   despues: Record<string, { path: object, madre: string|null }>,   lo que se va a publicar
 *   madresBorrador?: Record<string, string|null>,  madre de cada página en el borrador (también de las ocultas)
 *   activos: string[],                               idiomas encendidos al publicar
 *   existentes?: Array<{ from_path, to_path, auto, status?, created_at? }>,
 *   inicio?: string,                                 id de la página de inicio
 * }} datos
 * @returns {Array<{ from_path, to_path, auto: boolean, status: number, created_at?: string }>}
 */
export function calcularRedirecciones({ antes = {}, despues = {}, madresBorrador = {}, activos = [IDIOMA_POR_DEFECTO], existentes = [], inicio } = {}) {
  /** @type {Map<string, { to_path: string, auto: boolean, status: number, created_at?: string }>} */
  const mapa = new Map()
  for (const r of existentes) {
    mapa.set(r.from_path, { to_path: r.to_path, auto: r.auto === true || r.auto === 1, status: r.status ?? 301, created_at: r.created_at })
  }

  /** La dirección en «idioma» de la madre publicada más cercana; si no hay, Inicio. */
  const destinoSinPagina = (clave, idioma) => {
    const vistos = new Set([clave])
    let madre = despues[clave]?.madre ?? antes[clave]?.madre ?? madresBorrador[clave] ?? null
    while (madre && !vistos.has(madre)) {
      vistos.add(madre)
      const ruta = despues[madre]?.path?.[idioma]
      if (ruta) return ruta
      madre = despues[madre]?.madre ?? madresBorrador[madre] ?? antes[madre]?.madre ?? null
    }
    return (inicio && despues[inicio]?.path?.[idioma]) || inicioDe(idioma)
  }

  for (const [clave, viejo] of Object.entries(antes)) {
    for (const [idioma, origen] of Object.entries(viejo.path ?? {})) {
      if (!origen) continue
      const nuevo = despues[clave]
      let destino
      if (!activos.includes(idioma)) {
        // Idioma apagado: a la misma página en español (o a donde lleve su español).
        destino = nuevo?.path?.[IDIOMA_POR_DEFECTO] ?? destinoSinPagina(clave, IDIOMA_POR_DEFECTO)
      } else if (nuevo?.path?.[idioma]) {
        destino = nuevo.path[idioma]
      } else {
        destino = destinoSinPagina(clave, idioma)
      }
      if (destino === origen) continue
      const previa = mapa.get(origen)
      mapa.set(origen, { to_path: destino, auto: true, status: 301, created_at: previa?.auto ? previa.created_at : undefined })
    }
  }

  // Las direcciones que existen en la web nueva no se redirigen.
  const reales = new Set()
  for (const d of Object.values(despues)) for (const r of Object.values(d.path ?? {})) if (r) reales.add(r)
  for (const origen of [...mapa.keys()]) if (reales.has(origen) || origen === '/') mapa.delete(origen)

  // Cadenas: cada origen va directo al final (con un tope por si hubiera un bucle).
  const r = []
  for (const [origen, dato] of mapa) {
    let destino = dato.to_path
    const vistos = new Set([origen])
    while (mapa.has(destino) && !vistos.has(destino)) {
      vistos.add(destino)
      destino = mapa.get(destino).to_path
    }
    if (destino === origen || vistos.has(destino)) continue // bucle: se quita
    r.push({ from_path: origen, to_path: destino, auto: dato.auto, status: dato.status, ...(dato.created_at ? { created_at: dato.created_at } : {}) })
  }
  return r.sort((a, b) => a.from_path.localeCompare(b.from_path))
}

/** ¿Cambian las redirecciones? (para no reescribir la tabla en cada publicación) */
export function mismasRedirecciones(a = [], b = []) {
  const clave = (x) => `${x.from_path}→${x.to_path}·${x.auto ? 1 : 0}·${x.status ?? 301}`
  const sa = a.map(clave).sort()
  const sb = b.map(clave).sort()
  return sa.length === sb.length && sa.every((x, i) => x === sb[i])
}

// ── Redirecciones añadidas a mano (Ajustes › Redirecciones) ──────────
// Las de la web antigua: «/servicios-antiguos» → «/stands». Lo usan el panel
// (para avisar del formato mientras se escribe) y la API (que lo comprueba todo).

export const MAX_DIRECCION = 300
/** Primeros tramos que son del panel o de la propia web: nunca se redirigen. */
export const TRAMOS_RESERVADOS = ['admin', 'api', 'assets', 'data', 'media']
/** Archivos de la web generada que tampoco se redirigen. */
export const ARCHIVOS_RESERVADOS = ['/404', '/404.html', '/sitemap.xml', '/robots.txt', '/version.json', '/_redirects', '/_headers', '/favicon.ico']
const FORMATO_DIRECCION = /^\/[A-Za-z0-9._~%-]+(?:\/[A-Za-z0-9._~%-]+)*$/

/**
 * Limpia lo que se escribe: sin espacios alrededor, sin la parte
 * «https://dominio» si se pega una dirección entera y sin la barra final.
 * «https://outstandesign.com/servicios/» → «/servicios».
 */
export function normalizarDireccion(texto) {
  let d = String(texto ?? '').trim()
  const completa = /^https?:\/\/[^/?#]+(\/[^?#]*)?$/i.exec(d)
  if (completa) d = completa[1] || '/'
  if (d.length > 1) d = d.replace(/\/+$/, '')
  return d
}

/**
 * El formato de una dirección: null si vale, o la frase que lo explica.
 * @param {string} d  ya normalizada
 */
export function errorFormato(d) {
  if (!d) return 'Escribe la dirección, por ejemplo /servicios-antiguos.'
  if (!d.startsWith('/')) return 'La dirección empieza por /, por ejemplo /servicios-antiguos.'
  if (d.length > MAX_DIRECCION) return `La dirección tiene como mucho ${MAX_DIRECCION} letras.`
  if (/[\s?#]/.test(d)) return 'Sin espacios, sin ? y sin #: solo la dirección, por ejemplo /servicios-antiguos.'
  if (d !== '/' && !FORMATO_DIRECCION.test(d)) return 'Solo letras sin tilde, números, guiones (-), guiones bajos (_), puntos y barras (/), sin dos barras seguidas.'
  return null
}

/** ¿Es del panel o de los archivos de la web? */
export function direccionReservada(d) {
  const tramo = d.split('/')[1]?.toLowerCase()
  return TRAMOS_RESERVADOS.includes(tramo) || ARCHIVOS_RESERVADOS.includes(d.toLowerCase())
}

/**
 * Comprueba una redirección nueva escrita a mano.
 * @param {{
 *   desde: string, hacia: string,                 lo escrito
 *   ocupadas: Set<string>,                        direcciones de páginas (en el borrador, aunque estén ocultas, y en la web)
 *   destinos: Set<string>,                        direcciones a las que se puede llevar (páginas publicadas)
 *   noPublicadas?: Set<string>,                   direcciones de páginas ocultas o sin publicar (para explicar el error)
 *   existentes?: Array<{ id, from_path, to_path, auto }>,
 * }} datos
 * @returns {{ errores: Array<{ campo: 'desde'|'hacia', mensaje: string }>, desde: string, hacia: string,
 *             repuntar: string[], quitar: string[] }}
 *   repuntar: ids de las que llegaban a «desde» y ahora van directas a «hacia» (sin cadenas);
 *   quitar: ids de las que harían un bucle.
 */
export function validarRedireccion({ desde: d0, hacia: h0, ocupadas = new Set(), destinos = new Set(), noPublicadas = new Set(), existentes = [] }) {
  const desde = normalizarDireccion(d0)
  const hacia = normalizarDireccion(h0)
  const errores = []
  const formatoDesde = errorFormato(desde)
  const formatoHacia = errorFormato(hacia)
  if (formatoDesde) errores.push({ campo: 'desde', mensaje: formatoDesde })
  if (formatoHacia) errores.push({ campo: 'hacia', mensaje: formatoHacia })
  if (errores.length) return { errores, desde, hacia, repuntar: [], quitar: [] }

  if (desde === hacia) {
    errores.push({ campo: 'hacia', mensaje: 'Una dirección no puede llevar a sí misma.' })
    return { errores, desde, hacia, repuntar: [], quitar: [] }
  }
  if (desde === '/') errores.push({ campo: 'desde', mensaje: 'Inicio no se puede redirigir.' })
  else if (direccionReservada(desde)) errores.push({ campo: 'desde', mensaje: 'Esa dirección es del panel o de la propia web: no se puede redirigir.' })
  else if (ocupadas.has(desde)) errores.push({ campo: 'desde', mensaje: 'Esa dirección es una página de la web: si la redirigieras, nadie podría verla.' })
  else {
    const ya = existentes.find((r) => r.from_path === desde)
    if (ya) {
      errores.push({ campo: 'desde', mensaje: ya.auto
        ? 'Ya hay una redirección automática desde esa dirección, y las automáticas no se cambian.'
        : 'Ya hay una redirección desde esa dirección. Quítala antes si quieres que lleve a otro sitio.' })
    }
  }
  if (!destinos.has(hacia)) {
    errores.push({ campo: 'hacia', mensaje: noPublicadas.has(hacia)
      ? 'Esa página está oculta o no está publicada: la redirección llevaría a una página que no existe.'
      : 'Esa dirección no es una página de la web. Elige una de la lista.' })
  }
  if (errores.length) return { errores, desde, hacia, repuntar: [], quitar: [] }

  // Sin cadenas: las que llegaban a «desde» van directas a «hacia».
  // La que saliera de «hacia» haría un bucle (hacia → desde → hacia): se quita.
  const repuntar = []
  const quitar = []
  for (const r of existentes) {
    if (r.to_path !== desde) continue
    if (r.from_path === hacia) quitar.push(r.id)
    else repuntar.push(r.id)
  }
  return { errores, desde, hacia, repuntar, quitar }
}
