// 14 · Trabajos (§5.3). Índice de Trabajos y «trabajos relacionados».
// El filtro por servicio funciona en el navegador; el HTML del build sale con
// todos los trabajos («Todos»), así que hydrateRoot encuentra lo mismo.
import { useState } from 'react'
import { Seccion, Titulo, Imagen, Boton, useT, cx } from '../comun.jsx'
import { useSitio } from '../contexto.js'
import { trabajosDe } from '../../shared/sitio.js'
import { proporcionCss } from '../../shared/images.js'
import { t } from '../../shared/i18n.js'

export default function Trabajos({ id, design, content }) {
  const tr = useT()
  const { sitio, idioma, enlazar, pagina } = useSitio()
  const [filtro, setFiltro] = useState('todos')
  const lista = trabajosDe(sitio, {
    origen: content.origen, servicio: content.servicio, seleccion: content.seleccion, maximo: content.maximo, excluir: pagina?.id,
  })
  const columnas = Number(design.columnas) || 3
  const servicios = design.filtro
    ? [...new Set(lista.flatMap((p) => p.meta?.servicios ?? []))].map((sid) => sitio.paginas[sid]).filter(Boolean)
    : []
  const visibles = filtro === 'todos' ? lista : lista.filter((p) => (p.meta?.servicios ?? []).includes(filtro))
  return (
    <Seccion id={id} tipo="trabajos" design={design} className={`os-trabajos--c${columnas}`}>
      <div className="os-ancho os-pila">
        <Titulo valor={content.titulo} fino="titulo" />
        {servicios.length > 1 ? (
          <div className="os-filtro" role="group" aria-label={tr.interfaz('filtrar')}>
            {[{ id: 'todos', title: null }, ...servicios].map((s) => (
              <button key={s.id} type="button" className="os-filtro__boton" aria-pressed={filtro === s.id} onClick={() => setFiltro(s.id)}>
                {s.title ? t(s.title, idioma) : tr.interfaz('todos')}
              </button>
            ))}
          </div>
        ) : null}
        {visibles.length ? (
          <ul className="os-trabajos__lista" style={{ '--os-proporcion': proporcionCss(design.proporcion) ?? 'auto' }}>
            {visibles.map((p) => {
              const href = enlazar.aPagina(p.id)
              const datos = [p.meta?.cliente, p.meta?.anio].filter(Boolean).join(' · ')
              return (
                <li key={p.id} className="os-trabajo">
                  <a href={href} className="os-trabajo__enlace">
                    <span className={cx('os-trabajo__media', !proporcionCss(design.proporcion) && 'os-trabajo__media--libre')}>
                      <Imagen campo={p.meta?.portada} decorativa className="os-trabajo__img" sizes={`(max-width: 640px) 100vw, ${Math.round(100 / columnas)}vw`} />
                    </span>
                    <span className="os-trabajo__titulo">{t(p.title, idioma)}</span>
                    {design.mostrar_cliente !== false && datos ? <span className="os-trabajo__datos">{datos}</span> : null}
                  </a>
                </li>
              )
            })}
          </ul>
        ) : <p className="os-vacio">{tr.interfaz('sin_trabajos')}</p>}
        <Boton enlace={content.boton} fino="boton" />
      </div>
    </Seccion>
  )
}
