// Formulario de una sección o de un bloque global: pestañas Contenido y
// Diseño (§3.4). No guarda por su cuenta: cada cambio se lo pasa a la
// pantalla (alCambiar), que lo enseña al momento en la vista previa y lo
// guarda solo 1,5 s después de dejar de escribir (componentes/Edicion.jsx).
// Aquí se ven los avisos del guardado de esta sección: el conflicto (409,
// «Mireia ha cambiado esta sección. Recargar») y los errores de cada campo (400).
import { useId, useState } from 'react'
import Formulario from './Formulario.jsx'
import { AvisoError } from './comun.jsx'
import { disenoPorDefecto } from '../../shared/schemas/index.js'

/**
 * @param {object} p
 * @param {object} p.esquema        esquemaDe(tipo)
 * @param {{ design: object, content: object }} p.valor   lo que hay en pantalla
 * @param {(valor: { design: object, content: object }) => void} p.alCambiar
 * @param {Error|null} [p.error]    el error del último guardado (ErrorPanel)
 * @param {() => void} [p.alRecargar]   «Recargar» tras un conflicto
 * @param {object} p.referencias    { paginas, medios }
 * @param {string} [p.queEs]        «esta sección» / «este bloque» (para el aviso de conflicto)
 * @param {import('react').ReactNode} [p.antes]  campos propios antes de las pestañas (nombre del bloque)
 * @param {string} [p.donde]        «Stands › 2. Galería» (título de «Cambiar imagen»)
 * alCambiar recibe un segundo argumento { etiqueta, paso } desde «Cambiar imagen»:
 * cada cambio de esa ventana es un paso de deshacer.
 */
export default function EditorSeccion({ esquema, valor, alCambiar, error, alRecargar, referencias, queEs = 'esta sección', antes, donde }) {
  const id = useId()
  const [pestana, setPestana] = useState('contenido')
  const design = valor?.design ?? {}
  const content = valor?.content ?? {}

  const porCampo = error?.tipo === 'validacion' ? error.porCampo : {}
  const erroresDiseno = Object.keys(porCampo).some((c) => c.startsWith('design'))
  const erroresContenido = Object.keys(porCampo).some((c) => c.startsWith('content'))

  const tieneContenido = Object.keys(esquema.contenido).length > 0
  const pestanas = [
    ...(tieneContenido ? [['contenido', 'Contenido', erroresContenido]] : []),
    ['diseno', 'Diseño', erroresDiseno],
  ]
  const actual = tieneContenido ? pestana : 'diseno'

  return (
    <div className="op-editor-seccion">
      {error?.tipo === 'conflicto' ? <AvisoError error={error} alRecargar={alRecargar} queEs={queEs} /> : null}
      {error?.tipo === 'validacion' ? <AvisoError error={error} /> : null}
      {antes}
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
          <Formulario campos={esquema.contenido} valor={content} prefijo="content" porCampo={porCampo} referencias={referencias}
            contexto={{ tipo: esquema.tipo, design: { ...disenoPorDefecto(esquema.tipo), ...design }, donde }}
            alCambiar={(c, o) => alCambiar({ design, content: c }, o)} />
        ) : (
          <>
            {Object.keys(esquema.diseno).length ? (
              <Formulario campos={esquema.diseno} valor={design} prefijo="design" porCampo={porCampo} referencias={referencias}
                alCambiar={(d, o) => alCambiar({ design: d, content }, o)} />
            ) : <p className="op-ayuda">Esta sección no tiene opciones de diseño.</p>}
            <p className="op-ayuda">El color del texto, de los enlaces y de los botones se calcula solo según el fondo (§4.2).</p>
          </>
        )}
      </div>
      <p className="op-ayuda op-editor-seccion__nota">Se guarda solo en el borrador mientras escribes. Nada llega a la web hasta pulsar Publicar.</p>
    </div>
  )
}
