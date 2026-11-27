// Cálculo de las direcciones (URL) de la web por idioma (especificación §7.2, §7.3 y §9).
// JavaScript puro, sin dependencias: lo usan los datos iniciales, la API, el panel y el build.
//
// Reglas:
// - Español en la raíz (/stands), inglés en /en/… y catalán en /ca/….
// - Inicio: «/», «/en» y «/ca».
// - Las hijas cuelgan de la dirección de su madre: /stands/stands-para-ferias.
// - Si falta la dirección (slug) en inglés o catalán, se usa la española.
// - URL sin barra final.

export const IDIOMAS = ['es', 'en', 'ca']
export const IDIOMA_POR_DEFECTO = 'es'

/** Direcciones de primer nivel que no puede usar una página (igual que en la base de datos). */
export const RESERVADAS = [
  'admin', 'api', 'assets', 'data', 'media', 'legal', 'newsletter',
  'es', 'en', 'ca', '404', 'sitemap', 'robots', 'version',
]

const FORMATO_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** ¿Es una dirección válida? Minúsculas, números y guiones simples; hasta 80 caracteres. */
export function slugValido(slug) {
  return typeof slug === 'string' && slug.length <= 80 && FORMATO_SLUG.test(slug)
}

/** Propone una dirección a partir de un título: «Diseño de stands» → «diseno-de-stands». */
export function crearSlug(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita tildes
    .toLowerCase()
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
}

/** Prefijo de un idioma: '' para español, '/en' para inglés, '/ca' para catalán. */
export function prefijo(idioma) {
  if (!IDIOMAS.includes(idioma)) throw new Error(`Idioma desconocido: ${idioma}`)
  return idioma === IDIOMA_POR_DEFECTO ? '' : `/${idioma}`
}

/** Dirección de una página en un idioma (con el español como respaldo). */
function slugEn(pagina, idioma) {
  const s = pagina.slug ?? {}
  return s[idioma] || s[IDIOMA_POR_DEFECTO]
}

/**
 * Calcula `path` en los tres idiomas para una página, dada la cadena de sus
 * madres (de la más alta a la más cercana).
 * @param {{kind: string, slug: object}} pagina
 * @param {Array<{slug: object}>} madres
 * @returns {{es: string, en: string, ca: string}}
 */
export function calcularRuta(pagina, madres = []) {
  const ruta = {}
  for (const idioma of IDIOMAS) {
    if (pagina.kind === 'inicio') {
      ruta[idioma] = prefijo(idioma) || '/'
      continue
    }
    const partes = [...madres, pagina].map((p) => slugEn(p, idioma))
    if (partes.some((p) => !p)) throw new Error(`La página «${pagina.internal_name ?? pagina.id}» no tiene dirección en español.`)
    ruta[idioma] = `${prefijo(idioma)}/${partes.join('/')}`
  }
  return ruta
}

/**
 * Calcula las direcciones de un conjunto de páginas (todas las de la web o un
 * grupo que incluya a sus madres). Devuelve un Map id → path.
 * Detecta ciclos y madres que no están en el conjunto.
 */
export function calcularRutas(paginas) {
  const porId = new Map(paginas.map((p) => [p.id, p]))
  const resultado = new Map()
  for (const pagina of paginas) {
    const madres = []
    const vistas = new Set([pagina.id])
    let actual = pagina
    while (actual.parent_id) {
      const madre = porId.get(actual.parent_id)
      if (!madre) throw new Error(`Falta la página madre ${actual.parent_id}.`)
      if (vistas.has(madre.id)) throw new Error('Las páginas forman un ciclo.')
      vistas.add(madre.id)
      madres.unshift(madre)
      actual = madre
    }
    resultado.set(pagina.id, calcularRuta(pagina, madres))
  }
  return resultado
}

/** Dirección de una página legal: /legal/privacidad, /en/legal/privacy… */
export function rutaLegal(slug, idioma) {
  return `${prefijo(idioma)}/legal/${slug[idioma] || slug[IDIOMA_POR_DEFECTO]}`
}

/** Dirección de un artículo, colgando de la ruta del índice del blog en ese idioma. */
export function rutaArticulo(rutaBlog, slug, idioma) {
  return `${rutaBlog[idioma]}/${slug[idioma] || slug[IDIOMA_POR_DEFECTO]}`
}
