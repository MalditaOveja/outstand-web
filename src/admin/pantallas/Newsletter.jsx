// Newsletter (§3.15): oculta hasta activar el módulo en Ajustes → Módulos.
// Suscriptores, exportar CSV, bajas y borrado llegan en la fase 9.
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Enlace, Hueco, Panel, useCarga } from '../componentes/comun.jsx'
import AjusteForm, { conAjuste } from '../componentes/AjusteForm.jsx'

export default function Newsletter() {
  const { modulos } = usePanel()
  const carga = useCarga(modulos.newsletter ? '/ajustes' : null)
  if (!modulos.newsletter) {
    return (
      <>
        <Cabecera titulo="Newsletter" />
        <div className="op-tarjeta">
          <p>El módulo de newsletter está desactivado. Se activa en <Enlace a="/admin/ajustes">Ajustes → Módulos</Enlace>.</p>
        </div>
      </>
    )
  }
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Newsletter" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Newsletter" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  return (
    <>
      <Cabecera titulo="Newsletter" descripcion="Suscripción con doble confirmación por correo y baja en cada envío." />
      <Hueco fase={9} titulo="Suscriptores">
        <p>Correo, idioma, estado y fechas de alta y de consentimiento; descargar la lista de los confirmados, dar de baja y borrar (derecho de supresión).</p>
      </Hueco>
      <Panel titulo="Textos" id="nl-textos">
        <AjusteForm clave="newsletter" ajustes={carga.datos.ajustes} alRecargar={carga.recargar} alGuardar={(clave, r) => carga.setDatos((d) => conAjuste(d, clave, r))} />
      </Panel>
    </>
  )
}
