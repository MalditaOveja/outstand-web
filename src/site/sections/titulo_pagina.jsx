// 2 · Título de página (§5.3). «STANDS», «DISEÑO DE ESPACIOS RETAIL». Es el h1.
import { Seccion, ConSaltos, Parrafo, useT, useFinos } from '../comun.jsx'

export default function TituloPagina({ id, design, content }) {
  const tr = useT()
  const f = useFinos()
  return (
    <Seccion id={id} tipo="titulo_pagina" design={design} className={`os-titular--${design.tamano ?? 'grande'}`}>
      <div className="os-ancho">
        <h1 {...f('titulo', { className: 'os-titular__h1' })}><ConSaltos texto={tr(content.titulo)} /></h1>
        <Parrafo valor={content.subtitulo} className="os-titular__sub" fino="subtitulo" />
      </div>
    </Seccion>
  )
}
