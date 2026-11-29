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
