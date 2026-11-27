// Selector de idioma («ES · EN · CA», §9): solo con dos o más idiomas activos.
// Lleva a la misma página en el otro idioma o, si no existe, a su inicio.
import { useSitio } from '../contexto.js'
import { idiomasActivos, rutaEnIdioma, datosIdioma } from '../../shared/sitio.js'
import { textoInterfaz } from '../../shared/i18n.js'

export default function SelectorIdioma({ className }) {
  const { sitio, idioma, destino, enlazar, interfaz } = useSitio()
  const activos = idiomasActivos(sitio)
  if (activos.length < 2) return null
  return (
    <ul className={className} aria-label={textoInterfaz('idioma', idioma, interfaz)}>
      {activos.map((codigo) => (
        <li key={codigo}>
          <a href={enlazar.aRuta(rutaEnIdioma(sitio, destino, codigo))} hrefLang={datosIdioma(sitio, codigo).html_lang}
            lang={datosIdioma(sitio, codigo).html_lang} aria-current={codigo === idioma ? 'true' : undefined} className="os-idioma">
            {codigo.toUpperCase()}
          </a>
        </li>
      ))}
    </ul>
  )
}
