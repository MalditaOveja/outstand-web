// Cookies y servicios externos (§3.13): tabla de cookies, servicios externos
// solo por identificador (D8), estado del banner y sus textos.
import { useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Panel, Confirmar, Vacio, Insignia, useCarga, useAccion } from '../componentes/comun.jsx'
import FormularioGuardable from '../componentes/FormularioGuardable.jsx'
import AjusteForm, { conAjuste } from '../componentes/AjusteForm.jsx'
import { CAMPOS_COOKIE, CAMPOS_SERVICIO_EXTERNO } from '../../shared/modelos.js'
import { enIdioma } from '../formularios.js'

const CATEGORIAS = { tecnica: 'Técnica', preferencias: 'Preferencias', analitica: 'Analítica', publicidad: 'Publicidad' }
const sinId = ({ id: _id, updated_at: _u, ...resto }) => resto

export default function Cookies() {
  const { cliente, idioma } = usePanel()
  const carga = useCarga(['/cookies', '/ajustes'])
  const [borrar, setBorrar] = useState(null) // { tipo, id, nombre }
  const accion = useAccion()
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Cookies" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Cookies" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const [datos, ajustes] = carga.datos
  const { cookies, servicios, banner_activo: activo, proveedores } = datos

  return (
    <>
      <Cabecera titulo="Cookies y servicios externos" descripcion="Tabla de cookies de la política, servicios de terceros (solo por su identificador) y el banner de consentimiento." />

      <Panel titulo="Estado del banner" id="ck-banner">
        <p>{activo
          ? <><Insignia tono="ambar">Activo</Insignia> Hay servicios que necesitan consentimiento: la web enseñará el aviso de cookies.</>
          : <><Insignia tono="verde">Desactivado</Insignia> No hay servicios que necesiten consentimiento: no hay banner.</>}</p>
      </Panel>

      <Panel titulo="Servicios externos" id="ck-servicios">
        <p className="op-ayuda">Al activar un servicio, recuerda añadir sus cookies a la tabla y revisar la política de privacidad (transferencias internacionales). Nunca se pega código: solo el identificador ({proveedores.map((p) => `${p.nombre}: ${p.ejemplo}`).join(' · ')}).</p>
        {servicios.length === 0 ? <Vacio>No hay ningún servicio externo.</Vacio> : (
          <ul className="op-tarjetas">
            {servicios.map((s) => (
              <li key={s.id} className="op-tarjeta op-tarjeta--interior">
                <h3 className="op-subtitulo">{s.label} {s.enabled ? <Insignia tono="ambar">Activo</Insignia> : <Insignia tono="gris">Apagado</Insignia>}</h3>
                <FormularioGuardable campos={CAMPOS_SERVICIO_EXTERNO} valor={sinId(s)} version={s.updated_at} ruta={`/servicios-externos/${s.id}`} modo="parcial"
                  alRecargar={carga.recargar} alGuardar={() => carga.recargar()}
                  otrasAcciones={<button type="button" className="op-boton op-boton--peligro-suave" onClick={() => setBorrar({ ruta: `/servicios-externos/${s.id}`, nombre: s.label, aviso: 'También se quitan sus cookies de la tabla.' })}>Quitar</button>} />
              </li>
            ))}
          </ul>
        )}
        <details className="op-desplegable">
          <summary className="op-boton">+ Añadir servicio externo</summary>
          <FormularioGuardable campos={CAMPOS_SERVICIO_EXTERNO} valor={{ provider: 'ga4', category: 'analitica', enabled: false }} ruta="/servicios-externos" modo="crear" textoBoton="Añadir servicio" alGuardar={() => carga.recargar()} />
        </details>
      </Panel>

      <Panel titulo="Tabla de cookies" id="ck-tabla">
        {cookies.length === 0 ? <Vacio>La tabla está vacía.</Vacio> : (
          <ul className="op-tarjetas">
            {cookies.map((c) => (
              <li key={c.id} className="op-tarjeta op-tarjeta--interior">
                <details>
                  <summary className="op-desplegable__resumen">
                    <strong>{c.name}</strong> · {c.provider} · <Insignia>{CATEGORIAS[c.category]}</Insignia> {enIdioma(c.duration, idioma)}
                  </summary>
                  <FormularioGuardable campos={CAMPOS_COOKIE} valor={sinId(c)} version={c.updated_at} ruta={`/cookies/${c.id}`} modo="parcial"
                    alRecargar={carga.recargar} alGuardar={() => carga.recargar()}
                    otrasAcciones={<button type="button" className="op-boton op-boton--peligro-suave" onClick={() => setBorrar({ ruta: `/cookies/${c.id}`, nombre: c.name })}>Quitar</button>} />
                </details>
              </li>
            ))}
          </ul>
        )}
        <details className="op-desplegable">
          <summary className="op-boton">+ Añadir cookie</summary>
          <FormularioGuardable campos={CAMPOS_COOKIE} valor={{ party: 'propia', category: 'tecnica' }} ruta="/cookies" modo="crear" textoBoton="Añadir cookie" alGuardar={() => carga.recargar()} />
        </details>
      </Panel>

      <Panel titulo="Textos del banner" id="ck-textos">
        <AjusteForm clave="consentimiento" ajustes={ajustes.ajustes} alRecargar={carga.recargar} alGuardar={(clave, r) => carga.setDatos(([a, b]) => [a, conAjuste(b, clave, r)])} />
      </Panel>

      {borrar ? (
        <Confirmar titulo={`Quitar «${borrar.nombre}»`} textoBoton="Quitar" peligro ocupado={accion.ocupado} error={accion.error} alCerrar={() => setBorrar(null)}
          alConfirmar={() => accion.ejecutar(async () => { const r = await cliente.del(borrar.ruta); setBorrar(null); carga.recargar(); return r }, 'Quitado')}>
          <p>Se quitará de la tabla. {borrar.aviso ?? ''}</p>
        </Confirmar>
      ) : null}
    </>
  )
}
