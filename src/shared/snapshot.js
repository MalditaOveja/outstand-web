// La instantánea publicada (especificación §7.2, §7.3 y §8.3). JavaScript
// puro: lo usan la API (al publicar) y el build (al generar la web).
//
// Del borrador («el sitio» de shared/sitio.js) a lo que sale en la web:
//  - solo las páginas publicadas (visibles y con todas sus madres visibles);
//  - sin secciones ocultas, sin artículos sin publicar;
//  - solo los servicios externos activos y las imágenes que se usan;
//  - sin los textos de los idiomas apagados (ni sus direcciones);
//  - nada privado: el borrador nunca trae mensajes, suscriptores,
//    administradoras ni registros (no se leen), y aquí se quitan los nombres
//    internos y quién cambió qué.
//
// Se guarda por partes (cada fila de D1 admite como máximo 2 MB):
//   settings · tokens · locales · globals · legal · cookies · scripts · media
//   · redirects · page:<id> (una por página, con sus secciones) · post:<id>
import { IDIOMAS, IDIOMA_POR_DEFECTO } from './i18n.js'
import { publicada, idiomasActivos } from './sitio.js'
import { idsEnValor } from './medios.js'

/** Tamaño máximo de cada parte (§7.3, paso 5). */
export const MAX_BYTES_PARTE = 1_900_000
/** Instantáneas que se conservan (§1, D1). */
export const MAX_INSTANTANEAS = 30
/** Partes fijas, además de page:<id> y post:<id>. */
export const PARTES_FIJAS = ['settings', 'tokens', 'locales', 'globals', 'legal', 'cookies', 'scripts', 'media', 'redirects']

/**
 * Quita de cualquier objeto las claves de los idiomas apagados: los textos
 * ({ es, en, ca }), las direcciones (path, slug) y el SEO por idioma
 * ({ es: {…}, en: {…}, imagen, noindex }). Ningún campo del catálogo se llama
 * «es», «en» o «ca», así que no se pierde nada más. Devuelve una copia.
 */
export function quitarIdiomas(valor, activos) {
  const apagados = new Set(IDIOMAS.filter((i) => !activos.includes(i)))
  const copiar = (v) => {
    if (Array.isArray(v)) return v.map(copiar)
    if (v && typeof v === 'object') {
      const r = {}
      for (const [k, x] of Object.entries(v)) if (!apagados.has(k)) r[k] = copiar(x)
      return r
    }
    return v
  }
  return copiar(valor)
}

/**
 * El sitio tal como se publica (sin nada de lo que no sale en la web).
 * @param {object} sitio  construirSitio(filas del borrador)
 * @param {{ servicios?: Array<{ provider, category, config, enabled }> }} [extra]
 */
export function sitioPublicable(sitio, { servicios = [] } = {}) {
  const activos = idiomasActivos(sitio)
  const paginas = {}
  for (const p of Object.values(sitio.paginas ?? {})) {
    if (!publicada(sitio, p.id)) continue
    // Sin el nombre interno: es del panel, no de la web.
    const { internal_name: _interno, ...resto } = p
    paginas[p.id] = { ...resto, secciones: (p.secciones ?? []).filter((s) => !s.hidden) }
  }
  const articulos = (sitio.articulos ?? [])
    .map((a) => ({ ...a, locales: (a.locales ?? [IDIOMA_POR_DEFECTO]).filter((l) => activos.includes(l)) }))
    .filter((a) => a.locales.length)

  const sinMedios = {
    idiomas: (sitio.idiomas ?? []).filter((i) => activos.includes(i.code)),
    tokens: sitio.tokens ?? {},
    ajustes: sitio.ajustes ?? {},
    paginas,
    bloques: sitio.bloques ?? {},
    legal: sitio.legal ?? {},
    titulares: sitio.titulares ?? [],
    cookies: sitio.cookies ?? [],
    articulos,
    servicios: servicios.filter((s) => s.enabled === true || s.enabled === 1)
      .map((s) => ({ provider: s.provider, category: s.category, config: s.config ?? {} })),
  }
  // Solo las imágenes que se usan en lo que se publica.
  const ids = new Set(Object.keys(sitio.medios ?? {}))
  const usados = idsEnValor(sinMedios, ids)
  const medios = {}
  for (const id of [...usados].sort()) medios[id] = sitio.medios[id]
  return quitarIdiomas({ ...sinMedios, medios }, activos)
}

/**
 * Las partes de la instantánea: { clave: objeto }.
 * @param {object} publicado  sitioPublicable(…)
 * @param {Array<{ from_path, to_path, status? }>} redirecciones
 */
export function partesInstantanea(publicado, redirecciones = []) {
  const partes = {
    settings: publicado.ajustes,
    tokens: publicado.tokens,
    locales: publicado.idiomas,
    globals: publicado.bloques,
    legal: { paginas: publicado.legal, titulares: publicado.titulares },
    cookies: publicado.cookies,
    scripts: publicado.servicios ?? [],
    media: publicado.medios,
    redirects: redirecciones.map((r) => ({ from: r.from_path, to: r.to_path, status: r.status ?? 301 })),
  }
  for (const p of Object.values(publicado.paginas)) partes[`page:${p.id}`] = p
  for (const a of publicado.articulos) partes[`post:${a.id}`] = a
  return partes
}

/**
 * Las partes como texto, comprobando el tamaño de cada una.
 * @returns {Array<[string, string]>}
 */
export function serializarPartes(partes) {
  const r = []
  for (const [clave, valor] of Object.entries(partes)) {
    const texto = JSON.stringify(valor ?? null)
    if (new TextEncoder().encode(texto).length > MAX_BYTES_PARTE) {
      throw new Error(`La parte «${clave}» de la instantánea pasa de 1,9 MB.`)
    }
    r.push([clave, texto])
  }
  return r
}

/**
 * De las partes (lo que devuelve /api/public/snapshot) al sitio que dibujan
 * los componentes. Es la inversa de partesInstantanea.
 */
export function sitioDeInstantanea(partes = {}) {
  const paginas = {}
  const articulos = []
  for (const [clave, valor] of Object.entries(partes)) {
    if (clave.startsWith('page:')) paginas[valor.id] = { internal_name: '', ...valor }
    else if (clave.startsWith('post:')) articulos.push(valor)
  }
  articulos.sort((a, b) => String(b.published_at ?? '').localeCompare(String(a.published_at ?? '')))
  return {
    idiomas: partes.locales ?? [],
    tokens: partes.tokens ?? {},
    ajustes: partes.settings ?? {},
    paginas,
    bloques: partes.globals ?? {},
    medios: partes.media ?? {},
    legal: partes.legal?.paginas ?? {},
    titulares: partes.legal?.titulares ?? [],
    cookies: partes.cookies ?? [],
    articulos,
    servicios: partes.scripts ?? [],
    redirecciones: partes.redirects ?? [],
  }
}

/**
 * Direcciones de cada elemento publicado, para calcular las redirecciones
 * (shared/redirecciones.js): { clave: { path, madre } }.
 * Páginas por su id, artículos («post:<id>», su madre es el blog) y legales («legal:<clave>»).
 */
export function direcciones(sitio) {
  const r = {}
  for (const p of Object.values(sitio.paginas ?? {})) r[p.id] = { path: p.path ?? {}, madre: p.parent_id ?? null }
  const blog = Object.values(sitio.paginas ?? {}).find((p) => p.system_key === 'blog')
  for (const a of sitio.articulos ?? []) {
    const path = {}
    for (const l of a.locales ?? [IDIOMA_POR_DEFECTO]) if (a.path?.[l]) path[l] = a.path[l]
    r[`post:${a.id}`] = { path, madre: blog?.id ?? null }
  }
  for (const l of Object.values(sitio.legal ?? {})) r[`legal:${l.key}`] = { path: l.path ?? {}, madre: null }
  return r
}
