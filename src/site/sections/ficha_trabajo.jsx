// 19 · Ficha del trabajo (§5.3). Solo en páginas de trabajo: muestra los datos
// de la ficha de la página (título como h1, cliente, año, servicios y portada).
import { Seccion, Imagen, useT, cx } from '../comun.jsx'
import { useSitio } from '../contexto.js'
import { t } from '../../shared/i18n.js'

export default function FichaTrabajo({ id, design, indice }) {
  const tr = useT()
  const { sitio, idioma, pagina, enlazar } = useSitio()
  const meta = pagina?.meta ?? {}
  const servicios = (meta.servicios ?? []).map((sid) => ({ id: sid, href: enlazar.aPagina(sid), titulo: t(sitio.paginas[sid]?.title, idioma) })).filter((s) => s.titulo)
  const portada = design.portada ?? 'ancha'
  return (
    <Seccion id={id} tipo="ficha_trabajo" design={design} className={cx(`os-ficha--${portada}`)}>
      <div className="os-ancho os-pila">
        <h1 className="os-ficha__h1">{t(pagina?.title, idioma)}</h1>
        {tr(meta.resumen) ? <p className="os-intro">{tr(meta.resumen)}</p> : null}
        <dl className="os-ficha__datos">
          {meta.cliente ? <div><dt>{tr.interfaz('cliente')}</dt><dd>{meta.cliente}</dd></div> : null}
          {meta.anio ? <div><dt>{tr.interfaz('anio')}</dt><dd>{meta.anio}</dd></div> : null}
          {servicios.length ? (
            <div><dt>{tr.interfaz('servicios')}</dt><dd>{servicios.map((s, i) => <span key={s.id}>{i > 0 ? ', ' : null}{s.href ? <a href={s.href}>{s.titulo}</a> : s.titulo}</span>)}</dd></div>
          ) : null}
        </dl>
      </div>
      {portada !== 'sin' && meta.portada ? (
        <div className={cx('os-ficha__portada', portada === 'caja' && 'os-ancho')}>
          <Imagen campo={meta.portada} className="os-ficha__img" sizes={portada === 'caja' ? 'min(92vw, 1320px)' : '100vw'} prioridad={indice <= 1} />
        </div>
      ) : null}
    </Seccion>
  )
}
