// Imágenes responsive y encuadre (especificación §3.10, §5.1 y §8.5).
// JavaScript puro: lo usan la web, la vista previa y el build.
//
// Un campo de imagen guarda { media, x, y, zoom, decorativa }:
//  - media: id de la imagen de la biblioteca (tabla media);
//  - x, y: punto focal en % (0–100), que se conserva al recortar;
//  - zoom: de 1 a 2 (100–200 %);
//  - decorativa: sin texto alternativo.
// La biblioteca guarda los anchos disponibles (media.variants) en R2. En local
// y en pruebas se sirven en /media/…; en producción, desde media.outstandesign.com.
import { t } from './i18n.js'
import { idImagenDe } from './sanitize.js'

/** Anchos que genera el panel al subir una imagen (§3.10). */
export const ANCHOS = [480, 960, 1440, 2048]

/** Dirección de los archivos de R2: '' = la propia web (/media/…). */
export const BASE_LOCAL = ''
export const BASE_PRODUCCION = 'https://media.outstandesign.com'

const RE_CLAVE = /^media\/[a-z0-9]{1,64}\/[a-z0-9-]{1,40}\.(webp|jpg|jpeg|png|svg)$/

/** URL de un archivo de R2 a partir de su clave (media/<id>/<ancho>.webp). Claves raras → null. */
export function urlArchivo(clave, base = BASE_LOCAL) {
  if (typeof clave !== 'string' || !RE_CLAVE.test(clave)) return null
  return `${String(base ?? '').replace(/\/+$/, '')}/${clave}`
}

const limitar = (v, min, max, defecto) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defecto
}

/** Encuadre limpio: x e y entre 0 y 100, zoom entre 1 y 2. */
export function encuadre(campo = {}) {
  return {
    x: limitar(campo?.x, 0, 100, 50),
    y: limitar(campo?.y, 0, 100, 50),
    zoom: limitar(campo?.zoom, 1, 2, 1),
  }
}

/** Variantes ordenadas de menor a mayor, solo las válidas. */
export function variantes(medio) {
  return (Array.isArray(medio?.variants) ? medio.variants : [])
    .filter((v) => Number.isInteger(v?.w) && v.w > 0 && RE_CLAVE.test(v?.key ?? ''))
    .sort((a, b) => a.w - b.w)
}

/** Valor de srcset: «/media/…/480.webp 480w, /media/…/960.webp 960w, …». */
export function srcset(medio, base = BASE_LOCAL) {
  return variantes(medio).map((v) => `${urlArchivo(v.key, base)} ${v.w}w`).join(', ')
}

/** La variante para el atributo src (navegadores sin srcset): la primera ≥ 960 px, o la mayor. */
export function varianteSrc(medio, ancho = 960) {
  const vs = variantes(medio)
  return vs.find((v) => v.w >= ancho) ?? vs[vs.length - 1] ?? null
}

/** Atributo sizes a partir de lo que ocupa la imagen en móvil y en escritorio. */
export function tamanos({ movil = '100vw', tableta, escritorio = '100vw', maximo } = {}) {
  const partes = [`(max-width: 640px) ${movil}`]
  if (tableta) partes.push(`(max-width: 1024px) ${tableta}`)
  partes.push(maximo ? `min(${escritorio}, ${maximo})` : escritorio)
  return partes.join(', ')
}

/**
 * sizes con el zoom: una foto al 150 % se dibuja 1,5 veces más ancha, así que
 * el navegador tiene que elegir un archivo 1,5 veces mayor. Solo se escalan los
 * tamaños (vw y px), nunca las condiciones «(max-width: 640px)».
 */
export function sizesConZoom(sizes, zoom = 1) {
  const z = Number(zoom)
  if (!(z > 1) || typeof sizes !== 'string') return sizes
  const escalar = (tamano) => tamano.replace(/(\d+(?:\.\d+)?)(vw|px)/g, (_, n, u) => `${Math.round(Number(n) * z * 100) / 100}${u}`)
  // Se separa por comas de primer nivel (min(…, …) lleva comas dentro).
  const partes = []
  let nivel = 0
  let actual = ''
  for (const c of sizes) {
    if (c === '(') nivel++
    if (c === ')') nivel--
    if (c === ',' && nivel === 0) { partes.push(actual); actual = '' } else actual += c
  }
  partes.push(actual)
  return partes.map((p) => {
    const m = /^(\s*\([^()]*\)\s*)(.*)$/s.exec(p)
    return m ? `${m[1]}${escalar(m[2])}` : escalar(p)
  }).join(',')
}

/** Estilo del encuadre para object-fit: cover (punto focal y zoom). */
export function estiloEncuadre(campo) {
  const { x, y, zoom } = encuadre(campo)
  const estilo = { objectPosition: `${x}% ${y}%` }
  if (zoom > 1) {
    estilo.transform = `scale(${zoom})`
    estilo.transformOrigin = `${x}% ${y}%`
  }
  return estilo
}

/**
 * Todos los atributos de una <img> para un campo de imagen.
 * @param {object} campo   { media, x, y, zoom, decorativa }
 * @param {object} medio   fila de la biblioteca: { id, width, height, variants, alt, dominant_color }
 * @param {{ idioma?: string, base?: string, sizes?: string, prioridad?: boolean, decorativa?: boolean, encuadre?: boolean }} [opciones]
 *   encuadre: false en las imágenes que se ven enteras (logos): sin punto focal ni zoom.
 * @returns {null | { src, srcSet, sizes, width, height, alt, loading, decoding, fetchPriority?, style }}
 */
export function atributosImagen(campo, medio, opciones = {}) {
  if (!campo || !medio) return null
  const v = varianteSrc(medio)
  if (!v) return null
  const { idioma = 'es', base = BASE_LOCAL, sizes = '100vw', prioridad = false } = opciones
  const conEncuadre = opciones.encuadre !== false
  const decorativa = Boolean(opciones.decorativa || campo.decorativa === true)
  const attrs = {
    src: urlArchivo(v.key, base),
    srcSet: srcset(medio, base),
    sizes: conEncuadre ? sizesConZoom(sizes, encuadre(campo).zoom) : sizes,
    width: medio.width,
    height: medio.height,
    alt: decorativa ? '' : t(medio.alt, idioma),
    loading: prioridad ? 'eager' : 'lazy',
    decoding: prioridad ? 'sync' : 'async',
  }
  if (conEncuadre) attrs.style = estiloEncuadre(campo)
  if (prioridad) attrs.fetchPriority = 'high'
  return attrs
}

/** Imagen de un logo o favicon (campo «medio»: solo el id, sin encuadre). */
export function atributosMedio(idMedio, medio, opciones = {}) {
  if (!idMedio || !medio) return null
  return atributosImagen({ media: idMedio }, medio, { ...opciones, encuadre: false })
}

/** Proporción «17:10» → '17 / 10' para aspect-ratio (o undefined si es libre). */
export function proporcionCss(p) {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(String(p ?? ''))
  return m ? `${m[1]} / ${m[2]}` : undefined
}

/** Lo que ocupa una imagen dentro de un texto largo (columna de lectura de 720 px como máximo, site.css). */
export const SIZES_TEXTO = '(max-width: 640px) 100vw, 720px'

/**
 * Atributos de una imagen DENTRO de un texto con formato (campo «rico_largo»).
 * El texto guarda <img src="/media/<id>/960.webp" alt="…">; al dibujar la web
 * se le ponen la dirección buena (local o media.outstandesign.com), srcset,
 * sizes, width y height a partir de la biblioteca. El texto alternativo es el
 * de la biblioteca en el idioma de la página (así, si se corrige en Medios, se
 * corrige también aquí); si la biblioteca no tiene, el que se guardó al
 * insertarla. Una imagen que no es de la biblioteca → null (se queda como está).
 */
export function atributosImagenTexto(src, alt, medios = {}, { idioma = 'es', base = BASE_LOCAL, sizes = SIZES_TEXTO } = {}) {
  const id = idImagenDe(src)
  const medio = id ? medios?.[id] : null
  if (!medio) return null
  const v = varianteSrc(medio)
  if (!v) return null
  return {
    src: urlArchivo(v.key, base),
    srcset: srcset(medio, base),
    sizes,
    width: medio.width,
    height: medio.height,
    alt: t(medio.alt, idioma) || String(alt ?? ''),
  }
}
