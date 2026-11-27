// La web pública: cabecera, secciones de la página y pie, con los colores de
// Marca. La usan el build (renderToString), el arranque de la web (hydrateRoot)
// y la vista previa del panel, siempre con los mismos datos («el sitio»,
// src/shared/sitio.js).
//
// Reglas para que hydrateRoot no falle (§8.5): todo sale de las props; nada
// depende del navegador (ni la hora, ni el tamaño de la ventana, ni
// localStorage) al dibujar. Lo que dependa del navegador, en un useEffect.
// Los estilos se adaptan al ancho de .os-site (container queries), no al de
// la ventana: así la vista previa «móvil» del panel es real sin iframe.
import { useMemo } from 'react'
import { ContextoSitio } from './contexto.js'
import Cabecera from './chrome/Cabecera.jsx'
import Pie from './chrome/Pie.jsx'
import Secciones from './Secciones.jsx'
import PaginaLegal from './PaginaLegal.jsx'
import { resolverRuta, madres as madresDe, datosIdioma, paginaInicio } from '../shared/sitio.js'
import { crearEnlazador } from '../shared/links.js'
import { cssMarca } from '../shared/theme.js'
import { textoInterfaz } from '../shared/i18n.js'
import { BASE_LOCAL } from '../shared/images.js'

/**
 * @param {{
 *   sitio: object,            datos de la web (shared/sitio.js)
 *   ruta: string,             dirección de la web: '/', '/stands', '/en/stands'…
 *   rutaA?: (r: string) => string,  cómo se escriben los enlaces internos (vista previa)
 *   baseMedios?: string,      de dónde salen las imágenes ('' = /media/… de la propia web)
 *   modo?: 'publico' | 'vista_previa',
 *   estiloMarca?: boolean,    incluir <style> con los colores (en el build va en <head>)
 *   antes?: React.ReactNode,  algo antes de la cabecera (la banda de la vista previa)
 * }} props
 */
export default function Sitio({ sitio, ruta, rutaA, baseMedios = BASE_LOCAL, modo = 'publico', estiloMarca = true, antes = null }) {
  const destino = useMemo(() => resolverRuta(sitio, ruta), [sitio, ruta])
  const { idioma } = destino
  const pagina = destino.tipo === 'pagina' ? destino.pagina : null
  const contexto = useMemo(() => ({
    sitio,
    idioma,
    destino,
    pagina,
    madres: pagina ? madresDe(sitio, pagina.id) : [],
    // Como en la web publicada: los enlaces a páginas ocultas no se dibujan.
    enlazar: crearEnlazador(sitio, idioma, { rutaA }),
    baseMedios,
    interfaz: sitio.ajustes?.interfaz ?? {},
    modo,
  }), [sitio, idioma, destino, pagina, rutaA, baseMedios, modo])
  const css = useMemo(() => cssMarca(sitio.tokens), [sitio.tokens])
  const txt = (clave) => textoInterfaz(clave, idioma, contexto.interfaz)
  const inicio = paginaInicio(sitio)
  const estiloCabecera = pagina?.header_style === 'oscura' ? 'oscura' : 'clara'

  return (
    <ContextoSitio.Provider value={contexto}>
      <div className="os-site" lang={datosIdioma(sitio, idioma).html_lang} data-pagina={pagina?.id ?? destino.tipo}>
        {estiloMarca ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
        {antes}
        <a className="os-saltar" href="#os-contenido">{txt('saltar')}</a>
        <Cabecera estilo={estiloCabecera} />
        <main id="os-contenido" className="os-main" tabIndex={-1}>
          {pagina ? <Secciones pagina={pagina} sitio={sitio} /> : null}
          {destino.tipo === 'legal' ? <PaginaLegal legal={destino.legal} /> : null}
          {destino.tipo === 'no_encontrada' ? (
            <section className="os-sec os-sec--no-encontrada os-f-fondo os-esp--amplio os-al--centrada">
              <div className="os-ancho os-pila">
                <h1 className="os-titular__h1 os-titular--medio">{txt('no_encontrada_titulo')}</h1>
                <p className="os-intro">{txt('no_encontrada_texto')}</p>
                {inicio ? <a className="os-boton" href={contexto.enlazar.aPagina(inicio.id)}>{txt('volver_inicio')}</a> : null}
              </div>
            </section>
          ) : null}
        </main>
        <Pie />
      </div>
    </ContextoSitio.Provider>
  )
}
