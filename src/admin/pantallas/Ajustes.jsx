// Ajustes (§3.17): general, SEO global, módulos, textos de la interfaz,
// historial de publicaciones y redirecciones (boceto: tablero K).
import { useEffect, useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Panel, useCarga, useReferencias } from '../componentes/comun.jsx'
import AjusteForm, { conAjuste } from '../componentes/AjusteForm.jsx'
import Historial from '../componentes/Historial.jsx'
import Redirecciones from '../componentes/Redirecciones.jsx'

const SECCIONES = [
  ['general', 'General', 'Nombre de la web, dominio, teléfono y redes.'],
  ['contacto', 'Correo visible', null],
  ['seo', 'SEO global', 'La plantilla del título debe contener %s, que se cambia por el título de cada página.'],
  ['modulos', 'Módulos', 'Blog, Trabajos y Newsletter. Al apagar uno, su pantalla desaparece del menú.'],
  ['interfaz', 'Textos de la interfaz', 'Botones, errores del formulario, página 404, banner… en el idioma de edición.'],
]

/** Una parte que se abre y se cierra sola (Historial y Redirecciones). */
function Plegable({ clave, titulo, abierta, alAlternar, children }) {
  return (
    <Panel titulo={titulo} id={`aj-${clave}`}
      acciones={<button type="button" className="op-boton" aria-expanded={abierta} aria-controls={`aj-${clave}-cuerpo`} onClick={alAlternar}>{abierta ? 'Cerrar' : 'Abrir'}<span className="op-oculto"> {titulo}</span></button>}>
      {abierta ? <div id={`aj-${clave}-cuerpo`} className="op-ajustes__cuerpo">{children}</div> : null}
    </Panel>
  )
}

export default function Ajustes({ params = {} }) {
  const { recargarModulos } = usePanel()
  const carga = useCarga('/ajustes')
  const refs = useReferencias()
  const [abierta, setAbierta] = useState(params.abrir ? null : 'general')
  const [historial, setHistorial] = useState(params.abrir === 'historial')
  const [redirecciones, setRedirecciones] = useState(params.abrir === 'redirecciones')
  // Desde «Volver al panel» de una versión: el Historial abierto y a la vista.
  useEffect(() => {
    if (!params.abrir || carga.cargando) return undefined
    const t = setTimeout(() => document.getElementById(`aj-${params.abrir}`)?.scrollIntoView({ block: 'start' }), 0)
    return () => clearTimeout(t)
  }, [params.abrir, carga.cargando])
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Ajustes" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Ajustes" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const alGuardar = (clave, r) => {
    carga.setDatos((d) => conAjuste(d, clave, r))
    if (clave === 'modulos') recargarModulos()
  }
  return (
    <>
      <Cabecera titulo="Ajustes" descripcion="Ajustes generales de la web. Nada de esto es secreto: todo puede acabar en la web publicada." />
      {SECCIONES.map(([clave, titulo, ayuda]) => (
        <Panel key={clave} titulo={titulo} id={`aj-${clave}`}
          acciones={<button type="button" className="op-boton" aria-expanded={abierta === clave} onClick={() => setAbierta(abierta === clave ? null : clave)}>{abierta === clave ? 'Cerrar' : 'Abrir'}</button>}>
          {abierta === clave ? (
            <>
              {ayuda ? <p className="op-ayuda">{ayuda}</p> : null}
              <AjusteForm clave={clave} ajustes={carga.datos.ajustes} alGuardar={alGuardar} alRecargar={carga.recargar} referencias={refs.referencias} />
            </>
          ) : null}
        </Panel>
      ))}
      <Plegable clave="historial" titulo="Historial de publicaciones" abierta={historial} alAlternar={() => setHistorial((v) => !v)}>
        <Historial />
      </Plegable>
      <Plegable clave="redirecciones" titulo="Redirecciones" abierta={redirecciones} alAlternar={() => setRedirecciones((v) => !v)}>
        <Redirecciones />
      </Plegable>
    </>
  )
}
