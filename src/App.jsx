// Página provisional «Hola» (fase 0). La web pública completa la genera el
// build a partir de lo publicado (fase 4); hasta entonces, dist/index.html sin
// datos enseña esto. La web de verdad está en src/site/Sitio.jsx.
import './hola.css'

export default function App() {
  return (
    <main className="hola">
      <p className="hola__marca">OUTSTAND</p>
      <h1 className="hola__titulo">Hola</h1>
      <p className="hola__texto">Web en construcción.</p>
      <p className="hola__version">Fase 0 · despliegue de prueba</p>
    </main>
  )
}
