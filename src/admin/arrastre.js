// Ordenar arrastrando (secciones del editor y árbol de páginas). JavaScript
// puro: dónde cae lo que se arrastra y cómo queda el orden. Lo usa
// componentes/Arrastre.jsx y se prueba sin navegador (tests/web/arrastre.test.js).

/**
 * Posición de destino en la lista SIN el elemento que se arrastra.
 * @param {{ top: number, height: number }[]} cajas  las cajas de los demás elementos, en orden
 * @param {number} y  posición vertical del puntero
 * @returns {number}  0…cajas.length
 */
export function indiceDestino(cajas, y) {
  let i = 0
  for (const c of cajas) {
    if (y > c.top + c.height / 2) i++
    else break
  }
  return i
}

/** La lista con `id` movido a la posición `indice` (contada sin él). */
export function moverA(ids, id, indice) {
  const resto = ids.filter((x) => x !== id)
  if (resto.length === ids.length) return [...ids]
  const i = Math.max(0, Math.min(resto.length, indice))
  return [...resto.slice(0, i), id, ...resto.slice(i)]
}

/**
 * El orden de todas las hermanas cuando solo se reordena un grupo de ellas
 * (en el árbol, Inicio, los servicios, Trabajos, las otras páginas y el Blog
 * son hermanas, pero cada grupo se ordena por separado): los huecos que ocupa
 * el grupo se rellenan con su orden nuevo y las demás no se mueven.
 */
export function reordenarGrupo(hermanas, grupoNuevo) {
  const delGrupo = new Set(grupoNuevo)
  const cola = [...grupoNuevo]
  return hermanas.map((id) => (delGrupo.has(id) ? cola.shift() : id))
}

/** ¿Son iguales dos órdenes? */
export function mismoOrden(a, b) {
  return a.length === b.length && a.every((x, i) => x === b[i])
}
