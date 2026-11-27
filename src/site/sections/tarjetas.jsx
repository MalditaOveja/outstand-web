// 8 · Tarjetas (§5.3). «¡Elige cómo quieres tu stand!».
import { Seccion, Titulo, Parrafo, ConSaltos, Enlace, Boton, useT, cx } from '../comun.jsx'
import { claseFondo } from '../../shared/theme.js'

export default function Tarjetas({ id, design, content }) {
  const tr = useT()
  return (
    <Seccion id={id} tipo="tarjetas" design={design} className={cx(design.altura_minima === 'alta' && 'os-tarjetas--alta')}>
      <div className="os-ancho os-pila">
        <div className="os-cabeza">
          <Titulo valor={content.titulo} />
          <Parrafo valor={content.introduccion} className="os-intro" />
        </div>
        <ul className="os-tarjetas__lista">
          {(content.tarjetas ?? []).map((el) => (
            <li key={el.id} className={cx('os-tarjeta', claseFondo(design.fondo_tarjetas ?? 'blanco'))}>
              <h3 className="os-tarjeta__titulo">
                {el.enlace ? <Enlace enlace={el.enlace} className="os-tarjeta__enlace"><ConSaltos texto={tr(el.titulo)} /></Enlace> : <ConSaltos texto={tr(el.titulo)} />}
              </h3>
              <Parrafo valor={el.texto} className="os-tarjeta__texto" />
            </li>
          ))}
        </ul>
        <Boton enlace={content.boton} />
      </div>
    </Seccion>
  )
}
