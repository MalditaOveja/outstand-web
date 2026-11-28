// 18 · Suscripción a la newsletter (§5.3 y §11). Módulo desactivado: la
// sección solo se dibuja con el módulo activo, y todavía no envía (fase 9).
import { useId } from 'react'
import { Seccion, Titulo, Parrafo, Html, useT } from '../comun.jsx'
import { useSitio } from '../contexto.js'
import { t } from '../../shared/i18n.js'

export default function Newsletter({ id, design, content }) {
  const tr = useT()
  const { sitio, idioma } = useSitio()
  const uid = useId()
  if (sitio.ajustes.modulos?.newsletter !== true) return null
  const n = sitio.ajustes.newsletter ?? {}
  return (
    <Seccion id={id} tipo="newsletter" design={design}>
      <div className="os-ancho os-pila os-news">
        <Titulo valor={content.titulo} fino="titulo" />
        <Parrafo valor={content.texto} className="os-intro" fino="texto" />
        <form className="os-news__form" method="post" action="/api/newsletter" noValidate onSubmit={(e) => e.preventDefault()}>
          <p className="os-campo">
            <label htmlFor={`${uid}-correo`}>{tr.interfaz('correo')}</label>
            <input id={`${uid}-correo`} name="email" type="email" autoComplete="email" required maxLength={180} />
          </p>
          <p className="os-campo os-campo--casilla">
            <input id={`${uid}-casilla`} name="consent" type="checkbox" required />
            <label htmlFor={`${uid}-casilla`}><Html html={t(n.casilla, idioma)} como="span" /></label>
          </p>
          <p className="os-form__enviar"><button type="submit" className="os-boton">{tr(content.texto_boton) || tr.interfaz('suscribirme')}</button></p>
        </form>
      </div>
    </Seccion>
  )
}
