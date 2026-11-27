// Páginas legales (/legal/…, §3.12): título, texto con los marcadores
// sustituidos, tabla de cookies y fecha de actualización. Las termina la fase 8.
import { Fragment } from 'react'
import { useSitio } from './contexto.js'
import { Html } from './comun.jsx'
import { textoLegal } from './legal.js'
import { t, textoInterfaz, formatearFecha } from '../shared/i18n.js'

const CATEGORIAS = {
  tecnica: { es: 'Técnica', en: 'Technical', ca: 'Tècnica' },
  preferencias: { es: 'Preferencias', en: 'Preferences', ca: 'Preferències' },
  analitica: { es: 'Analítica', en: 'Analytics', ca: 'Analítica' },
  publicidad: { es: 'Publicidad', en: 'Advertising', ca: 'Publicitat' },
}

function TablaCookies() {
  const { sitio, idioma } = useSitio()
  if (!sitio.cookies.length) return null
  return (
    <div className="os-tabla">
      <table>
        <thead><tr><th scope="col">Cookie</th><th scope="col">Proveedor</th><th scope="col">Categoría</th><th scope="col">Finalidad</th><th scope="col">Duración</th></tr></thead>
        <tbody>
          {sitio.cookies.map((c, i) => (
            <tr key={i}><td>{c.name}</td><td>{c.provider}</td><td>{t(CATEGORIAS[c.category], idioma)}</td><td>{t(c.purpose, idioma)}</td><td>{t(c.duration, idioma)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function PaginaLegal({ legal }) {
  const ctx = useSitio()
  const { idioma, interfaz } = ctx
  const html = textoLegal(t(legal.body_html, idioma), ctx, { fecha: legal.content_updated_at })
  const partes = html.split('{{tabla_cookies}}')
  return (
    <section className="os-sec os-sec--legal os-f-fondo os-esp--normal os-al--izquierda">
      <div className="os-ancho os-pila">
        <h1 className="os-legal__h1">{t(legal.title, idioma)}</h1>
        {partes.map((p, i) => (
          <Fragment key={i}>
            {i > 0 ? <TablaCookies /> : null}
            <Html html={p} perfil="rico_largo" className="os-rico os-rico--largo" />
          </Fragment>
        ))}
        {/* La fecha sale sola si el texto no lleva ya el marcador {{fecha_actualizacion}}. */}
        {legal.content_updated_at && !t(legal.body_html, idioma).includes('{{fecha_actualizacion}}') ? (
          <p className="os-legal__fecha">{textoInterfaz('actualizado', idioma, interfaz)}: {formatearFecha(legal.content_updated_at, idioma)}</p>
        ) : null}
      </div>
    </section>
  )
}
