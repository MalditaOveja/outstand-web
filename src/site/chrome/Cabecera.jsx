// Cabecera (§6.4). No es una sección: la forman el bloque Menú y la opción
// «cabecera» de cada página.
// - Clara: logo oscuro a la izquierda y menú; la página actual, subrayada en
//   naranja de enlaces.
// - Oscura: fondo oscuro y menú centrado en naranja de marca, sin logo
//   pequeño (pensada para ir con Portada con logo).
// - En el móvil: botón de hamburguesa (☰) que abre el menú a pantalla completa
//   y se convierte en una ✕ para cerrarlo. El nombre del botón («Menú» o
//   «Cerrar») está en el texto oculto, para los lectores de pantalla. Con dos o
//   más idiomas activos, el selector de idioma va al final.
// El menú del móvil se abre en el navegador (useState): el HTML del build sale
// con el menú cerrado, así que hydrateRoot encuentra lo mismo.
import { useEffect, useId, useRef, useState } from 'react'
import { useSitio } from '../contexto.js'
import { ImagenMedio, cx } from '../comun.jsx'
import { atributosExterno } from '../../shared/links.js'
import { textoInterfaz } from '../../shared/i18n.js'
import SelectorIdioma from './SelectorIdioma.jsx'

/** Icono de hamburguesa (tres rayas) o de cerrar (✕), dibujado con CSS. */
function Icono({ cerrar = false }) {
  return (
    <span className={cerrar ? 'os-icono-menu os-icono-menu--cerrar' : 'os-icono-menu'} aria-hidden="true">
      <span /><span /><span />
    </span>
  )
}

/** Elementos del menú ya resueltos: [{ key, href, etiqueta, externo, actual }]. */
export function elementosMenu({ sitio, enlazar, pagina, madres }) {
  const menu = Object.values(sitio.bloques).find((b) => b.key === 'menu')
  return (menu?.content?.elementos ?? []).map((el) => {
    const e = enlazar.resolver(el.enlace)
    if (!e || !e.etiqueta) return null
    return { key: el.id, ...e, actual: enlazar.esActual(el.enlace, pagina, madres) }
  }).filter(Boolean)
}

export default function Cabecera({ estilo = 'clara' }) {
  const ctx = useSitio()
  const { sitio, idioma, interfaz, enlazar } = ctx
  const [abierto, setAbierto] = useState(false)
  const boton = useRef(null)
  const panel = useRef(null)
  const idPanel = useId()
  const elementos = elementosMenu(ctx)
  const oscura = estilo === 'oscura'
  const logo = sitio.ajustes.marca?.logo_oscuro
  const inicio = Object.values(sitio.paginas).find((p) => p.kind === 'inicio')
  const hrefInicio = inicio ? enlazar.aPagina(inicio.id) : null
  const txt = (clave) => textoInterfaz(clave, idioma, interfaz)

  // Escape cierra el menú; el foco va al primer enlace al abrir y vuelve al botón al cerrar.
  useEffect(() => {
    if (!abierto) return undefined
    const primero = panel.current?.querySelector('a, button')
    primero?.focus()
    const alTeclado = (e) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus() } }
    document.addEventListener('keydown', alTeclado)
    return () => document.removeEventListener('keydown', alTeclado)
  }, [abierto])

  const lista = (clase) => (
    <ul className={clase}>
      {elementos.map((e) => (
        <li key={e.key}>
          <a href={e.href} className="os-cab__enlace" aria-current={e.actual ? 'page' : undefined} {...atributosExterno(e.externo)}
            onClick={() => setAbierto(false)}>
            {e.etiqueta}
          </a>
        </li>
      ))}
    </ul>
  )

  return (
    <header className={cx('os-cab', oscura ? 'os-cab--oscura os-f-oscuro' : 'os-cab--clara os-f-fondo')}>
      <div className="os-cab__barra">
        {!oscura && logo && hrefInicio ? (
          <a href={hrefInicio} className="os-cab__logo" aria-label={`${sitio.ajustes.general?.nombre ?? 'Outstand'}, ${txt('inicio').toLowerCase()}`}>
            <ImagenMedio id={logo} sizes="150px" prioridad alt="" className="os-cab__logo-img" />
          </a>
        ) : null}
        <nav className="os-cab__nav" aria-label={txt('principal')}>
          {lista('os-cab__lista')}
        </nav>
        <SelectorIdioma className="os-cab__idiomas" />
        <button ref={boton} type="button" className="os-cab__boton" aria-expanded={abierto} aria-controls={idPanel}
          onClick={() => setAbierto((v) => !v)}>
          <Icono cerrar={abierto} />
          <span className="os-oculto">{txt(abierto ? 'cerrar' : 'menu')}</span>
        </button>
      </div>
      <div ref={panel} id={idPanel} className="os-cab__panel os-f-oscuro" hidden={!abierto}>
        <div className="os-cab__panel-barra">
          <button type="button" className="os-cab__boton os-cab__boton--cerrar" onClick={() => { setAbierto(false); boton.current?.focus() }}>
            <Icono cerrar />
            <span className="os-oculto">{txt('cerrar')}</span>
          </button>
        </div>
        <nav aria-label={txt('principal')}>
          {lista('os-cab__lista-movil')}
        </nav>
        <SelectorIdioma className="os-cab__idiomas-movil" />
      </div>
    </header>
  )
}
