// Publicar (especificación §3.0, §8.3 y §8.4; boceto aprobado: tableros I y J).
//
// - BotonPublicar: en la barra superior, junto al estado. Sin destacar si todo
//   está publicado; en lima si hay cambios; «Publicar en 1:23» mientras no han
//   pasado los 2 minutos desde la última publicación.
// - VentanaPublicar: la revisión antes de publicar (rojo impide, ámbar avisa y
//   pide marcar la casilla), cada aviso con su enlace, y la nota opcional.
// - usePublicacion: después de publicar, «Publicando…» hasta que la web
//   enseña la versión nueva (version.json, cada 10 s); entonces «Publicado ✓».
//   Si en 6 minutos no cambia, el aviso de que la web no se ha actualizado.
// - ListaRevision: los avisos (también en Inicio).
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Modal from './Modal.jsx'
import { usePanel } from '../contexto.js'
import { Icono } from './Iconos.jsx'
import { fechaHora } from '../formato.js'

/** Cada cuánto se mira si la web ya está al día y hasta cuándo (§8.3, pasos 4 y 5). */
export const INTERVALO_VERSION_MS = 10_000
export const LIMITE_VERSION_MS = 6 * 60_000
/** Cuánto se queda «Publicado ✓» en la barra. */
export const DURACION_PUBLICADO_MS = 10_000

/** 83 → «1:23». */
export const minutosSegundos = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`

/** Lee la versión que está en la web (dist/version.json). */
export async function leerVersionWeb() {
  const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store', credentials: 'same-origin' })
  if (!r.ok) return null
  const v = await r.json()
  return Number.isInteger(v?.snapshot) ? v.snapshot : null
}

/**
 * Cuánto tarda la web en cambiar: en local la genera scripts/dev-local.mjs en
 * unos segundos; en Cloudflare, el build tarda 1–3 minutos.
 */
export const tiempoDeLaWeb = (local) => (local ? 'en unos segundos' : 'en 1–3 minutos')

/**
 * Estado de la publicación en curso.
 * fase: 'reposo' | 'publicando' | 'publicado' | 'sin_actualizar' | 'sin_aviso'
 *  - sin_aviso: se ha publicado, pero no hay a quién avisar para generar la
 *    web (falta DEPLOY_HOOK_URL): se dice al momento, sin esperar 6 minutos.
 * local: el panel está en local (la web cambia en unos segundos).
 */
export function usePublicacion({ estado, refrescarEstado, local = false, leerVersion = leerVersionWeb, intervalo = INTERVALO_VERSION_MS, limite = LIMITE_VERSION_MS, duracion = DURACION_PUBLICADO_MS }) {
  const [fase, setFase] = useState('reposo')
  const [version, setVersion] = useState(null)
  const [vuelta, setVuelta] = useState(null) // «Volver a esta versión»: la versión que vuelve a la web
  const [hasta, setHasta] = useState(0) // hora (ms) a partir de la que se puede volver a publicar
  const [ahora, setAhora] = useState(() => Date.now())
  const temporizadores = useRef([])
  const limpiar = () => { for (const t of temporizadores.current) clearTimeout(t); temporizadores.current = [] }
  useEffect(() => limpiar, [])

  // La espera que dice la API (al arrancar y cada vez que se refresca el estado).
  useEffect(() => {
    if (Number.isInteger(estado?.espera_publicar) && estado.espera_publicar > 0) setHasta(Date.now() + estado.espera_publicar * 1000)
  }, [estado?.espera_publicar])
  const espera = Math.max(0, Math.ceil((hasta - ahora) / 1000))
  useEffect(() => {
    if (hasta <= Date.now()) return undefined
    const t = setInterval(() => setAhora(Date.now()), 1000)
    setAhora(Date.now())
    return () => clearInterval(t)
  }, [hasta])

  const vigilar = useCallback((id, inicio = Date.now()) => {
    limpiar()
    const mirar = async () => {
      let enWeb = null
      try { enWeb = await leerVersion() } catch { /* sin conexión: se vuelve a mirar */ }
      if (enWeb !== null && enWeb >= id) {
        setFase('publicado')
        refrescarEstado?.()
        temporizadores.current.push(setTimeout(() => setFase((f) => (f === 'publicado' ? 'reposo' : f)), duracion))
        return
      }
      if (Date.now() - inicio >= limite) { setFase('sin_actualizar'); return }
      temporizadores.current.push(setTimeout(mirar, intervalo))
    }
    temporizadores.current.push(setTimeout(mirar, intervalo))
  }, [leerVersion, intervalo, limite, duracion, refrescarEstado])

  /** Después de un POST /publicar correcto (con «vuelta», al volver a una versión). */
  const empezar = useCallback(({ publicacion, construccion, espera: segundos }, { vuelta: aVersion = null } = {}) => {
    setVersion(publicacion.id)
    setVuelta(aVersion)
    setHasta(Date.now() + (segundos ?? 120) * 1000)
    refrescarEstado?.()
    // Si Cloudflare no ha aceptado el aviso, la web no va a cambiar: se dice ya.
    if (construccion === 'fallo') { limpiar(); setFase('sin_actualizar'); return }
    // Si no hay a quién avisar (sin DEPLOY_HOOK_URL), la web no se va a generar: también se dice ya.
    if (construccion === 'sin_aviso') { limpiar(); setFase('sin_aviso'); return }
    setFase('publicando')
    vigilar(publicacion.id)
  }, [vigilar, refrescarEstado])

  const comprobarOtraVez = useCallback(() => {
    if (!version) return
    setFase('publicando')
    vigilar(version)
  }, [version, vigilar])

  const cerrarAviso = useCallback(() => { limpiar(); setFase('reposo') }, [])
  const esperar = useCallback((segundos) => setHasta(Date.now() + segundos * 1000), [])

  return { fase, version, vuelta, espera, local, empezar, comprobarOtraVez, cerrarAviso, esperar }
}

/** El chip de estado de la barra superior (tablero J, tiras 1 a 4). */
export function EstadoPublicacion({ estado, publicacion }) {
  if (publicacion.fase === 'publicando') {
    const que = publicacion.vuelta ? `Publicando la versión ${publicacion.vuelta}…` : 'Publicando…'
    return <span className="op-estado op-estado--neutro"><span className="op-giro" aria-hidden="true" /><span className="op-estado__largo">{que} la web cambia {tiempoDeLaWeb(publicacion.local)}</span><span className="op-estado__corto" aria-hidden="true">{que}</span></span>
  }
  if (publicacion.fase === 'publicado') {
    return <span className="op-estado op-estado--publicado"><span>Publicado ✓<span className="op-estado__largo"> · versión {publicacion.version}</span></span></span>
  }
  if (publicacion.fase === 'sin_actualizar' || publicacion.fase === 'sin_aviso') {
    return <span className="op-estado op-estado--pendiente"><span className="op-estado__largo">La web no está al día</span><span className="op-estado__corto" aria-hidden="true">Sin actualizar</span></span>
  }
  if (!estado) return null
  // Después de «Volver a esta versión»: la web enseña una versión anterior (tablero J, tira 7).
  if (estado.no_coincide) {
    return (
      <span className="op-estado op-estado--pendiente" title={estado.publicado ? `Última publicación: ${fechaHora(estado.publicado.fecha)}` : undefined}>
        <span className="op-estado__largo">Lo publicado no coincide con el borrador</span><span className="op-estado__corto" aria-hidden="true">No coincide</span>
      </span>
    )
  }
  const sinPublicar = estado.cambios_sin_publicar
  return (
    <span className={`op-estado op-estado--${sinPublicar ? 'pendiente' : 'publicado'}`} title={estado.publicado ? `Última publicación: ${fechaHora(estado.publicado.fecha)}` : 'Todavía no se ha publicado nunca'}>
      {sinPublicar
        ? <><span className="op-estado__largo">Cambios sin publicar</span><span className="op-estado__corto" aria-hidden="true">Sin publicar</span></>
        : <><span className="op-estado__largo">Todo publicado</span><span className="op-estado__corto" aria-hidden="true">Publicado</span></>}
    </span>
  )
}

/** El botón de la barra superior. */
export function BotonPublicar({ estado, publicacion, abierta, alAbrir }) {
  const idEspera = useId()
  if (publicacion.fase === 'publicado') {
    return (
      <a className="op-barra__ver-web" href="/" target="_blank" rel="noopener">
        Ver la web <Icono nombre="fuera" tam={16} /><span className="op-oculto"> (se abre en otra pestaña)</span>
      </a>
    )
  }
  const publicando = publicacion.fase === 'publicando'
  const espera = publicacion.espera
  const destacado = Boolean(estado?.cambios_sin_publicar) || Boolean(estado?.no_coincide) || !estado?.publicado
  if (publicando || espera > 0) {
    return (
      <>
        <button type="button" className="op-boton op-publicar op-publicar--apagado" disabled aria-describedby={espera > 0 && !publicando ? idEspera : undefined}>
          <Icono nombre={espera > 0 && !publicando ? 'reloj' : 'publicar'} tam={18} />
          {espera > 0 && !publicando ? <span>Publicar en <span className="op-publicar__cuenta">{minutosSegundos(espera)}</span></span> : 'Publicar'}
        </button>
        {espera > 0 && !publicando ? <span id={idEspera} className="op-oculto">Se puede publicar una vez cada 2 minutos.</span> : null}
      </>
    )
  }
  return (
    <button type="button" className={`op-boton op-publicar${destacado ? '' : ' op-publicar--sin-cambios'}`} aria-haspopup="dialog" aria-expanded={abierta}
      onClick={alAbrir}>
      <Icono nombre="publicar" tam={18} />Publicar
    </button>
  )
}

/** El aviso de debajo de la barra cuando la web no se actualiza (tablero J, tira 6). */
export function AvisoPublicacion({ publicacion }) {
  if (publicacion.fase === 'sin_aviso') {
    return (
      <div className="op-aviso-barra" role="alert">
        <Icono nombre="aviso" />
        <p>Está publicado (versión {publicacion.version}), pero no se ha podido avisar para generar la web. Avisa a Adrián.</p>
        <button type="button" className="op-boton op-boton--icono op-aviso-barra__cerrar" aria-label="Cerrar el aviso" onClick={publicacion.cerrarAviso}><Icono nombre="cerrar" /></button>
      </div>
    )
  }
  if (publicacion.fase !== 'sin_actualizar') return null
  return (
    <div className="op-aviso-barra" role="alert">
      <Icono nombre="aviso" />
      <p>La web aún no se ha actualizado. Sigue en línea la versión anterior; avisa a Adrián.</p>
      <button type="button" className="op-boton" onClick={publicacion.comprobarOtraVez}>Comprobar otra vez</button>
      <button type="button" className="op-boton op-boton--icono op-aviso-barra__cerrar" aria-label="Cerrar el aviso" onClick={publicacion.cerrarAviso}><Icono nombre="cerrar" /></button>
    </div>
  )
}

/**
 * Los avisos de la revisión (rojo y ámbar), cada uno con su enlace.
 * @param {{ revision: { rojos, ambar }, alIr?: () => void, plegarAmbar?: boolean }} props
 */
export function ListaRevision({ revision, alIr, plegarAmbar }) {
  const hayRojo = revision.rojos.length > 0
  const [verAmbar, setVerAmbar] = useState(plegarAmbar === undefined ? !hayRojo : !plegarAmbar)
  const idAmbar = useId()
  const nAmbar = revision.ambar.reduce((n, g) => n + g.total, 0)
  const nRojo = revision.rojos.reduce((n, g) => n + g.total, 0)
  return (
    <div className="op-revision">
      {hayRojo ? (
        <section className="op-revision__grupo op-revision__grupo--rojo" aria-labelledby={`${idAmbar}-r`}>
          <div className="op-revision__cab">
            <Icono nombre="bloqueo" tam={22} />
            <h3 className="op-revision__h" id={`${idAmbar}-r`}>Hay que arreglar ({nRojo})<small>Mientras esté, no se puede publicar.</small></h3>
          </div>
          <Avisos grupos={revision.rojos} alIr={alIr} icono="bloqueo" />
        </section>
      ) : null}
      {revision.ambar.length ? (
        <section className="op-revision__grupo op-revision__grupo--ambar" aria-labelledby={`${idAmbar}-a`}>
          <div className="op-revision__cab">
            <Icono nombre="aviso" tam={22} />
            <h3 className="op-revision__h" id={`${idAmbar}-a`}>Conviene revisar ({nAmbar})<small>Se puede publicar igualmente.</small></h3>
            <button type="button" className="op-revision__ver" aria-expanded={verAmbar} aria-controls={`${idAmbar}-l`} onClick={() => setVerAmbar(!verAmbar)}>
              {verAmbar ? 'Ocultar' : 'Ver'}<Icono nombre="desplegar" tam={16} className={verAmbar ? 'op-revision__giro' : undefined} />
            </button>
          </div>
          <div id={`${idAmbar}-l`} hidden={!verAmbar}><Avisos grupos={revision.ambar} alIr={alIr} icono="aviso" /></div>
        </section>
      ) : null}
    </div>
  )
}

/** Cuántos lugares de cada aviso se ven antes de pulsar «Ver todos». */
export const LUGARES_A_LA_VISTA = 3

function Avisos({ grupos, alIr, icono }) {
  return (
    <ul className="op-revision__avisos">
      {grupos.map((g) => <Aviso key={g.clave} g={g} alIr={alIr} icono={icono} />)}
    </ul>
  )
}

function Aviso({ g, alIr, icono }) {
  const { navegar } = usePanel()
  const [todos, setTodos] = useState(false)
  // «Arreglar»: cierra la ventana (si la hay) y va a la pantalla, sin recargar.
  const ir = (e, a) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    alIr?.()
    navegar(a)
  }
  const id = useId()
  const lista = todos ? g.elementos : g.elementos.slice(0, LUGARES_A_LA_VISTA)
  const ocultos = g.total - lista.length
  return (
    <li className="op-revision__aviso">
      <Icono nombre={icono} className="op-revision__icono" />
      <div className="op-revision__texto">
        <strong>{g.titulo} ({g.total})</strong>
        <span>{g.texto}</span>
        <ul className="op-revision__elementos" id={id}>
          {lista.map((e, i) => (
            <li key={i}>
              <span className="op-revision__donde">{e.texto}</span>
              <a href={e.enlace} className="op-revision__arreglar" onClick={(ev) => ir(ev, e.enlace)}>
                Arreglar<Icono nombre="flecha" tam={14} /><span className="op-oculto">: {e.texto}</span>
              </a>
            </li>
          ))}
        </ul>
        {g.elementos.length > LUGARES_A_LA_VISTA ? (
          <button type="button" className="op-revision__ver op-revision__todos" aria-expanded={todos} aria-controls={id} onClick={() => setTodos(!todos)}>
            {todos ? 'Ver menos' : g.total > g.elementos.length ? `Ver ${g.elementos.length - LUGARES_A_LA_VISTA} más` : `Ver los ${g.total}`}
          </button>
        ) : null}
        {todos && ocultos > 0 ? <p className="op-revision__mas">y {ocultos} más: arregla estos y vuelve a mirar.</p> : null}
      </div>
    </li>
  )
}

/** Qué se publica, en una frase (§3.2, «Cambios sin publicar»). */
export function resumenCambios(estado) {
  if (!estado?.publicado) return 'Es la primera publicación: sale toda la web.'
  const c = estado.cambios ?? {}
  const partes = []
  const n = (x, uno, varios) => (x === 1 ? `1 ${uno}` : `${x} ${varios}`)
  if (c.paginas?.length) partes.push(n(c.paginas.length, 'página', 'páginas'))
  if (c.bloques?.length) partes.push(n(c.bloques.length, 'bloque global', 'bloques globales'))
  if (c.ajustes?.length) partes.push('los ajustes')
  if (c.otros?.length) partes.push(n(c.otros.length, 'cosa más (colores, idiomas, legal, imágenes…)', 'cosas más (colores, idiomas, legal, imágenes…)'))
  if (estado.no_coincide && (!estado.cambios_sin_publicar || !partes.length)) return 'La web enseña una versión anterior: al publicar, enseñará otra vez el borrador.'
  if (!estado.cambios_sin_publicar || !partes.length) return 'No hay cambios desde la última publicación: se publica lo mismo otra vez.'
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : partes[0]
  return `Cambios desde la última publicación (${fechaHora(estado.publicado.fecha)}): ${lista}.`
}

/** La ventana «Publicar en la web» (tablero I; con algo rojo, tablero J, 8). */
export function VentanaPublicar({ cliente, estado, publicacion, alCerrar, alPublicado }) {
  const [revision, setRevision] = useState(null)
  const [error, setError] = useState(null)
  const [nota, setNota] = useState('')
  const [visto, setVisto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const idNota = useId()
  const idMotivo = useId()

  const cargar = useCallback(() => {
    setError(null)
    cliente.get('/revision').then((r) => {
      setRevision(r.revision)
      if (r.espera > 0) publicacion.esperar(r.espera)
    }, (e) => setError(e.message))
  }, [cliente, publicacion])
  useEffect(() => { cargar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const hayRojo = Boolean(revision?.rojos.length)
  const hayAmbar = Boolean(revision?.ambar.length)
  const espera = publicacion.espera
  let motivo = null
  if (!revision) motivo = null
  else if (hayRojo) motivo = 'Arregla lo rojo para poder publicar.'
  else if (espera > 0) motivo = `Podrás publicar en ${minutosSegundos(espera)}.`
  else if (hayAmbar && !visto) motivo = 'Marca la casilla para publicar con los avisos.'
  const sePuede = Boolean(revision) && !hayRojo && !(hayAmbar && !visto) && espera === 0 && !ocupado

  const publicar = async () => {
    setOcupado(true)
    setError(null)
    try {
      const r = await cliente.post('/publicar', { nota: nota.trim(), confirmar_avisos: hayAmbar ? visto : false })
      alPublicado(r)
    } catch (e) {
      if (e.revision) { setRevision(e.revision); setVisto(false); setError('Algo ha cambiado desde que abriste la ventana: revisa los avisos.') }
      else if (e.status === 429) { publicacion.esperar(e.espera ?? 120); setError(e.message) }
      else setError(e.message)
      setOcupado(false)
    }
  }

  return (
    <Modal titulo="Publicar en la web" subtitulo={resumenCambios(estado)} alCerrar={alCerrar} ancho="publicar" ayuda="borrador-y-publicar"
      pie={(
        <>
          <p className={`op-publicar__motivo${hayRojo ? ' op-publicar__motivo--rojo' : ''}`} id={idMotivo}>{motivo ?? `La web cambia ${tiempoDeLaWeb(publicacion.local)}.`}</p>
          <button type="button" className="op-boton" onClick={alCerrar}>Cancelar</button>
          <button type="button" className="op-boton op-boton--lima op-publicar__confirmar" disabled={!sePuede} aria-describedby={idMotivo} onClick={publicar}>
            <Icono nombre="publicar" tam={18} />{ocupado ? 'Publicando…' : 'Publicar'}
          </button>
        </>
      )}>
      {!revision && !error ? <p className="op-cargando" role="status">Revisando la web…</p> : null}
      {error ? <div className="op-aviso op-aviso--rojo" role="alert"><p>{error}</p>{!revision ? <button type="button" className="op-boton" onClick={cargar}>Reintentar</button> : null}</div> : null}
      {revision ? (
        <>
          {!hayRojo && !hayAmbar ? <div className="op-aviso op-aviso--verde" role="status"><p>Todo en orden: no hay nada que revisar.</p></div> : null}
          <ListaRevision key={hayRojo ? 'rojo' : 'ambar'} revision={revision} alIr={alCerrar} />
          {!hayRojo ? (
            <div className="op-campo">
              <label className="op-campo__etiqueta" htmlFor={idNota}>Nota <span className="op-publicar__opcional">opcional · {nota.length} / 200</span></label>
              <input id={idNota} className="op-entrada" maxLength={200} value={nota} placeholder="Por ejemplo: Nuevo subservicio Pop-up" onChange={(e) => setNota(e.target.value)} aria-describedby={`${idNota}-a`} />
              <p className="op-ayuda" id={`${idNota}-a`}>Sale en el Historial, para saber qué se cambió.</p>
            </div>
          ) : null}
          {!hayRojo && hayAmbar ? (
            <label className="op-casilla op-publicar__casilla">
              <input type="checkbox" checked={visto} onChange={(e) => setVisto(e.target.checked)} />
              He visto los avisos y quiero publicar igualmente
            </label>
          ) : null}
        </>
      ) : null}
    </Modal>
  )
}
