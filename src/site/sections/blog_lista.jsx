// 15 · Artículos del blog (§5.3). Los artículos llegan en la fase 7: hasta
// entonces la lista sale vacía, con un aviso.
import { Seccion, Titulo, Imagen, Boton, useT, cx } from '../comun.jsx'
import { useSitio } from '../contexto.js'
import { formatearFecha, t } from '../../shared/i18n.js'

export default function BlogLista({ id, design, content }) {
  const tr = useT()
  const { sitio, idioma, enlazar } = useSitio()
  const columnas = Number(design.columnas) || 3
  const todos = (sitio.articulos ?? []).filter((a) => (a.locales ?? ['es']).includes(idioma))
  const lista = content.numero > 0 ? todos.slice(0, content.numero) : todos.slice(0, 12)
  return (
    <Seccion id={id} tipo="blog_lista" design={design} className={`os-blog--c${columnas}`}>
      <div className="os-ancho os-pila">
        <Titulo valor={content.titulo} fino="titulo" />
        {lista.length ? (
          <ul className="os-blog__lista">
            {lista.map((a) => (
              <li key={a.id} className="os-articulo">
                <a href={enlazar.aRuta(a.path?.[idioma] ?? a.path?.es ?? '/')} className="os-articulo__enlace">
                  <span className={cx('os-articulo__media')}><Imagen campo={a.cover} decorativa className="os-articulo__img" sizes="(max-width: 640px) 100vw, 33vw" /></span>
                  <span className="os-articulo__titulo">{t(a.title, idioma)}</span>
                  {design.mostrar_fecha !== false && a.published_at ? <span className="os-articulo__fecha">{formatearFecha(a.published_at, idioma)}</span> : null}
                  {design.mostrar_extracto !== false && t(a.meta_description, idioma) ? <span className="os-articulo__extracto">{t(a.meta_description, idioma)}</span> : null}
                </a>
              </li>
            ))}
          </ul>
        ) : <p className="os-vacio">{tr.interfaz('sin_articulos')}</p>}
        <Boton enlace={content.boton} fino="boton" />
      </div>
    </Seccion>
  )
}
