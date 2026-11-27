// Idiomas (§3.14): ES fijo (idioma por defecto); interruptores de EN y CA,
// apagados al empezar. El porcentaje traducido y la lista de textos que faltan
// llegan en la fase 9.
import { useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Hueco, Insignia, Confirmar, Hecho, useCarga, useAccion } from '../componentes/comun.jsx'

export default function Idiomas() {
  const { cliente, recargarIdiomas } = usePanel()
  const carga = useCarga('/idiomas')
  const [cambio, setCambio] = useState(null)
  const accion = useAccion()
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Idiomas" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Idiomas" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const idiomas = carga.datos.idiomas
  const confirmar = () => accion.ejecutar(async () => {
    const r = await cliente.guardar(`/idiomas/${cambio.code}`, { enabled: !cambio.enabled }, cambio.updated_at)
    setCambio(null)
    carga.setDatos((d) => ({ ...d, idiomas: d.idiomas.map((i) => (i.code === r.idioma.code ? r.idioma : i)) }))
    recargarIdiomas()
    return r
  }, cambio?.enabled ? 'Apagado' : 'Encendido')

  return (
    <>
      <Cabecera titulo="Idiomas" descripcion="El español es el idioma por defecto y no se puede apagar. Los idiomas apagados se pueden ir traduciendo en el panel, pero no salen en la web." />
      <Hecho texto={accion.hecho} />
      <ul className="op-tarjetas">
        {idiomas.map((i) => (
          <li key={i.code} className="op-tarjeta op-idioma-fila">
            <div>
              <h2 className="op-tarjeta__titulo">{i.name} <span className="op-idioma">{i.code.toUpperCase()}</span></h2>
              <p>{i.is_default ? <Insignia tono="verde">Por defecto</Insignia> : i.enabled ? <Insignia tono="verde">Encendido</Insignia> : <Insignia tono="gris">En preparación (apagado)</Insignia>}</p>
            </div>
            {!i.is_default ? (
              <button type="button" className={`op-boton ${i.enabled ? '' : 'op-boton--principal'}`} onClick={() => setCambio(i)} aria-pressed={i.enabled}>
                {i.enabled ? 'Apagar' : 'Encender'}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <Hueco fase={9} titulo="Porcentaje traducido y textos que faltan">
        <p>Para cada idioma, el porcentaje traducido y la lista de textos sin traducir, con un enlace directo a cada uno.</p>
      </Hueco>
      {cambio ? (
        <Confirmar titulo={`${cambio.enabled ? 'Apagar' : 'Encender'} ${cambio.name}`} textoBoton={cambio.enabled ? 'Apagar' : 'Encender'} peligro={cambio.enabled}
          ocupado={accion.ocupado} error={accion.error} alCerrar={() => setCambio(null)} alConfirmar={confirmar}>
          {cambio.enabled
            ? <p>Al publicar, sus direcciones (/{cambio.code}/…) dejarán de existir y se redirigirán a la versión en español. Sus textos no se borran.</p>
            : <p>Al publicar, la web tendrá también la versión en {cambio.name.toLowerCase()} en /{cambio.code}. Lo que no esté traducido se verá en español. (La lista de lo que falta llega en la fase 9.)</p>}
        </Confirmar>
      ) : null}
    </>
  )
}
