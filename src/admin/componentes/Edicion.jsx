// Guardado automático y deshacer / rehacer de una pantalla del panel (§3.0).
//
// useEdicion() reúne los guardadores de la pantalla (uno por sección, bloque o
// ajustes de página; src/admin/guardado.js) y su historial (src/admin/historial.js):
//  - cambiar(clave, valor, …): lo cambia en pantalla al momento, lo guarda 1,5 s
//    después de dejar de escribir y lo apunta en el historial;
//  - Ctrl+Z deshace y Ctrl+Mayús+Z (o Ctrl+Y) rehace; también con los botones;
//  - antes de salir de la pantalla se guarda lo pendiente; si algo no se ha
//    podido guardar (conflicto o error), se pregunta antes de salir.
// <BarraEdicion> enseña los botones y el aviso «Guardando…» → «Guardado».
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import { crearGuardador, estadoConjunto, ESPERA_GUARDADO } from '../guardado.js'
import { crearHistorial } from '../historial.js'

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')
export const TECLA = MAC ? '⌘' : 'Ctrl'

/** ¿Hay una ventana (modal) abierta? Entonces los atajos no hacen nada. */
const hayModal = () => Boolean(document.querySelector('[aria-modal="true"]'))

/**
 * @param {object} [o]
 * @param {(href: string) => boolean} [o.mismaPantalla]  si un cambio de dirección es dentro de la misma pantalla
 */
export function useEdicion({ mismaPantalla } = {}) {
  const { registrarSalida, esperaGuardado } = usePanel()
  const espera = esperaGuardado ?? ESPERA_GUARDADO
  const historial = useMemo(() => crearHistorial({ pausa: espera }), [espera])
  const registro = useRef(new Map())
  const [vuelta, setVuelta] = useState(0)
  const [aviso, setAviso] = useState(null) // { texto, tono }
  const refrescar = useCallback(() => setVuelta((v) => v + 1), [])
  const mismaRef = useRef(mismaPantalla)
  mismaRef.current = mismaPantalla
  // Solo lectura (turno de edición): mientras otra pestaña tiene el turno, no
  // se cambia ni se deshace nada; cada intento llama a esta función (el aviso).
  const bloqueo = useRef(null)
  const bloquear = useCallback((avisar) => { bloqueo.current = avisar ?? null }, [])

  useEffect(() => historial.suscribir(refrescar), [historial, refrescar])

  const lista = () => [...registro.current.values()]
  const ya = useCallback(() => Promise.all(lista().map((g) => g.ya())), [])

  /** El guardador de `clave` (lo crea la primera vez con lo que devuelva `crear`). */
  const guardador = useCallback((clave, crear) => {
    let g = registro.current.get(clave)
    if (!g) {
      g = crearGuardador({ espera, ...crear() })
      g.suscribir(refrescar)
      registro.current.set(clave, g)
    }
    return g
  }, [espera, refrescar])

  const existente = useCallback((clave) => registro.current.get(clave) ?? null, [])

  /**
   * Un cambio hecho en pantalla.
   * @param {string} clave
   * @param {any} nuevo
   * @param {{ etiqueta: string, inmediato?: boolean, agrupar?: boolean, alAplicar?: () => void }} o
   *        alAplicar: al deshacer o rehacer (p. ej. volver a elegir esa sección)
   */
  const cambiar = useCallback((clave, nuevo, { etiqueta, inmediato = false, agrupar = !inmediato, alAplicar } = {}) => {
    if (bloqueo.current) { bloqueo.current(); return }
    const g = registro.current.get(clave)
    if (!g) return
    const antes = g.valor
    g.cambiar(nuevo, { inmediato })
    historial.valor({
      clave, antes, despues: nuevo, etiqueta, agrupar,
      aplicar: (v) => {
        alAplicar?.()
        registro.current.get(clave)?.cambiar(v, { inmediato })
      },
    })
  }, [historial])

  /** Quita una cosa (al borrarla): su guardador y sus pasos del historial. */
  const olvidar = useCallback((clave) => {
    registro.current.get(clave)?.parar()
    registro.current.delete(clave)
    historial.olvidar(clave)
  }, [historial])

  /** «Recargar» tras un conflicto: se descartan lo de pantalla y sus pasos. */
  const recargar = useCallback((clave) => {
    registro.current.get(clave)?.recargar()
    historial.olvidar(clave)
  }, [historial])

  /**
   * Empieza de cero (después de «Descartar cambios»): sin guardadores y con el
   * historial vacío, porque deshacer no puede devolver lo descartado.
   */
  const reiniciar = useCallback(() => {
    for (const g of registro.current.values()) g.parar()
    registro.current.clear()
    historial.vaciar()
    setAviso(null)
    refrescar()
  }, [historial, refrescar])

  const anunciar = (texto, tono = 'ok') => setAviso({ texto, tono, t: Date.now() })
  const mover = useCallback(async (sentido) => {
    if (bloqueo.current) { bloqueo.current(); return }
    const puede = sentido === 'deshacer' ? historial.puedeDeshacer : historial.puedeRehacer
    if (!puede) return
    try {
      const paso = await (sentido === 'deshacer' ? historial.deshacer() : historial.rehacer())
      if (paso) anunciar(`${sentido === 'deshacer' ? 'Deshecho' : 'Rehecho'}: ${paso.etiqueta}`)
    } catch (e) {
      anunciar(`No se ha podido ${sentido}: ${e?.message || 'ha cambiado algo mientras tanto'}`, 'error')
    }
  }, [historial])
  const deshacer = useCallback(() => mover('deshacer'), [mover])
  const rehacer = useCallback(() => mover('rehacer'), [mover])

  // El aviso «Deshecho: …» se va solo.
  useEffect(() => {
    if (!aviso) return undefined
    const t = setTimeout(() => setAviso(null), aviso.tono === 'error' ? 8000 : 3000)
    return () => clearTimeout(t)
  }, [aviso])

  // Atajos de teclado: Ctrl+Z, Ctrl+Mayús+Z y Ctrl+Y (⌘ en Mac).
  useEffect(() => {
    const alPulsar = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || hayModal()) return
      const k = e.key.toLowerCase()
      const sentido = k === 'z' ? (e.shiftKey ? 'rehacer' : 'deshacer') : k === 'y' && !e.shiftKey ? 'rehacer' : null
      if (!sentido) return
      if (bloqueo.current) { e.preventDefault(); bloqueo.current(); return }
      const puede = sentido === 'deshacer' ? historial.puedeDeshacer : historial.puedeRehacer
      // Si no hay nada en el historial, el navegador hace lo suyo (p. ej. dentro de un campo).
      if (!puede) return
      e.preventDefault()
      mover(sentido)
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [historial, mover])

  // Al salir: dentro de la misma pantalla (otra sección, otra pestaña) se
  // guarda ya; a otra pantalla, también, y si algo no se ha podido guardar se pregunta.
  useEffect(() => {
    registrarSalida?.((href) => {
      const fase = estadoConjunto(lista()).fase
      const misma = href && mismaRef.current?.(href)
      if (!misma && ['conflicto', 'error', 'invalido'].includes(fase)
        && !window.confirm('Hay cambios que no se han podido guardar. Si sales ahora, se perderán. ¿Salir igualmente?')) return false
      ya()
      return true
    })
    const antesDeCerrar = (e) => {
      if (lista().some((g) => g.pendiente)) {
        ya()
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', antesDeCerrar)
    return () => { registrarSalida?.(null); window.removeEventListener('beforeunload', antesDeCerrar) }
  }, [registrarSalida, ya])

  // Al cerrar la pantalla, lo pendiente se guarda (sin esperar a la pausa).
  useEffect(() => () => {
    for (const g of registro.current.values()) g.ya().finally(() => g.parar())
  }, [])

  /** ¿Está todo guardado? (nada pendiente ni con error: lo pregunta el turno al cederlo). */
  const todoGuardado = useCallback(() => lista().every((g) => !g.pendiente && !['error', 'conflicto', 'invalido', 'recargando'].includes(g.estado.fase)), [])

  const estado = estadoConjunto(lista())
  return {
    vuelta, estado, aviso, historial, guardador, existente, cambiar, olvidar, recargar, reiniciar, deshacer, rehacer, ya,
    bloquear, todoGuardado,
    reintentar: () => Promise.all(lista().filter((g) => g.estado.fase === 'error').map((g) => g.reintentar())),
    anunciar,
  }
}

/** Botones Deshacer y Rehacer y el aviso del guardado. */
export function BarraEdicion({ edicion }) {
  const { historial, estado, aviso } = edicion
  const sigD = historial.siguienteDeshacer
  const sigR = historial.siguienteRehacer
  return (
    <div className="op-edicion" role="group" aria-label="Guardado y deshacer">
      <EstadoGuardado estado={estado} alReintentar={edicion.reintentar} />
      <div className="op-edicion__botones">
        <button type="button" className="op-boton op-boton--icono op-edicion__boton" onClick={edicion.deshacer} disabled={!historial.puedeDeshacer}
          title={sigD ? `Deshacer: ${sigD} (${TECLA}+Z)` : `Deshacer (${TECLA}+Z)`} aria-label={sigD ? `Deshacer: ${sigD}` : 'Deshacer'} aria-keyshortcuts="Control+Z Meta+Z">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
        </button>
        <button type="button" className="op-boton op-boton--icono op-edicion__boton" onClick={edicion.rehacer} disabled={!historial.puedeRehacer}
          title={sigR ? `Rehacer: ${sigR} (${TECLA}+Mayús+Z)` : `Rehacer (${TECLA}+Mayús+Z)`} aria-label={sigR ? `Rehacer: ${sigR}` : 'Rehacer'} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
        </button>
      </div>
      <span className={`op-edicion__aviso${aviso?.tono === 'error' ? ' op-edicion__aviso--error' : ''}`} role="status" aria-live="polite">{aviso?.texto ?? ''}</span>
    </div>
  )
}

const TEXTOS_FASE = {
  nada: 'Sin cambios',
  guardando: 'Guardando…',
  guardado: 'Guardado',
  invalido: 'No se ha guardado: revisa lo marcado',
  error: 'No se ha guardado',
  conflicto: 'Sin guardar: otra persona ha cambiado esto',
}

/** «Guardando…» → «Guardado» (y los avisos cuando algo no se guarda). */
export function EstadoGuardado({ estado, alReintentar }) {
  const { fase } = estado
  return (
    <span className={`op-guardado op-guardado--${fase}`}>
      <span className="op-guardado__punto" aria-hidden="true" />
      <span role="status" aria-live="polite" className="op-guardado__texto">{TEXTOS_FASE[fase]}</span>
      {fase === 'error' ? <button type="button" className="op-boton op-boton--mini" onClick={alReintentar}>Reintentar</button> : null}
    </span>
  )
}
