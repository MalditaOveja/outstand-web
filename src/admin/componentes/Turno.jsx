// Turno de edición (decisión 30) en los editores de página y de bloque global.
// La lógica del turno está en src/admin/turno.js; aquí se engancha a React y
// se dibuja lo que se ve (parte B, tableros T1 a T4):
//  - la banda ámbar «Mireia está editando «Stands» desde las 10:42…» con
//    «Editar yo» (o «Editar aquí» si es otra pestaña de la misma persona);
//  - la confirmación de «Editar yo» (reglas B.2, foco en Cancelar);
//  - «Guardando lo que Mireia tenía a medias…» mientras la otra cede;
//  - los avisos: «Ahora editas tú «Stands».», «Mireia ha cerrado «Stands».
//    Ahora editas tú.» (verde) y, a quien pierde el turno, «Silvana ha tomado
//    el turno. Lo tuyo ya está guardado.» (role="alert", con «Entendido»).
// Quien tiene el turno y ve en su señal que alguien lo ha pedido, guarda lo
// pendiente (los guardadores de useEdicion) y lo suelta; su historial de
// deshacer se vacía, porque deshacer podría pisar lo que haga la otra.
// Mientras se mira, la página se pone al día cada 10 s; al coger el turno, también.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import { crearTurno, textosTurno, textoLibre, textoPerdido, SENAL_MS } from '../turno.js'
import Modal from './Modal.jsx'
import { Icono } from './Iconos.jsx'
import { Insignia } from './comun.jsx'

/** Cada cuánto se pone al día lo que se mira en solo lectura. */
export const ACTUALIZAR_MS = 10_000
/** Mientras se espera a que la otra pestaña ceda, se vuelve a pedir cada segundo (a los 15 s pasa igual). */
export const PEDIR_MS = 1000
/** Como mucho, lo que se espera a guardar lo pendiente antes de soltar el turno. */
export const ESPERA_GUARDAR_MS = 10_000

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Solo lleva el turno (sin nada visible): lo coge al abrir, da señal y lo suelta al cerrar.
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

/**
 * El turno de un editor con todo lo que se ve.
 * @param {object} o
 * @param {'pagina'|'bloque'} o.tipo
 * @param {string} o.id
 * @param {string} o.titulo        «Stands»
 * @param {object} o.edicion       useEdicion() del editor
 * @param {() => Promise<void>} o.actualizar  vuelve a leer la página o el bloque (sin «Cargando»)
 */
export function useTurnoEditor({ tipo, id, titulo, edicion, actualizar }) {
  // tiemposTurno: solo en las pruebas, para no esperar 5 s a cada señal.
  const { cliente, tiemposTurno } = usePanel()
  const tiempos = useMemo(() => ({ senal: SENAL_MS, actualizar: ACTUALIZAR_MS, pedir: PEDIR_MS, guardar: ESPERA_GUARDAR_MS, ...tiemposTurno }), [tiemposTurno])
  const [turno, setTurno] = useState(null)
  const [aviso, setAviso] = useState(null) // { tipo: 'ganado'|'libre'|'perdido', texto }
  const [confirmando, setConfirmando] = useState(false)
  const [esperando, setEsperando] = useState(false)
  const [cediendo, setCediendo] = useState(false)
  const [error, setError] = useState(null)
  // Si esta pestaña ya ha editado: solo entonces, al pasar a solo lectura, el foco puede ir a la banda.
  const [haEditado, setHaEditado] = useState(false)
  const t = useRef(null)
  const antes = useRef(null)
  const pedidoPorMi = useRef(false)
  const cedido = useRef(null) // { guardado } al soltarlo con «Editar yo» de la otra
  const enCesion = useRef(false)
  const inicioEspera = useRef(0)
  const ed = useRef(edicion)
  ed.current = edicion
  const act = useRef(actualizar)
  act.current = actualizar
  const tiemposRef = useRef(tiempos)
  tiemposRef.current = tiempos
  const datos = useRef({ tipo, titulo })
  datos.current = { tipo, titulo }

  useEffect(() => {
    if (!id) return undefined
    antes.current = null
    pedidoPorMi.current = false
    cedido.current = null
    enCesion.current = false
    setTurno(null); setAviso(null); setEsperando(false); setCediendo(false); setConfirmando(false); setError(null); setHaEditado(false)
    const turnoNuevo = crearTurno({ cliente, tipo, id, alCambiar: setTurno, intervalo: tiempos.senal })
    t.current = turnoNuevo
    turnoNuevo.empezar()
    return () => { turnoNuevo.terminar(); if (t.current === turnoNuevo) t.current = null }
  }, [cliente, tipo, id, tiempos.senal])

  /** Ceder: guardar lo pendiente y soltar (pasa a quien lo pidió). */
  const ceder = useCallback(async () => {
    if (enCesion.current) return
    enCesion.current = true
    setCediendo(true)
    try {
      await Promise.race([ed.current.ya(), esperar(tiemposRef.current.guardar)])
    } catch { /* lo dice todoGuardado */ }
    cedido.current = { guardado: ed.current.todoGuardado() }
    try {
      await t.current?.soltar()
    } catch {
      // Si no llega, el turno pasa igual a los 15 s.
    }
  }, [])

  // Lo que cambia con cada estado nuevo de la API.
  useEffect(() => {
    if (!turno) return
    const previo = antes.current
    antes.current = turno
    const { tipo: tp, titulo: ti } = datos.current
    if (turno.tuyo) {
      setHaEditado(true)
      if (previo && !previo.tuyo) {
        // Ahora editas tú: por «Editar yo» o porque la otra ha cerrado.
        const pedido = pedidoPorMi.current
        pedidoPorMi.current = false
        setEsperando(false)
        Promise.resolve(act.current?.()).catch(() => {}).finally(() => ed.current.reiniciar())
        setAviso(pedido
          ? { tipo: 'ganado', texto: textosTurno({ tipo: tp, titulo: ti, turno: previo }).ganado }
          : { tipo: 'libre', texto: textoLibre({ tipo: tp, titulo: ti, antes: previo }) })
      }
      if (turno.pedido && !enCesion.current) ceder()
      return
    }
    // Lo tiene otra pestaña.
    if (previo?.tuyo) {
      const guardado = cedido.current ? cedido.current.guardado : ed.current.todoGuardado()
      cedido.current = null
      enCesion.current = false
      setCediendo(false)
      ed.current.reiniciar()
      setAviso({ tipo: 'perdido', texto: textoPerdido({ tipo: tp, titulo: ti, quien: turno.de?.nombre, mismaPersona: turno.misma_persona, guardado }) })
    }
    // La petición ya no vale (otra pestaña lo ha pedido después): se deja de esperar.
    if (pedidoPorMi.current && !turno.esperando && Date.now() - inicioEspera.current > 3000) {
      pedidoPorMi.current = false
      setEsperando(false)
    }
  }, [turno, ceder])

  // Mientras se espera a que la otra ceda, se vuelve a pedir cada segundo.
  useEffect(() => {
    if (!esperando) return undefined
    const i = setInterval(() => { t.current?.pedir().catch(() => {}) }, tiempos.pedir)
    return () => clearInterval(i)
  }, [esperando, tiempos.pedir])

  const soloLectura = Boolean(turno && !turno.tuyo) || cediendo

  // Mientras se mira, la página se pone al día (sin mover nada).
  useEffect(() => {
    if (!turno || turno.tuyo) return undefined
    const i = setInterval(() => { Promise.resolve(act.current?.()).catch(() => {}) }, tiempos.actualizar)
    return () => clearInterval(i)
  }, [turno?.tuyo, Boolean(turno), tiempos.actualizar]) // eslint-disable-line react-hooks/exhaustive-deps

  // Un guardado rechazado (p. ej. sin turno): se pregunta enseguida quién lo tiene.
  const faseError = edicion.estado.fase === 'error'
  useEffect(() => { if (faseError) t.current?.senal() }, [faseError])

  // Los avisos verdes y «Ahora editas tú» se van solos; el de quien pierde el turno, con «Entendido».
  useEffect(() => {
    if (!aviso || aviso.tipo === 'perdido') return undefined
    const i = setTimeout(() => setAviso(null), 10_000)
    return () => clearTimeout(i)
  }, [aviso])

  const pedir = useCallback(async () => {
    setConfirmando(false)
    setError(null)
    pedidoPorMi.current = true
    inicioEspera.current = Date.now()
    setEsperando(true)
    try {
      await t.current?.pedir()
    } catch (e) {
      pedidoPorMi.current = false
      setEsperando(false)
      setError(e)
    }
  }, [])

  const textos = useMemo(() => textosTurno({ tipo, titulo, turno }), [tipo, titulo, turno])
  return {
    turno,
    soloLectura,
    textos,
    esperando,
    cediendo,
    error,
    aviso,
    /** A dónde va el foco si desaparece lo que lo tenía al pasar a solo lectura (T3.3): la banda. */
    foco: haEditado ? ID_BANDA : undefined,
    cerrarAviso: () => setAviso(null),
    confirmando,
    /** «Editar yo» pide confirmación; «Editar aquí» (misma persona), no. */
    editarYo: () => (turno?.misma_persona ? pedir() : setConfirmando(true)),
    cancelar: () => setConfirmando(false),
    confirmar: pedir,
  }
}

const ID_BANDA = 'op-turno-banda'

/** Insignia gris «Solo lectura» con candado (cabecera y formulario). */
export function InsigniaSoloLectura() {
  return <Insignia tono="gris"><span className="op-insignia__icono" aria-hidden="true"><Icono nombre="candado" tam={13} /></span>Solo lectura</Insignia>
}

/** Inicial de quien edita, en el círculo de la banda. */
const inicial = (nombre = '') => (nombre.trim()[0] ?? '·').toUpperCase()

/**
 * Lo que se ve del turno debajo de la cabecera: la banda (solo lectura o
 * esperando), el aviso verde al coger el turno, los avisos flotantes y la
 * confirmación de «Editar yo».
 */
export function BandaTurno({ turno: tt }) {
  const { turno, textos, esperando, aviso, soloLectura, cediendo, error } = tt
  const enBanda = soloLectura && !cediendo && turno && !turno.tuyo
  return (
    <>
      {/* A quien pierde el turno (T3.3 y T4): encima de la banda, hasta que pulsa «Entendido». */}
      {aviso?.tipo === 'perdido' ? (
        <div className="op-turno-aviso op-turno-aviso--fijo" role="alert">
          <span className="op-turno-aviso__ok" aria-hidden="true"><Icono nombre="ok" tam={20} /></span>
          <p>{aviso.texto}</p>
          <button type="button" className="op-boton op-turno-aviso__boton" onClick={() => {
            tt.cerrarAviso()
            setTimeout(() => document.getElementById(ID_BANDA)?.focus(), 0)
          }}>Entendido</button>
        </div>
      ) : null}
      {enBanda && esperando ? (
        <div className="op-turno" id={ID_BANDA} tabIndex={-1} role="status" aria-labelledby={`${ID_BANDA}-t`}>
          <span className="op-turno__inicial" aria-hidden="true">{inicial(turno.de?.nombre)}</span>
          <p className="op-turno__texto" id={`${ID_BANDA}-t`}><strong>{textos.esperando.fuerte}</strong> {textos.esperando.resto}</p>
          <span className="op-boton op-turno__boton op-turno__boton--espera" aria-disabled="true" aria-describedby={`${ID_BANDA}-t`}>
            <span className="op-turno__giro" aria-hidden="true" />{textos.boton}
          </span>
        </div>
      ) : enBanda ? (
        <div className="op-turno" id={ID_BANDA} tabIndex={-1} role="region" aria-labelledby={`${ID_BANDA}-t`}>
          <span className="op-turno__inicial" aria-hidden="true">{inicial(turno.de?.nombre)}</span>
          <p className="op-turno__texto" id={`${ID_BANDA}-t`}>
            <strong>{textos.banda.fuerte}</strong>{' '}
            <span className="op-turno__largo">{textos.banda.resto}</span>
            <span className="op-turno__corto">{textos.banda.corto}</span>
          </p>
          <button type="button" className="op-boton op-boton--principal op-turno__boton" aria-haspopup={turno.misma_persona ? undefined : 'dialog'}
            onClick={tt.editarYo}>
            <Icono nombre="lapiz" tam={18} />{textos.boton}
          </button>
        </div>
      ) : null}
      {error ? <p className="op-aviso op-aviso--rojo" role="alert">No se ha podido pedir el turno: {error.message || 'sin conexión'}. Vuelve a intentarlo.</p> : null}
      {aviso?.tipo === 'libre' ? (
        <div className="op-turno op-turno--ok" role="status" id={ID_BANDA} tabIndex={-1}>
          <span className="op-turno__ok" aria-hidden="true"><Icono nombre="ok" tam={20} /></span>
          <p className="op-turno__texto"><strong>{aviso.texto}</strong></p>
        </div>
      ) : null}
      {aviso?.tipo === 'ganado' ? (
        <div className="op-turno-aviso" role="status">
          <span className="op-turno-aviso__ok" aria-hidden="true"><Icono nombre="ok" tam={20} /></span>
          <p>{aviso.texto}</p>
        </div>
      ) : null}
      {tt.confirmando ? <VentanaEditarYo textos={textos} alCerrar={tt.cancelar} alConfirmar={tt.confirmar} /> : null}
    </>
  )
}

/** «¿Editar «Stands» tú?» (T3.1 y T4): negro, no rojo (no se pierde nada), con el foco en Cancelar. */
function VentanaEditarYo({ textos, alCerrar, alConfirmar }) {
  const c = textos.confirmar
  return (
    <Modal titulo={c.titulo} subtitulo={c.subtitulo} alCerrar={alCerrar} className="op-modal op-modal--normal op-modal--turno"
      pie={(
        <>
          <button type="button" className="op-boton" onClick={alCerrar} data-autofoco>Cancelar</button>
          <button type="button" className="op-boton op-boton--principal op-turno__boton" onClick={alConfirmar}>
            <Icono nombre="lapiz" tam={18} />Editar yo
          </button>
        </>
      )}>
      <ul className="op-turno__puntos">
        {c.puntos.map((p) => <li key={p}>{p}</li>)}
      </ul>
    </Modal>
  )
}

/** La nota del formulario en solo lectura (T1). */
export function NotaSoloLectura({ texto }) {
  return (
    <p className="op-solo-lectura__nota">
      <span className="op-solo-lectura__candado" aria-hidden="true"><Icono nombre="candado" tam={16} /></span>
      <span>{texto}</span>
    </p>
  )
}

export { ID_BANDA }
