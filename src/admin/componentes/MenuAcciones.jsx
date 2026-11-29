// Menú de acciones (botón «⋯» de cada sección y «Restablecer» de los ajustes
// finos). Patrón «menu button» de WAI-ARIA:
// - El botón lleva aria-haspopup="menu" y aria-expanded.
// - Al abrir, el foco va a la primera opción; ↑ ↓ (y Inicio, Fin) recorren las
//   opciones, Intro o Espacio eligen, Esc cierra y devuelve el foco al botón,
//   Tab cierra y sigue.
// - Un clic fuera lo cierra. Se dibuja con position: fixed para que no lo
//   recorte la lista (que tiene su propia barra de desplazamiento) y se abre
//   hacia arriba si abajo no cabe.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Icono } from './Iconos.jsx'

const cx = (...c) => c.filter(Boolean).join(' ')

/**
 * @param {{
 *   etiqueta: string,                     nombre del botón para el lector de pantalla («Más acciones de «3. Texto»»)
 *   contenido: import('react').ReactNode, lo que se ve en el botón
 *   opciones: Array<{ texto: string, icono?: string, alElegir: () => void, peligro?: boolean, separar?: boolean }>,
 *   className?: string,                   clase del botón
 *   alinear?: 'derecha' | 'izquierda',    borde del botón con el que se alinea el menú
 *   desactivado?: boolean,
 *   titulo?: string,
 * }} p
 */
export default function MenuAcciones({ etiqueta, contenido, opciones, className, alinear = 'derecha', desactivado = false, titulo }) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [pos, setPos] = useState(null)
  const boton = useRef(null)
  const menu = useRef(null)

  const cerrar = useCallback((devolverFoco = true) => {
    setAbierto(false)
    if (devolverFoco) boton.current?.focus()
  }, [])

  // Posición junto al botón (abajo; arriba si no cabe).
  useLayoutEffect(() => {
    if (!abierto || !boton.current) return
    const r = boton.current.getBoundingClientRect()
    const alto = menu.current?.offsetHeight ?? 0
    const abajo = window.innerHeight - r.bottom
    const arriba = alto && abajo < alto + 8 && r.top > abajo ? Math.max(8, r.top - alto - 4) : r.bottom + 4
    setPos(alinear === 'derecha' ? { top: arriba, right: Math.max(8, window.innerWidth - r.right) } : { top: arriba, left: Math.max(8, r.left) })
  }, [abierto, alinear])

  useEffect(() => {
    if (!abierto) return undefined
    menu.current?.querySelector('[role="menuitem"]')?.focus()
    const fuera = (e) => {
      if (menu.current?.contains(e.target) || boton.current?.contains(e.target)) return
      setAbierto(false)
    }
    const alMover = () => setAbierto(false)
    document.addEventListener('pointerdown', fuera, true)
    window.addEventListener('resize', alMover)
    window.addEventListener('scroll', alMover, true)
    return () => {
      document.removeEventListener('pointerdown', fuera, true)
      window.removeEventListener('resize', alMover)
      window.removeEventListener('scroll', alMover, true)
    }
  }, [abierto])

  const alTeclado = (e) => {
    const items = [...(menu.current?.querySelectorAll('[role="menuitem"]') ?? [])]
    const i = items.indexOf(document.activeElement)
    const ir = (n) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus() }
    if (e.key === 'ArrowDown') ir(i + 1)
    else if (e.key === 'ArrowUp') ir(i - 1)
    else if (e.key === 'Home') ir(0)
    else if (e.key === 'End') ir(items.length - 1)
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar() }
    else if (e.key === 'Tab') setAbierto(false)
  }

  return (
    <>
      <button ref={boton} type="button" className={cx('op-menu-acciones__boton', className)} aria-haspopup="menu" aria-expanded={abierto}
        aria-controls={abierto ? `${id}-menu` : undefined} aria-label={etiqueta} title={titulo} disabled={desactivado}
        onClick={() => setAbierto((v) => !v)}
        onKeyDown={(e) => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !abierto) { e.preventDefault(); setAbierto(true) } }}>
        {contenido}
      </button>
      {abierto ? (
        <div ref={menu} id={`${id}-menu`} role="menu" aria-label={etiqueta} className="op-menu-acciones" onKeyDown={alTeclado}
          style={pos ? { position: 'fixed', ...pos } : { position: 'fixed', visibility: 'hidden', top: 0, left: 0 }}>
          {opciones.map((o, i) => (
            <div key={o.texto} role="none" className={cx(o.separar && i > 0 && 'op-menu-acciones__separar')}>
              <button type="button" role="menuitem" tabIndex={-1} className={cx('op-menu-acciones__opcion', o.peligro && 'op-menu-acciones__opcion--peligro')}
                onClick={() => { cerrar(!o.sinDevolverFoco); o.alElegir() }}>
                {o.icono ? <Icono nombre={o.icono} tam={18} /> : null}
                <span>{o.texto}</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  )
}
