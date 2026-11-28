// Validación de cualquier escritura contra el catálogo (especificación §13.3,
// regla 5). JavaScript puro: la usan la API (antes de guardar), el panel (para
// avisar antes de enviar) y las pruebas.
//
// - Los campos desconocidos se rechazan.
// - Cada valor se comprueba según su tipo (§5.1): textos por idioma, longitudes,
//   listas cerradas, imágenes, enlaces, ids…
// - El HTML pasa por el saneador (shared/sanitize.js): lo peligroso se quita.
// - Devuelve el valor ya «limpio» (el que se guarda) y la lista de imágenes y
//   páginas a las que hace referencia, para que la API compruebe que existen.
//
// Lo que NO hace al guardar: exigir los campos obligatorios. El panel guarda
// solo mientras se escribe, así que un texto puede estar a medias; lo
// obligatorio lo revisa la publicación (§8.4).
import { sanearHtml, hrefSeguro, imagenesEnHtml } from './sanitize.js'
import { IDIOMAS, slugValido } from './paths.js'
import { esquemaDe } from './schemas/index.js'
import { validarFinos } from './finos.js'

/** Ids de páginas, bloques y secciones: minúsculas, números y «_». */
export const RE_ID = /^[a-z0-9_]{1,64}$/
/** Ids de imágenes de la biblioteca (32 caracteres hexadecimales en las nuevas). */
export const RE_ID_MEDIO = /^[a-z0-9]{1,64}$/
/** Ids de los elementos de una lista. */
export const RE_ID_ELEMENTO = /^[a-z0-9]{1,16}$/
/** Anclas (#ancla) y claves cortas. */
export const RE_ANCLA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const RE_CORREO = /^[^\s@<>"'(),;:\\[\]]+@[^\s@<>"'(),;:\\[\]]+\.[^\s@<>"'(),;:\\[\]]{2,}$/
const RE_TELEFONO = /^\+?[0-9 ().-]{6,30}$/

// Caracteres de control que nunca se guardan (se conservan el salto de línea y el tabulador).
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

export const TIPOS_ENLACE = ['pagina', 'url', 'correo', 'telefono', 'ancla']

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const limpiar = (s) => s.replace(/\r\n?/g, '\n').replace(CONTROL, '')

/** ¿Es un correo con formato básico? */
export const correoValido = (c) => typeof c === 'string' && c.length <= 180 && RE_CORREO.test(c)

/**
 * ¿Es un NIF (DNI) o NIE español con la letra correcta?
 * DNI: 8 cifras + letra. NIE: X, Y o Z + 7 cifras + letra.
 */
export function nifValido(nif) {
  if (typeof nif !== 'string') return false
  const m = /^([0-9XYZ])([0-9]{7})([A-Z])$/.exec(nif)
  if (!m) return false
  const numero = Number(`${'XYZ'.includes(m[1]) ? 'XYZ'.indexOf(m[1]) : m[1]}${m[2]}`)
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[numero % 23] === m[3]
}

/** Quita espacios, puntos y guiones y pasa a mayúsculas: « 12.345.678-z » → «12345678Z». */
export const normalizarNif = (nif) => String(nif ?? '').replace(/[\s.-]/g, '').toUpperCase()

class Contexto {
  constructor() {
    this.errores = []
    this.medios = new Set()
    this.paginas = new Set()
    /** Dónde está cada imagen (para dar el error junto a su campo si no existe). */
    this.rutasMedios = []
  }
  medio(id, ruta) {
    this.medios.add(id)
    if (this.rutasMedios.length < 200) this.rutasMedios.push({ id, ruta })
  }
  error(ruta, mensaje) {
    if (this.errores.length < 50) this.errores.push({ campo: ruta || '(raíz)', mensaje })
  }
}

const unir = (ruta, clave) => (ruta ? `${ruta}.${clave}` : clave)

// ── Validación por tipo de campo ────────────────────────────────────
function validarTraducible(campo, valor, ruta, ctx) {
  if (!esObjeto(valor)) return ctx.error(ruta, 'Debe ser un texto por idioma ({ es, en, ca }).')
  const r = {}
  for (const [idioma, t] of Object.entries(valor)) {
    const rutaIdioma = unir(ruta, idioma)
    if (!IDIOMAS.includes(idioma)) { ctx.error(rutaIdioma, 'Idioma desconocido.'); continue }
    if (t === null || t === undefined) continue
    if (typeof t !== 'string') { ctx.error(rutaIdioma, 'Debe ser un texto.'); continue }
    let v = limpiar(t)
    if (campo.tipo === 'texto' && v.includes('\n')) { ctx.error(rutaIdioma, 'Debe ser una sola línea.'); continue }
    if (campo.tipo === 'rico' || campo.tipo === 'rico_largo') {
      if (v.length > campo.max * 4) { ctx.error(rutaIdioma, `Es demasiado largo (máximo ${campo.max} caracteres).`); continue }
      v = sanearHtml(v, { perfil: campo.tipo })
      // Las imágenes de la biblioteca dentro del texto tienen que existir (400 junto al campo).
      for (const id of imagenesEnHtml(v)) ctx.medio(id, rutaIdioma)
    }
    if (!v.trim()) continue // vacío = pendiente de traducir
    if (v.length > campo.max) { ctx.error(rutaIdioma, `Es demasiado largo (máximo ${campo.max} caracteres).`); continue }
    r[idioma] = v
  }
  return r
}

function validarImagen(valor, ruta, ctx) {
  if (!esObjeto(valor)) return ctx.error(ruta, 'Debe ser una imagen.')
  const r = {}
  for (const [k, v] of Object.entries(valor)) {
    const rk = unir(ruta, k)
    if (k === 'media') {
      if (typeof v !== 'string' || !RE_ID_MEDIO.test(v)) ctx.error(rk, 'Imagen no válida.')
      else { r.media = v; ctx.medio(v, rk) }
    } else if (k === 'x' || k === 'y') {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) ctx.error(rk, 'Debe ser un número entre 0 y 100.')
      else r[k] = v
    } else if (k === 'zoom') {
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 1 || v > 2) ctx.error(rk, 'Debe ser un número entre 1 y 2.')
      else r.zoom = v
    } else if (k === 'decorativa') {
      if (typeof v !== 'boolean') ctx.error(rk, 'Debe ser sí o no.')
      else r.decorativa = v
    } else ctx.error(rk, 'Campo desconocido.')
  }
  if (!('media' in valor)) ctx.error(unir(ruta, 'media'), 'Falta la imagen.')
  return r
}

const CAMPOS_ENLACE = { pagina: ['page_id', 'ancla'], url: ['url'], correo: ['url'], telefono: ['url'], ancla: ['ancla'] }

function validarEnlace(valor, ruta, ctx) {
  if (!esObjeto(valor)) return ctx.error(ruta, 'Debe ser un enlace.')
  const tipo = valor.tipo
  if (!TIPOS_ENLACE.includes(tipo)) return ctx.error(unir(ruta, 'tipo'), `Tipo de enlace no válido (${TIPOS_ENLACE.join(', ')}).`)
  const r = { tipo }
  for (const [k, v] of Object.entries(valor)) {
    const rk = unir(ruta, k)
    if (k === 'tipo') continue
    if (k === 'etiqueta') {
      if (v === null) { r.etiqueta = null; continue }
      const e = validarTraducible({ tipo: 'texto', max: 80 }, v, rk, ctx)
      if (e) r.etiqueta = e
      continue
    }
    if (!['page_id', 'url', 'ancla'].includes(k)) { ctx.error(rk, 'Campo desconocido.'); continue }
    if (!CAMPOS_ENLACE[tipo].includes(k)) { ctx.error(rk, `No se usa con un enlace de tipo «${tipo}».`); continue }
    if (v === null || v === '') continue // a medias: lo avisa la revisión
    if (typeof v !== 'string') { ctx.error(rk, 'Debe ser un texto.'); continue }
    if (k === 'page_id') {
      if (!RE_ID.test(v)) ctx.error(rk, 'Página no válida.')
      else { r.page_id = v; ctx.paginas.add(v) }
    } else if (k === 'ancla') {
      if (v.length > 40 || !RE_ANCLA.test(v)) ctx.error(rk, 'El ancla solo admite minúsculas, números y guiones.')
      else r.ancla = v
    } else if (tipo === 'url') {
      const h = hrefSeguro(v)
      if (!h || !(h.toLowerCase().startsWith('https://') || h.startsWith('/'))) ctx.error(rk, 'La dirección debe empezar por https:// o por una sola «/».')
      else r.url = h
    } else if (tipo === 'correo') {
      if (!correoValido(v)) ctx.error(rk, 'El correo no es válido.')
      else r.url = v
    } else if (tipo === 'telefono') {
      if (!RE_TELEFONO.test(v)) ctx.error(rk, 'El teléfono no es válido.')
      else r.url = v
    }
  }
  return r
}

function validarLista(campo, valor, ruta, ctx) {
  if (!Array.isArray(valor)) return ctx.error(ruta, 'Debe ser una lista.')
  if (valor.length < campo.min) ctx.error(ruta, `Debe tener al menos ${campo.min} elementos.`)
  if (valor.length > campo.max) return ctx.error(ruta, `Puede tener como máximo ${campo.max} elementos.`)
  const ids = new Set()
  return valor.map((elemento, i) => {
    const re = `${ruta}[${i}]`
    if (!esObjeto(elemento)) { ctx.error(re, 'Debe ser un elemento.'); return null }
    const { id, ...resto } = elemento
    if (typeof id !== 'string' || !RE_ID_ELEMENTO.test(id)) ctx.error(unir(re, 'id'), 'Falta el id del elemento (minúsculas y números).')
    else if (ids.has(id)) ctx.error(unir(re, 'id'), 'Id repetido en la lista.')
    ids.add(id)
    return { id, ...validarObjeto(campo.campos, resto, re, ctx) }
  })
}

function validarCampo(campo, valor, ruta, ctx) {
  if (valor === null) return null // vacío
  switch (campo.tipo) {
    case 'texto':
    case 'parrafo':
    case 'rico':
    case 'rico_largo':
      return validarTraducible(campo, valor, ruta, ctx)
    case 'imagen':
      return validarImagen(valor, ruta, ctx)
    case 'enlace':
      return validarEnlace(valor, ruta, ctx)
    case 'lista':
      return validarLista(campo, valor, ruta, ctx)
    case 'grupo':
      if (!esObjeto(valor)) return ctx.error(ruta, 'Debe ser un grupo de campos.')
      return validarObjeto(campo.campos, valor, ruta, ctx)
    case 'seleccion':
      if (!campo.opciones.some(([v]) => v === valor)) return ctx.error(ruta, `Opción no válida (${campo.opciones.map(([v]) => v).join(', ')}).`)
      return valor
    case 'interruptor':
      if (typeof valor !== 'boolean') return ctx.error(ruta, 'Debe ser sí o no.')
      return valor
    case 'numero':
      if (!Number.isInteger(valor) || valor < campo.min || valor > campo.max) return ctx.error(ruta, `Debe ser un número entero entre ${campo.min} y ${campo.max}.`)
      return valor
    case 'pagina':
      if (typeof valor !== 'string' || !RE_ID.test(valor)) return ctx.error(ruta, 'Página no válida.')
      ctx.paginas.add(valor)
      return valor
    case 'paginas': {
      if (!Array.isArray(valor)) return ctx.error(ruta, 'Debe ser una lista de páginas.')
      if (valor.length > campo.max) return ctx.error(ruta, `Puede tener como máximo ${campo.max} páginas.`)
      if (valor.some((v) => typeof v !== 'string' || !RE_ID.test(v))) return ctx.error(ruta, 'Página no válida.')
      if (new Set(valor).size !== valor.length) return ctx.error(ruta, 'Hay páginas repetidas.')
      valor.forEach((v) => ctx.paginas.add(v))
      return [...valor]
    }
    case 'medio':
      if (typeof valor !== 'string' || !RE_ID_MEDIO.test(valor)) return ctx.error(ruta, 'Imagen no válida.')
      ctx.medio(valor, ruta)
      return valor
    case 'cadena': {
      if (typeof valor !== 'string') return ctx.error(ruta, 'Debe ser un texto.')
      const v = limpiar(valor)
      if (!campo.multilinea && v.includes('\n')) return ctx.error(ruta, 'Debe ser una sola línea.')
      if (v.length > campo.max) return ctx.error(ruta, `Es demasiado largo (máximo ${campo.max} caracteres).`)
      if (campo.min && v.trim().length < campo.min) return ctx.error(ruta, 'No puede estar vacío.')
      if (campo.patron && v !== '' && !campo.patron.test(v)) return ctx.error(ruta, campo.mensaje ?? 'Formato no válido.')
      return v
    }
    case 'correo':
      if (valor === '') return ''
      if (!correoValido(valor)) return ctx.error(ruta, 'El correo no es válido.')
      return valor
    case 'url': {
      const h = typeof valor === 'string' ? hrefSeguro(valor) : null
      if (!h || !h.toLowerCase().startsWith('https://')) return ctx.error(ruta, 'La dirección debe empezar por https://.')
      return h
    }
    case 'ancla':
      if (valor === '') return ''
      if (typeof valor !== 'string' || valor.length > 40 || !RE_ANCLA.test(valor)) return ctx.error(ruta, 'Solo minúsculas, números y guiones.')
      return valor
    case 'slugs': {
      if (!esObjeto(valor)) return ctx.error(ruta, 'Debe ser una dirección por idioma ({ es, en, ca }).')
      const r = {}
      for (const [idioma, s] of Object.entries(valor)) {
        const ri = unir(ruta, idioma)
        if (!IDIOMAS.includes(idioma)) { ctx.error(ri, 'Idioma desconocido.'); continue }
        if (s === null || s === '') continue
        if (!slugValido(s)) { ctx.error(ri, 'Solo minúsculas sin tildes, números y guiones simples (máximo 80).'); continue }
        r[idioma] = s
      }
      return r
    }
    case 'nif': {
      const v = normalizarNif(valor)
      if (!nifValido(v)) return ctx.error(ruta, 'El NIF o NIE no es válido (revisa la letra).')
      return v
    }
    default:
      return ctx.error(ruta, 'Tipo de campo desconocido.')
  }
}

function validarObjeto(campos, objeto, ruta, ctx) {
  const r = {}
  for (const [clave, valor] of Object.entries(objeto)) {
    if (!Object.hasOwn(campos, clave)) { ctx.error(unir(ruta, clave), 'Campo desconocido.'); continue }
    if (valor === undefined) continue
    const v = validarCampo(campos[clave], valor, unir(ruta, clave), ctx)
    if (v !== undefined) r[clave] = v
  }
  return r
}

function resultado(ctx, valor) {
  return {
    ok: ctx.errores.length === 0,
    errores: ctx.errores,
    valor,
    referencias: { medios: [...ctx.medios], paginas: [...ctx.paginas], rutasMedios: ctx.rutasMedios },
  }
}

/**
 * Valida un objeto contra una lista de campos.
 * @param {Record<string, object>} campos
 * @param {unknown} objeto
 * @param {{ ruta?: string, obligatorios?: string[] }} [opciones]
 */
export function validarCampos(campos, objeto, { ruta = '', obligatorios = [] } = {}) {
  const ctx = new Contexto()
  if (!esObjeto(objeto)) { ctx.error(ruta, 'Faltan los datos.'); return resultado(ctx, {}) }
  for (const o of obligatorios) if (objeto[o] === undefined || objeto[o] === null) ctx.error(unir(ruta, o), 'Es obligatorio.')
  return resultado(ctx, validarObjeto(campos, objeto, ruta, ctx))
}

/** Tamaño máximo del contenido de una sección (D1 admite 2 MB por fila; dejamos margen). */
export const MAX_BYTES_SECCION = 500_000

/**
 * Valida el diseño y el contenido de una sección o de un bloque global.
 * @param {string} tipo
 * @param {{ design?: object, content?: object }} datos
 */
export function validarSeccion(tipo, { design = {}, content = {} } = {}) {
  const ctx = new Contexto()
  const esquema = esquemaDe(tipo)
  if (!esquema) { ctx.error('type', 'Tipo de sección desconocido.'); return resultado(ctx, { design: {}, content: {} }) }
  if (!esObjeto(design)) ctx.error('design', 'Debe ser un grupo de opciones.')
  if (!esObjeto(content)) ctx.error('content', 'Debe ser un grupo de campos.')
  if (ctx.errores.length) return resultado(ctx, { design: {}, content: {} })
  // Los ajustes finos (design.finos) tienen sus propias reglas (shared/finos.js):
  // dependen del contenido, porque los de un elemento de lista borrado se quitan.
  const { finos, ...opciones } = design
  const valor = {
    design: validarObjeto(esquema.diseno, opciones, 'design', ctx),
    content: validarObjeto(esquema.contenido, content, 'content', ctx),
  }
  if (finos !== undefined) {
    const f = validarFinos(tipo, finos, valor.content, 'design.finos')
    for (const e of f.errores) ctx.error(e.campo, e.mensaje)
    if (Object.keys(f.valor).length) valor.design.finos = f.valor
  }
  if (JSON.stringify(valor).length > MAX_BYTES_SECCION) ctx.error('content', 'La sección es demasiado grande.')
  return resultado(ctx, valor)
}
