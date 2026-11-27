// Dibujo en el build (especificación §2.2 y §8.5): render(url, datos) → HTML.
// Solo se usa al generar la web (vite build --ssr, fase 4) y en las pruebas;
// no es renderizado en servidor: la web publicada es HTML estático.
import { renderToString } from 'react-dom/server'
import Sitio from './site/Sitio.jsx'
import { ID_DATOS, jsonParaScript } from './site/arranque.js'

/**
 * @param {string} url  dirección de la página: '/', '/stands', '/en/stands'…
 * @param {{ sitio: object, baseMedios?: string }} datos
 * @returns {{ html: string, datos: string }}  el HTML de la web y el <script> con sus datos
 */
export function render(url, { sitio, baseMedios = '' }) {
  const html = renderToString(<Sitio sitio={sitio} ruta={url} baseMedios={baseMedios} estiloMarca />)
  const script = `<script type="application/json" id="${ID_DATOS}">${jsonParaScript({ sitio, ruta: url, baseMedios })}</script>`
  return { html, datos: script }
}
