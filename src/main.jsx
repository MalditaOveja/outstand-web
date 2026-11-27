// Arranque de la web pública (especificación §2.2 y §8.5).
// - Con datos (el HTML lo generó el build, fase 4): hydrateRoot sobre el HTML
//   ya dibujado, con los MISMOS datos y componentes (src/site/Sitio.jsx).
// - Sin datos (dist/index.html de ahora): la página provisional «Hola».
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import '@fontsource-variable/tiktok-sans/standard.css'
import './site/site.css'
import App from './App.jsx'
import Sitio from './site/Sitio.jsx'
import { leerDatosPagina, ID_RAIZ } from './site/arranque.js'

const datos = leerDatosPagina(document)
const raiz = document.getElementById(ID_RAIZ)

if (datos) {
  hydrateRoot(raiz, <StrictMode><Sitio sitio={datos.sitio} ruta={datos.ruta} baseMedios={datos.baseMedios} /></StrictMode>)
} else {
  createRoot(raiz).render(<StrictMode><App /></StrictMode>)
}
