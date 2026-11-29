// Mensajes del formulario de contacto (§3.16): leído o no leído, filtro,
// borrar (derecho de supresión) y aviso de los que superan el plazo de
// conservación. Los mensajes llegarán cuando el formulario esté activo (fase 8).
import { useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Confirmar, Insignia, Vacio, AvisoError, useCarga, useAccion } from '../componentes/comun.jsx'
import { fechaHora } from '../formato.js'

const FILTROS = [['todos', 'Todos'], ['no_leidos', 'No leídos'], ['leidos', 'Leídos']]

export default function Mensajes() {
  const { cliente } = usePanel()
  const [filtro, setFiltro] = useState('todos')
  const [pagina, setPagina] = useState(1)
  const carga = useCarga(`/mensajes?filtro=${filtro}&pagina=${pagina}`)
  const [borrar, setBorrar] = useState(null)
  const accion = useAccion()
  const datos = carga.datos
  const marcar = (m) => accion.ejecutar(async () => {
    const r = await cliente.put(`/mensajes/${m.id}`, { leido: !m.read_at })
    carga.recargar()
    return r
  }, m.read_at ? 'Marcado como no leído' : 'Marcado como leído')

  return (
    <>
      <Cabecera titulo="Mensajes" descripcion={datos ? `${datos.total} mensajes, ${datos.no_leidos} sin leer. Se conservan ${datos.conservacion_meses} meses (Legal).` : null} />
      {datos?.fuera_de_plazo ? (
        <div className="op-aviso op-aviso--ambar" role="status"><p>{datos.fuera_de_plazo} mensajes superan el plazo de conservación de {datos.conservacion_meses} meses. Conviene borrarlos.</p></div>
      ) : null}
      <div className="op-filtros" role="group" aria-label="Filtrar mensajes">
        {FILTROS.map(([clave, titulo]) => (
          <button key={clave} type="button" className={`op-boton ${filtro === clave ? 'op-boton--principal' : ''}`} aria-pressed={filtro === clave} onClick={() => { setFiltro(clave); setPagina(1) }}>{titulo}</button>
        ))}
      </div>
      <AvisoError error={accion.error} alReintentar={carga.recargar} />
      {carga.cargando && !datos ? <Cargando /> : carga.error ? <ErrorCarga error={carga.error} alReintentar={carga.recargar} /> : datos.mensajes.length === 0 ? (
        <Vacio>{datos.total === 0 ? 'No hay mensajes. Llegarán aquí cuando el formulario de contacto de la web esté funcionando.' : 'No hay mensajes con este filtro.'}</Vacio>
      ) : (
        <ul className="op-tarjetas">
          {datos.mensajes.map((m) => (
            <li key={m.id} className={`op-tarjeta op-mensaje${m.read_at ? '' : ' op-mensaje--nuevo'}`}>
              <div className="op-tarjeta__cabecera">
                <h2 className="op-tarjeta__titulo">{!m.read_at ? <Insignia tono="lima">Nuevo</Insignia> : null} {m.name}</h2>
                <span className="op-ayuda">{fechaHora(m.created_at)} · {m.locale.toUpperCase()}</span>
              </div>
              <p><a href={`mailto:${m.email}`}>{m.email}</a>{m.phone ? <> · <a href={`tel:${m.phone}`}>{m.phone}</a></> : null}{m.service ? ` · ${m.service}` : ''}</p>
              <p className="op-mensaje__texto">{m.message}</p>
              <div className="op-barra-guardar">
                <button type="button" className="op-boton" disabled={accion.ocupado} onClick={() => marcar(m)}>{m.read_at ? 'Marcar como no leído' : 'Marcar como leído'}</button>
                <button type="button" className="op-boton op-boton--peligro-suave" disabled={accion.ocupado} onClick={() => setBorrar(m)}>Borrar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {datos && datos.total > datos.por_pagina ? (
        <div className="op-paginacion">
          <button type="button" className="op-boton" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anteriores</button>
          <span>Página {pagina}</span>
          <button type="button" className="op-boton" disabled={datos.mensajes.length < datos.por_pagina} onClick={() => setPagina(pagina + 1)}>Siguientes</button>
        </div>
      ) : null}
      {borrar ? (
        <Confirmar titulo="Borrar el mensaje" textoBoton="Borrar" peligro ocupado={accion.ocupado} error={accion.error} alCerrar={() => setBorrar(null)}
          alConfirmar={() => accion.ejecutar(async () => { const r = await cliente.del(`/mensajes/${borrar.id}`); setBorrar(null); carga.recargar(); return r }, 'Borrado')}>
          <p>Se borrará el mensaje de {borrar.name} para siempre (derecho de supresión).</p>
        </Confirmar>
      ) : null}
    </>
  )
}
