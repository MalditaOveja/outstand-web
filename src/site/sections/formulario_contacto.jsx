// 16 · Formulario de contacto (§5.3 y §12). En la fase 2 se dibuja entero,
// pero todavía no envía: la función /api/contact, Turnstile y los avisos
// llegan en la fase 8. La primera capa informativa y la casilla vienen de Legal.
import { useId } from 'react'
import { Seccion, Titulo, Parrafo, Html, useT, cx } from '../comun.jsx'
import { useSitio } from '../contexto.js'
import { serviciosPublicados } from '../../shared/sitio.js'
import { t } from '../../shared/i18n.js'
import { textoLegal } from '../legal.js'

export default function FormularioContacto({ id, design, content }) {
  const tr = useT()
  const ctx = useSitio()
  const { sitio, idioma } = ctx
  const uid = useId()
  const f = sitio.ajustes.formulario ?? {}
  const etiqueta = (campo, clave) => tr(content[campo]) || tr.interfaz(clave)
  const servicios = serviciosPublicados(sitio)
  const mostrarTelefono = content.mostrar_telefono !== false && f.mostrar_telefono !== false
  const mostrarServicio = content.mostrar_servicio !== false && f.mostrar_servicio !== false && servicios.length > 0
  const campo = (n) => `${uid}-${n}`
  return (
    <Seccion id={id} tipo="formulario_contacto" design={design} className={cx(`os-form--${design.disposicion ?? 'solo'}`)}>
      <div className="os-ancho os-form__rejilla">
        <div className="os-form__texto os-pila">
          <Titulo valor={content.titulo} fino="titulo" />
          <Parrafo valor={content.introduccion} className="os-intro" fino="introduccion" />
        </div>
        <form className="os-form" method="post" action="/api/contact" noValidate onSubmit={(e) => e.preventDefault()}>
          <p className="os-campo">
            <label htmlFor={campo('nombre')}>{etiqueta('etiqueta_nombre', 'nombre')}</label>
            <input id={campo('nombre')} name="name" type="text" autoComplete="name" required maxLength={120} />
          </p>
          <p className="os-campo">
            <label htmlFor={campo('correo')}>{etiqueta('etiqueta_correo', 'correo')}</label>
            <input id={campo('correo')} name="email" type="email" autoComplete="email" required maxLength={180} />
          </p>
          {mostrarTelefono ? (
            <p className="os-campo">
              <label htmlFor={campo('telefono')}>{etiqueta('etiqueta_telefono', 'telefono')} <span className="os-campo__opcional">{tr.interfaz('opcional')}</span></label>
              <input id={campo('telefono')} name="phone" type="tel" autoComplete="tel" maxLength={60} />
            </p>
          ) : null}
          {mostrarServicio ? (
            <p className="os-campo">
              <label htmlFor={campo('servicio')}>{etiqueta('etiqueta_servicio', 'servicio')} <span className="os-campo__opcional">{tr.interfaz('opcional')}</span></label>
              <select id={campo('servicio')} name="service" defaultValue="">
                <option value="">{tr.interfaz('elige')}</option>
                {servicios.map((s) => <option key={s.id} value={t(s.title, 'es')}>{t(s.title, idioma)}</option>)}
                <option value="Otro">{tr.interfaz('otro')}</option>
              </select>
            </p>
          ) : null}
          <p className="os-campo os-campo--ancho">
            <label htmlFor={campo('mensaje')}>{etiqueta('etiqueta_mensaje', 'mensaje')}</label>
            <textarea id={campo('mensaje')} name="message" rows={6} required maxLength={5000} />
          </p>
          <Html html={textoLegal(t(f.primera_capa, idioma), ctx)} className="os-rico os-form__capa" />
          <p className="os-campo os-campo--casilla">
            <input id={campo('consentimiento')} name="consent" type="checkbox" required />
            <label htmlFor={campo('consentimiento')}><Html html={textoLegal(t(f.casilla, idioma), ctx)} como="span" /></label>
          </p>
          <p className="os-form__enviar">
            <button type="submit" className="os-boton">{tr(content.texto_boton) || tr.interfaz('enviar')}</button>
          </p>
        </form>
      </div>
    </Seccion>
  )
}
