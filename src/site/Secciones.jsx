// Dibuja las secciones de una página con su componente. Una sección de tipo
// «bloque global» muestra el bloque tal cual (su tipo, diseño y contenido).
import { COMPONENTES } from './sections/index.js'
import { diseno, ConFinos } from './comun.jsx'

/** El tipo, diseño y contenido que se dibujan para una sección (resolviendo los bloques globales). */
export function resolverSeccion(seccion, sitio) {
  if (seccion.type !== 'bloque_global') return { tipo: seccion.type, design: seccion.design, content: seccion.content }
  const b = sitio.bloques[seccion.global_block_id]
  if (!b) return null
  return { tipo: b.type, design: b.design, content: b.content, bloque: b.key }
}

export function Seccion({ seccion, sitio, indice }) {
  const r = resolverSeccion(seccion, sitio)
  if (!r) return null
  const Componente = COMPONENTES[r.tipo]
  if (!Componente) return null
  const design = diseno(r.tipo, r.design)
  const content = r.content ?? {}
  return (
    <ConFinos tipo={r.tipo} design={design} content={content}>
      <Componente id={seccion.id} design={design} content={content} indice={indice} bloque={r.bloque} />
    </ConFinos>
  )
}

export default function Secciones({ pagina, sitio }) {
  return (pagina?.secciones ?? []).map((s, i) => <Seccion key={s.id} seccion={s} sitio={sitio} indice={i} />)
}
