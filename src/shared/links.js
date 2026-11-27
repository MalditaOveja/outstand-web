// Enlaces (especificación §5.1). JavaScript puro: lo usan la web, la vista
// previa y el build.
//
// Un enlace guarda { tipo, page_id, url, ancla, etiqueta }:
//  - pagina:   page_id (por id: si la página cambia de URL, sigue funcionando),
//              con un #ancla opcional;
//  - url:      dirección https:// de otra web (o una ruta propia /…);
//  - correo:   el correo en `url` → mailto:;
//  - telefono: el teléfono en `url` → tel:;
//  - ancla:    #ancla de la misma página.
// Un enlace a una página borrada, oculta o sin dirección no se dibuja (null).
import { hrefSeguro, esExterno } from './sanitize.js'
import { t } from './i18n.js'
import { publicada } from './sitio.js'

const RE_ANCLA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Ruta tal cual (en la web pública). La vista previa pone la suya. */
const identidad = (ruta) => ruta

/**
 * Crea las funciones de enlace para un idioma.
 * @param {object} sitio
 * @param {string} idioma
 * @param {{ rutaA?: (ruta: string) => string, permitirOcultas?: boolean }} [opciones]
 *   rutaA: convierte una dirección de la web en la que se usa de verdad (la
 *   vista previa la convierte en /admin/vista-previa/…).
 */
export function crearEnlazador(sitio, idioma, { rutaA = identidad, permitirOcultas = false } = {}) {
  const valePagina = (id) => (permitirOcultas ? Boolean(sitio.paginas[id]) : publicada(sitio, id))

  /** Dirección de una página por su id (o null). */
  function aPagina(id, ancla) {
    const p = sitio.paginas?.[id]
    if (!p || !valePagina(id)) return null
    const ruta = p.path?.[idioma] || p.path?.es
    if (!ruta) return null
    return rutaA(ruta) + (ancla && RE_ANCLA.test(ancla) ? `#${ancla}` : '')
  }

  /** Dirección de una ruta de la web (/legal/privacidad…). */
  function aRuta(ruta) {
    return rutaA(ruta)
  }

  /**
   * Resuelve un enlace del catálogo.
   * @returns {null | { href: string, etiqueta: string, externo: boolean, pagina?: object }}
   */
  function resolver(enlace) {
    if (!enlace || typeof enlace !== 'object') return null
    const etiqueta = t(enlace.etiqueta, idioma)
    switch (enlace.tipo) {
      case 'pagina': {
        const href = aPagina(enlace.page_id, enlace.ancla)
        if (!href) return null
        const pagina = sitio.paginas[enlace.page_id]
        return { href, etiqueta: etiqueta || t(pagina.title, idioma), externo: false, pagina }
      }
      case 'url': {
        const href = hrefSeguro(enlace.url)
        if (!href || !(href.startsWith('https://') || href.startsWith('/'))) return null
        const externo = esExterno(href)
        return { href: href.startsWith('/') ? rutaA(href) : href, etiqueta: etiqueta || href.replace(/^https:\/\//, ''), externo }
      }
      case 'correo': {
        const correo = String(enlace.url ?? '').trim()
        const href = hrefSeguro(`mailto:${correo}`)
        if (!href || !correo.includes('@')) return null
        return { href, etiqueta: etiqueta || correo, externo: false }
      }
      case 'telefono': {
        const tel = String(enlace.url ?? '').trim()
        const href = hrefSeguro(`tel:${tel.replace(/[\s]/g, '')}`)
        if (!href) return null
        return { href, etiqueta: etiqueta || tel, externo: false }
      }
      case 'ancla': {
        if (!RE_ANCLA.test(enlace.ancla ?? '')) return null
        return { href: `#${enlace.ancla}`, etiqueta, externo: false }
      }
      default:
        return null
    }
  }

  /** ¿El enlace lleva a esta página o a una de sus madres? (para marcar el menú, §6.4) */
  function esActual(enlace, paginaActual, madresActual = []) {
    if (enlace?.tipo !== 'pagina' || !paginaActual) return false
    return enlace.page_id === paginaActual.id || madresActual.some((m) => m.id === enlace.page_id)
  }

  return { aPagina, aRuta, resolver, esActual, idioma }
}

/** Atributos de un <a> externo: se abre en otra pestaña sin dar acceso a la web. */
export function atributosExterno(externo) {
  return externo ? { target: '_blank', rel: 'noopener noreferrer' } : {}
}
