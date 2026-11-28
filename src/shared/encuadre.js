// Encuadre de una imagen en cada uso (especificación §3.10 y §5.1).
// JavaScript puro: lo usan el panel (ventana «Cambiar imagen»), la web y las pruebas.
//
// Un campo de imagen guarda { media, x, y, zoom, decorativa }:
//  - x, y: el punto focal en % de la foto (0–100). La web lo pone en
//    object-position, así que ese punto queda siempre dentro del recorte;
//  - zoom: de 1 a 2 (100–200 %), con la foto agrandada desde el punto focal;
//  - decorativa: la foto solo adorna y sale con alt="".
//
// Aquí está también la proporción REAL con la que se ve cada uso en
// escritorio (1440 px) y en móvil (390 px), sacada de las medidas de
// src/site/site.css, para que la ventana enseñe cómo quedará el recorte.
import { encuadre } from './images.js'
import { tamanoImagenDe, normalizarFinos } from './finos.js'

export const FOCO_CENTRO = 50
export const ZOOM_MIN = 1
export const ZOOM_MAX = 2
/** Paso del zoom con el deslizador y las flechas (5 %). */
export const PASO_ZOOM = 0.05
/** Paso del punto focal con las flechas: 1 % (10 % con Mayús). */
export const PASO_FOCO = 1
export const PASO_FOCO_GRANDE = 10

const limitar = (v, min, max) => Math.min(max, Math.max(min, v))
const redondear = (v, decimales = 0) => {
  const f = 10 ** decimales
  return Math.round(v * f) / f
}

/** Encuadre limpio y redondeado para guardar: x e y enteros, zoom con 2 decimales. */
export function encuadreParaGuardar(campo = {}) {
  const e = encuadre(campo)
  return { x: redondear(e.x), y: redondear(e.y), zoom: redondear(e.zoom, 2) }
}

/**
 * El valor del campo al elegir otra foto: el encuadre vuelve al centro y al
 * 100 % (es otra composición); «decorativa» se conserva.
 */
export function campoConFoto(anterior, idMedio) {
  return { media: idMedio, x: FOCO_CENTRO, y: FOCO_CENTRO, zoom: ZOOM_MIN, decorativa: anterior?.decorativa === true }
}

/** El campo con otro encuadre (lo demás igual). */
export function conEncuadre(campo, cambios) {
  return { ...campo, ...encuadreParaGuardar({ ...encuadre(campo), ...cambios }) }
}

/** «Volver al centro y 100 %». */
export const alCentro = (campo) => conEncuadre(campo, { x: FOCO_CENTRO, y: FOCO_CENTRO, zoom: ZOOM_MIN })

/** ¿Está ya en el centro y al 100 %? */
export function estaAlCentro(campo) {
  const e = encuadre(campo)
  return e.x === FOCO_CENTRO && e.y === FOCO_CENTRO && e.zoom === ZOOM_MIN
}

/**
 * Punto focal a partir de la posición del puntero sobre la foto.
 * @param {{ left: number, top: number, width: number, height: number }} caja  lo que ocupa la foto en pantalla
 * @param {number} px  posición del puntero (clientX)
 * @param {number} py  (clientY)
 */
export function focoDesdePuntero(caja, px, py) {
  if (!caja?.width || !caja?.height) return { x: FOCO_CENTRO, y: FOCO_CENTRO }
  return {
    x: redondear(limitar(((px - caja.left) / caja.width) * 100, 0, 100)),
    y: redondear(limitar(((py - caja.top) / caja.height) * 100, 0, 100)),
  }
}

/**
 * Lo que hace una tecla sobre el punto focal (flechas: 1 %, con Mayús 10 %;
 * Inicio: al centro) o sobre el zoom (+ y −). null si la tecla no hace nada.
 */
export function teclaEncuadre(campo, tecla, { mayus = false } = {}) {
  const e = encuadre(campo)
  const paso = mayus ? PASO_FOCO_GRANDE : PASO_FOCO
  switch (tecla) {
    case 'ArrowLeft': return conEncuadre(campo, { x: limitar(e.x - paso, 0, 100) })
    case 'ArrowRight': return conEncuadre(campo, { x: limitar(e.x + paso, 0, 100) })
    case 'ArrowUp': return conEncuadre(campo, { y: limitar(e.y - paso, 0, 100) })
    case 'ArrowDown': return conEncuadre(campo, { y: limitar(e.y + paso, 0, 100) })
    case 'Home': return conEncuadre(campo, { x: FOCO_CENTRO, y: FOCO_CENTRO })
    case '+': case '=': return conEncuadre(campo, { zoom: limitar(e.zoom + PASO_ZOOM, ZOOM_MIN, ZOOM_MAX) })
    case '-': case '_': return conEncuadre(campo, { zoom: limitar(e.zoom - PASO_ZOOM, ZOOM_MIN, ZOOM_MAX) })
    default: return null
  }
}

/** «62 %» (los porcentajes con coma decimal y espacio, como en el resto del panel). */
export const porcentaje = (v) => `${String(redondear(v, 0)).replace('.', ',')} %`

// ── Proporción real de cada uso ─────────────────────────────────────
// Medidas a 1440 px (escritorio) y a 390 px (móvil), las de site.css:
// margen de los bloques a sangre: max(2,5 cqi, 12 px) → 36 px y 12 px.
const ESCRITORIO = 1440
const MOVIL = 390
const MARGEN_E = { escritorio: 36, movil: 12 }
const ratio = (ancho, alto) => ({ ancho: Math.round(ancho), alto: Math.round(alto) })
const deTexto = (p) => {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(String(p ?? ''))
  return m ? { ancho: Number(m[1]), alto: Number(m[2]) } : null
}

/**
 * Cómo se ve un campo de imagen en la web.
 * @param {{ tipo?: string, design?: object, clave?: string, uso?: string }} p
 *   tipo: el de la sección; clave: el nombre del campo (imagen, logo, portada…);
 *   uso: 'seo' (imagen para compartir) o 'ficha' (imagen de la ficha de una página).
 * @returns {{ recorta: boolean, escritorio?: {ancho,alto}, movil?: {ancho,alto},
 *             etiquetaEscritorio?: string, etiquetaMovil?: string, nota?: string }}
 *   recorta = false: la foto se ve entera (logos), no tiene encuadre.
 */
function proporcionesBase({ tipo, design = {}, clave, uso } = {}) {
  if (uso === 'seo') {
    return { recorta: true, escritorio: ratio(1200, 630), movil: ratio(1200, 630), etiquetaEscritorio: 'Al compartir en redes · 1,91:1', etiquetaMovil: 'En el móvil · 1,91:1', nota: 'Las redes sociales recortan la imagen a 1200 × 630.' }
  }
  if (uso === 'portada') {
    return { recorta: true, escritorio: ratio(16, 9), movil: ratio(16, 9), etiquetaEscritorio: 'Portada del trabajo · 16:9', etiquetaMovil: 'En móvil · 16:9', nota: 'En las listas de trabajos se ve en 4:3.' }
  }
  if (uso === 'ficha') {
    return { recorta: true, escritorio: ratio(4, 3), movil: ratio(4, 3), etiquetaEscritorio: 'En listas y tarjetas · 4:3', etiquetaMovil: 'En móvil · 4:3' }
  }
  switch (tipo) {
    case 'galeria': {
      const cols = Number(design.columnas) || 3
      const fija = deTexto(design.proporcion)
      if (fija) {
        const t = `${design.proporcion}`
        return { recorta: true, escritorio: fija, movil: fija, etiquetaEscritorio: `Así se verá en escritorio · ${t}`, etiquetaMovil: `En móvil · ${t}` }
      }
      const ancho = (ESCRITORIO - 2 * MARGEN_E.escritorio - (cols - 1) * 18) / cols
      return { recorta: true, escritorio: ratio(ancho, 400), movil: ratio(4, 3), etiquetaEscritorio: `Así se verá en escritorio · ${cols} columnas`, etiquetaMovil: 'En móvil · 4:3' }
    }
    case 'imagen_ancha': {
      const altura = design.altura ?? 'media'
      if (altura === 'foto') return { recorta: false, nota: 'Con la altura «la de la foto», la imagen se ve entera: no hay recorte.' }
      const altos = { baja: [345.6, 200], media: [432, 240], alta: [518.4, 260] }[altura] ?? [432, 240]
      return { recorta: true, escritorio: ratio(ESCRITORIO, altos[0]), movil: ratio(MOVIL, altos[1]), etiquetaEscritorio: `Así se verá en escritorio · altura ${altura}`, etiquetaMovil: 'En móvil' }
    }
    case 'texto_imagen': {
      const p = design.proporcion ?? '17:10'
      const r = deTexto(p) ?? ratio(17, 10)
      return { recorta: true, escritorio: r, movil: r, etiquetaEscritorio: `Así se verá en escritorio · ${p}`, etiquetaMovil: `En móvil · ${p}` }
    }
    case 'pildoras':
      return {
        recorta: true,
        escritorio: ratio((ESCRITORIO - 2 * MARGEN_E.escritorio - 3 * 28) / 4, 250),
        movil: ratio(MOVIL - 2 * MARGEN_E.movil, 148),
        etiquetaEscritorio: 'Así se verá en escritorio · píldora',
        etiquetaMovil: 'En móvil',
        nota: 'La foto va oscurecida para que el texto blanco se lea.',
      }
    case 'ficha_trabajo':
      return { recorta: true, escritorio: ratio(16, 9), movil: ratio(16, 9), etiquetaEscritorio: 'Así se verá en escritorio · 16:9', etiquetaMovil: 'En móvil · 16:9' }
    case 'logos':
    case 'portada_logo':
    case 'pie':
      return { recorta: false, nota: 'Los logos se ven siempre enteros: no tienen encuadre.' }
    default:
      if (clave === 'logo') return { recorta: false, nota: 'Los logos se ven siempre enteros: no tienen encuadre.' }
      return { recorta: true, escritorio: ratio(4, 3), movil: ratio(4, 3), etiquetaEscritorio: 'Así se verá en escritorio', etiquetaMovil: 'En móvil' }
  }
}

// Qué elemento de los ajustes finos es la imagen de cada tipo de sección.
const ELEMENTO_IMAGEN = { galeria: 'imagenes', pildoras: 'pildoras', imagen_ancha: 'imagen', texto_imagen: 'imagen' }
// Ancho de la caja de la foto a 1440 y a 390 (para pasar un alto fijo a proporción).
const ANCHO_CAJA = {
  imagen_ancha: { escritorio: ESCRITORIO, movil: MOVIL },
  texto_imagen: { escritorio: (ESCRITORIO - 2 * MARGEN_E.escritorio - 72) / 2, movil: MOVIL - 2 * MARGEN_E.movil },
  pildoras: { escritorio: (ESCRITORIO - 2 * MARGEN_E.escritorio - 3 * 28) / 4, movil: MOVIL - 2 * MARGEN_E.movil },
}

/**
 * Cómo se ve un campo de imagen en la web, con la proporción o el alto que le
 * hayan dado los ajustes finos (design.finos): manda sobre la de Diseño.
 * @param {{ tipo?: string, design?: object, clave?: string, uso?: string }} p
 * @returns {{ recorta: boolean, escritorio?: {ancho,alto}, movil?: {ancho,alto},
 *             etiquetaEscritorio?: string, etiquetaMovil?: string, nota?: string }}
 *   recorta = false: la foto se ve entera (logos), no tiene encuadre.
 */
export function proporcionesDe(p = {}) {
  const base = proporcionesBase(p)
  const elemento = p.uso ? null : ELEMENTO_IMAGEN[p.tipo]
  if (!elemento || !p.design?.finos) return base
  const tam = tamanoImagenDe(normalizarFinos(p.tipo, p.design.finos), elemento)
  if (!tam.escritorio && !tam.movil) return base
  const r = { ...base, recorta: true, nota: [base.recorta ? base.nota : null, 'Tamaño ajustado en «Ajustes finos».'].filter(Boolean).join(' ') }
  for (const d of ['escritorio', 'movil']) {
    const t = tam[d]
    if (!t) continue
    const clave = d === 'escritorio' ? 'etiquetaEscritorio' : 'etiquetaMovil'
    const nombre = d === 'escritorio' ? 'Así se verá en escritorio' : 'En móvil'
    if (t.proporcion) {
      r[d] = deTexto(t.proporcion)
      r[clave] = `${nombre} · ${t.proporcion} (ajuste fino)`
    } else {
      const cols = Number(p.design?.columnas) || 3
      const anchoGaleria = { escritorio: (ESCRITORIO - 2 * MARGEN_E.escritorio - (cols - 1) * 18) / cols, movil: MOVIL - 2 * MARGEN_E.movil }
      const ancho = p.tipo === 'galeria' ? anchoGaleria[d] : (ANCHO_CAJA[p.tipo]?.[d] ?? REFERENCIA_ANCHO[d])
      r[d] = ratio(ancho, t.alto)
      r[clave] = `${nombre} · alto ${t.alto} px (ajuste fino)`
    }
  }
  if (!r.escritorio) r.escritorio = base.escritorio ?? r.movil
  if (!r.movil) r.movil = base.movil ?? r.escritorio
  return r
}
const REFERENCIA_ANCHO = { escritorio: ESCRITORIO, movil: MOVIL }
