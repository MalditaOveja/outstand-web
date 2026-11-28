// Vista previa en vivo del editor (especificación §3.4, §3.6 y §8.2).
// JavaScript puro: cómo se monta «el sitio» (src/shared/sitio.js) con lo que
// hay en pantalla aunque no se haya guardado. Lo usa VistaEnVivo.jsx y se
// prueba sin navegador.
//
// La vista previa parte del borrador guardado (GET /api/admin/vista-previa) y
// le aplica, sin tocar el original:
//  - en el editor de página: los datos de la página tal como los tiene el
//    editor (secciones, orden, ajustes) y el formulario de la sección elegida
//    mientras se escribe;
//  - en un bloque global: el formulario del bloque mientras se escribe.
import { normalizarPagina, normalizarSeccion } from '../shared/sitio.js'
import { IDIOMAS, IDIOMA_POR_DEFECTO } from '../shared/i18n.js'

/** Los tres anchos de la vista previa (§3.4). */
export const ANCHOS = [
  { clave: 'escritorio', nombre: 'Escritorio', px: 1440 },
  { clave: 'tableta', nombre: 'Tableta', px: 820 },
  { clave: 'movil', nombre: 'Móvil', px: 390 },
]
export const ANCHO_POR_DEFECTO = 'escritorio'

/** Ancho en píxeles de una clave ('movil' → 390). */
export function pxDe(clave) {
  return (ANCHOS.find((a) => a.clave === clave) ?? ANCHOS[0]).px
}

/**
 * Escala para que una caja de `px` quepa en `disponible` píxeles (nunca más
 * grande que el tamaño real). Sin medida todavía, se supone una columna de 320.
 */
export function escalaPara(disponible, px) {
  const ancho = disponible > 0 ? disponible : 320
  return Math.min(1, ancho / px)
}

/** Dirección de la página en un idioma (si le falta, la de su inicio en ese idioma). */
export function rutaParaIdioma(pagina, idioma) {
  if (pagina?.path?.[idioma]) return pagina.path[idioma]
  if (idioma === IDIOMA_POR_DEFECTO) return pagina?.path?.es ?? '/'
  return `/${idioma}`
}

/** El idioma de la vista previa es uno de los tres; si no, el español. */
export function idiomaValido(idioma) {
  return IDIOMAS.includes(idioma) ? idioma : IDIOMA_POR_DEFECTO
}

/**
 * El sitio con la página del editor tal como está en pantalla.
 * @param {object} sitio  el borrador guardado (no se modifica)
 * @param {{
 *   pagina: object,        la página del editor (GET /paginas/:id), con sus secciones
 *   seleccion?: string,    id de la sección elegida en el formulario
 *   borrador?: { id: string, design: object, content: object } | null,
 *                          lo que hay en el formulario (aunque no se haya guardado)
 * }} p
 * Las secciones ocultas no se ven, como en la web; la elegida sí, aunque esté
 * oculta, para poder ver lo que se edita (la vista previa lo avisa).
 * El borrador solo se aplica a la sección elegida.
 */
export function sitioConPagina(sitio, { pagina, seleccion, borrador }) {
  if (!sitio || !pagina) return sitio
  const base = normalizarPagina({ ...(sitio.paginas?.[pagina.id] ?? {}), ...pagina })
  base.secciones = (pagina.secciones ?? [])
    .map(normalizarSeccion)
    .filter((s) => !s.hidden || s.id === seleccion)
    .map((s) => (borrador && borrador.id === s.id && s.id === seleccion && s.type !== 'bloque_global'
      ? { ...s, design: borrador.design ?? {}, content: borrador.content ?? {} }
      : s))
  return { ...sitio, paginas: { ...sitio.paginas, [pagina.id]: base } }
}

/**
 * El sitio con un bloque global tal como está en el formulario.
 * @param {object} sitio
 * @param {object} bloque  { id, key, name, type, system, design, content }
 * @param {{ design: object, content: object } | null} [borrador]
 */
export function sitioConBloque(sitio, bloque, borrador) {
  if (!sitio || !bloque) return sitio
  const actual = sitio.bloques?.[bloque.id] ?? {}
  const vivo = {
    ...actual,
    id: bloque.id,
    key: bloque.key,
    name: bloque.name ?? '',
    type: bloque.type,
    system: Boolean(bloque.system),
    design: (borrador && borrador.id === bloque.id ? borrador.design : bloque.design) ?? {},
    content: (borrador && borrador.id === bloque.id ? borrador.content : bloque.content) ?? {},
  }
  return { ...sitio, bloques: { ...sitio.bloques, [bloque.id]: vivo } }
}

/**
 * El sitio con las imágenes de la biblioteca que el panel conoce (GET /media):
 * así se ve al momento una foto recién subida desde «Cambiar imagen», o el
 * texto alternativo recién cambiado en Medios, sin volver a leer toda la web.
 * @param {object} sitio
 * @param {object[]} [medios]  filas de la biblioteca ({ id, width, height, variants, alt, … })
 */
export function conMedios(sitio, medios) {
  if (!sitio || !Array.isArray(medios) || !medios.length) return sitio
  const todos = { ...(sitio.medios ?? {}) }
  let cambia = false
  for (const m of medios) {
    if (!m?.id || !Array.isArray(m.variants)) continue
    const nuevo = {
      id: m.id, kind: m.kind ?? 'image', width: m.width, height: m.height, variants: m.variants,
      alt: m.alt ?? {}, title: m.title ?? '', dominant_color: m.dominant_color ?? null,
    }
    if (JSON.stringify(todos[m.id]) !== JSON.stringify(nuevo)) { todos[m.id] = nuevo; cambia = true }
  }
  return cambia ? { ...sitio, medios: todos } : sitio
}

/** Id de la página de ejemplo de los bloques (no existe en la base de datos). */
export const ID_EJEMPLO = 'op_ejemplo'
export const ID_SECCION_EJEMPLO = 'op_ejemplo_bloque'

/**
 * Añade una página de ejemplo que solo tiene el bloque, entre la cabecera y el
 * pie (para ver un bloque que todavía no se usa en ninguna página). Está
 * oculta: los menús y las listas no la enseñan.
 */
export function conPaginaDeEjemplo(sitio, bloqueId) {
  if (!sitio) return sitio
  const pagina = normalizarPagina({
    id: ID_EJEMPLO,
    kind: 'pagina',
    internal_name: 'Página de ejemplo',
    title: { es: 'Página de ejemplo', en: 'Example page', ca: 'Pàgina d’exemple' },
    // «admin» es una dirección reservada: ninguna página de verdad puede tenerla.
    path: { es: '/admin/ejemplo', en: '/en/admin/ejemplo', ca: '/ca/admin/ejemplo' },
    visible: false,
    show_in_lists: false,
  })
  pagina.secciones = [normalizarSeccion({ id: ID_SECCION_EJEMPLO, type: 'bloque_global', global_block_id: bloqueId })]
  return { ...sitio, paginas: { ...sitio.paginas, [ID_EJEMPLO]: pagina } }
}

/** Ids de las secciones de una página que muestran un bloque global. */
export function seccionesConBloque(pagina, bloqueId) {
  return (pagina?.secciones ?? []).filter((s) => s.type === 'bloque_global' && s.global_block_id === bloqueId).map((s) => s.id)
}

/**
 * Qué se marca en la vista previa de un bloque: el menú es la cabecera, el
 * pie es el pie y los demás, las secciones que lo muestran.
 * @returns {Array<string | { seccion: string }>}  'cabecera' · 'pie' · { seccion }
 */
export function marcasDeBloque(bloque, pagina) {
  if (bloque?.type === 'menu') return ['cabecera']
  if (bloque?.type === 'pie') return ['pie']
  return seccionesConBloque(pagina, bloque?.id).map((id) => ({ seccion: id }))
}

/**
 * Páginas donde enseñar un bloque: donde se usa (el menú y el pie, en todas)
 * y, para los demás, también la página de ejemplo.
 * @param {object} bloque     con usado_en: [{ page_id, internal_name }]
 * @param {object} sitio
 * @returns {Array<{ id: string, nombre: string }>}
 */
export function paginasParaBloque(bloque, sitio) {
  if (!bloque || !sitio) return []
  if (bloque.system) {
    return Object.values(sitio.paginas)
      .filter((p) => p.id !== ID_EJEMPLO)
      .sort((a, b) => (a.kind === 'inicio' ? -1 : b.kind === 'inicio' ? 1 : 0) || (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.internal_name.localeCompare(b.internal_name))
      .map((p) => ({ id: p.id, nombre: p.internal_name }))
  }
  const usos = (bloque.usado_en ?? []).filter((u) => sitio.paginas[u.page_id]).map((u) => ({ id: u.page_id, nombre: u.internal_name }))
  return [...usos, { id: ID_EJEMPLO, nombre: 'Página de ejemplo (solo el bloque)' }]
}

/**
 * La sección de la web en la que se ha hecho clic (el elemento con
 * data-seccion más cercano), solo si está dentro de `raiz`.
 */
export function seccionDelClic(objetivo, raiz) {
  const el = objetivo?.closest?.('[data-seccion]')
  if (!el || (raiz && !raiz.contains(el))) return null
  return el.getAttribute('data-seccion') || null
}
