// Biblioteca de imágenes (especificación §3.10, §7.3 y §13.2). JavaScript puro:
// lo usan el panel (al preparar las imágenes en el navegador), la API (al
// validar la subida y al buscar dónde se usa cada imagen) y las pruebas.
import { ANCHOS } from './images.js'
import { IDIOMAS } from './paths.js'

/** Lo más que puede pesar CADA archivo que llega a la API (§13.2; decisión 17). */
export const MAX_BYTES_ARCHIVO = 4 * 1024 * 1024
/** Lo más que puede pesar la foto original que se arrastra al panel (decisión 17). */
export const MAX_BYTES_ORIGINAL = 40 * 1024 * 1024
/** Lo más grande que se acepta: 60 megapíxeles (una foto de cámara buena tiene 24–45). */
export const MAX_PIXELES = 60_000_000
/** El lado más largo que se acepta, en píxeles. */
export const MAX_LADO = 16_000
/** Ancho más grande que se guarda (§3.10). */
export const ANCHO_MAXIMO = ANCHOS[ANCHOS.length - 1]

/** Texto alternativo: máximo y recomendación (lo que se lee cómodo en voz alta). */
export const MAX_ALT = 300
export const ALT_RECOMENDADO = 150
/** Nombre de la imagen en el panel (media.title). */
export const MAX_TITULO = 160

/** Tipos que se aceptan al arrastrar (por su firma, no por el nombre del archivo). */
export const TIPOS_ACEPTADOS = 'image/jpeg,image/png,image/webp,image/svg+xml'

/**
 * Anchos que se generan para una imagen de `ancho` px: los de la lista
 * (480, 960, 1440, 2048) que sean MENORES que el original, más el propio
 * original (hasta 2048). Nunca se agranda una foto.
 *   3000 → [480, 960, 1440, 2048] · 1600 → [480, 960, 1440, 1600] · 300 → [300]
 */
export function anchosPara(ancho) {
  const w = Math.floor(Number(ancho))
  if (!Number.isFinite(w) || w < 1) return []
  const tope = Math.min(w, ANCHO_MAXIMO)
  return [...ANCHOS.filter((a) => a < tope), tope]
}

/** Alto de una variante, con la misma proporción que el original. */
export function altoPara(anchoVariante, ancho, alto) {
  return Math.max(1, Math.round((alto * anchoVariante) / ancho))
}

/** Nombre del campo del formulario de subida para cada ancho: 480 → «w480». */
export const campoDeAncho = (ancho) => `w${ancho}`
export const RE_CAMPO_ANCHO = /^w([1-9][0-9]{0,4})$/

/** «Stand Natura-sens_final.JPG» → «Stand Natura-sens_final» (para el nombre en el panel). */
export function nombreDesdeArchivo(nombre) {
  const base = String(nombre ?? '').replace(/\\/g, '/').split('/').pop() ?? ''
  const sinExtension = base.replace(/\.[A-Za-z0-9]{1,5}$/, '')
  // Sin caracteres de control y con los espacios juntos.
  const limpio = [...sinExtension].filter((c) => c >= ' ' && c !== '\u007f').join('').replace(/\s+/g, ' ').trim()
  return limpio.slice(0, MAX_TITULO) || 'Imagen'
}

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0')

/**
 * Color dominante de una imagen a partir de sus píxeles (RGBA, como los de
 * getImageData). Agrupa los colores parecidos (4 bits por canal), elige el
 * grupo con más píxeles y devuelve su media en «#rrggbb». Ignora los píxeles
 * casi transparentes (logos). Sin píxeles válidos: null.
 * @param {Uint8ClampedArray|Uint8Array|number[]} rgba
 */
export function colorDominante(rgba) {
  const grupos = new Map()
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]
    const clave = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const x = grupos.get(clave)
    if (x) { x.n++; x.r += r; x.g += g; x.b += b } else grupos.set(clave, { n: 1, r, g, b })
  }
  let mejor = null
  for (const x of grupos.values()) if (!mejor || x.n > mejor.n) mejor = x
  if (!mejor) return null
  return `#${hex2(mejor.r / mejor.n)}${hex2(mejor.g / mejor.n)}${hex2(mejor.b / mejor.n)}`
}

export const RE_COLOR = /^#[0-9a-f]{6}$/

// ── Validación de los datos que acompañan a la subida y de los cambios ──
const CLAVES_SUBIDA = ['title', 'alt', 'width', 'height', 'dominant_color']
const CLAVES_CAMBIO = ['title', 'alt', 'updated_at']

function validarAlt(alt, errores) {
  if (alt === undefined) return undefined
  if (alt === null || typeof alt !== 'object' || Array.isArray(alt)) {
    errores.push({ campo: 'alt', mensaje: 'Debe ser un texto por idioma ({ es, en, ca }).' })
    return undefined
  }
  const r = {}
  for (const [idioma, texto] of Object.entries(alt)) {
    const campo = `alt.${idioma}`
    if (!IDIOMAS.includes(idioma)) { errores.push({ campo, mensaje: 'Idioma desconocido.' }); continue }
    if (texto === null || texto === undefined) continue
    if (typeof texto !== 'string') { errores.push({ campo, mensaje: 'Debe ser un texto.' }); continue }
    const v = texto.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
    if (v.length > MAX_ALT) { errores.push({ campo, mensaje: `Es demasiado largo (máximo ${MAX_ALT} caracteres).` }); continue }
    if (v) r[idioma] = v
  }
  return r
}

function validarTitulo(title, errores) {
  if (title === undefined) return undefined
  if (typeof title !== 'string') { errores.push({ campo: 'title', mensaje: 'Debe ser un texto.' }); return undefined }
  const v = title.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!v) { errores.push({ campo: 'title', mensaje: 'Ponle un nombre.' }); return undefined }
  if (v.length > MAX_TITULO) { errores.push({ campo: 'title', mensaje: `Es demasiado largo (máximo ${MAX_TITULO} caracteres).` }); return undefined }
  return v
}

const desconocidas = (objeto, permitidas, errores) => {
  for (const k of Object.keys(objeto)) if (!permitidas.includes(k)) errores.push({ campo: k, mensaje: 'Campo desconocido.' })
}

/**
 * Datos de una subida («datos» del formulario). Para un SVG no hacen falta
 * width, height ni dominant_color: la API los saca del propio archivo.
 * @returns {{ ok: boolean, errores: {campo,mensaje}[], valor: object }}
 */
export function validarDatosSubida(datos, { svg = false } = {}) {
  const errores = []
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) {
    return { ok: false, errores: [{ campo: 'datos', mensaje: 'Faltan los datos de la imagen.' }], valor: {} }
  }
  desconocidas(datos, CLAVES_SUBIDA, errores)
  const valor = { title: validarTitulo(datos.title ?? 'Imagen', errores), alt: validarAlt(datos.alt, errores) ?? {} }
  if (!svg) {
    for (const k of ['width', 'height']) {
      const n = datos[k]
      if (!Number.isInteger(n) || n < 1 || n > MAX_LADO) errores.push({ campo: k, mensaje: `Debe ser un número entero entre 1 y ${MAX_LADO}.` })
      else valor[k] = n
    }
    if (valor.width && valor.height && valor.width * valor.height > MAX_PIXELES) {
      errores.push({ campo: 'width', mensaje: 'La imagen es demasiado grande (más de 60 megapíxeles).' })
    }
  }
  // En un SVG las medidas salen del propio archivo (se ignoran las que lleguen).
  const c = datos.dominant_color
  if (c !== undefined && c !== null && (typeof c !== 'string' || !RE_COLOR.test(c))) {
    errores.push({ campo: 'dominant_color', mensaje: 'Color no válido (#rrggbb en minúsculas).' })
  } else valor.dominant_color = c ?? null
  return { ok: errores.length === 0, errores, valor }
}

/** Cambios de la ficha de una imagen (PUT): nombre y texto alternativo. */
export function validarCambiosMedio(cuerpo) {
  const errores = []
  desconocidas(cuerpo, CLAVES_CAMBIO, errores)
  const valor = {}
  const title = validarTitulo(cuerpo.title, errores)
  if (title !== undefined) valor.title = title
  const alt = validarAlt(cuerpo.alt, errores)
  if (alt !== undefined) valor.alt = alt
  return { ok: errores.length === 0, errores, valor }
}

// ── Dónde se usa una imagen (§7.3) ──────────────────────────────────
/**
 * Ids de imágenes de `ids` que aparecen en un valor (JSON ya leído, a
 * cualquier profundidad): un texto IGUAL al id (campos de imagen y logos) o
 * que contiene «media/<id>/» (imágenes dentro de un texto largo o en la
 * instantánea publicada).
 * @param {unknown} valor
 * @param {Set<string>} ids
 * @returns {Set<string>}
 */
export function idsEnValor(valor, ids) {
  const encontrados = new Set()
  if (!ids || ids.size === 0) return encontrados
  const pila = [valor]
  let pasos = 0
  while (pila.length && pasos++ < 200_000) {
    const v = pila.pop()
    if (typeof v === 'string') {
      if (ids.has(v)) encontrados.add(v)
      else if (v.includes('media/')) {
        for (const m of v.matchAll(/media\/([a-z0-9]{1,64})\//g)) if (ids.has(m[1])) encontrados.add(m[1])
      }
    } else if (Array.isArray(v)) {
      for (const x of v) pila.push(x)
    } else if (v && typeof v === 'object') {
      for (const x of Object.values(v)) pila.push(x)
    }
  }
  return encontrados
}
