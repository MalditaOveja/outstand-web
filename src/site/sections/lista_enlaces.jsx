// 10 · Lista de enlaces (§5.3). Servicios de Inicio, tipos de stand, servicios
// retail, lista oscura sobre el pie. Con origen automático salen las subpáginas
// (o las hermanas) publicadas. El color de los enlaces es automático (§4.2):
// en tamaño grande, naranja de enlaces si llega a 3:1 (si no, el color del
// texto subrayado); en tamaño medio, el color del texto.
import { Seccion, Titulo, Parrafo, useT, useFinos, cx } from '../comun.jsx'
import { useSitio } from '../contexto.js'
import { hijas, hermanas } from '../../shared/sitio.js'
import { atributosExterno } from '../../shared/links.js'
import { t } from '../../shared/i18n.js'

/** Los enlaces de la lista según su origen: [{ key, href, etiqueta, externo }]. */
export function enlacesDeLista(content, { sitio, idioma, enlazar, pagina }) {
  const origen = content.origen ?? 'subpaginas'
  if (origen === 'manual') {
    return (content.enlaces ?? []).map((el) => {
      const e = enlazar.resolver(el.enlace)
      return e && e.etiqueta ? { key: el.id, ...e } : null
    }).filter(Boolean)
  }
  const base = content.pagina || pagina?.id
  if (!base) return []
  const paginas = origen === 'hermanas' ? hermanas(sitio, base) : hijas(sitio, base)
  return paginas.map((p) => ({ key: p.id, href: enlazar.aPagina(p.id), etiqueta: t(p.title, idioma), externo: false })).filter((e) => e.href && e.etiqueta)
}

export default function ListaEnlaces({ id, design, content }) {
  const tr = useT()
  const f = useFinos()
  const ctx = useSitio()
  const enlaces = enlacesDeLista(content, ctx)
  const tieneCabeza = tr(content.titulo) || tr(content.introduccion)
  // Sin enlaces ni título no se dibuja nada en la web; en la vista previa, un
  // aviso para que la sección se vea (y se pueda elegir).
  if (!enlaces.length && !tieneCabeza && ctx.modo !== 'vista_previa') return null
  const flecha = design.flecha !== false
  return (
    <Seccion id={id} tipo="lista_enlaces" design={design}
      className={cx(`os-enlaces--${design.tamano ?? 'grande'}`, design.separadoras !== false && 'os-enlaces--lineas')}>
      <div className="os-ancho os-pila">
        {tieneCabeza ? (
          <div className="os-cabeza">
            <Titulo valor={content.titulo} className="os-enlaces__titulo" fino="titulo" />
            <Parrafo valor={content.introduccion} className="os-intro" fino="introduccion" />
          </div>
        ) : null}
        {enlaces.length ? (
          <nav aria-label={tr(content.titulo) || tr.interfaz('enlaces')} {...f('enlaces')}>
            <ul className="os-enlaces__lista">
              {enlaces.map((e) => (
                <li key={e.key} className="os-enlaces__item">
                  <a href={e.href} className="os-enlaces__enlace" {...atributosExterno(e.externo)}>
                    {e.etiqueta}{flecha ? <span className="os-enlaces__flecha" aria-hidden="true"> ↗</span> : null}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : (ctx.modo === 'vista_previa' ? <p className="os-vacio">Lista de enlaces sin enlaces: no saldrá en la web hasta que tenga alguno.</p> : null)}
      </div>
    </Seccion>
  )
}
