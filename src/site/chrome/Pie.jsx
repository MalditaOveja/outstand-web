// Pie de página (§3.7): logo, frase, correo, redes y enlaces del bloque Pie.
// Los enlaces legales se añaden solos (y «Configurar cookies», cuando el banner
// esté activo, fase 8).
import { useSitio } from '../contexto.js'
import { ConSaltos, Imagen, ImagenMedio, cx, crearFinos } from '../comun.jsx'
import { atributosExterno } from '../../shared/links.js'
import { REDES } from '../../shared/schemas/pie.js'
import { claseFondo } from '../../shared/theme.js'
import { t, textoInterfaz } from '../../shared/i18n.js'
import { LEGALES } from '../../shared/sitio.js'
import { hrefSeguro } from '../../shared/sanitize.js'

const NOMBRE_RED = Object.fromEntries(REDES)

export default function Pie() {
  const { sitio, idioma, interfaz, enlazar, modo } = useSitio()
  const pie = Object.values(sitio.bloques).find((b) => b.key === 'pie')
  const c = pie?.content ?? {}
  const fondo = pie?.design?.fondo ?? 'oscuro'
  const frase = t(c.frase, idioma)
  const correo = c.correo || sitio.ajustes.contacto?.correo
  const enlaces = (c.enlaces ?? []).map((el) => {
    const e = enlazar.resolver(el.enlace)
    return e && e.etiqueta ? { key: el.id, ...e } : null
  }).filter(Boolean)
  const legales = LEGALES.map((k) => sitio.legal[k]).filter((l) => l && l.path?.[idioma] && t(l.title, idioma))
    .map((l) => ({ key: `legal-${l.key}`, href: enlazar.aRuta(l.path[idioma]), etiqueta: t(l.title, idioma), externo: false }))
  const redes = (c.redes ?? []).filter((r) => hrefSeguro(r.url)?.startsWith('https://'))
  return (
    // Ajustes finos del pie: solo el aire de arriba y de abajo (su relleno).
    <footer {...crearFinos('pie', pie?.design, c, modo)('seccion', { className: cx('os-pie', claseFondo(fondo)), relleno: true })}>
      <div className="os-ancho os-pie__arriba">
        <div className="os-pie__logo">
          {c.logo?.media ? <Imagen campo={c.logo} className="os-pie__logo-img" sizes="260px" encuadre={false} />
            : <ImagenMedio id={sitio.ajustes.marca?.logo_pie} className="os-pie__logo-img" sizes="260px" />}
        </div>
        <div className="os-pie__texto">
          {frase ? <p className="os-pie__frase"><ConSaltos texto={frase} /></p> : null}
          {correo ? <a className="os-pie__correo" href={`mailto:${correo}`}>{correo}</a> : null}
          {redes.length ? (
            <ul className="os-pie__redes" aria-label={textoInterfaz('redes', idioma, interfaz)}>
              {redes.map((r) => <li key={r.id}><a href={r.url} {...atributosExterno(true)}>{NOMBRE_RED[r.red] ?? r.red}</a></li>)}
            </ul>
          ) : null}
        </div>
      </div>
      <nav className="os-ancho os-pie__nav" aria-label={textoInterfaz('pie', idioma, interfaz)}>
        <ul className="os-pie__lista">
          {[...enlaces, ...legales].map((e) => (
            <li key={e.key}><a href={e.href} {...atributosExterno(e.externo)}>{e.etiqueta}</a></li>
          ))}
        </ul>
      </nav>
    </footer>
  )
}
