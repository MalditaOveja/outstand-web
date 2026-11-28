// 12 · Llamada a la acción (§5.3). «Creamos experiencias de marca únicas.» + Contacto.
import { Seccion, Parrafo, Boton } from '../comun.jsx'

export default function Cta({ id, design, content }) {
  return (
    <Seccion id={id} tipo="cta" design={design} className={`os-cta--${design.tamano_texto ?? 'normal'}`}>
      <div className="os-ancho os-pila os-cta__interior">
        <Parrafo valor={content.texto} className="os-cta__texto" fino="texto" />
        <Boton enlace={content.boton} className="os-cta__boton" fino="boton" />
      </div>
    </Seccion>
  )
}
