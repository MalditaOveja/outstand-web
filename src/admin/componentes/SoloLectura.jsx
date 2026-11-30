// Solo lectura (turno de edición, parte B; tableros T1 a T4). Mientras otra
// pestaña tiene el turno de una página o un bloque, su editor se puede mirar
// pero no cambiar:
//  - los componentes leen useSoloLectura() y quitan sus botones de editar
//    (asas, ojos, «⋯», «Añadir sección», deshacer, «Cambiar imagen», la barra
//    del editor de texto, los − y + de los ajustes finos…);
//  - los campos siguen ahí y se recorren con Tab, de solo lectura y con la
//    frase de la banda como descripción (camposSoloLectura);
//  - escribir, pegar, cortar, soltar algo, arrastrar y los atajos (Ctrl+Z…)
//    no hacen nada (los para <SoloLectura> antes de que lleguen) y el lector
//    de pantalla lo oye una sola vez seguida: «Solo lectura: Mireia está editando «Stands».»
//  - elegir sección, cambiar de pestaña, de idioma y de dispositivo sigue igual.
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'

const Contexto = createContext(null)

/** Entre dos avisos «Solo lectura: …» al lector de pantalla tienen que pasar 10 s sin intentos. */
export const PAUSA_AVISO_MS = 10_000

/** null fuera de un editor o con el turno; si no, { activo: true, frase, idFrase, avisar }. */
export function useSoloLectura() {
  const c = useContext(Contexto)
  return c?.activo ? c : null
}

/**
 * Props para un campo de solo lectura (input, textarea, select…): lo dice al
 * lector de pantalla y añade la frase de la banda a su descripción.
 * @param {object|null} sl  useSoloLectura()
 * @param {string} [describe]  su aria-describedby de antes
 * @param {{ nativo?: boolean }} [o]  nativo: input o textarea (tienen readOnly)
 */
export function camposSoloLectura(sl, describe, { nativo = true } = {}) {
  if (!sl) return describe ? { 'aria-describedby': describe } : {}
  return {
    ...(nativo ? { readOnly: true } : {}),
    'aria-readonly': true,
    'aria-describedby': [describe, sl.idFrase].filter(Boolean).join(' '),
  }
}

const EDITABLE = 'input, textarea, select, [contenteditable], [role="textbox"]'
const TECLAS_QUE_CAMBIAN = new Set(['Backspace', 'Delete', 'Enter'])

/** ¿Esta pulsación cambiaría algo (escribir, borrar, deshacer, pegar o cortar)? */
export function esIntento(e) {
  const mod = e.ctrlKey || e.metaKey
  const k = (e.key ?? '').toLowerCase()
  if (mod && !e.altKey && ['z', 'y', 'v', 'x'].includes(k)) return true
  const enCampo = e.target?.closest?.(EDITABLE)
  if (!enCampo || enCampo.tagName === 'SELECT') return false
  if (enCampo.type === 'checkbox' || enCampo.type === 'radio') return false
  // Dentro de un campo, los atajos de formato (Ctrl+B, Ctrl+K…) tampoco; copiar y seleccionar todo, sí.
  if (mod && !e.altKey && k.length === 1 && !['c', 'a'].includes(k)) return true
  if (TECLAS_QUE_CAMBIAN.has(e.key)) return enCampo.tagName !== 'INPUT' || e.key !== 'Enter'
  return !mod && !e.altKey && typeof e.key === 'string' && e.key.length === 1
}

/**
 * Envuelve un editor. Con `activo`, para los intentos de cambiar algo y avisa
 * al lector de pantalla; al pasar a solo lectura lo anuncia («Solo lectura.
 * Mireia está editando «Stands» desde las 10:42.») y, si el foco estaba en algo
 * que desaparece, lo lleva a `foco` (la banda).
 * `edicion` (useEdicion): mientras dure, no cambia ni deshace nada (cada intento avisa).
 * @param {{ activo: boolean, frase?: string, intento?: string, alAbrir?: string, foco?: string, edicion?: object, children: any }} p
 */
export function SoloLectura({ activo, frase = '', intento = '', alAbrir = '', foco, edicion, children }) {
  const idFrase = useId()
  const [anuncio, setAnuncio] = useState('')
  const ultimo = useRef(0)
  const ref = useRef({ intento, activo })
  ref.current = { intento, activo }

  const decir = useCallback((texto) => {
    // Vaciar y volver a poner: el lector de pantalla lo lee aunque sea el mismo texto.
    setAnuncio('')
    setTimeout(() => setAnuncio(texto), 30)
  }, [])

  /** Un intento de cambiar algo: se avisa una vez (otra solo tras 10 s sin intentos). */
  const avisar = useCallback(() => {
    if (!ref.current.activo) return
    const ahora = Date.now()
    const antes = ultimo.current
    ultimo.current = ahora
    if (ahora - antes < PAUSA_AVISO_MS) return
    decir(ref.current.intento)
  }, [decir])

  const antes = useRef(false)
  useEffect(() => {
    const venia = antes.current
    antes.current = activo
    if (!activo) {
      setAnuncio('')
      ultimo.current = 0
      if (!venia) return undefined
      // Al volver a editar, si el foco se ha quedado sin sitio, va al nombre de la pantalla.
      const t = setTimeout(() => {
        const a = document.activeElement
        if (!a || a === document.body) document.querySelector('[data-titulo-pantalla]')?.focus()
      }, 0)
      return () => clearTimeout(t)
    }
    if (alAbrir) decir(alAbrir)
    // Si el foco estaba en algo que ya no está (un asa, deshacer…), va a la banda.
    const t = setTimeout(() => {
      const a = document.activeElement
      if ((!a || a === document.body) && foco) document.getElementById(foco)?.focus()
    }, 0)
    return () => clearTimeout(t)
  }, [activo]) // eslint-disable-line react-hooks/exhaustive-deps

  const bloquear = edicion?.bloquear
  useEffect(() => {
    if (!bloquear) return undefined
    bloquear(activo ? avisar : null)
    return () => bloquear(null)
  }, [bloquear, activo, avisar])

  const valor = useMemo(() => ({ activo, frase, idFrase, avisar }), [activo, frase, idFrase, avisar])

  const parar = (e) => {
    if (!activo) return
    e.preventDefault()
    e.stopPropagation()
    avisar()
  }
  const teclas = (e) => { if (activo && esIntento(e)) parar(e) }

  return (
    <Contexto.Provider value={valor}>
      <div className="op-solo-lectura" data-solo-lectura={activo ? 'true' : undefined}
        onKeyDownCapture={teclas} onPasteCapture={parar} onCutCapture={parar} onDropCapture={parar}
        onDragStartCapture={parar} onBeforeInputCapture={parar}>
        {children}
        {activo ? <span id={idFrase} hidden>{frase}</span> : null}
        <span className="op-oculto" role="status" aria-live="polite" data-solo-lectura-anuncio>{anuncio}</span>
      </div>
    </Contexto.Provider>
  )
}
