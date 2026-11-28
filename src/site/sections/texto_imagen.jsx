// 11 · Texto e imagen (§5.3). «Solicita un presupuesto». En el móvil, la foto arriba.
import { Seccion, Titulo, Html, Imagen, Boton, useT, cx } from '../comun.jsx'
import { proporcionCss } from '../../shared/images.js'

export default function TextoImagen({ id, design, content, indice }) {
  const tr = useT()
  const destacado = tr(content.destacado)
  return (
    <Seccion id={id} tipo="texto_imagen" design={design}
      className={cx(`os-ti--${design.posicion_imagen ?? 'izquierda'}`, `os-ti--boton-${design.alineacion_boton ?? 'centrada'}`)}>
      <div className="os-ancho os-ti__rejilla">
        <div className="os-ti__media" style={{ '--os-proporcion': proporcionCss(design.proporcion ?? '17:10') }}>
          <Imagen campo={content.imagen} className="os-ti__img" sizes="(max-width: 640px) 100vw, 45vw" prioridad={indice <= 1} ruta={['imagen']} />
        </div>
        <div className="os-ti__texto os-pila">
          <Titulo valor={content.titulo} />
          <Html html={tr(content.texto)} className="os-rico os-ti__cuerpo" />
          {destacado ? <p className="os-ti__destacado">{destacado}</p> : null}
          <Boton enlace={content.boton} className="os-ti__boton" />
        </div>
      </div>
    </Seccion>
  )
}
