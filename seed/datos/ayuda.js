// Pequeñas ayudas para escribir los datos iniciales sin repetir estructura.
import medios from '../medios/medios.json' with { type: 'json' }

/** Texto en español: es('Hola') → { es: 'Hola' }. */
export const es = (texto) => ({ es: texto })

/** Párrafos en HTML sencillo (tipo «rico»): p('Uno', 'Dos') → { es: '<p>Uno</p><p>Dos</p>' }. */
export const p = (...parrafos) => ({ es: parrafos.map((t) => `<p>${t}</p>`).join('') })

const LOREM = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
  'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.',
  'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
]

/** Texto de relleno de n frases (decisión 8: lo que falta va en «lorem ipsum»). */
export function lorem(frases = 2) {
  return Array.from({ length: frases }, (_, i) => LOREM[i % LOREM.length]).join(' ')
}

/** Lista con identificadores estables: items('ab', [..]) → [{ id: 'ab01', … }, …]. */
export function items(prefijo, lista) {
  return lista.map((item, i) => ({ id: `${prefijo}${String(i + 1).padStart(2, '0')}`, ...item }))
}

const porNombre = new Map(medios.map((m) => [m.nombre, m]))

/** Id de una imagen de seed/medios por su nombre. */
export function idMedio(nombre) {
  const m = porNombre.get(nombre)
  if (!m) throw new Error(`No existe la imagen «${nombre}» en seed/medios/medios.json`)
  return m.id
}

/** Campo de tipo «imagen» (§5.1). */
export function img(nombre, { x = 50, y = 50, zoom = 1 } = {}) {
  const m = porNombre.get(nombre)
  if (!m) throw new Error(`No existe la imagen «${nombre}» en seed/medios/medios.json`)
  return { media: m.id, x, y, zoom, decorativa: Boolean(m.decorativa) }
}

/** Enlace a una página de la web, guardado por id (§5.1). */
export const aPagina = (pageId, etiqueta) =>
  ({ tipo: 'pagina', page_id: pageId, ...(etiqueta ? { etiqueta: es(etiqueta) } : {}) })

export { medios }
