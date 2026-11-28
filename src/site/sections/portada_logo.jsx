// 1 · Portada con logo (§5.3). El logo y la frase forman el h1 de la página.
import { Seccion, Imagen, useT, useFinos, cx } from '../comun.jsx'

export default function PortadaLogo({ id, design, content, indice }) {
  const tr = useT()
  const f = useFinos()
  return (
    <Seccion id={id} tipo="portada_logo" design={design} className={cx(`os-portada--${design.tamano_logo ?? 'ancho'}`)}>
      <h1 className="os-portada__h1">
        <Imagen campo={content.logo} className="os-portada__logo" sizes="(max-width: 1440px) 92vw, 1320px" prioridad={indice <= 1} encuadre={false} ruta={['logo']} fino="logo" parte="caja" />
        {tr(content.frase) ? <span {...f('frase', { className: 'os-portada__frase' })}>{tr(content.frase)}</span> : null}
      </h1>
    </Seccion>
  )
}
