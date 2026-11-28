// 4 · Imagen a todo el ancho (§5.3). Bandas de foto de Inicio.
import { Seccion, Imagen, Enlace, useT, useFinos } from '../comun.jsx'

export default function ImagenAncha({ id, design, content, indice }) {
  const tr = useT()
  const pie = tr(content.pie)
  const f = useFinos()
  const img = <Imagen campo={content.imagen} className="os-ancha__img" sizes="100vw" prioridad={indice <= 1} ruta={['imagen']} fino="imagen" />
  return (
    <Seccion id={id} tipo="imagen_ancha" design={design} className={`os-ancha--${design.altura ?? 'media'}`}>
      <figure {...f('imagen', { className: 'os-ancha__figura', parte: 'caja' })}>
        {content.enlace ? <Enlace enlace={content.enlace} className="os-ancha__enlace">{img}</Enlace> : img}
        {pie ? <figcaption {...f('pie', { className: 'os-pie-foto' })}>{pie}</figcaption> : null}
      </figure>
    </Seccion>
  )
}
