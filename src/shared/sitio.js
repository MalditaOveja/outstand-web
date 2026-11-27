// Los datos de la web en una sola estructura («el sitio»), y las consultas que
// necesitan los componentes: qué página hay en una dirección, sus subpáginas,
// los trabajos de un servicio… JavaScript puro, sin base de datos: lo usan la
// vista previa del panel (con el borrador), la web pública y el build (con la
// instantánea publicada, fase 4).
//
// El sitio es un objeto JSON normal (se puede guardar y enviar tal cual):
// {
//   idiomas:  [{ code, name, html_lang, enabled, is_default, sort_order }],
//   tokens:   { fondo: '#F9FCF6', … },            colores de Marca
//   ajustes:  { general: {…}, marca: {…}, … },    site_settings
//   paginas:  { <id>: { id, kind, path, title, …, secciones: [ … ] } },
//   bloques:  { <id>: { id, key, type, design, content } },
//   medios:   { <id>: { id, width, height, variants, alt, dominant_color } },
//   legal:    { <clave>: { key, title, slug, path, body_html, content_updated_at } },
//   titulares: [{ full_name, nif, address }],
//   cookies:  [{ name, provider, party, category, purpose, duration }],
//   articulos: [{ id, title, path, meta_description, cover, locales, published_at }],
// }
import { IDIOMAS, IDIOMA_POR_DEFECTO } from './i18n.js'
import { completarTokens } from './theme.js'

/** Claves de las páginas legales, en el orden del pie. */
export const LEGALES = ['aviso_legal', 'privacidad', 'cookies', 'accesibilidad']

const prefijo = (idioma) => (idioma === IDIOMA_POR_DEFECTO ? '' : `/${idioma}`)
const porOrden = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.id).localeCompare(String(b.id))

/** Dirección de una página legal en los tres idiomas: /legal/privacidad, /en/legal/privacy… */
export function rutaLegal(slug = {}) {
  const r = {}
  for (const idioma of IDIOMAS) {
    const s = slug[idioma] || slug[IDIOMA_POR_DEFECTO]
    if (s) r[idioma] = `${prefijo(idioma)}/legal/${s}`
  }
  return r
}

/**
 * Una página del borrador (fila de D1 o respuesta de la API) con la forma del
 * sitio, sin secciones. La usan construirSitio y la vista previa del editor.
 */
export function normalizarPagina(p) {
  return {
    id: p.id,
    kind: p.kind,
    system_key: p.system_key ?? null,
    parent_id: p.parent_id ?? null,
    internal_name: p.internal_name ?? '',
    title: p.title ?? {},
    slug: p.slug ?? {},
    path: p.path ?? {},
    seo: p.seo ?? {},
    meta: p.meta ?? {},
    header_style: p.header_style === 'oscura' ? 'oscura' : 'clara',
    visible: p.visible !== false && p.visible !== 0,
    show_in_lists: p.show_in_lists !== false && p.show_in_lists !== 0,
    sort_order: p.sort_order ?? 0,
    secciones: [],
  }
}

/** Una sección del borrador con la forma del sitio. */
export function normalizarSeccion(s) {
  return {
    id: s.id,
    type: s.type,
    global_block_id: s.global_block_id ?? null,
    hidden: s.hidden === true || s.hidden === 1,
    design: s.design ?? {},
    content: s.content ?? {},
  }
}

/**
 * Construye el sitio a partir de las filas del borrador (o de la instantánea).
 * @param {object} filas  { paginas, secciones, bloques, ajustes, tokens, idiomas, medios, legal, titulares, cookies }
 * @param {{ incluirOcultas?: boolean }} [opciones]  incluirOcultas: también las secciones ocultas (para el panel)
 */
export function construirSitio(filas = {}, { incluirOcultas = false } = {}) {
  const paginas = {}
  for (const p of filas.paginas ?? []) paginas[p.id] = normalizarPagina(p)
  const secciones = [...(filas.secciones ?? [])].sort(porOrden)
  for (const s of secciones) {
    const pagina = paginas[s.page_id]
    if (!pagina) continue
    const seccion = normalizarSeccion(s)
    if (seccion.hidden && !incluirOcultas) continue
    pagina.secciones.push(seccion)
  }

  const bloques = {}
  for (const b of filas.bloques ?? []) {
    bloques[b.id] = { id: b.id, key: b.key, name: b.name ?? '', type: b.type, system: Boolean(b.system), design: b.design ?? {}, content: b.content ?? {} }
  }

  const medios = {}
  for (const m of filas.medios ?? []) {
    medios[m.id] = {
      id: m.id, kind: m.kind ?? 'image', width: m.width, height: m.height, variants: m.variants ?? [],
      alt: m.alt ?? {}, title: m.title ?? '', dominant_color: m.dominant_color ?? null,
    }
  }

  const legal = {}
  for (const l of filas.legal ?? []) {
    legal[l.key] = {
      key: l.key, title: l.title ?? {}, slug: l.slug ?? {}, path: rutaLegal(l.slug ?? {}),
      body_html: l.body_html ?? {}, seo: l.seo ?? {}, content_updated_at: l.content_updated_at ?? null,
    }
  }

  const idiomas = [...(filas.idiomas ?? [{ code: 'es', name: 'Español', html_lang: 'es-ES', enabled: true, is_default: true, sort_order: 1 }])]
    .map((i) => ({ code: i.code, name: i.name, html_lang: i.html_lang, enabled: i.enabled === true || i.enabled === 1, is_default: i.is_default === true || i.is_default === 1, sort_order: i.sort_order ?? 0 }))
    .sort((a, b) => a.sort_order - b.sort_order)

  // Artículos publicados del blog (el editor y sus páginas llegan en la fase 7).
  const blog = Object.values(paginas).find((p) => p.system_key === 'blog')
  const articulos = (filas.articulos ?? [])
    .filter((a) => a.published === true || a.published === 1)
    .map((a) => {
      const path = {}
      for (const idioma of IDIOMAS) {
        const s = a.slug?.[idioma] || a.slug?.[IDIOMA_POR_DEFECTO]
        if (s && blog?.path?.[idioma]) path[idioma] = `${blog.path[idioma]}/${s}`
      }
      return {
        id: a.id, title: a.title ?? {}, path, meta_description: a.meta_description ?? {}, cover: a.cover ?? null,
        locales: Array.isArray(a.locales) ? a.locales : [IDIOMA_POR_DEFECTO], published_at: a.published_at ?? null,
      }
    })
    .sort((a, b) => String(b.published_at ?? '').localeCompare(String(a.published_at ?? '')))

  return {
    idiomas,
    tokens: completarTokens(filas.tokens ?? {}),
    ajustes: filas.ajustes ?? {},
    paginas,
    bloques,
    medios,
    legal,
    titulares: (filas.titulares ?? []).map((x) => ({ full_name: x.full_name, nif: x.nif, address: x.address })),
    cookies: (filas.cookies ?? []).map((c) => ({ name: c.name, provider: c.provider, party: c.party, category: c.category, purpose: c.purpose ?? {}, duration: c.duration ?? {} })),
    articulos,
  }
}

// ── Consultas ────────────────────────────────────────────────────────
/** Códigos de los idiomas encendidos, con el español siempre el primero. */
export function idiomasActivos(sitio) {
  const activos = (sitio?.idiomas ?? []).filter((i) => i.enabled).map((i) => i.code)
  return activos.includes(IDIOMA_POR_DEFECTO) ? activos : [IDIOMA_POR_DEFECTO, ...activos]
}

/** Datos de un idioma ({ code, html_lang, … }). */
export function datosIdioma(sitio, codigo) {
  return (sitio?.idiomas ?? []).find((i) => i.code === codigo) ?? { code: codigo, html_lang: codigo === 'es' ? 'es-ES' : codigo, enabled: codigo === 'es' }
}

/** Las madres de una página, de la más alta a la más cercana. */
export function madres(sitio, id) {
  const r = []
  const vistos = new Set([id])
  let p = sitio.paginas[id]
  while (p?.parent_id && !vistos.has(p.parent_id)) {
    vistos.add(p.parent_id)
    p = sitio.paginas[p.parent_id]
    if (p) r.unshift(p)
  }
  return r
}

/** ¿Saldrá en la web? Visible, y con todas sus madres visibles. */
export function publicada(sitio, id) {
  const p = sitio?.paginas?.[id]
  if (!p || !p.visible) return false
  return madres(sitio, id).every((m) => m.visible)
}

/** Subpáginas publicadas de una página, en orden. `soloListas`: sin las que no salen en listas. */
export function hijas(sitio, id, { soloListas = true } = {}) {
  return Object.values(sitio.paginas)
    .filter((p) => p.parent_id === id && publicada(sitio, p.id) && (!soloListas || p.show_in_lists))
    .sort(porOrden)
}

/** Páginas hermanas publicadas (misma madre), sin la propia página. */
export function hermanas(sitio, id, opciones) {
  const p = sitio.paginas[id]
  if (!p?.parent_id) return []
  return hijas(sitio, p.parent_id, opciones).filter((h) => h.id !== id)
}

/** La página con una marca del sistema (inicio, trabajos, blog, contacto). */
export function paginaDeSistema(sitio, clave) {
  return Object.values(sitio?.paginas ?? {}).find((p) => p.system_key === clave) ?? null
}

/** La página de inicio. */
export function paginaInicio(sitio) {
  return Object.values(sitio?.paginas ?? {}).find((p) => p.kind === 'inicio') ?? null
}

/** Servicios publicados (para el selector del formulario), en orden. */
export function serviciosPublicados(sitio) {
  return Object.values(sitio.paginas).filter((p) => p.kind === 'servicio' && publicada(sitio, p.id)).sort(porOrden)
}

/**
 * Trabajos del portafolio según el origen de la sección «Trabajos» (§5.3).
 * @param {{ origen?: string, servicio?: string, seleccion?: string[], maximo?: number, excluir?: string }} opciones
 */
export function trabajosDe(sitio, { origen = 'todos', servicio, seleccion = [], maximo = 0, excluir } = {}) {
  const todos = Object.values(sitio.paginas).filter((p) => p.kind === 'trabajo' && publicada(sitio, p.id) && p.id !== excluir)
  let lista
  if (origen === 'manual') {
    lista = (seleccion ?? []).map((id) => todos.find((p) => p.id === id)).filter(Boolean)
  } else {
    lista = todos.sort(porOrden)
    if (origen === 'destacados') lista = lista.filter((p) => p.meta?.destacado)
    if (origen === 'servicio' && servicio) lista = lista.filter((p) => (p.meta?.servicios ?? []).includes(servicio))
  }
  return maximo > 0 ? lista.slice(0, maximo) : lista
}

/** Quita la barra final y las barras repetidas: '/stands/' → '/stands'; '' → '/'. */
export function normalizarRuta(ruta) {
  let r = `/${String(ruta ?? '').split(/[?#]/)[0]}`.replace(/\/{2,}/g, '/')
  if (r.length > 1) r = r.replace(/\/+$/, '')
  return r || '/'
}

/** Idioma de una dirección por su prefijo: '/en/stands' → 'en'; '/stands' → 'es'. */
export function idiomaDeRuta(ruta) {
  const r = normalizarRuta(ruta)
  for (const i of IDIOMAS) {
    if (i === IDIOMA_POR_DEFECTO) continue
    if (r === `/${i}` || r.startsWith(`/${i}/`)) return i
  }
  return IDIOMA_POR_DEFECTO
}

/**
 * Qué hay en una dirección.
 * @returns {{ idioma: string, ruta: string, tipo: 'pagina' | 'legal' | 'no_encontrada', pagina?: object, legal?: object }}
 */
export function resolverRuta(sitio, ruta) {
  const r = normalizarRuta(ruta)
  const idioma = idiomaDeRuta(r)
  for (const p of Object.values(sitio?.paginas ?? {})) {
    if (p.path?.[idioma] === r) return { idioma, ruta: r, tipo: 'pagina', pagina: p }
  }
  for (const l of Object.values(sitio?.legal ?? {})) {
    if (l.path?.[idioma] === r) return { idioma, ruta: r, tipo: 'legal', legal: l }
  }
  return { idioma, ruta: r, tipo: 'no_encontrada' }
}

/** Dirección de la misma página en otro idioma (para el selector, §9); si no hay, su inicio. */
export function rutaEnIdioma(sitio, destino, idioma) {
  if (destino?.tipo === 'pagina' && destino.pagina?.path?.[idioma]) return destino.pagina.path[idioma]
  if (destino?.tipo === 'legal' && destino.legal?.path?.[idioma]) return destino.legal.path[idioma]
  return prefijo(idioma) || '/'
}
