// Ajustes finos (decisiones 18 y 19): espacios y tamaños que las diseñadoras
// ajustan sobre la vista previa, pixel a pixel, sin lienzo libre.
// JavaScript puro: lo usan el panel (para dibujar y limitar las asas), la API
// (para validar antes de guardar, §13.3 regla 5), la web y el build (para
// dibujarlos) y las pruebas.
//
// Se guardan dentro del diseño de cada sección o bloque, en `design.finos`:
//
//   { "escritorio": { "seccion": { "aire_arriba": 96 },
//                     "titulo":  { "aire_abajo": 24, "mover_x": 0, "ancho": 960 },
//                     "imagen":  { "proporcion": "4:3" },
//                     "tarjetas.k3f9.titulo": { "aire_abajo": 32 } },
//     "movil":      { "titulo":  { "aire_abajo": 12 } } }
//
// - Elementos: «seccion» (siempre) y los que declara el esquema de cada tipo
//   en `finos` (nombre del campo, o «lista.*.campo» para los elementos de una
//   lista, que se guardan con su id: «tarjetas.k3f9.titulo»).
// - Escritorio en px a 1440 (la web los escala con cqi: la tableta, desde el
//   escritorio); móvil en px a 390.
// - El móvil, mientras no se toque, hereda LA MITAD del aire y del alto de
//   escritorio y la misma proporción. Anchos y desplazamientos laterales no se
//   heredan (en el móvil todo va en una columna).
// - Aire = margen del elemento (en la sección, su relleno): empuja lo demás,
//   así que nunca tapa nada. Ancho ≤ 100 % de su columna; mover, solo dentro
//   del hueco libre de la columna. Alto o proporción de una imagen, nunca los
//   dos a la vez.
import { esquemaDe } from './schemas/index.js'

export const DISPOSITIVOS = ['escritorio', 'movil']
/** Ancho de referencia de cada dispositivo (los px se guardan a este ancho). */
export const REFERENCIA = { escritorio: 1440, movil: 390 }

/** Qué propiedades tiene cada clase de elemento. */
export const PROPIEDADES_DE = {
  seccion: ['aire_arriba', 'aire_abajo'],
  texto: ['aire_arriba', 'aire_abajo', 'ancho', 'mover_x'],
  boton: ['aire_arriba', 'aire_abajo'],
  aire: ['aire_arriba', 'aire_abajo'],
  imagen: ['aire_arriba', 'aire_abajo', 'alto', 'proporcion'],
  grupo: ['aire_arriba', 'aire_abajo', 'alto', 'proporcion'],
  grupo_alto: ['aire_arriba', 'aire_abajo', 'alto'],
}

/** Topes de cada propiedad numérica: [mínimo, máximo] por dispositivo. */
export const LIMITES = {
  escritorio: { aire_arriba: [0, 400], aire_abajo: [0, 400], ancho: [120, 1440], mover_x: [-720, 720], alto: [80, 1200] },
  movil: { aire_arriba: [0, 200], aire_abajo: [0, 200], ancho: [120, 390], mover_x: [-195, 195], alto: [60, 800] },
}

/** Proporciones que se pueden elegir (ancho:alto). */
export const PROPORCIONES = ['16:9', '17:10', '4:3', '1:1', '3:4']

/** Nombres de las propiedades para el panel. */
export const NOMBRES = {
  aire_arriba: 'Aire arriba',
  aire_abajo: 'Aire abajo',
  ancho: 'Ancho',
  mover_x: 'Mover',
  alto: 'Alto',
  proporcion: 'Proporción',
}

/** Lo que se hereda del escritorio en el móvil mientras no se toca (la mitad). */
const HEREDA_MITAD = ['aire_arriba', 'aire_abajo', 'alto']
const HEREDA_IGUAL = ['proporcion']

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const RE_ID_ELEMENTO = /^[a-z0-9]{1,16}$/

/**
 * Los elementos que se pueden ajustar en un tipo de sección: { clave → clase }.
 * Las claves con «*» son de una lista («tarjetas.*.titulo»).
 */
export function elementosDelTipo(tipo) {
  const e = esquemaDe(tipo)
  if (!e || e.finos === false) return {}
  return { seccion: 'seccion', ...(e.finos ?? {}) }
}

/** ¿Tiene este tipo ajustes finos? */
export const tieneFinos = (tipo) => Object.keys(elementosDelTipo(tipo)).length > 0

/**
 * La clase de un elemento concreto («tarjetas.k3f9.titulo» → 'aire'), o null
 * si no existe en el tipo. Con `content`, el elemento de una lista tiene que
 * existir en ella.
 */
export function claseDe(tipo, elemento, content) {
  if (typeof elemento !== 'string' || elemento.length > 80) return null
  const elementos = elementosDelTipo(tipo)
  if (Object.hasOwn(elementos, elemento) && !elemento.includes('*')) return elementos[elemento]
  const partes = elemento.split('.')
  if (partes.length !== 3 || !RE_ID_ELEMENTO.test(partes[1])) return null
  const patron = `${partes[0]}.*.${partes[2]}`
  if (!Object.hasOwn(elementos, patron)) return null
  if (content !== undefined) {
    const lista = content?.[partes[0]]
    if (!Array.isArray(lista) || !lista.some((x) => x?.id === partes[1])) return null
  }
  return elementos[patron]
}

/** Las propiedades que admite un elemento. */
export const propiedadesDe = (tipo, elemento) => PROPIEDADES_DE[claseDe(tipo, elemento)] ?? []

const unir = (ruta, clave) => (ruta ? `${ruta}.${clave}` : clave)

/**
 * Valida y limpia `design.finos` de una sección o bloque.
 * - Solo «escritorio» y «movil»; elementos que existen en el tipo; propiedades
 *   de la lista cerrada de su clase; enteros dentro de los topes; proporciones
 *   de la lista; nunca alto y proporción a la vez.
 * - Los ajustes de elementos de una lista que ya no existen (se borraron) se
 *   quitan sin error: así, al borrar un elemento, se borran sus ajustes.
 * - Los grupos vacíos se quitan.
 * @param {string} tipo
 * @param {unknown} finos
 * @param {object} [content]   el contenido de la sección (para las listas)
 * @param {string} [ruta]      prefijo de los errores (p. ej. «design.finos»)
 * @returns {{ valor: object, errores: Array<{ campo: string, mensaje: string }> }}
 */
export function validarFinos(tipo, finos, content = {}, ruta = 'design.finos') {
  const errores = []
  const error = (campo, mensaje) => { if (errores.length < 50) errores.push({ campo, mensaje }) }
  const valor = {}
  if (finos === undefined || finos === null) return { valor, errores }
  if (!esObjeto(finos)) { error(ruta, 'Los ajustes finos deben ser un grupo por dispositivo (escritorio y móvil).'); return { valor, errores } }
  const elementos = elementosDelTipo(tipo)
  for (const [dispositivo, porElemento] of Object.entries(finos)) {
    const rd = unir(ruta, dispositivo)
    if (!DISPOSITIVOS.includes(dispositivo)) { error(rd, 'Dispositivo desconocido: solo escritorio o movil.'); continue }
    if (!esObjeto(porElemento)) { error(rd, 'Debe ser un grupo de elementos.'); continue }
    const limpio = {}
    for (const [elemento, props] of Object.entries(porElemento)) {
      const re = unir(rd, elemento)
      const clase = claseDe(tipo, elemento)
      if (!clase || !Object.keys(elementos).length) { error(re, 'Este elemento no se puede ajustar en esta sección.'); continue }
      // Un elemento de una lista que ya no existe: sus ajustes se quitan.
      if (elemento.split('.').length === 3 && !claseDe(tipo, elemento, content)) continue
      if (!esObjeto(props)) { error(re, 'Debe ser un grupo de ajustes.'); continue }
      const permitidas = PROPIEDADES_DE[clase]
      const r = {}
      for (const [prop, v] of Object.entries(props)) {
        const rp = unir(re, prop)
        if (!permitidas.includes(prop)) { error(rp, `«${NOMBRES[prop] ?? prop}» no se puede ajustar en este elemento.`); continue }
        if (v === null || v === undefined) continue
        if (prop === 'proporcion') {
          if (!PROPORCIONES.includes(v)) { error(rp, `Proporción no válida: ${PROPORCIONES.join(', ')}.`); continue }
          r[prop] = v
          continue
        }
        const [min, max] = LIMITES[dispositivo][prop]
        if (typeof v !== 'number' || !Number.isInteger(v)) { error(rp, 'Tiene que ser un número entero de píxeles.'); continue }
        if (v < min || v > max) { error(rp, `Entre ${min} y ${max} px.`); continue }
        r[prop] = v
      }
      if (r.alto !== undefined && r.proporcion !== undefined) {
        error(unir(re, 'alto'), 'Elige el alto o la proporción, no los dos.')
        continue
      }
      if (Object.keys(r).length) limpio[elemento] = r
    }
    if (Object.keys(limpio).length) valor[dispositivo] = limpio
  }
  return { valor, errores }
}

/**
 * Como validarFinos, pero sin errores: lo que no vale se ignora. Lo usan la
 * web y el build, para no dibujar nunca nada fuera de los topes.
 */
export function normalizarFinos(tipo, finos, content) {
  if (!esObjeto(finos)) return {}
  const limpio = {}
  for (const d of DISPOSITIVOS) {
    if (!esObjeto(finos[d])) continue
    for (const [elemento, props] of Object.entries(finos[d])) {
      const { valor } = validarFinos(tipo, { [d]: { [elemento]: props } }, content)
      if (valor[d]?.[elemento]) (limpio[d] ??= {})[elemento] = valor[d][elemento]
      else if (esObjeto(props)) {
        // Si una propiedad falla (o vienen alto y proporción a la vez), se quedan las demás.
        const una = {}
        for (const [p, v] of Object.entries(props)) {
          if (p === 'alto' && props.proporcion !== undefined) continue
          const r = validarFinos(tipo, { [d]: { [elemento]: { [p]: v } } }, content).valor
          if (r[d]?.[elemento]) Object.assign(una, r[d][elemento])
        }
        if (Object.keys(una).length) (limpio[d] ??= {})[elemento] = una
      }
    }
  }
  return limpio
}

/** Quita los ajustes de los elementos de listas que ya no existen (al borrar uno). */
export function limpiarFinos(tipo, design, content) {
  if (!esObjeto(design?.finos)) return design
  const finos = {}
  let cambia = false
  for (const [d, porElemento] of Object.entries(design.finos)) {
    if (!esObjeto(porElemento)) { finos[d] = porElemento; continue }
    const r = {}
    for (const [el, v] of Object.entries(porElemento)) {
      if (el.split('.').length === 3 && claseDe(tipo, el) && !claseDe(tipo, el, content)) { cambia = true; continue }
      r[el] = v
    }
    if (Object.keys(r).length) finos[d] = r
    else cambia = true
  }
  if (!cambia) return design
  const { finos: _f, ...resto } = design
  return Object.keys(finos).length ? { ...resto, finos } : resto
}

/**
 * Los valores que se dibujan de un elemento en un dispositivo, con la herencia
 * del móvil: lo que se ha tocado en el móvil y, de lo demás, la mitad del aire
 * y del alto de escritorio y la misma proporción.
 * @returns {{ valores: object, heredados: string[] }}
 */
export function valoresDe(finos, elemento, dispositivo) {
  const e = finos?.escritorio?.[elemento] ?? {}
  if (dispositivo !== 'movil') return { valores: { ...e }, heredados: [] }
  const m = finos?.movil?.[elemento] ?? {}
  const valores = { ...m }
  const heredados = []
  const conProporcionPropia = m.proporcion !== undefined || m.alto !== undefined
  for (const p of HEREDA_MITAD) {
    if (valores[p] !== undefined || e[p] === undefined) continue
    if (p === 'alto' && conProporcionPropia) continue
    const [min, max] = LIMITES.movil[p]
    valores[p] = Math.min(max, Math.max(min, Math.round(e[p] / 2)))
    heredados.push(p)
  }
  for (const p of HEREDA_IGUAL) {
    if (valores[p] !== undefined || e[p] === undefined || conProporcionPropia) continue
    valores[p] = e[p]
    heredados.push(p)
  }
  return { valores, heredados }
}

/** ¿Tiene la sección algún ajuste fino? */
export const conFinos = (design) => esObjeto(design?.finos) && Object.values(design.finos).some((x) => esObjeto(x) && Object.keys(x).length > 0)

/** «4:3» → «4 / 3» (para aspect-ratio). */
const ratioCss = (p) => p.replace(':', ' / ')

/**
 * Clases y variables CSS de un elemento para la web (src/site/site.css,
 * «Ajustes finos»). Cada dispositivo tiene sus clases (os-fe-… escritorio y
 * tableta, os-fm-… móvil) y sus variables, así que un elemento sin ajustes no
 * hereda nunca los de otro.
 * @param {object} finos   design.finos ya normalizado
 * @param {string} elemento
 * @param {{ relleno?: boolean, alineacion?: 'centrada'|'izquierda', parte?: 'caja'|'imagen'|'todo' }} [o]
 *   relleno: el aire es relleno (la sección), no margen;
 *   parte: 'caja' (aire, ancho y mover), 'imagen' (alto y proporción) o 'todo'.
 * @returns {{ className: string, style: object } | null}
 */
export function estiloFinos(finos, elemento, { relleno = false, alineacion = 'centrada', parte = 'todo' } = {}) {
  if (!esObjeto(finos)) return null
  const clases = []
  const style = {}
  for (const d of DISPOSITIVOS) {
    const p = d === 'escritorio' ? 'fe' : 'fm'
    const { valores: v } = valoresDe(finos, elemento, d)
    const caja = parte !== 'imagen'
    const img = parte !== 'caja'
    if (caja && v.aire_arriba !== undefined) { clases.push(`os-${p}-${relleno ? 'pt' : 'mt'}`); style[`--${p}-t`] = v.aire_arriba }
    if (caja && v.aire_abajo !== undefined) { clases.push(`os-${p}-${relleno ? 'pb' : 'mb'}`); style[`--${p}-b`] = v.aire_abajo }
    if (caja && v.ancho !== undefined) {
      clases.push(`os-${p}-w`, alineacion === 'izquierda' ? `os-${p}-izq` : `os-${p}-cen`)
      style[`--${p}-w`] = v.ancho
      style[`--${p}-x`] = v.mover_x ?? 0
    }
    if (img && v.alto !== undefined) { clases.push(`os-${p}-h`); style[`--${p}-h`] = v.alto }
    else if (img && v.proporcion !== undefined) { clases.push(`os-${p}-r`); style[`--${p}-r`] = ratioCss(v.proporcion) }
  }
  if (!clases.length) return null
  return { className: clases.join(' '), style }
}

/**
 * La proporción (o el alto) que los ajustes finos dan a una imagen, para las
 * vistas de «Cambiar imagen» (shared/encuadre.js → proporcionesDe).
 * @returns {{ escritorio?: { proporcion?: string, alto?: number }, movil?: {…} }}
 */
export function tamanoImagenDe(finos, elemento) {
  const r = {}
  for (const d of DISPOSITIVOS) {
    const { valores } = valoresDe(finos, elemento, d)
    if (valores.alto !== undefined) r[d] = { alto: valores.alto }
    else if (valores.proporcion !== undefined) r[d] = { proporcion: valores.proporcion }
  }
  return r
}
