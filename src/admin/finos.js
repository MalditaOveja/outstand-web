// Ajustes finos en el panel (decisiones 18 y 19). JavaScript puro: lo que
// hacen las asas, las flechas y la pestaña «Ajustes finos» con design.finos.
// Lo usan AjustesFinos.jsx y VistaEnVivo.jsx, y se prueba sin navegador
// (tests/web/finos-panel.test.js). Las reglas de los datos (topes, herencia del
// móvil, validación) están en src/shared/finos.js.
import { esquemaDe } from '../shared/schemas/index.js'
import { t } from '../shared/i18n.js'
import {
  DISPOSITIVOS, LIMITES, NOMBRES, PROPIEDADES_DE, PROPORCIONES, REFERENCIA,
  elementosDelTipo, claseDe, valoresDe,
} from '../shared/finos.js'

export { DISPOSITIVOS, LIMITES, NOMBRES, PROPORCIONES }

/** Paso de las flechas: 1 px (10 px con Mayús). */
export const PASO = 1
export const PASO_GRANDE = 10
/** Las flechas seguidas son un solo paso de deshacer si no se para más de esto. */
export const PAUSA_FLECHAS = 700

export const NOMBRE_DISPOSITIVO = { escritorio: 'escritorio', movil: 'móvil' }

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** El dispositivo que se ajusta con cada ancho de la vista previa (la tableta escala desde el escritorio). */
export const dispositivoDeAncho = (ancho) => (ancho === 'movil' ? 'movil' : 'escritorio')

/**
 * Cuántos px de la vista previa (sin escalar) son 1 px del ajuste: a 1440 y a
 * 390, uno; en la tableta (820), los px de escritorio se ven más pequeños.
 */
export function unidad(dispositivo, pxLienzo) {
  const ref = REFERENCIA[dispositivo] ?? REFERENCIA.escritorio
  return Math.min(1, (pxLienzo || ref) / ref)
}

/**
 * Los elementos que se pueden ajustar en una sección, en el orden del esquema,
 * con su nombre para el panel. Los de una lista salen uno por elemento.
 * @returns {Array<{ clave: string, etiqueta: string, clase: string, propiedades: string[] }>}
 */
export function elementosParaPanel(tipo, content = {}, idioma = 'es') {
  const esquema = esquemaDe(tipo)
  const r = []
  for (const [clave, clase] of Object.entries(elementosDelTipo(tipo))) {
    const propiedades = PROPIEDADES_DE[clase] ?? []
    if (clave === 'seccion') { r.push({ clave, etiqueta: 'Sección', clase, propiedades }); continue }
    if (!clave.includes('*')) {
      const campo = esquema?.contenido?.[clave]
      let etiqueta = campo?.etiqueta ?? clave
      if (campo?.tipo === 'lista') etiqueta = `${etiqueta} (todas)`
      r.push({ clave, etiqueta, clase, propiedades })
      continue
    }
    const [lista, , sub] = clave.split('.')
    const campoLista = esquema?.contenido?.[lista]
    const elementos = Array.isArray(content?.[lista]) ? content[lista] : []
    elementos.forEach((el, i) => {
      if (!el?.id) return
      const nombreSub = campoLista?.campos?.[sub]?.etiqueta ?? sub
      const texto = String(t(el[sub], idioma) ?? '').trim()
      const corto = texto.length > 24 ? `${texto.slice(0, 23)}…` : texto
      r.push({
        clave: `${lista}.${el.id}.${sub}`,
        etiqueta: `${campoLista?.etiqueta ?? lista} ${i + 1} · ${nombreSub}${corto ? ` («${corto}»)` : ''}`,
        clase,
        propiedades,
      })
    })
  }
  return r
}

/** El nombre corto de un elemento («Título», «Tarjetas 2 · Título»), sin el texto entre comillas. */
export const nombreCorto = (etiqueta) => String(etiqueta ?? '').replace(/ \(«.*»\)$/, '')

/** Limita un valor a los topes de su propiedad: { valor, tope: 'min' | 'max' | null }. */
export function limitar(dispositivo, prop, v, { max: maxExtra } = {}) {
  const [min, maxBase] = LIMITES[dispositivo]?.[prop] ?? [-Infinity, Infinity]
  const max = maxExtra === undefined ? maxBase : Math.min(maxBase, maxExtra)
  const n = Math.round(Number(v))
  if (!Number.isFinite(n)) return { valor: min, tope: 'min' }
  // Llegar al límite ya es tope (el asa se queda quieta y sale en ámbar).
  if (n <= min) return { valor: min, tope: 'min' }
  if (n >= max) return { valor: max, tope: 'max' }
  return { valor: n, tope: null }
}

/**
 * El diseño con unos ajustes de un elemento cambiados en un dispositivo.
 * Un valor null o undefined quita ese ajuste (vuelve a lo automático). Alto y
 * proporción no van juntos: poner uno quita el otro. Se quitan los grupos vacíos.
 */
export function fijarFinos(design = {}, dispositivo, elemento, cambios) {
  const finos = esObjeto(design.finos) ? { ...design.finos } : {}
  const porElemento = esObjeto(finos[dispositivo]) ? { ...finos[dispositivo] } : {}
  const actual = esObjeto(porElemento[elemento]) ? { ...porElemento[elemento] } : {}
  for (const [p, v] of Object.entries(cambios)) {
    if (v === null || v === undefined || v === '') delete actual[p]
    else actual[p] = v
    if (p === 'alto' && v !== null && v !== undefined && v !== '') delete actual.proporcion
    if (p === 'proporcion' && v !== null && v !== undefined && v !== '') delete actual.alto
  }
  if (Object.keys(actual).length) porElemento[elemento] = actual
  else delete porElemento[elemento]
  if (Object.keys(porElemento).length) finos[dispositivo] = porElemento
  else delete finos[dispositivo]
  const { finos: _f, ...resto } = design
  return Object.keys(finos).length ? { ...resto, finos } : resto
}

/**
 * Restablecer: un elemento en un dispositivo, un elemento en los dos, o toda
 * la sección (sin elemento).
 */
export function restablecerFinos(design = {}, { elemento, dispositivo } = {}) {
  if (!elemento) {
    const { finos: _f, ...resto } = design
    return resto
  }
  let d = design
  for (const disp of dispositivo ? [dispositivo] : DISPOSITIVOS) {
    const actual = d.finos?.[disp]?.[elemento]
    if (!actual) continue
    d = fijarFinos(d, disp, elemento, Object.fromEntries(Object.keys(actual).map((p) => [p, null])))
  }
  return d
}

/** ¿Tiene ajustes este elemento en este dispositivo (sin contar lo heredado)? */
export const tieneAjustes = (design, dispositivo, elemento) => esObjeto(design?.finos?.[dispositivo]?.[elemento])
  && Object.keys(design.finos[dispositivo][elemento]).length > 0

/**
 * Lo que vale cada propiedad ahora, con lo guardado, lo heredado y, de lo
 * demás, lo medido en la vista previa (lo automático).
 * @param {object} design
 * @param {string} dispositivo
 * @param {string} elemento
 * @param {object} [medidas]   en px del ajuste: { aire_arriba, aire_abajo, ancho, alto, columna, izquierda }
 * @returns {Record<string, { valor: any, origen: 'propio'|'heredado'|'automatico' }>}
 */
export function valoresActuales(design, dispositivo, elemento, medidas = {}) {
  const { valores, heredados } = valoresDe(design?.finos ?? {}, elemento, dispositivo)
  const r = {}
  for (const p of ['aire_arriba', 'aire_abajo', 'ancho', 'mover_x', 'alto', 'proporcion']) {
    if (valores[p] !== undefined) r[p] = { valor: valores[p], origen: heredados.includes(p) ? 'heredado' : 'propio' }
    else if (p === 'mover_x') r[p] = { valor: 0, origen: 'automatico' }
    else if (medidas[p] !== undefined && medidas[p] !== null) r[p] = { valor: Math.round(medidas[p]), origen: 'automatico' }
  }
  return r
}

/** Hueco libre a cada lado para mover un elemento de `ancho` dentro de su `columna`. */
export function huecoLateral({ ancho, columna, alineacion = 'centrada' }) {
  const libre = Math.max(0, Math.round((columna ?? 0) - (ancho ?? 0)))
  return alineacion === 'izquierda' ? { min: 0, max: libre } : { min: -Math.floor(libre / 2), max: Math.floor(libre / 2) }
}

const MENSAJES_TOPE = {
  arriba: 'Tope: no queda aire arriba. Para subirlo más, quita aire a lo de encima.',
  abajo: 'Tope: no queda aire abajo. Para bajarlo más, quita aire a lo de debajo.',
  lados: 'Tope: llega al borde de su columna. Nada se sale ni tapa otra cosa.',
  estrecho: 'Para moverlo a los lados, primero hazlo más estrecho (asa lateral o «Ancho»).',
  max_aire: 'Tope: es el máximo de aire.',
  sin_mover: 'Este elemento no se mueve a los lados: solo arriba y abajo.',
}

/**
 * Una flecha sobre el elemento elegido: ↑ ↓ pasan aire de arriba a abajo (el
 * elemento sube o baja dentro de su hueco); ← → lo mueven dentro del ancho
 * libre de su columna. Nunca hay posición libre.
 * @param {{ tecla: string, mayus?: boolean, design: object, dispositivo: string, elemento: string,
 *           clase: string, medidas?: object, alineacion?: string }} p
 * @returns {{ cambios: object | null, tope: string | null, mensaje: string | null }}
 */
export function pasoFlecha({ tecla, mayus = false, design, dispositivo, elemento, clase, medidas = {}, alineacion = 'centrada' }) {
  const paso = mayus ? PASO_GRANDE : PASO
  const props = PROPIEDADES_DE[clase] ?? []
  const v = valoresActuales(design, dispositivo, elemento, medidas)
  if (tecla === 'ArrowUp' || tecla === 'ArrowDown') {
    if (!props.includes('aire_arriba')) return { cambios: null, tope: null, mensaje: null }
    const arriba = v.aire_arriba?.valor ?? 0
    const abajo = v.aire_abajo?.valor ?? 0
    const [, max] = LIMITES[dispositivo].aire_arriba
    if (tecla === 'ArrowUp') {
      const n = Math.min(paso, arriba, max - abajo)
      if (n <= 0) return { cambios: null, tope: 'arriba', mensaje: arriba <= 0 ? MENSAJES_TOPE.arriba : MENSAJES_TOPE.max_aire }
      return { cambios: { aire_arriba: arriba - n, aire_abajo: abajo + n }, tope: n < paso ? 'arriba' : null, mensaje: n < paso ? MENSAJES_TOPE.arriba : null }
    }
    const n = Math.min(paso, abajo, max - arriba)
    if (n <= 0) return { cambios: null, tope: 'abajo', mensaje: abajo <= 0 ? MENSAJES_TOPE.abajo : MENSAJES_TOPE.max_aire }
    return { cambios: { aire_arriba: arriba + n, aire_abajo: abajo - n }, tope: n < paso ? 'abajo' : null, mensaje: n < paso ? MENSAJES_TOPE.abajo : null }
  }
  if (tecla === 'ArrowLeft' || tecla === 'ArrowRight') {
    if (!props.includes('mover_x')) return { cambios: null, tope: 'lados', mensaje: MENSAJES_TOPE.sin_mover }
    const ancho = v.ancho?.valor ?? medidas.ancho
    const columna = medidas.columna
    if (!ancho || !columna) return { cambios: null, tope: null, mensaje: null }
    const hueco = huecoLateral({ ancho, columna, alineacion })
    if (hueco.max - hueco.min <= 0) return { cambios: null, tope: 'lados', mensaje: MENSAJES_TOPE.estrecho }
    const x = v.mover_x?.valor ?? 0
    const destino = x + (tecla === 'ArrowLeft' ? -paso : paso)
    const limitado = Math.min(hueco.max, Math.max(hueco.min, destino))
    if (limitado === x) return { cambios: null, tope: 'lados', mensaje: MENSAJES_TOPE.lados }
    const cambios = { mover_x: limitado }
    // Para moverlo hace falta su ancho: si era automático, se fija el que tiene.
    if (v.ancho?.origen !== 'propio') cambios.ancho = Math.round(ancho)
    return { cambios, tope: limitado !== destino ? 'lados' : null, mensaje: limitado !== destino ? MENSAJES_TOPE.lados : null }
  }
  return { cambios: null, tope: null, mensaje: null }
}

/**
 * Lo que hace un asa al arrastrarla `dx`, `dy` px de la pantalla.
 * @param {{ asa: 'arriba'|'abajo'|'izquierda'|'derecha'|'alto', inicio: object, dx: number, dy: number,
 *           escala: number, u: number, dispositivo: string, medidas: object, alineacion?: string }} p
 *   inicio: los valores al empezar a arrastrar (valoresActuales).
 * @returns {{ cambios: object, tope: string | null, mensaje: string | null }}
 */
export function arrastrarAsa({ asa, inicio, dx, dy, escala = 1, u = 1, dispositivo, medidas = {}, alineacion = 'centrada' }) {
  const k = 1 / ((escala || 1) * (u || 1))
  const val = (p) => inicio[p]?.valor ?? medidas[p] ?? 0
  if (asa === 'arriba' || asa === 'abajo') {
    const prop = asa === 'arriba' ? 'aire_arriba' : 'aire_abajo'
    const { valor, tope } = limitar(dispositivo, prop, val(prop) + dy * k)
    return { cambios: { [prop]: valor }, tope: tope ? asa : null, mensaje: tope === 'max' ? MENSAJES_TOPE.max_aire : tope === 'min' && valor === 0 ? `Tope: sin aire ${asa}.` : null }
  }
  if (asa === 'izquierda' || asa === 'derecha') {
    const factor = alineacion === 'izquierda' ? 1 : 2
    const signo = asa === 'derecha' ? 1 : -1
    const columna = medidas.columna ? Math.floor(medidas.columna) : undefined
    const { valor, tope } = limitar(dispositivo, 'ancho', val('ancho') + signo * dx * k * factor, { max: columna })
    const cambios = { ancho: valor }
    // Si al ensanchar ya no cabe el desplazamiento, se acerca al centro.
    const x = inicio.mover_x?.valor ?? 0
    if (x && columna) {
      const h = huecoLateral({ ancho: valor, columna, alineacion })
      const nx = Math.min(h.max, Math.max(h.min, x))
      if (nx !== x) cambios.mover_x = nx
    }
    const mensaje = tope === 'max' ? (columna !== undefined && valor >= columna ? 'Tope: es el ancho de su columna. Nada se sale de la pantalla.' : 'Tope: es el ancho máximo.') : tope === 'min' ? 'Tope: es el ancho mínimo.' : null
    return { cambios, tope: tope ? asa : null, mensaje }
  }
  if (asa === 'alto') {
    const { valor, tope } = limitar(dispositivo, 'alto', val('alto') + dy * k)
    return { cambios: { alto: valor }, tope: tope ? 'alto' : null, mensaje: tope === 'max' ? 'Tope: es el alto máximo.' : tope === 'min' ? 'Tope: es el alto mínimo.' : null }
  }
  return { cambios: {}, tope: null, mensaje: null }
}

/** «Aire abajo del título · escritorio» (para el historial de deshacer y los avisos). */
export function etiquetaCambio(props, etiquetaElemento, dispositivo) {
  const lista = [...new Set(props)].filter((p) => NOMBRES[p])
  const que = lista.length === 2 && lista.includes('aire_arriba') && lista.includes('aire_abajo')
    ? 'Mover' : lista.length === 1 ? NOMBRES[lista[0]] : 'Ajustes finos'
  return `${que} de «${nombreCorto(etiquetaElemento)}» · ${NOMBRE_DISPOSITIVO[dispositivo] ?? dispositivo}`
}

/** «Aire abajo: 24 px» / «Proporción: 4:3» (para anunciar y para las cifras). */
export function textoValor(prop, valor) {
  if (valor === undefined || valor === null) return `${NOMBRES[prop]}: automático`
  if (prop === 'proporcion') return `${NOMBRES[prop]}: ${valor}`
  if (prop === 'mover_x') return `${NOMBRES[prop]}: ${valor > 0 ? '+' : ''}${valor} px`
  return `${NOMBRES[prop]}: ${valor} px`
}

/** La clase de un elemento con su contenido (null si no existe o se borró). */
export const claseDelElemento = (tipo, elemento, content) => (elemento ? claseDe(tipo, elemento, content) : null)

/** El motivo de un tope de una cifra de la pestaña (null si no hay que decir nada). */
function mensajeTope(prop, tope, valor, columna) {
  if (!tope) return null
  if (prop === 'ancho') {
    if (tope === 'max') return columna !== undefined && valor >= columna ? `Tope: es el ancho de su columna (${columna} px). Nada se sale de la pantalla.` : 'Tope: es el ancho máximo.'
    return 'Tope: es el ancho mínimo.'
  }
  if (prop === 'alto') return tope === 'max' ? 'Tope: es el alto máximo.' : 'Tope: es el alto mínimo.'
  if (prop === 'aire_arriba' || prop === 'aire_abajo') return tope === 'max' ? MENSAJES_TOPE.max_aire : null
  return null
}

/**
 * Los botones − y + de una cifra de la pestaña «Ajustes finos» (1 px; 10 px con
 * Mayús). Mover usa las mismas reglas que ← → sobre la vista previa. Parte de
 * lo que vale ahora (propio, heredado o automático medido) y nunca pasa de los topes.
 * @param {{ prop: string, sentido: number, mayus?: boolean, design: object, dispositivo: string, elemento: string,
 *           clase: string, medidas?: object, alineacion?: string }} p
 * @returns {{ cambios: object | null, tope: string | null, mensaje: string | null }}
 */
export function pasoCifra({ prop, sentido, mayus = false, design, dispositivo, elemento, clase, medidas = {}, alineacion = 'centrada' }) {
  if (prop === 'mover_x') {
    return pasoFlecha({ tecla: sentido < 0 ? 'ArrowLeft' : 'ArrowRight', mayus, design, dispositivo, elemento, clase, medidas, alineacion })
  }
  const paso = (mayus ? PASO_GRANDE : PASO) * (sentido < 0 ? -1 : 1)
  const v = valoresActuales(design, dispositivo, elemento, medidas)
  const [min] = LIMITES[dispositivo]?.[prop] ?? [0]
  const base = v[prop]?.valor ?? medidas[prop] ?? min
  const columna = prop === 'ancho' && medidas.columna ? Math.floor(medidas.columna) : undefined
  const { valor, tope } = limitar(dispositivo, prop, base + paso, { max: columna })
  const mensaje = mensajeTope(prop, tope, valor, columna)
  if (valor === base && v[prop]?.origen === 'propio') return { cambios: null, tope: mensaje ? tope : null, mensaje }
  const cambios = { [prop]: valor }
  // Al ensanchar, si ya no cabe el desplazamiento, se acerca al centro (como con el asa).
  if (prop === 'ancho' && columna) {
    const x = v.mover_x?.origen === 'propio' ? v.mover_x.valor : 0
    if (x) {
      const h = huecoLateral({ ancho: valor, columna, alineacion })
      const nx = Math.min(h.max, Math.max(h.min, x))
      if (nx !== x) cambios.mover_x = nx
    }
  }
  return { cambios, tope: mensaje ? tope : null, mensaje }
}

/**
 * ¿Está una cifra propia en su tope? Para pintarla en ámbar, apagar el botón
 * que ya no hace nada y decir el motivo. El aire a 0 o mover a 0 no son topes.
 * @returns {null | { lado: 'min' | 'max', mensaje: string }}
 */
export function topeCifra({ prop, actual, dispositivo, medidas = {}, alineacion = 'centrada', ancho }) {
  if (!actual || actual.origen !== 'propio') return null
  const v = actual.valor
  const [min, maxBase] = LIMITES[dispositivo]?.[prop] ?? [-Infinity, Infinity]
  if (prop === 'mover_x') {
    const a = ancho ?? medidas.ancho
    if (!a || !medidas.columna || !v) return null
    const h = huecoLateral({ ancho: a, columna: medidas.columna, alineacion })
    if (v >= h.max) return { lado: 'max', mensaje: MENSAJES_TOPE.lados }
    if (v <= h.min) return { lado: 'min', mensaje: MENSAJES_TOPE.lados }
    return null
  }
  // Fuera de los límites no es un tope: es un error, y lo dice la validación junto al campo.
  if (v > maxBase || v < min) return null
  const columna = prop === 'ancho' && medidas.columna ? Math.floor(medidas.columna) : undefined
  const max = columna === undefined ? maxBase : Math.min(maxBase, columna)
  if (v >= max) return { lado: 'max', mensaje: mensajeTope(prop, 'max', v, columna) }
  if (v === min && prop !== 'aire_arriba' && prop !== 'aire_abajo') return { lado: 'min', mensaje: mensajeTope(prop, 'min', v, columna) }
  return null
}
