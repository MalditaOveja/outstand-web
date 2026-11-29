// Manual dentro del panel (decisión 23; fase 3, parte 6).
// Aquí irán los apartados del manual, uno por pantalla. Mientras esté vacío,
// el botón «?» de las pantallas no se enseña (lo que aún no existe no está a la vista).

/** @type {Record<string, { titulo: string }>} apartado → datos */
export const APARTADOS = {}

/** ¿Tiene el manual este apartado? */
export const hayApartado = (clave) => Object.prototype.hasOwnProperty.call(APARTADOS, clave)
