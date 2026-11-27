// Seguridad (§3.18): quién ha entrado y cuándo, registro de actividad y
// cerrar sesión. Las administradoras se dan de alta o de baja en la política
// de Access y en la tabla «admins», desde la consola (§13.3, regla 11).
import { useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Panel, Insignia, Vacio, useCarga } from '../componentes/comun.jsx'
import { fechaHora, frase } from '../formato.js'

export default function Seguridad() {
  const { yo, nombres } = usePanel()
  const [pagina, setPagina] = useState(1)
  const adm = useCarga('/administradoras')
  const act = useCarga(`/actividad?pagina=${pagina}`)
  const local = yo?.entorno === 'local'
  return (
    <>
      <Cabecera titulo="Seguridad" descripcion="La entrada al panel es con un código de un solo uso que llega por correo (Cloudflare Access): no hay contraseñas." />
      <Panel titulo="Administradoras" id="sg-admins">
        {adm.cargando && !adm.datos ? <Cargando /> : adm.error ? <ErrorCarga error={adm.error} alReintentar={adm.recargar} /> : (
          <ul className="op-lista-simple">
            {adm.datos.administradoras.map((a) => (
              <li key={a.email}>
                <strong>{a.name || a.email}</strong> · {a.email} {a.active ? null : <Insignia tono="gris">Desactivada</Insignia>}
                <span className="op-ayuda"> · último acceso: {fechaHora(a.last_seen_at)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="op-ayuda">Para dar de alta o de baja a una administradora hay que cambiar la política de Cloudflare Access y la tabla «admins» desde la consola (lo hace Adrián). El panel no puede hacerlo, a propósito.</p>
      </Panel>

      <Panel titulo="Sesión" id="sg-sesion">
        {local ? (
          <p>Estás en tu ordenador con la identidad de desarrollo ({yo?.email}). En local no hay sesión que cerrar.</p>
        ) : (
          <p><a className="op-boton" href="/cdn-cgi/access/logout">Cerrar sesión</a></p>
        )}
      </Panel>

      <Panel titulo="Registro de actividad" id="sg-actividad">
        {act.cargando && !act.datos ? <Cargando /> : act.error ? <ErrorCarga error={act.error} alReintentar={act.recargar} /> : act.datos.actividad.length === 0 ? <Vacio>Sin actividad.</Vacio> : (
          <>
            <ul className="op-registro">
              {act.datos.actividad.map((l) => (
                <li key={l.id}><span className="op-registro__fecha">{fechaHora(l.at)}</span> {frase(l, nombres)}{l.entity_id && l.entity !== 'mensaje' ? <span className="op-ayuda"> ({l.entity_id})</span> : null}</li>
              ))}
            </ul>
            <div className="op-paginacion">
              <button type="button" className="op-boton" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Más recientes</button>
              <span>Página {pagina}</span>
              <button type="button" className="op-boton" disabled={act.datos.actividad.length < act.datos.por_pagina} onClick={() => setPagina(pagina + 1)}>Más antiguas</button>
            </div>
          </>
        )}
      </Panel>
    </>
  )
}
