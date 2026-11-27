// Regla de los modales del anexo 02 (B.2): se cierran con Escape y con un clic
// en el fondo SOLO si el clic empieza y termina en el fondo. Así, seleccionar
// texto dentro del modal y soltar el ratón fuera no lo cierra.
// JavaScript puro (lo usa Modal.jsx y se prueba sin navegador).

/**
 * Vigilante de clics en el fondo del modal.
 * @returns {{ abajo(enFondo: boolean): void, arriba(enFondo: boolean): boolean }}
 *   `arriba` devuelve true si hay que cerrar.
 */
export function vigilanteFondo() {
  let empezoEnFondo = false
  return {
    abajo(enFondo) {
      empezoEnFondo = enFondo === true
    },
    arriba(enFondo) {
      const cerrar = empezoEnFondo && enFondo === true
      empezoEnFondo = false
      return cerrar
    },
  }
}

/** ¿Esta tecla cierra el modal? */
export const cierraConTecla = (tecla) => tecla === 'Escape' || tecla === 'Esc'

/**
 * Siguiente elemento enfocable al pulsar Tab dentro del modal (el foco no sale
 * de él). Devuelve el índice al que hay que ir, o -1 si no hay que hacer nada.
 * @param {number} actual  índice del elemento con el foco (-1 si ninguno)
 * @param {number} total   número de elementos enfocables
 * @param {boolean} atras  Mayús+Tab
 */
export function siguienteFoco(actual, total, atras) {
  if (total <= 0) return -1
  if (atras) return actual <= 0 ? total - 1 : -1
  return actual === total - 1 || actual < 0 ? 0 : -1
}
