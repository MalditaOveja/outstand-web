// Ordenar arrastrando por el asa (⠿) de cada elemento: secciones del editor y
// árbol de páginas. Funciona con ratón, lápiz y dedo (eventos «pointer»).
// Mientras se arrastra, el elemento sigue al puntero y una línea marca dónde
// caerá; Escape lo cancela. Con el teclado se ordena con los botones ↑ ↓, que
// siguen estando (por eso el asa no recibe el foco).
import { useCallback, useEffect, useRef, useState } from 'react'
import { indiceDestino, moverA } from '../arrastre.js'

/** Lo que se mueve el puntero antes de que cuente como arrastrar (px). */
const UMBRAL = 4

/**
 * @param {object} p
 * @param {string[]} p.ids                    orden actual
 * @param {(ids: string[], id: string) => void} p.alSoltar   el orden nuevo (solo si cambia)
 * @param {boolean} [p.desactivado]
 */
export function useArrastre({ ids, alSoltar, desactivado = false }) {
  const contenedor = useRef(null)
  const datos = useRef(null)
  const [estado, setEstado] = useState(null) // { id, dy, destino, otros }
  const idsRef = useRef(ids)
  idsRef.current = ids
  const alSoltarRef = useRef(alSoltar)
  alSoltarRef.current = alSoltar

  const terminar = useCallback((soltar) => {
    const d = datos.current
    datos.current = null
    setEstado(null)
    if (!d) return
    window.removeEventListener('pointermove', d.mover)
    window.removeEventListener('pointerup', d.subir)
    window.removeEventListener('pointercancel', d.cancelar)
    window.removeEventListener('keydown', d.tecla, true)
    document.body.classList.remove('op-arrastrando')
    if (soltar && d.activo && d.destino !== null) {
      const nuevo = moverA(idsRef.current, d.id, d.destino)
      if (nuevo.some((x, i) => x !== idsRef.current[i])) alSoltarRef.current(nuevo, d.id)
    }
  }, [])

  useEffect(() => () => terminar(false), [terminar])

  const empezar = useCallback((e, id) => {
    if (desactivado || (e.button !== undefined && e.button !== 0) || !contenedor.current) return
    const lista = idsRef.current
    const desde = lista.indexOf(id)
    if (desde === -1) return
    e.preventDefault()
    const elementos = lista.map((x) => contenedor.current.querySelector(`[data-arrastre="${x}"]`))
    if (elementos.some((el) => !el)) return
    const cajas = elementos.map((el) => el.getBoundingClientRect())
    const otrasCajas = cajas.filter((_, i) => i !== desde)
    const otros = lista.filter((x) => x !== id)
    const d = { id, inicio: e.clientY, activo: false, destino: null }
    d.mover = (ev) => {
      const dy = ev.clientY - d.inicio
      if (!d.activo && Math.abs(dy) < UMBRAL) return
      if (!d.activo) {
        d.activo = true
        document.body.classList.add('op-arrastrando')
        window.getSelection?.()?.removeAllRanges()
      }
      // Cae donde está el puntero (también con elementos altos, como la sección elegida).
      d.destino = indiceDestino(otrasCajas, ev.clientY)
      setEstado({ id, dy, destino: d.destino, otros })
    }
    d.subir = () => terminar(true)
    d.cancelar = () => terminar(false)
    d.tecla = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); terminar(false) } }
    datos.current = d
    try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch { /* sin captura: se sigue en window */ }
    window.addEventListener('pointermove', d.mover)
    window.addEventListener('pointerup', d.subir)
    window.addEventListener('pointercancel', d.cancelar)
    window.addEventListener('keydown', d.tecla, true)
  }, [desactivado, terminar])

  /** Atributos del asa de un elemento. */
  const asa = (id, nombre) => ({
    className: `op-asa${desactivado ? ' op-asa--desactivada' : ''}`,
    'aria-hidden': 'true',
    title: desactivado ? undefined : `Arrastra para mover${nombre ? ` «${nombre}»` : ''} (con el teclado, usa ↑ ↓)`,
    onPointerDown: (e) => empezar(e, id),
    // Sin esto, al arrastrar con el ratón se seleccionaría el texto de la lista.
    onMouseDown: (e) => e.preventDefault(),
    'data-asa': id,
  })

  /** Atributos de cada elemento de la lista (data-arrastre y, al moverse, su desplazamiento). */
  const elemento = (id) => (estado?.id === id ? { 'data-arrastre': id, style: { transform: `translateY(${estado.dy}px)` } } : { 'data-arrastre': id })

  /** Clases que añadir a un elemento mientras se arrastra: el que se mueve y la línea de destino. */
  const clase = (id) => {
    if (!estado) return ''
    if (estado.id === id) return ' op-arrastre--moviendo'
    const i = estado.otros.indexOf(id)
    let c = ''
    if (i === estado.destino) c += ' op-arrastre--antes'
    if (estado.destino === estado.otros.length && i === estado.otros.length - 1) c += ' op-arrastre--despues'
    return c
  }

  return { contenedor, asa, elemento, clase, arrastrando: estado?.id ?? null }
}

/** El asa (seis puntos), como un span: se arrastra con el puntero, no se enfoca. */
export function Asa(props) {
  return (
    <span {...props}>
      <svg viewBox="0 0 12 18" width="12" height="18" focusable="false" aria-hidden="true">
        {[3, 9].map((x) => [3, 9, 15].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
      </svg>
    </span>
  )
}
