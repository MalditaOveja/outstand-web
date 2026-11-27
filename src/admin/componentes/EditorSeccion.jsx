// Formulario de una sección o de un bloque global: pestañas Contenido y
// Diseño (§3.4), botón Guardar con el updated_at leído y avisos de la API
// (409 «X ha cambiado esto. Recargar», errores por campo).
//
// Lo que hay en el formulario se comunica en cada cambio (alCambiarBorrador)
// para que la vista previa en vivo lo enseñe sin esperar a guardar.
//
// El guardado automático (1,5 s después de dejar de escribir) y deshacer /
// rehacer llegan en la fase 3. Ahora se guarda con el botón.
import { useEffect, useId, useMemo, useState } from 'react'
import { usePanel } from '../contexto.js'
import Formulario from './Formulario.jsx'
import { AvisoError, Hecho, useAccion } from './comun.jsx'

/**
 * @param {object} p
 * @param {object} p.esquema        esquemaDe(tipo)
 * @param {{ design: object, content: object, updated_at: string }} p.datos
 * @param {string} p.rutaGuardar    p. ej. /secciones/<id> o /bloques/<id>
 * @param {(respuesta: object) => void} p.alGuardar   recibe la respuesta de la API
 * @param {() => void} p.alRecargar
 * @param {(sucio: boolean) => void} [p.alCambiarEstado]
 * @param {(borrador: { id: string, design: object, content: object } | null) => void} [p.alCambiarBorrador]
 *        lo que hay en el formulario, en cada cambio (null al cerrarlo)
 * @param {object} p.referencias    { paginas, medios }
 * @param {object} [p.extra]        campos que se guardan además (p. ej. el nombre de un bloque)
 */
export default function EditorSeccion({ esquema, datos, rutaGuardar, alGuardar, alRecargar, alCambiarEstado, alCambiarBorrador, referencias, extra }) {
  const { cliente } = usePanel()
  const id = useId()
  const [pestana, setPestana] = useState('contenido')
  const [borrador, setBorrador] = useState({ design: datos.design ?? {}, content: datos.content ?? {} })
  // De qué sección es el borrador (cambia a la vez que él al elegir otra).
  const [deSeccion, setDeSeccion] = useState(datos.id)
  const accion = useAccion()
  const original = useMemo(() => JSON.stringify({ design: datos.design ?? {}, content: datos.content ?? {} }), [datos])
  const sucio = JSON.stringify(borrador) !== original || Boolean(extra?.sucio)

  // Al guardar o recargar, el formulario parte de lo que hay en el borrador.
  useEffect(() => {
    setBorrador({ design: datos.design ?? {}, content: datos.content ?? {} })
    setDeSeccion(datos.id)
  }, [datos])
  // Al cambiar de sección, se quitan los avisos de la anterior.
  const limpiar = accion.limpiar
  useEffect(() => { limpiar() }, [datos.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { alCambiarEstado?.(sucio) }, [sucio, alCambiarEstado])
  // La vista previa en vivo, en cada cambio; al cerrar el formulario, nada.
  useEffect(() => { alCambiarBorrador?.({ id: deSeccion, design: borrador.design, content: borrador.content }) }, [borrador, deSeccion, alCambiarBorrador])
  useEffect(() => () => alCambiarBorrador?.(null), [alCambiarBorrador])

  const porCampo = accion.error?.tipo === 'validacion' ? accion.error.porCampo : {}
  const erroresDiseno = Object.keys(porCampo).some((c) => c.startsWith('design'))
  const erroresContenido = Object.keys(porCampo).some((c) => c.startsWith('content'))

  const guardar = () => accion.ejecutar(async () => {
    const r = await cliente.guardar(rutaGuardar, { design: borrador.design, content: borrador.content, ...(extra?.valores ?? {}) }, datos.updated_at)
    alGuardar(r)
    return r
  })

  const tieneContenido = Object.keys(esquema.contenido).length > 0
  const pestanas = [
    ...(tieneContenido ? [['contenido', 'Contenido', erroresContenido]] : []),
    ['diseno', 'Diseño', erroresDiseno],
  ]
  const actual = tieneContenido ? pestana : 'diseno'

  return (
    <div className="op-editor-seccion">
      <div className="op-pestanas" role="tablist" aria-label="Partes de la sección">
        {pestanas.map(([clave, titulo, conError]) => (
          <button key={clave} type="button" role="tab" id={`${id}-${clave}`} aria-selected={actual === clave} aria-controls={`${id}-panel`}
            className="op-pestanas__boton" onClick={() => setPestana(clave)}>
            {titulo}{conError ? <span className="op-punto-error" aria-label=" (con errores)">●</span> : null}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${actual}`} className="op-pestanas__panel">
        {actual === 'contenido' ? (
          <Formulario campos={esquema.contenido} valor={borrador.content} prefijo="content" porCampo={porCampo} referencias={referencias}
            alCambiar={(content) => setBorrador((b) => ({ ...b, content }))} />
        ) : (
          <>
            {Object.keys(esquema.diseno).length ? (
              <Formulario campos={esquema.diseno} valor={borrador.design} prefijo="design" porCampo={porCampo} referencias={referencias}
                alCambiar={(design) => setBorrador((b) => ({ ...b, design }))} />
            ) : <p className="op-ayuda">Esta sección no tiene opciones de diseño.</p>}
            <p className="op-ayuda">El color del texto, de los enlaces y de los botones se calcula solo según el fondo (§4.2).</p>
          </>
        )}
      </div>

      <AvisoError error={accion.error} alRecargar={accion.error?.tipo === 'conflicto' ? alRecargar : undefined} />
      <div className="op-barra-guardar">
        <button type="button" className="op-boton op-boton--principal" onClick={guardar} disabled={accion.ocupado || !sucio}>
          {accion.ocupado ? 'Guardando…' : 'Guardar'}
        </button>
        <button type="button" className="op-boton" onClick={() => { setBorrador(JSON.parse(original)); extra?.descartar?.(); accion.limpiar() }} disabled={accion.ocupado || !sucio}>
          Descartar cambios
        </button>
        <Hecho texto={accion.hecho} />
        {sucio && !accion.ocupado ? <span className="op-ayuda">Cambios sin guardar</span> : null}
      </div>
      <p className="op-ayuda">Se guarda en el borrador: nada llega a la web hasta publicar. El guardado automático y deshacer llegan en la fase 3.</p>
    </div>
  )
}
