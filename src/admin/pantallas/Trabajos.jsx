// Trabajos (§3.8): los casos del portafolio, en el orden de la web. Cada
// trabajo es una página de plantilla «trabajo», hija de Trabajos (D5).
// La rejilla de miniaturas, el filtro por servicio y el orden por arrastre
// llegan en la fase 7; mientras, Subir y Bajar.
import { useEffect, useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Enlace, Insignia, Hueco, AvisoError, Hecho, Vacio, useCarga, useAccion } from '../componentes/comun.jsx'
import NuevaPagina from '../componentes/NuevaPagina.jsx'
import { rutaDe } from '../rutas.js'
import { moverId } from '../formularios.js'

export default function Trabajos() {
  const { cliente } = usePanel()
  const carga = useCarga('/paginas')
  const [nuevo, setNuevo] = useState(false)
  const accion = useAccion()
  useEffect(() => { if (new URLSearchParams(window.location.search).get('nuevo')) setNuevo(true) }, [])
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Trabajos" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Trabajos" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const { paginas, plantillas } = carga.datos
  const indice = paginas.find((p) => p.system_key === 'trabajos')
  const trabajos = paginas.filter((p) => p.kind === 'trabajo').sort((a, b) => a.sort_order - b.sort_order)
  const ids = trabajos.map((t) => t.id)
  const mover = (t, delta) => accion.ejecutar(async () => {
    const r = await cliente.put('/paginas/orden', { parent_id: indice.id, ids: moverId(ids, t.id, delta) })
    carga.recargar()
    return r
  }, 'Orden guardado')

  return (
    <>
      <Cabecera titulo="Trabajos" descripcion={indice ? <>Los casos de estudio, en el orden de la web. La página índice es <Enlace a={rutaDe('editor', { id: indice.id })}>{indice.internal_name}</Enlace>.</> : null}
        acciones={<button type="button" className="op-boton op-boton--principal" onClick={() => setNuevo(true)} disabled={!indice}>Nuevo trabajo</button>} />
      <AvisoError error={accion.error} alReintentar={carga.recargar} alRecargar={carga.recargar} />
      <Hecho texto={accion.hecho} />
      {trabajos.length === 0 ? <Vacio>Todavía no hay trabajos.</Vacio> : (
        <ol className="op-tarjetas op-tarjetas--rejilla">
          {trabajos.map((t, i) => (
            <li key={t.id} className="op-tarjeta">
              <h2 className="op-tarjeta__titulo"><Enlace a={rutaDe('editor', { id: t.id })}>{t.internal_name}</Enlace></h2>
              <p className="op-arbol__ruta">{t.path?.es}</p>
              <p>{!t.visible ? <Insignia tono="gris">Oculto</Insignia> : <Insignia tono="verde">Visible</Insignia>} {t.cambios_sin_publicar ? <Insignia tono="ambar">Cambios sin publicar</Insignia> : null}</p>
              <div className="op-barra-guardar">
                <button type="button" className="op-boton op-boton--icono" aria-label={`Subir ${t.internal_name}`} disabled={accion.ocupado || i === 0} onClick={() => mover(t, -1)}>↑</button>
                <button type="button" className="op-boton op-boton--icono" aria-label={`Bajar ${t.internal_name}`} disabled={accion.ocupado || i === trabajos.length - 1} onClick={() => mover(t, 1)}>↓</button>
                <Enlace className="op-boton" a={rutaDe('editor', { id: t.id, pestana: 'ajustes' })}>Ficha</Enlace>
              </div>
            </li>
          ))}
        </ol>
      )}
      <Hueco fase={7} titulo="Rejilla de miniaturas, filtro por servicio y orden por arrastre" />
      {nuevo && indice ? <NuevaPagina paginas={paginas} plantillas={plantillas} plantillaFija="trabajo" alCerrar={() => setNuevo(false)} /> : null}
    </>
  )
}
