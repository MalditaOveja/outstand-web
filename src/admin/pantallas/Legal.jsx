// Legal (§3.12): titulares (nombre, NIF o NIE con su letra comprobada y
// domicilio), correo de privacidad y plazo de conservación, las 4 páginas
// legales (con marcadores) y los textos del formulario de contacto.
// Los textos legales los revisa Outstand o su asesor.
import { useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Panel, Confirmar, Vacio, useCarga, useAccion, useReferencias } from '../componentes/comun.jsx'
import FormularioGuardable from '../componentes/FormularioGuardable.jsx'
import AjusteForm, { conAjuste } from '../componentes/AjusteForm.jsx'
import { CAMPOS_TITULAR, CAMPOS_PAGINA_LEGAL } from '../../shared/modelos.js'
import { fecha } from '../formato.js'

const NOMBRES = { aviso_legal: 'Aviso legal', privacidad: 'Privacidad', cookies: 'Cookies', accesibilidad: 'Accesibilidad' }
const datosTitular = (t) => ({ full_name: t.full_name, nif: t.nif, address: t.address, sort_order: t.sort_order })
const datosPagina = (p) => ({ title: p.title, slug: p.slug, body_html: p.body_html, seo: p.seo })

export default function Legal() {
  const { cliente } = usePanel()
  const carga = useCarga(['/legal/titulares', '/legal/paginas', '/ajustes'])
  const refs = useReferencias()
  const [pagina, setPagina] = useState('aviso_legal')
  const [borrar, setBorrar] = useState(null)
  const accion = useAccion()
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Legal" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Legal" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const [{ titulares }, { paginas }, ajustes] = carga.datos
  const actual = paginas.find((p) => p.key === pagina) ?? paginas[0]
  const guardarAjuste = (clave, r) => carga.setDatos(([a, b, c]) => [a, b, conAjuste(c, clave, r)])

  return (
    <>
      <Cabecera titulo="Legal" descripcion="Titulares de la web, páginas legales y textos del formulario. Los textos legales debe revisarlos Outstand o su asesor." />

      <Panel titulo="Titulares" id="lg-titulares">
        <p className="op-ayuda">Alimentan el marcador {'{{titulares}}'} de las páginas legales, la primera capa del formulario y el pie.</p>
        {titulares.length === 0 ? <Vacio>Todavía no hay titulares.</Vacio> : (
          <ul className="op-tarjetas">
            {titulares.map((t) => (
              <li key={t.id} className="op-tarjeta op-tarjeta--interior">
                <h3 className="op-subtitulo">{t.full_name}</h3>
                <FormularioGuardable campos={CAMPOS_TITULAR} valor={datosTitular(t)} version={t.updated_at} ruta={`/legal/titulares/${t.id}`} modo="parcial"
                  alRecargar={carga.recargar} alGuardar={(r) => carga.setDatos(([a, b, c]) => [{ ...a, titulares: a.titulares.map((x) => (x.id === t.id ? r.titular : x)) }, b, c])}
                  otrasAcciones={<button type="button" className="op-boton op-boton--peligro-suave" onClick={() => setBorrar(t)}>Quitar</button>} />
              </li>
            ))}
          </ul>
        )}
        <details className="op-desplegable">
          <summary className="op-boton">+ Añadir titular</summary>
          <FormularioGuardable campos={CAMPOS_TITULAR} valor={{}} ruta="/legal/titulares" modo="crear" textoBoton="Añadir titular"
            alGuardar={() => carga.recargar()} />
        </details>
      </Panel>

      <Panel titulo="Privacidad y conservación" id="lg-privacidad">
        <AjusteForm clave="legal" ajustes={ajustes.ajustes} alGuardar={guardarAjuste} alRecargar={carga.recargar} />
      </Panel>

      <Panel titulo="Páginas legales" id="lg-paginas">
        <div className="op-pestanas" role="tablist" aria-label="Páginas legales">
          {paginas.map((p) => (
            <button key={p.key} type="button" role="tab" aria-selected={p.key === actual.key} className="op-pestanas__boton" onClick={() => setPagina(p.key)}>{NOMBRES[p.key] ?? p.key}</button>
          ))}
        </div>
        <div role="tabpanel" className="op-pestanas__panel">
          <p className="op-ayuda">Dirección: /legal/{actual.slug?.es} · Fecha de actualización: {fecha(actual.content_updated_at)} (se pone sola al cambiar el texto, los titulares o la tabla de cookies).</p>
          <FormularioGuardable key={actual.key} campos={CAMPOS_PAGINA_LEGAL} valor={datosPagina(actual)} version={actual.updated_at} ruta={`/legal/paginas/${actual.key}`} modo="parcial"
            referencias={refs.referencias} alRecargar={carga.recargar}
            alGuardar={(r) => carga.setDatos(([a, b, c]) => [a, { ...b, paginas: b.paginas.map((x) => (x.key === r.pagina.key ? r.pagina : x)) }, c])} />
          <p className="op-ayuda">El editor de texto enriquecido con botones para insertar los marcadores llega en la fase 3.</p>
        </div>
      </Panel>

      <Panel titulo="Textos del formulario de contacto" id="lg-formulario">
        <p className="op-ayuda">La primera capa informativa va debajo del formulario; la casilla de consentimiento empieza sin marcar.</p>
        <AjusteForm clave="formulario" ajustes={ajustes.ajustes} alGuardar={guardarAjuste} alRecargar={carga.recargar} />
      </Panel>

      {borrar ? (
        <Confirmar titulo={`Quitar a ${borrar.full_name}`} textoBoton="Quitar" peligro ocupado={accion.ocupado} error={accion.error} alCerrar={() => setBorrar(null)}
          alConfirmar={() => accion.ejecutar(async () => { const r = await cliente.del(`/legal/titulares/${borrar.id}`); setBorrar(null); carga.recargar(); return r }, 'Quitado')}>
          <p>Dejará de aparecer en las páginas legales y en el pie (al publicar).</p>
        </Confirmar>
      ) : null}
    </>
  )
}
