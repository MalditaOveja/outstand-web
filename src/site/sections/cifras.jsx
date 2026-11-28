// 6 · Cifras (§5.3). «+100 Proyectos ejecutados…».
import { Seccion, ConSaltos, useT, useFinos } from '../comun.jsx'

export default function Cifras({ id, design, content }) {
  const tr = useT()
  const f = useFinos()
  const columnas = design.columnas === 'auto' || !design.columnas ? 'auto' : Number(design.columnas)
  return (
    <Seccion id={id} tipo="cifras" design={design} className={`os-cifras--c${columnas}`}>
      <ul {...f('cifras', { className: 'os-ancho os-cifras__lista' })}>
        {(content.cifras ?? []).map((c) => (
          <li key={c.id} className="os-cifras__item">
            <p {...f(`cifras.${c.id}.valor`, { className: 'os-cifras__valor' })}>{tr(c.valor)}</p>
            {tr(c.descripcion) ? <p {...f(`cifras.${c.id}.descripcion`, { className: 'os-cifras__desc' })}><ConSaltos texto={tr(c.descripcion)} /></p> : null}
          </li>
        ))}
      </ul>
    </Seccion>
  )
}
