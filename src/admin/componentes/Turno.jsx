// Turno de edición (decisión 30) en los editores de página y de bloque global.
// La lógica está en src/admin/turno.js; aquí solo se engancha a React.
import { useEffect, useState } from 'react'
import { usePanel } from '../contexto.js'
import { crearTurno } from '../turno.js'

/**
 * Mientras el editor está abierto, lleva su turno: lo coge al abrir (si nadie
 * lo tiene), da señal cada 5 s y lo suelta al cerrar el editor o la pestaña.
 * Devuelve el último estado que ha dado la API (o null mientras llega).
 * @param {'pagina'|'bloque'} tipo
 * @param {string} id
 */
export function useTurno(tipo, id) {
  const { cliente } = usePanel()
  const [turno, setTurno] = useState(null)
  useEffect(() => {
    if (!id) return undefined
    const t = crearTurno({ cliente, tipo, id, alCambiar: setTurno })
    t.empezar()
    return () => { t.terminar() }
  }, [cliente, tipo, id])
  return turno
}
