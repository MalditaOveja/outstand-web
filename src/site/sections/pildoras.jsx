// 9 · Píldoras con imagen (§5.3). «¿Por qué invertir en el diseño de espacios
// retail?». El oscurecimiento de la foto se ajusta solo a su color dominante
// para que el texto blanco llegue a 4,5:1 (§4.2).
import { Seccion, Titulo, Parrafo, Imagen, Enlace, useT, useFinos } from '../comun.jsx'
import { useSitio } from '../contexto.js'
import { oscurecimientoPildora } from '../../shared/theme.js'

export default function Pildoras({ id, design, content }) {
  const tr = useT()
  const f = useFinos()
  const { sitio } = useSitio()
  return (
    <Seccion id={id} tipo="pildoras" design={design} className={`os-pildoras--${design.forma ?? 'pildora'}`}>
      <div className="os-ancho os-pila">
        <div className="os-cabeza">
          <Titulo valor={content.titulo} fino="titulo" />
          <Parrafo valor={content.introduccion} className="os-intro" fino="introduccion" />
        </div>
        <ul {...f('pildoras', { className: 'os-pildoras__lista', parte: 'caja' })}>
          {(content.pildoras ?? []).map((el, i) => {
            const medio = el.imagen?.media ? sitio.medios[el.imagen.media] : null
            const capa = oscurecimientoPildora(medio?.dominant_color, sitio.tokens.blanco)
            const texto = <span className="os-pildora__texto">{tr(el.texto)}</span>
            return (
              <li key={el.id} {...f('pildoras', { className: 'os-pildora', style: { '--os-capa': capa }, parte: 'imagen' })}>
                <Imagen campo={el.imagen} decorativa className="os-pildora__img" sizes="(max-width: 640px) 100vw, 33vw" ruta={['pildoras', i, 'imagen']} />
                {el.enlace ? <Enlace enlace={el.enlace} className="os-pildora__capa">{texto}</Enlace> : <span className="os-pildora__capa">{texto}</span>}
              </li>
            )
          })}
        </ul>
      </div>
    </Seccion>
  )
}
