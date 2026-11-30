// Ajustes › Historial de publicaciones (especificación §3.17 y §8.3; boceto:
// tablero K y tablero L, 3 y 4).
//
// - Las versiones guardadas (las 30 últimas), la más nueva primero: número,
//   «En la web» en la actual, fecha, quién, nota y, si es una vuelta atrás,
//   «Vuelta a la N».
// - «Ver» abre esa versión con la vista previa a pantalla completa, en otra pestaña.
// - «Volver a esta versión»: confirmación en negro (se puede deshacer: el
//   historial no se borra) y POST /publicar con { from }. El borrador no
//   cambia; la barra dice «Publicando la versión N…» y, después, «Lo
//   publicado no coincide con el borrador».
// - Con la espera de 2 minutos, «Volver en 1:23», como Publicar.
import { useEffect, useId, useState } from 'react'
import { usePanel, usePublicacionPanel } from '../contexto.js'
import { useCarga, Cargando, ErrorCarga, AvisoError, Vacio, Insignia } from './comun.jsx'
import Modal from './Modal.jsx'
import { Icono } from './Iconos.jsx'
import { fechaCorta, nombreDe } from '../formato.js'
import { rutaVistaPreviaVersion } from '../rutas.js'
import { minutosSegundos, tiempoDeLaWeb } from './Publicar.jsx'

const quien = (v, nombres) => v.nombre || nombreDe(v.por, nombres)

/** Enlace «Ver» (otra pestaña). */
function VerVersion({ id, children = 'Ver', oculto = ` la versión ${id}`, className = 'op-boton' }) {
  return (
    <a className={className} href={rutaVistaPreviaVersion(id, '/')} target="_blank" rel="noopener">
      {children}<span className="op-oculto">{oculto} (se abre en otra pestaña)</span> <Icono nombre="fuera" tam={14} />
    </a>
  )
}

export default function Historial() {
  const { nombres } = usePanel()
  const publicacion = usePublicacionPanel()
  const carga = useCarga('/historial')
  const [volver, setVolver] = useState(null)
  const idEspera = useId()

  // Al terminar una publicación (también la de la barra), la lista se pone al día.
  const { fase, version: publicando } = publicacion
  useEffect(() => { if (fase === 'publicando' || fase === 'publicado') carga.recargar() }, [fase, publicando]) // eslint-disable-line react-hooks/exhaustive-deps

  if (carga.cargando && !carga.datos) return <Cargando />
  if (carga.error) return <ErrorCarga error={carga.error} alReintentar={carga.recargar} />
  const versiones = carga.datos.versiones
  if (!versiones.length) return <Vacio>Todavía no se ha publicado nada. Cada vez que publiques, la versión quedará aquí.</Vacio>

  const actual = versiones.find((v) => v.actual) ?? versiones[0]
  const siguiente = Math.max(...versiones.map((v) => v.id)) + 1
  const espera = publicacion.espera
  const ocupado = fase === 'publicando'

  return (
    <>
      <p className="op-ayuda">Las 30 últimas. «Ver» abre esa versión en otra pestaña; volver a una no cambia el borrador.</p>
      {/* Por qué está apagado «Volver»: la espera de 2 minutos (con su cuenta atrás) o, si ya pasó, que aún se está publicando. */}
      {espera > 0 || ocupado ? <p id={idEspera} className="op-oculto">{espera > 0 ? 'Se puede publicar una vez cada 2 minutos.' : 'Se está publicando: espera a que termine.'}</p> : null}
      <ol className="op-historial" aria-label="Versiones publicadas">
        {versiones.map((v) => (
          <li key={v.id} className="op-historial__fila">
            <div className="op-historial__version">
              <span className="op-historial__numero">Versión {v.id}</span>
              {v.actual ? <Insignia tono="web">En la web</Insignia> : null}
              {v.tipo === 'republicar' && v.desde ? <Insignia tono="gris">Vuelta a la {v.desde}</Insignia> : null}
            </div>
            <div className="op-historial__datos">
              <span className="op-historial__fecha">{fechaCorta(v.fecha)}</span>
              <span className="op-historial__quien">{quien(v, nombres)}</span>
              <span className={`op-historial__nota${v.nota ? '' : ' op-historial__nota--sin'}`}>{v.nota ? `«${v.nota}»` : 'Sin nota'}</span>
            </div>
            <div className="op-historial__acciones">
              <VerVersion id={v.id} />
              {v.actual ? null : (
                <button type="button" className="op-boton op-historial__volver" disabled={espera > 0 || ocupado}
                  aria-describedby={espera > 0 || ocupado ? idEspera : undefined} onClick={() => setVolver(v)}>
                  {espera > 0
                    ? <span>Volver en <span className="op-publicar__cuenta">{minutosSegundos(espera)}</span><span className="op-oculto"> a la versión {v.id}</span></span>
                    : <><Icono nombre="restablecer" tam={16} />Volver a esta versión<span className="op-oculto"> (la {v.id})</span></>}
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {versiones.length === 1 ? (
        <p className="op-ayuda">«Volver a esta versión» sale en las versiones anteriores: cuando vuelvas a publicar, podrás volver a esta desde aquí.</p>
      ) : null}
      {volver ? (
        <VolverAVersion version={volver} actual={actual} siguiente={siguiente} alCerrar={() => setVolver(null)}
          alVolver={(r) => { setVolver(null); publicacion.empezar(r, { vuelta: volver.id }); carga.recargar() }} />
      ) : null}
    </>
  )
}

/** La confirmación de «Volver a esta versión» (tablero L, 3): negra, porque se puede deshacer. */
export function VolverAVersion({ version, actual, siguiente, alCerrar, alVolver }) {
  const { cliente, nombres } = usePanel()
  const publicacion = usePublicacionPanel()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(null)

  const confirmar = async () => {
    setOcupado(true)
    setError(null)
    try {
      const r = await cliente.post('/publicar', { from: version.id })
      alVolver(r)
    } catch (e) {
      if (e.status === 429 && Number.isInteger(e.espera)) publicacion.esperar?.(e.espera)
      setError(e)
      setOcupado(false)
    }
  }

  return (
    <Modal
      titulo={`¿Volver a la versión ${version.id}?`}
      subtitulo={`Publicada por ${quien(version, nombres)} ${fechaCorta(version.fecha, { conDe: true })}${version.nota ? ` · «${version.nota}»` : ''}.`}
      alCerrar={alCerrar}
      pie={(
        <>
          <button type="button" className="op-boton" onClick={alCerrar} data-autofoco>Cancelar</button>
          <button type="button" className="op-boton op-boton--principal" onClick={confirmar} disabled={ocupado}>
            {ocupado ? 'Un momento…' : `Volver a la versión ${version.id}`}
          </button>
        </>
      )}
    >
      <ul className="op-volver__lista">
        <li>La web enseñará otra vez esa versión, {tiempoDeLaWeb(publicacion.local)}.</li>
        <li>Se guarda como versión {siguiente}: el historial no se borra y puedes volver a la {actual.id}.</li>
        <li><strong>El borrador no cambia.</strong> Lo que estés preparando sigue ahí, pero no está en la web.</li>
      </ul>
      <p><VerVersion id={version.id} oculto="" className="op-volver__ver">Ver la versión {version.id} antes</VerVersion></p>
      <AvisoError error={error} />
    </Modal>
  )
}
