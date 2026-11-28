// 7 · Columnas (§5.3). «Concepto primero…», «01. Entendemos tu marca…» y los
// bloques apilados de Retail. La anchura ancha se aplica también a los números.
import { Seccion, Titulo, Parrafo, ConSaltos, useT, useFinos, cx } from '../comun.jsx'

export default function Columnas({ id, design, content }) {
  const tr = useT()
  const f = useFinos()
  const numerada = design.numeracion === 'numeros'
  const Lista = numerada ? 'ol' : 'ul'
  const elementos = content.elementos ?? []
  return (
    <Seccion id={id} tipo="columnas" design={design}
      className={cx(`os-columnas--${design.disposicion ?? 'columnas'}`, `os-columnas--t-${design.tamano_titulo ?? 'normal'}`, numerada && 'os-columnas--numeros')}>
      <div className="os-ancho os-pila">
        {tr(content.titulo) || tr(content.introduccion) ? (
          <div className="os-cabeza">
            <Titulo valor={content.titulo} fino="titulo" />
            <Parrafo valor={content.introduccion} className="os-intro" fino="introduccion" />
          </div>
        ) : null}
        <Lista {...f('elementos', { className: cx('os-columnas__lista', `os-columnas__lista--n${Math.min(elementos.length, 4)}`) })}>
          {elementos.map((el, i) => (
            <li key={el.id} className="os-columnas__item">
              {numerada ? <span className="os-columnas__num" aria-hidden="true">{String(i + 1).padStart(2, '0')}.</span> : null}
              {tr(el.titulo) ? <h3 {...f(`elementos.${el.id}.titulo`, { className: 'os-columnas__titulo' })}><ConSaltos texto={tr(el.titulo)} /></h3> : null}
              <Parrafo valor={el.texto} className="os-columnas__texto" fino={`elementos.${el.id}.texto`} />
            </li>
          ))}
        </Lista>
      </div>
    </Seccion>
  )
}
