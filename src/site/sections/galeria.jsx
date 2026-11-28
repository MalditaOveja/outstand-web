// 5 · Galería (§5.3). Las 3 fotos de Stands y Retail. En el móvil, una columna.
import { Seccion, Imagen, Enlace, useT, useFinos, cx } from '../comun.jsx'
import { proporcionCss } from '../../shared/images.js'

export default function Galeria({ id, design, content, indice }) {
  const tr = useT()
  const f = useFinos()
  const columnas = Number(design.columnas) || 3
  const imagenes = content.imagenes ?? []
  const proporcion = proporcionCss(design.proporcion)
  const sizes = `(max-width: 640px) 100vw, ${Math.round(100 / columnas)}vw`
  return (
    <Seccion id={id} tipo="galeria" design={design}
      className={cx(`os-galeria--c${columnas}`, `os-galeria--${design.separacion ?? 'estrecha'}`, !proporcion && 'os-galeria--libre')}>
      <ul {...f('imagenes', { className: 'os-galeria__lista', style: proporcion ? { '--os-proporcion': proporcion } : undefined, parte: 'caja' })}>
        {imagenes.map((el, i) => {
          const img = <Imagen campo={el.imagen} className="os-galeria__img" sizes={sizes} prioridad={indice <= 1} ruta={['imagenes', i, 'imagen']} fino="imagenes" />
          const pie = tr(el.pie)
          return (
            <li key={el.id} className="os-galeria__item">
              <figure className="os-galeria__figura">
                {el.enlace ? <Enlace enlace={el.enlace} className="os-galeria__enlace">{img}</Enlace> : img}
                {pie ? <figcaption {...f(`imagenes.${el.id}.pie`, { className: 'os-pie-foto' })}>{pie}</figcaption> : null}
              </figure>
            </li>
          )
        })}
      </ul>
    </Seccion>
  )
}
