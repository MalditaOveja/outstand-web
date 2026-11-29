// Vista previa a pantalla completa (§8.2): /admin/vista-previa/<idioma>/<ruta>.
// Enseña el BORRADOR guardado con los mismos componentes que la web pública
// (src/site/Sitio.jsx), con la banda «Vista previa del borrador · no es la web
// pública». Se puede navegar por toda la web: los enlaces internos se quedan
// dentro de la vista previa. El panel entero lleva noindex (admin.html y
// _headers), así que esta página tampoco se indexa.
import { useCallback, useEffect, useMemo, useState } from 'react'
import '../../site/site.css'
import Sitio from '../../site/Sitio.jsx'
import { usePanel } from '../contexto.js'
import { Cargando, AvisoError } from '../componentes/comun.jsx'
import { BotonAyuda } from '../componentes/Ayuda.jsx'
import { leerRutaVistaPrevia, rutaVistaPrevia, rutaDe, BASE_VISTA_PREVIA } from '../rutas.js'
import { resolverRuta } from '../../shared/sitio.js'
import { t } from '../../shared/i18n.js'

const NOMBRES = { es: 'Español', en: 'English', ca: 'Català' }
const EN_ESPANOL = { es: 'español', en: 'inglés', ca: 'catalán' }

/** Convierte un clic en un enlace de la web en una navegación dentro de la vista previa. */
function destinoDeClic(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null
  const a = e.target.closest?.('a[href]')
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return null
  const href = a.getAttribute('href')
  if (!href || href.startsWith('#') || /^(mailto|tel):/i.test(href)) return null
  if (href.startsWith(`${BASE_VISTA_PREVIA}/`) || href === BASE_VISTA_PREVIA) return href
  // Rutas propias de la web escritas a mano (en un texto con formato): a la vista previa.
  if (href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/admin')) return rutaVistaPrevia(href)
  return null
}

export default function VistaPrevia({ params }) {
  const { cliente, navegar } = usePanel()
  const [estado, setEstado] = useState({ cargando: true, error: null, sitio: null })
  const { idioma, ruta } = leerRutaVistaPrevia(params?.ruta)

  const cargar = useCallback(() => {
    setEstado((e) => ({ ...e, cargando: true, error: null }))
    cliente.get('/vista-previa')
      .then((r) => setEstado({ cargando: false, error: null, sitio: r.sitio }))
      .catch((error) => setEstado({ cargando: false, error, sitio: null }))
  }, [cliente])
  useEffect(cargar, [cargar])

  const destino = useMemo(() => (estado.sitio ? resolverRuta(estado.sitio, ruta) : null), [estado.sitio, ruta])

  // Título de la pestaña y vuelta arriba al cambiar de página (salvo con #ancla).
  useEffect(() => {
    if (!destino) return
    const titulo = destino.tipo === 'pagina'
      ? (destino.pagina.seo?.[idioma]?.title || destino.pagina.seo?.es?.title || t(destino.pagina.title, idioma))
      : destino.tipo === 'legal' ? t(destino.legal.title, idioma) : 'No encontrada'
    document.title = `Vista previa · ${titulo || 'Outstand'}`
    if (!window.location.hash) window.scrollTo(0, 0)
  }, [destino, idioma])

  const alHacerClic = (e) => {
    const href = destinoDeClic(e)
    if (!href) return
    e.preventDefault()
    navegar(href)
  }

  if (estado.cargando && !estado.sitio) return <div className="op-panel op-panel--arranque"><Cargando texto="Cargando la vista previa…" /></div>
  if (estado.error) return <div className="op-panel op-panel--arranque"><AvisoError error={estado.error} alReintentar={cargar} /></div>

  const pagina = destino?.tipo === 'pagina' ? destino.pagina : null
  const enIdioma = (codigo) => rutaVistaPrevia(
    pagina?.path?.[codigo] ?? (destino?.tipo === 'legal' ? destino.legal.path?.[codigo] : null) ?? (codigo === 'es' ? '/' : `/${codigo}`),
  )
  const apagado = estado.sitio.idiomas.find((i) => i.code === idioma)?.enabled === false
  const volver = pagina ? rutaDe('editor', { id: pagina.id }) : rutaDe('paginas')

  const banda = (
    <div className="op-banda-previa" role="region" aria-label="Vista previa">
      <p className="op-banda-previa__texto"><strong>Vista previa del borrador</strong> · no es la web pública</p>
      {pagina && !pagina.visible ? <p className="op-banda-previa__aviso">Esta página está oculta: no saldrá en la web.</p> : null}
      {apagado ? <p className="op-banda-previa__aviso">El {EN_ESPANOL[idioma]} está apagado en la web: aquí lo puedes revisar, y lo que falte se ve en español.</p> : null}
      <nav className="op-banda-previa__idiomas" aria-label="Idioma de la vista previa">
        {['es', 'en', 'ca'].map((c) => (
          <a key={c} href={enIdioma(c)} aria-current={c === idioma ? 'true' : undefined} title={NOMBRES[c]}
            onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey) return; e.preventDefault(); navegar(enIdioma(c)) }}>
            {c.toUpperCase()}
          </a>
        ))}
      </nav>
      <button type="button" className="op-boton op-banda-previa__boton" onClick={cargar} disabled={estado.cargando}>
        {estado.cargando ? 'Actualizando…' : 'Actualizar'}
      </button>
      <a className="op-boton op-banda-previa__boton" href={volver}
        onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey) return; e.preventDefault(); navegar(volver) }}>
        Volver al panel
      </a>
      <BotonAyuda apartado="vista-previa" nombre="Vista previa a pantalla completa" />
    </div>
  )

  return (
    // El clic se captura aquí para que los enlaces de la web no salgan de la vista previa
    // (con el teclado, Intro sobre un enlace también lanza un «click»).
    <div className="op-vista-previa" onClick={alHacerClic}>
      {banda}
      <Sitio sitio={estado.sitio} ruta={ruta} rutaA={rutaVistaPrevia} modo="vista_previa" />
    </div>
  )
}
