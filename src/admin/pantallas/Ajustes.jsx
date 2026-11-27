// Ajustes (§3.17): general, SEO global, módulos y textos de la interfaz.
// Redirecciones e historial de publicaciones llegan en la fase 4.
import { useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Hueco, Panel, useCarga, useReferencias } from '../componentes/comun.jsx'
import AjusteForm, { conAjuste } from '../componentes/AjusteForm.jsx'

const SECCIONES = [
  ['general', 'General', 'Nombre de la web, dominio, teléfono y redes.'],
  ['contacto', 'Correo visible', null],
  ['seo', 'SEO global', 'La plantilla del título debe contener %s, que se cambia por el título de cada página.'],
  ['modulos', 'Módulos', 'Blog, Trabajos y Newsletter. Al apagar uno, su pantalla desaparece del menú.'],
  ['interfaz', 'Textos de la interfaz', 'Botones, errores del formulario, página 404, banner… en el idioma de edición.'],
]

export default function Ajustes() {
  const { recargarModulos } = usePanel()
  const carga = useCarga('/ajustes')
  const refs = useReferencias()
  const [abierta, setAbierta] = useState('general')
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
      <Hueco fase={4} titulo="Redirecciones">
        <p>Lista de las redirecciones automáticas (al cambiar o borrar una página) y de las añadidas a mano (las de la web antigua).</p>
      </Hueco>
      <Hueco fase={4} titulo="Historial de publicaciones">
        <p>Fecha, persona y nota de cada publicación, con «Ver» y «Volver a esta versión».</p>
      </Hueco>
    </>
  )
}
