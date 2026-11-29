// Ventana modal con las reglas del anexo 02 (B.2):
// - se cierra con Escape y con un clic en el fondo SOLO si el clic empieza y
//   termina en el fondo (seleccionar texto y soltar fuera no la cierra);
// - el foco entra en la ventana, no sale de ella con Tab y vuelve al botón que
//   la abrió al cerrarla.
import { useEffect, useId, useRef } from 'react'
import { vigilanteFondo, cierraConTecla, siguienteFoco } from '../modal.js'
import { BotonAyuda } from './Ayuda.jsx'

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * `ayuda`: apartado del manual de la ventana (las ventanas grandes, manual/indice.js AYUDA_VENTANA).
 * Su «?» abre el manual en otra pestaña, para no cerrar la ventana.
 */
export default function Modal({ titulo, subtitulo, alCerrar, children, pie, ancho = 'normal', ayuda, ...resto }) {
  const id = useId()
  const caja = useRef(null)
  const vigilante = useRef(vigilanteFondo())
  const cerrar = useRef(alCerrar)
  cerrar.current = alCerrar

  useEffect(() => {
    const anterior = document.activeElement
    const primero = caja.current?.querySelector('[data-autofoco]') ?? caja.current?.querySelector(ENFOCABLES)
    ;(primero ?? caja.current)?.focus()
    const alTeclear = (e) => {
      if (cierraConTecla(e.key)) {
        e.preventDefault()
        cerrar.current?.()
        return
      }
      if (e.key !== 'Tab' || !caja.current) return
      const lista = [...caja.current.querySelectorAll(ENFOCABLES)]
      const i = siguienteFoco(lista.indexOf(document.activeElement), lista.length, e.shiftKey)
      if (i >= 0) {
        e.preventDefault()
        lista[i].focus()
      }
    }
    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('keydown', alTeclear)
      if (anterior && typeof anterior.focus === 'function' && document.contains(anterior)) anterior.focus()
    }
  }, [])

  return (
    <div
      className="op-modal-fondo"
      onMouseDown={(e) => vigilante.current.abajo(e.target === e.currentTarget)}
      onMouseUp={(e) => { if (vigilante.current.arriba(e.target === e.currentTarget)) alCerrar?.() }}
    >
      <div ref={caja} className={`op-modal op-modal--${ancho}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}
        aria-describedby={subtitulo ? `${id}-s` : undefined} tabIndex={-1} {...resto}>
        <div className="op-modal__cabecera">
          <div className="op-modal__titulos">
            <h2 id={`${id}-t`} className="op-modal__titulo">{titulo}</h2>
            {subtitulo ? <p id={`${id}-s`} className="op-modal__subtitulo">{subtitulo}</p> : null}
          </div>
          {ayuda ? <BotonAyuda apartado={ayuda} nombre={typeof titulo === 'string' ? titulo : undefined} enPestana /> : null}
          <button type="button" className="op-boton op-boton--icono" onClick={alCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div className="op-modal__cuerpo">{children}</div>
        {pie ? <div className="op-modal__pie">{pie}</div> : null}
      </div>
    </div>
  )
}
