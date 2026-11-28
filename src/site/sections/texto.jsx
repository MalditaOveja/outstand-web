// 3 · Texto (§5.3). Introducción de Inicio, «Transformando ideas…».
import { Seccion, Titulo, Html, Boton, useT, cx } from '../comun.jsx'

export default function Texto({ id, design, content }) {
  const tr = useT()
  return (
    <Seccion id={id} tipo="texto" design={design}
      className={cx(`os-texto--${design.tamano_texto ?? 'normal'}`, `os-lectura--${design.ancho_lectura ?? 'medio'}`)}>
      <div className="os-ancho os-pila">
        <Titulo valor={content.titulo} className="os-texto__titulo" fino="titulo" />
        <Html html={tr(content.texto)} className="os-rico os-texto__cuerpo" fino="texto" />
        <Boton enlace={content.boton} fino="boton" />
      </div>
    </Seccion>
  )
}
