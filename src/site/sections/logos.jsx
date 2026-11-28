// 13 · Logos de clientes (§5.3). «Clientes brillantes». Logos sueltos (cada
// uno con el nombre de la marca como texto alternativo) o una imagen única.
// Con imagen única, en pantallas estrechas se desplaza en horizontal para que
// los logos no queden diminutos.
import { Seccion, Titulo, Imagen, Enlace, useT, useFinos, cx } from '../comun.jsx'

export default function Logos({ id, design, content }) {
  const tr = useT()
  const f = useFinos()
  const unica = content.modo === 'imagen_unica'
  return (
    <Seccion id={id} tipo="logos" design={design}
      className={cx(`os-logos--${design.tamano ?? 'mediano'}`, design.grises && 'os-logos--grises', `os-logos--movil-${design.movil ?? 'rejilla'}`)}>
      <div className="os-ancho os-pila">
        <Titulo valor={content.titulo} fino="titulo" />
        {unica ? (
          <div {...f('logos', { className: 'os-logos__desplazable' })} tabIndex={0} role="group" aria-label={tr(content.titulo) || undefined}>
            <Imagen campo={content.imagen} className="os-logos__unica" sizes="(max-width: 640px) 760px, min(92vw, 1320px)" encuadre={false} ruta={['imagen']} />
          </div>
        ) : (
          <ul {...f('logos', { className: 'os-logos__lista' })}>
            {(content.logos ?? []).map((el, i) => {
              const img = <Imagen campo={el.imagen} className="os-logos__logo" sizes="200px" alt={tr(el.nombre)} encuadre={false} ruta={['logos', i, 'imagen']} />
              return (
                <li key={el.id} className="os-logos__item">
                  {/* El nombre de la marca es el texto alternativo del logo. */}
                  {el.enlace ? <Enlace enlace={el.enlace} aria-label={tr(el.nombre) || undefined}>{img}</Enlace> : img}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Seccion>
  )
}
