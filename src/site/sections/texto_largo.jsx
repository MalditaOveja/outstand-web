// 17 · Texto largo (§5.3). Nosotros, casos de estudio. Títulos, listas, citas,
// enlaces e imágenes (editor completo del anexo C.3).
import { Seccion, Html, useT } from '../comun.jsx'

export default function TextoLargo({ id, design, content }) {
  const tr = useT()
  return (
    <Seccion id={id} tipo="texto_largo" design={design} className={`os-lectura--${design.ancho_lectura ?? 'estrecho'}`}>
      <div className="os-ancho">
        <Html html={tr(content.cuerpo)} perfil="rico_largo" className="os-rico os-rico--largo" fino="cuerpo" />
      </div>
    </Seccion>
  )
}
