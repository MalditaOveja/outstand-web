// «Descartar cambios de esta página» (especificación §7.3; decisión 28;
// tablero L, 1, 2 y 4). JavaScript puro: lo usan la API (al publicar, al leer
// qué se perdería y al descartar) y el panel (los textos de la ventana).
//
// Al publicar se guarda, además de lo público, una COPIA PRIVADA de cada
// página tal como estaba en el borrador: con su nombre interno, sus secciones
// ocultas y los textos de todos los idiomas (también los apagados). Va en la
// misma instantánea, como parte «borrador:<id>», y nunca sale en la web ni en
// /api/public/snapshot (src/server/publico.js la quita). «Descartar» devuelve
// la página a esa copia.
//
// Qué se compara (y qué vuelve al descartar):
//  - de la página: nombre, título, dirección, madre, cabecera, visible, listas,
//    buscadores (SEO) y ficha. NO su orden en la lista de Páginas (se comparte
//    con las páginas hermanas) ni su dirección completa (sale de su dirección y
//    de la de su madre: si cambia la de la madre, esta página no ha cambiado);
//  - sus secciones: cuáles hay, en qué orden, ocultas o no, contenido, diseño y
//    ajustes finos.

/** Prefijo de las partes privadas de la instantánea. */
export const PREFIJO_COPIA = 'borrador:'
export const claveCopia = (id) => `${PREFIJO_COPIA}${id}`
export const esParteCopia = (clave) => typeof clave === 'string' && clave.startsWith(PREFIJO_COPIA)
/** Condición SQL: solo las partes públicas de una instantánea (sin las copias privadas). */
export const SIN_COPIAS = `substr(part_key, 1, ${PREFIJO_COPIA.length}) <> '${PREFIJO_COPIA}'`

/** Campos de la página que vuelven al descartar (y que se comparan). */
export const CAMPOS_PAGINA = ['internal_name', 'title', 'slug', 'parent_id', 'header_style', 'visible', 'show_in_lists', 'seo', 'meta']

const leer = (v, respaldo = {}) => {
  if (v == null) return respaldo
  if (typeof v !== 'string') return v
  try { return JSON.parse(v) } catch { return respaldo }
}
const sino = (v) => v === 1 || v === true

/** Orden de las secciones: el de la base de datos (sort_order y, si empatan, fecha de alta). */
const porOrden = (a, b) => (a.sort_order - b.sort_order) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))

/**
 * La copia privada de una página a partir de sus filas de D1.
 * @param {object} fila         fila de `pages`
 * @param {object[]} secciones  filas de `page_sections` de esa página
 */
export function copiaDePagina(fila, secciones = []) {
  return {
    id: fila.id,
    kind: fila.kind,
    system_key: fila.system_key ?? null,
    parent_id: fila.parent_id ?? null,
    internal_name: fila.internal_name,
    title: leer(fila.title),
    slug: leer(fila.slug),
    path: leer(fila.path),
    seo: leer(fila.seo),
    meta: leer(fila.meta),
    header_style: fila.header_style,
    visible: sino(fila.visible),
    show_in_lists: sino(fila.show_in_lists),
    updated_by: fila.updated_by ?? null,
    updated_at: fila.updated_at,
    secciones: [...secciones].sort(porOrden).map((s) => ({
      id: s.id,
      type: s.type,
      global_block_id: s.global_block_id ?? null,
      sort_order: s.sort_order,
      hidden: sino(s.hidden),
      design: leer(s.design),
      content: leer(s.content),
      schema_version: s.schema_version ?? 1,
      updated_by: s.updated_by ?? null,
      created_at: s.created_at,
      updated_at: s.updated_at,
    })),
  }
}

/** Un valor como texto con las claves ordenadas (para comparar). */
export function canonico(v) {
  if (Array.isArray(v)) return `[${v.map(canonico).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonico(v[k])}`).join(',')}}`
  }
  return JSON.stringify(v ?? null)
}
const igual = (a, b) => canonico(a) === canonico(b)

/** Lo que se compara de una página (sin fechas, sin quién ni dirección completa). */
function comparable(p) {
  const r = {}
  for (const k of CAMPOS_PAGINA) r[k] = p[k] ?? (k === 'parent_id' ? null : undefined)
  r.secciones = (p.secciones ?? []).map((s) => ({
    id: s.id, type: s.type, global_block_id: s.global_block_id ?? null, hidden: Boolean(s.hidden),
    design: s.design ?? {}, content: s.content ?? {}, schema_version: s.schema_version ?? 1,
  }))
  return r
}

/** «Huella» corta de una página (cyrb53): la ventana la manda al descartar (409 si ya no es la misma). */
export function huella(p) {
  const texto = canonico(comparable(p))
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

/** Qué ha cambiado de los buscadores (SEO): título, descripción, imagen, no indexar. */
function cambiosSeo(a = {}, b = {}) {
  const r = new Set()
  const claves = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])
  for (const k of claves) {
    if (igual(a?.[k], b?.[k])) continue
    if (k === 'imagen') r.add('imagen_compartir')
    else if (k === 'noindex') r.add('buscadores')
    else if (['es', 'en', 'ca'].includes(k)) {
      if (!igual(a?.[k]?.title, b?.[k]?.title)) r.add('titulo_buscadores')
      if (!igual(a?.[k]?.description, b?.[k]?.description)) r.add('descripcion_buscadores')
    } else r.add('buscadores')
  }
  return [...r]
}

/** Las partes de una sección que han cambiado: contenido, diseño, ajustes finos, ocultar o mostrar. */
function partesCambiadas(antes, ahora) {
  const r = []
  if (!igual(antes.content, ahora.content) || antes.type !== ahora.type || (antes.global_block_id ?? null) !== (ahora.global_block_id ?? null)) r.push('contenido')
  const { finos: fA, ...dA } = antes.design ?? {}
  const { finos: fB, ...dB } = ahora.design ?? {}
  if (!igual(dA, dB) || (antes.schema_version ?? 1) !== (ahora.schema_version ?? 1)) r.push('diseno')
  if (!igual(fA ?? {}, fB ?? {})) r.push('finos')
  if (Boolean(antes.hidden) !== Boolean(ahora.hidden)) r.push(ahora.hidden ? 'ocultada' : 'mostrada')
  return r
}

/**
 * Lo que se perdería al descartar: la página de ahora frente a su copia.
 * @param {object} copia   copiaDePagina(…) de la última publicación
 * @param {object} actual  la página del borrador con sus secciones (mismo formato)
 * @param {(s: object) => string} nombre  nombre de una sección («Galería», «Bloque global «Presupuesto»»…)
 * @returns {{ hay: boolean, cambiadas: object[], nuevas: object[], vuelven: object[], orden: boolean, ajustes: string[] }}
 */
export function diferencias(copia, actual, nombre = (s) => s.type) {
  const antes = copia.secciones ?? []
  const ahora = actual.secciones ?? []
  const idsAntes = new Map(antes.map((s, i) => [s.id, { s, numero: i + 1 }]))
  const idsAhora = new Map(ahora.map((s, i) => [s.id, { s, numero: i + 1 }]))

  const cambiadas = []
  const nuevas = []
  ahora.forEach((s, i) => {
    const previa = idsAntes.get(s.id)
    if (!previa) { nuevas.push({ id: s.id, numero: i + 1, nombre: nombre(s) }); return }
    const partes = partesCambiadas(previa.s, s)
    if (partes.length) cambiadas.push({ id: s.id, numero: i + 1, nombre: nombre(s), partes })
  })
  const vuelven = antes.filter((s) => !idsAhora.has(s.id)).map((s) => ({ id: s.id, numero: idsAntes.get(s.id).numero, nombre: nombre(s) }))
  // El orden: el de las secciones que siguen en las dos.
  const comunesAntes = antes.filter((s) => idsAhora.has(s.id)).map((s) => s.id)
  const comunesAhora = ahora.filter((s) => idsAntes.has(s.id)).map((s) => s.id)
  const orden = comunesAntes.join(',') !== comunesAhora.join(',')

  const ajustes = []
  for (const k of CAMPOS_PAGINA) {
    if (k === 'seo') { ajustes.push(...cambiosSeo(copia.seo, actual.seo)); continue }
    const a = copia[k] ?? (k === 'parent_id' ? null : undefined)
    const b = actual[k] ?? (k === 'parent_id' ? null : undefined)
    if (!igual(a, b)) ajustes.push(k)
  }
  return {
    hay: Boolean(cambiadas.length || nuevas.length || vuelven.length || orden || ajustes.length),
    cambiadas, nuevas, vuelven, orden, ajustes,
  }
}

// ── Textos de la ventana (tablero L, 2) ─────────────────────────────
/** Nombre de cada ajuste de la página, como en su pestaña. */
export const NOMBRES_AJUSTES = {
  internal_name: 'nombre',
  title: 'título',
  slug: 'dirección',
  parent_id: 'página madre',
  header_style: 'cabecera',
  visible: 'visible u oculta',
  show_in_lists: 'aparecer en las listas',
  titulo_buscadores: 'título para buscadores',
  descripcion_buscadores: 'descripción para buscadores',
  imagen_compartir: 'imagen para compartir',
  buscadores: 'aparecer en buscadores',
  meta: 'ficha',
}
const NOMBRES_PARTES = {
  contenido: 'contenido',
  diseno: 'diseño',
  finos: 'ajustes finos',
  ocultada: 'ocultada',
  mostrada: 'vuelve a verse',
}

/** «A», «A y B», «A, B y C». */
export function enumerar(lista) {
  if (lista.length <= 1) return lista.join('')
  return `${lista.slice(0, -1).join(', ')} y ${lista.at(-1)}`
}

/** Nombres de una lista de secciones; si dos se llaman igual, con su número («Texto (n.º 3)»). */
function nombres(lista, todas) {
  const repetidos = new Set(todas.map((s) => s.nombre).filter((n, i, a) => a.indexOf(n) !== i))
  return lista.map((s) => (repetidos.has(s.nombre) ? `${s.nombre} (n.º ${s.numero})` : s.nombre))
}

/**
 * Las frases de «Se pierde:».
 * @param {ReturnType<typeof diferencias>} d
 * @returns {string[]}
 */
export function frasesPerdidas(d) {
  const r = []
  const todas = [...d.cambiadas, ...d.nuevas]
  if (d.cambiadas.length) {
    const lista = nombres(d.cambiadas, todas).map((n, i) => {
      const partes = d.cambiadas[i].partes.filter((p) => p !== 'contenido' || d.cambiadas[i].partes.length > 1)
      const solo = d.cambiadas[i].partes.length === 1 && d.cambiadas[i].partes[0] === 'contenido'
      return solo ? n : `${n} (${enumerar(partes.map((p) => NOMBRES_PARTES[p]))})`
    })
    r.push(d.cambiadas.length === 1
      ? `Lo cambiado en 1 sección: ${lista[0]}.`
      : `Lo cambiado en ${d.cambiadas.length} secciones: ${enumerar(lista)}.`)
  }
  if (d.nuevas.length) {
    const lista = nombres(d.nuevas, todas).map((n) => `«${n}»`)
    r.push(d.nuevas.length === 1 ? `La sección nueva ${lista[0]}.` : `Las ${d.nuevas.length} secciones nuevas: ${enumerar(lista)}.`)
  }
  if (d.vuelven.length) {
    const lista = nombres(d.vuelven, d.vuelven).map((n) => `«${n}»`)
    r.push(d.vuelven.length === 1
      ? `El borrado de la sección ${lista[0]}: vuelve a la página.`
      : `El borrado de ${d.vuelven.length} secciones (${enumerar(lista)}): vuelven a la página.`)
  }
  if (d.orden) r.push('El orden nuevo de las secciones.')
  if (d.ajustes.length) {
    r.push(`Los cambios de los Ajustes de la página (${enumerar(d.ajustes.map((k) => NOMBRES_AJUSTES[k] ?? k))}).`)
  }
  return r
}
