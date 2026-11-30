// Ajustes › Redirecciones (especificación §3.17; boceto: tablero K).
//
// - La lista: desde · lleva a · tipo (Automática o A mano) · desde cuándo.
// - Las automáticas no se tocan: «Se quita sola si vuelve a existir».
// - Las de a mano (las de la web antigua) se añaden abajo y se quitan con
//   «Quitar», al momento, con «Deshacer» en el aviso (se puede deshacer).
// - Se comprueba aquí antes de enviar (formato, sin bucles, sin pisar una
//   página, destino publicado) con lo mismo que usa la API, que lo vuelve a
//   comprobar todo y además acorta las cadenas.
// Como todo el borrador, llegan a la web al publicar.
import { useEffect, useId, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import { useCarga, Cargando, ErrorCarga, AvisoError, Vacio, Insignia } from './comun.jsx'
import { fechaCorta } from '../formato.js'
import { Icono } from './Iconos.jsx'
import { normalizarDireccion, errorFormato, validarRedireccion } from '../../shared/redirecciones.js'

function Fila({ r, alQuitar, ocupado }) {
  return (
    <li className="op-redir__fila">
      <span className="op-redir__desde"><span className="op-redir__etiqueta">Desde </span><code>{r.desde}</code></span>
      <span className="op-redir__flecha" aria-hidden="true">→</span>
      <span className="op-redir__hacia"><span className="op-redir__etiqueta">lleva a </span><code>{r.hacia}</code></span>
      <span className="op-redir__tipo"><Insignia tono={r.automatica ? 'verde' : 'gris'}>{r.automatica ? 'Automática' : 'A mano'}</Insignia></span>
      <span className="op-redir__cuando">
        {fechaCorta(r.fecha).replace(/, \d\d:\d\d$/, '')}
        {r.version ? ` · versión ${r.version}` : ' · sin publicar'}
      </span>
      <span className="op-redir__acciones">
        {r.automatica
          ? <span className="op-redir__sola">Se quita sola si vuelve a existir</span>
          : (
            <button type="button" className="op-boton" onClick={() => alQuitar(r)} disabled={ocupado}>
              <Icono nombre="papelera" tam={16} />Quitar<span className="op-oculto"> la redirección de {r.desde}</span>
            </button>
          )}
      </span>
    </li>
  )
}

export default function Redirecciones() {
  const { cliente } = usePanel()
  const carga = useCarga('/redirecciones')
  const [desde, setDesde] = useState('')
  const [hacia, setHacia] = useState('')
  const [errores, setErrores] = useState({})
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState(null) // { texto, deshacer?: { desde, hacia } }
  const id = useId()
  const campoDesde = useRef(null)
  const botonDeshacer = useRef(null)
  const titulo = useRef(null)
  const enfocarDeshacer = useRef(false)
  // Después de quitar, el foco va a «Deshacer» cuando ya se puede pulsar
  // (la fila que tenía el foco ha desaparecido).
  useEffect(() => {
    if (!enfocarDeshacer.current || ocupado || !botonDeshacer.current) return
    enfocarDeshacer.current = false
    botonDeshacer.current.focus()
  }, [aviso, ocupado])

  if (carga.cargando && !carga.datos) return <Cargando />
  if (carga.error) return <ErrorCarga error={carga.error} alReintentar={carga.recargar} />
  const { redirecciones, destinos } = carga.datos

  const comprobarFormato = (campo, valor) => {
    const e = valor.trim() ? errorFormato(normalizarDireccion(valor)) : null
    setErrores((x) => ({ ...x, [campo]: e }))
  }

  const anadir = async (datos, { esDeshacer = false } = {}) => {
    setOcupado(true)
    setError(null)
    try {
      const r = await cliente.post('/redirecciones', datos)
      const extra = r.acortadas ? ` Además, ${r.acortadas === 1 ? 'otra que llegaba' : `${r.acortadas} que llegaban`} a ${r.redireccion.desde} ahora ${r.acortadas === 1 ? 'va' : 'van'} directa${r.acortadas === 1 ? '' : 's'} a ${r.redireccion.hacia}.` : ''
      setAviso({ texto: `${esDeshacer ? 'Recuperada' : 'Añadida'}: ${r.redireccion.desde} lleva a ${r.redireccion.hacia}.${extra} Llegará a la web al publicar.` })
      if (!esDeshacer) { setDesde(''); setHacia(''); setErrores({}) }
      carga.recargar()
      if (esDeshacer) titulo.current?.focus()
    } catch (e) {
      if (e.tipo === 'validacion' && e.errores?.length) {
        setErrores(Object.fromEntries(e.errores.map((x) => [x.campo, x.mensaje])))
        if (esDeshacer) setError(e)
        else document.getElementById(`${id}-${e.errores[0].campo}`)?.focus()
      } else setError(e)
    } finally {
      setOcupado(false)
    }
  }

  const quitar = async (r) => {
    setOcupado(true)
    setError(null)
    try {
      await cliente.del(`/redirecciones/${r.id}`)
      setAviso({ texto: `Quitada: ${r.desde} ya no lleva a ${r.hacia}. Se quitará de la web al publicar.`, deshacer: { desde: r.desde, hacia: r.hacia } })
      enfocarDeshacer.current = true
      carga.recargar()
    } catch (e) {
      setError(e)
    } finally {
      setOcupado(false)
    }
  }

  const alEnviar = (e) => {
    e.preventDefault()
    const v = validarRedireccion({
      desde, hacia,
      ocupadas: new Set(carga.datos.ocupadas ?? []),
      destinos: new Set(destinos.map((x) => x.direccion)),
      noPublicadas: new Set(carga.datos.no_publicadas ?? []),
      existentes: redirecciones.map((r) => ({ id: r.id, from_path: r.desde, to_path: r.hacia, auto: r.automatica })),
    })
    if (v.errores.length) {
      setErrores(Object.fromEntries(v.errores.map((x) => [x.campo, x.mensaje])))
      document.getElementById(`${id}-${v.errores[0].campo}`)?.focus()
      return
    }
    anadir({ desde: v.desde, hacia: v.hacia })
  }

  return (
    <>
      <p className="op-ayuda">Las automáticas se crean al publicar un cambio de dirección o al borrar una página. Las de la web antigua se añaden a mano.</p>
      <h3 className="op-oculto" tabIndex={-1} ref={titulo}>Lista de redirecciones</h3>
      {redirecciones.length ? (
        <>
          <div className="op-redir__cabecera" aria-hidden="true">
            <span>Desde</span><span /><span>Lleva a</span><span>Tipo</span><span>Desde cuándo</span><span />
          </div>
          <ul className="op-redir" aria-label="Redirecciones">
            {redirecciones.map((r) => <Fila key={r.id} r={r} alQuitar={quitar} ocupado={ocupado} />)}
          </ul>
        </>
      ) : <Vacio>Todavía no hay redirecciones.</Vacio>}

      <div className="op-redir__aviso" role="status" aria-live="polite">
        {aviso ? (
          <div className="op-aviso op-aviso--verde">
            <p>{aviso.texto}</p>
            {aviso.deshacer ? (
              <button type="button" ref={botonDeshacer} className="op-boton" disabled={ocupado}
                onClick={() => { const d = aviso.deshacer; setAviso(null); anadir(d, { esDeshacer: true }) }}>
                Deshacer<span className="op-oculto">: volver a poner la redirección de {aviso.deshacer.desde}</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <form className="op-redir__nueva" onSubmit={alEnviar} noValidate aria-labelledby={`${id}-nueva`}>
        <h3 className="op-oculto" id={`${id}-nueva`}>Añadir una redirección de la web antigua</h3>
        <div className="op-redir__campos">
          <div className="op-campo">
            <label className="op-campo__etiqueta" htmlFor={`${id}-desde`}>Dirección antigua</label>
            <input id={`${id}-desde`} ref={campoDesde} className="op-entrada" type="text" value={desde} placeholder="/servicios-antiguos"
              spellCheck={false} autoCapitalize="off" autoComplete="off" maxLength={600}
              aria-invalid={errores.desde ? 'true' : undefined} aria-describedby={errores.desde ? `${id}-desde-e` : undefined}
              onChange={(e) => { setDesde(e.target.value); if (errores.desde) comprobarFormato('desde', e.target.value) }}
              onBlur={(e) => comprobarFormato('desde', e.target.value)} />
            {errores.desde ? <p id={`${id}-desde-e`} className="op-error-campo">{errores.desde}</p> : null}
          </div>
          <div className="op-campo">
            <label className="op-campo__etiqueta" htmlFor={`${id}-hacia`}>Lleva a</label>
            <input id={`${id}-hacia`} className="op-entrada" type="text" value={hacia} placeholder="Elige una página o escribe su dirección" list={`${id}-destinos`}
              spellCheck={false} autoCapitalize="off" autoComplete="off" maxLength={600}
              aria-invalid={errores.hacia ? 'true' : undefined} aria-describedby={`${id}-hacia-a${errores.hacia ? ` ${id}-hacia-e` : ''}`}
              onChange={(e) => { setHacia(e.target.value); if (errores.hacia) comprobarFormato('hacia', e.target.value) }}
              onBlur={(e) => comprobarFormato('hacia', e.target.value)} />
            <datalist id={`${id}-destinos`}>
              {destinos.map((d) => <option key={d.direccion} value={d.direccion}>{d.nombre}</option>)}
            </datalist>
            <p id={`${id}-hacia-a`} className="op-ayuda">Una página de la web, por ejemplo /stands.</p>
            {errores.hacia ? <p id={`${id}-hacia-e`} className="op-error-campo">{errores.hacia}</p> : null}
          </div>
          <button type="submit" className="op-boton op-boton--principal op-redir__anadir" disabled={ocupado}>{ocupado ? 'Un momento…' : 'Añadir'}</button>
        </div>
        <AvisoError error={error} />
      </form>
      <p className="op-ayuda">Las que llegan a donde ya lleva otra se acortan solas: si /a lleva a /b y /b a /c, /a lleva directa a /c.</p>
    </>
  )
}
