// Generación de la web a partir de la instantánea publicada (especificación
// §8.5 y anexo 02, apartado E). JavaScript puro, sin leer ni escribir archivos:
// scripts/prerender.mjs le da la plantilla y la instantánea y escribe lo que
// devuelve. Así se prueba entero sin build (tests/web/prerender.test.jsx).
//
// Por cada idioma activo y cada página publicada (y cada página legal):
//  - el HTML de la página con los MISMOS componentes que la web
//    (render(url, datos) de src/entry-server.jsx), metido en la plantilla de
//    Vite con <html lang>, title, description, canonical (sin www ni barra
//    final), hreflang (idiomas activos + x-default), og:* y twitter:*, datos
//    estructurados (Organization en Inicio; BreadcrumbList en subservicios y
//    trabajos) y la precarga de la fuente y de la primera imagen EN EL <head>
//    (React 19 la pone delante del HTML: aquí se lleva a su sitio);
//  - sus datos en <script type="application/json" id="datos-pagina"> para que
//    hydrateRoot arranque sin diferencias, y en dist/data/<idioma>/….json.
// Además: 404.html, sitemap.xml, robots.txt, _redirects, _headers (con la CSP)
// y version.json.
import { IDIOMA_POR_DEFECTO, t, textoInterfaz, esRelleno } from '../shared/i18n.js'
import { sitioDeInstantanea } from '../shared/snapshot.js'
import { idiomasActivos, datosIdioma, madres, paginaInicio } from '../shared/sitio.js'
import { varianteSrc, urlArchivo } from '../shared/images.js'

/** Dirección de la web → archivo de dist/ (sin barra final: anexo E.2). */
export function archivoDeRuta(ruta) {
  if (ruta === '/') return 'index.html'
  return `${ruta.replace(/^\/+/, '')}.html`
}

/** Dirección → archivo de datos: '/en/stands' → 'data/en/stands.json'; '/' → 'data/es/index.json'. */
export function datosDeRuta(ruta, idioma) {
  let resto = ruta
  if (idioma !== IDIOMA_POR_DEFECTO) resto = resto.replace(new RegExp(`^/${idioma}(?=/|$)`), '')
  resto = resto.replace(/^\/+/, '')
  return `data/${idioma}/${resto || 'index'}.json`
}

const escapar = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const jsonEnScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c')
const quitarBarra = (u) => String(u ?? '').replace(/\/+$/, '')

/**
 * El sitio que necesita UNA página: las demás páginas sin sus secciones y las
 * demás páginas legales sin su texto (las listas, el menú y los enlaces solo
 * usan su título, su dirección y su ficha). Así cada HTML no lleva la web entera.
 */
export function sitioParaPagina(sitio, { paginaId = null, legalClave = null } = {}) {
  const paginas = {}
  for (const p of Object.values(sitio.paginas)) paginas[p.id] = p.id === paginaId ? p : { ...p, secciones: [] }
  const legal = {}
  for (const l of Object.values(sitio.legal ?? {})) legal[l.key] = l.key === legalClave ? l : { ...l, body_html: {} }
  const { redirecciones: _r, ...resto } = sitio
  return { ...resto, paginas, legal }
}

/** URL absoluta de una imagen para compartir (og:image). */
function imagenAbsoluta(campo, sitio, sitioUrl, baseMedios) {
  const id = typeof campo === 'string' ? campo : campo?.media
  const medio = id ? sitio.medios?.[id] : null
  const v = medio ? varianteSrc(medio, 1440) : null
  if (!v) return null
  const url = urlArchivo(v.key, baseMedios)
  return /^https?:\/\//.test(url) ? url : `${sitioUrl}${url}`
}

/** Unas 155 letras del texto de la página (sin su título principal), cortadas en una palabra. */
export function extracto(html, max = 155) {
  const main = /<main\b[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1] ?? html
  const texto = main.replace(/<h1\b[\s\S]*?<\/h1>/g, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, ' ').replace(/ ([.,;:!?…»)])/g, '$1').trim()
  if (texto.length <= max) return texto
  const corte = texto.slice(0, max - 1)
  return `${corte.slice(0, Math.max(corte.lastIndexOf(' '), max - 30)).trim()}…`
}

/** La plantilla de Vite con el <head> y el contenido de una página. */
export function montarHtml(plantilla, { lang, titulo, cabeza = '', cuerpo = '', datos = '', noindex = false }) {
  let html = plantilla
  html = html.replace(/<html\b[^>]*>/, `<html lang="${escapar(lang)}">`)
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapar(titulo)}</title>`)
  // La plantilla lleva noindex (la «página provisional»). En la web generada,
  // solo las páginas marcadas «no indexar»; hasta el lanzamiento, la cabecera
  // X-Robots-Tag de _headers deja toda la web fuera de Google (§13.7).
  html = html.replace(/\s*<meta name="robots"[^>]*>/, noindex ? '\n    <meta name="robots" content="noindex, nofollow" />' : '')
  html = html.replace('</head>', `${cabeza}\n  </head>`)
  html = html.replace(/<div id="root"><\/div>/, `<div id="root">${cuerpo}</div>${datos}`)
  return html
}

/** Separa las precargas que React 19 pone delante del HTML (van al <head>). */
export function separarPrecargas(html) {
  const precargas = []
  let resto = html
  for (;;) {
    const m = /^\s*(<link\b[^>]*rel="preload"[^>]*\/?>)/.exec(resto)
    if (!m) break
    precargas.push(m[1])
    resto = resto.slice(m[0].length)
  }
  return { precargas, html: resto }
}

/**
 * Añade cabeceras a una regla de _headers (o la crea al final si no está).
 * @param {string} texto  el _headers
 * @param {string} regla  '/*', '/admin*'…
 * @param {string[]} lineas  'Nombre: valor' o '! Nombre'
 * @param {string} [comentario]  para una regla nueva
 */
export function anadirCabeceras(texto, regla, lineas, comentario) {
  const filas = texto.split(/\r?\n/)
  const i = filas.findIndex((f) => f.trim() === regla && !/^\s/.test(f))
  const sangradas = lineas.map((l) => `  ${l}`)
  if (i < 0) return `${texto.trimEnd()}\n\n${comentario ? `# ${comentario}\n` : ''}${regla}\n${sangradas.join('\n')}`
  let fin = i + 1
  while (fin < filas.length && /^\s+\S/.test(filas[fin])) fin++
  filas.splice(fin, 0, ...sangradas)
  return filas.join('\n')
}

/** Política de seguridad de contenidos (§13.7): solo lo propio, Turnstile y, si están activos, Google o Meta. */
export function politicaSeguridad({ baseMedios = '', servicios = [] } = {}) {
  const img = ["'self'", 'data:']
  const script = ["'self'", 'https://challenges.cloudflare.com']
  const conectar = ["'self'"]
  const marcos = ['https://challenges.cloudflare.com']
  if (/^https:\/\//.test(baseMedios)) img.push(new URL(baseMedios).origin)
  const activos = new Set(servicios.map((s) => s.provider))
  if (activos.has('gtm') || activos.has('ga4')) {
    script.push('https://www.googletagmanager.com')
    img.push('https://www.googletagmanager.com', 'https://*.google-analytics.com')
    conectar.push('https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com')
  }
  if (activos.has('meta_pixel')) {
    script.push('https://connect.facebook.net')
    img.push('https://www.facebook.com')
    conectar.push('https://www.facebook.com')
  }
  return [
    "default-src 'self'",
    `script-src ${script.join(' ')}`,
    // Los colores de Marca (<style>) y los ajustes finos (style="…") van en línea.
    "style-src 'self' 'unsafe-inline'",
    `img-src ${img.join(' ')}`,
    "font-src 'self'",
    `connect-src ${conectar.join(' ')}`,
    `frame-src ${marcos.join(' ')}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')
}

/**
 * Genera la web.
 * @param {{
 *   instantanea: { id: number, generated_at: string, parts: object },   lo que devuelve /api/public/snapshot
 *   plantilla: string,        dist/index.html tal como lo deja Vite (leído UNA vez, en memoria)
 *   render: (url: string, datos: { sitio: object, baseMedios?: string }) => { html: string, datos: string },
 *   sitioUrl?: string,        dominio canónico (sin www y sin barra final)
 *   baseMedios?: string,      de dónde salen las imágenes ('' = /media/… de la propia web)
 *   fuente?: string|null,     /assets/… de la fuente para precargarla
 *   redirectsBase?: string,   public/_redirects
 *   headersBase?: string,     public/_headers
 * }} o
 * @returns {{ archivos: Map<string, string>, resumen: object, pendientes: string[], linea: string }}
 */
export function generarWeb({ instantanea, plantilla, render, sitioUrl, baseMedios = '', fuente = null, redirectsBase = '', headersBase = '' }) {
  const sitio = sitioDeInstantanea(instantanea.parts)
  const general = sitio.ajustes?.general ?? {}
  const dominio = quitarBarra(sitioUrl || (general.dominio ? `https://${String(general.dominio).replace(/^www\./, '')}` : 'http://localhost:8788'))
  const activos = idiomasActivos(sitio)
  const plantillaTitulo = sitio.ajustes?.seo?.plantilla_titulo || '%s'
  const nombreWeb = general.nombre || 'Outstand'
  const archivos = new Map()
  const pendientes = []
  const sitemap = []
  const inicio = paginaInicio(sitio)
  const precargaFuente = fuente ? `\n    <link rel="preload" href="${escapar(fuente)}" as="font" type="font/woff2" crossorigin />` : ''

  /** Una página (de contenido o legal) en un idioma. */
  const pagina = ({ ruta, idioma, alternativas, tituloBase, seo = {}, esInicio = false, noindex = false, reducido, ld = [] }) => {
    const { html: crudo, datos } = render(ruta, { sitio: reducido, baseMedios })
    const { precargas, html } = separarPrecargas(crudo)
    const seoIdioma = seo[idioma] ?? seo[IDIOMA_POR_DEFECTO] ?? {}
    const base = seoIdioma.title || tituloBase || nombreWeb
    const titulo = esInicio ? base : plantillaTitulo.replace('%s', base)
    // Sin descripción para buscadores (las páginas legales, por ejemplo): el principio de su texto.
    const descripcion = seoIdioma.description || extracto(html)
    const canonica = `${dominio}${ruta === '/' ? '' : ruta}` || dominio
    const lang = datosIdioma(sitio, idioma).html_lang
    const imagen = imagenAbsoluta(seo.imagen, sitio, dominio, baseMedios) ?? imagenAbsoluta(sitio.ajustes?.seo?.imagen, sitio, dominio, baseMedios)
    const lineas = [
      descripcion ? `<meta name="description" content="${escapar(descripcion)}" />` : '',
      `<link rel="canonical" href="${escapar(canonica || '/')}" />`,
      ...Object.entries(alternativas).map(([l, r]) => `<link rel="alternate" hreflang="${escapar(datosIdioma(sitio, l).html_lang)}" href="${escapar(`${dominio}${r === '/' ? '' : r}` || dominio)}" />`),
      alternativas[IDIOMA_POR_DEFECTO] ? `<link rel="alternate" hreflang="x-default" href="${escapar(`${dominio}${alternativas[IDIOMA_POR_DEFECTO] === '/' ? '' : alternativas[IDIOMA_POR_DEFECTO]}` || dominio)}" />` : '',
      '<meta property="og:type" content="website" />',
      `<meta property="og:site_name" content="${escapar(nombreWeb)}" />`,
      `<meta property="og:title" content="${escapar(titulo)}" />`,
      descripcion ? `<meta property="og:description" content="${escapar(descripcion)}" />` : '',
      `<meta property="og:url" content="${escapar(canonica)}" />`,
      `<meta property="og:locale" content="${escapar(lang.replace('-', '_'))}" />`,
      imagen ? `<meta property="og:image" content="${escapar(imagen)}" />` : '',
      `<meta name="twitter:card" content="${imagen ? 'summary_large_image' : 'summary'}" />`,
      `<meta name="twitter:title" content="${escapar(titulo)}" />`,
      descripcion ? `<meta name="twitter:description" content="${escapar(descripcion)}" />` : '',
      imagen ? `<meta name="twitter:image" content="${escapar(imagen)}" />` : '',
      ...ld.map((d) => `<script type="application/ld+json">${jsonEnScript(d)}</script>`),
      ...precargas,
    ].filter(Boolean)
    const cabeza = `${precargaFuente}\n    ${lineas.join('\n    ')}`
    const completo = montarHtml(plantilla, { lang, titulo, cabeza, cuerpo: html, datos, noindex })
    archivos.set(archivoDeRuta(ruta), completo)
    if (esRelleno(html.replace(/<[^>]*>/g, ' '))) pendientes.push(ruta)
    if (!noindex) sitemap.push({ ruta, alternativas })
    return completo
  }

  let nPaginas = 0
  const ordenadas = Object.values(sitio.paginas).sort((a, b) => (madres(sitio, a.id).length - madres(sitio, b.id).length) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
  // Inicio, al final: dist/index.html se escribe el último (anexo E.2).
  ordenadas.sort((a, b) => (a.kind === 'inicio') - (b.kind === 'inicio'))
  for (const p of ordenadas) {
    const alternativas = Object.fromEntries(activos.filter((l) => p.path?.[l]).map((l) => [l, p.path[l]]))
    const reducido = sitioParaPagina(sitio, { paginaId: p.id })
    for (const idioma of Object.keys(alternativas)) {
      const ruta = alternativas[idioma]
      const ld = []
      if (p.kind === 'inicio') {
        ld.push({
          '@context': 'https://schema.org', '@type': 'Organization', name: nombreWeb, url: dominio,
          ...(sitio.ajustes?.contacto?.correo ? { email: sitio.ajustes.contacto.correo } : {}),
          ...(Array.isArray(general.redes) && general.redes.length ? { sameAs: general.redes.map((r) => r.url).filter(Boolean) } : {}),
        })
      }
      if (p.kind === 'subservicio' || p.kind === 'trabajo') {
        const cadena = [...(inicio ? [inicio] : []), ...madres(sitio, p.id), p]
        ld.push({
          '@context': 'https://schema.org', '@type': 'BreadcrumbList',
          itemListElement: cadena.filter((x) => x.path?.[idioma]).map((x, i) => ({
            '@type': 'ListItem', position: i + 1, name: t(x.title, idioma) || nombreWeb, item: `${dominio}${x.path[idioma] === '/' ? '' : x.path[idioma]}` || dominio,
          })),
        })
      }
      pagina({ ruta, idioma, alternativas, tituloBase: t(p.title, idioma), seo: p.seo, esInicio: p.kind === 'inicio', noindex: Boolean(p.seo?.noindex), reducido, ld })
      archivos.set(datosDeRuta(ruta, idioma), JSON.stringify({ ruta, pagina: reducido.paginas[p.id] }))
      nPaginas++
    }
  }

  for (const l of Object.values(sitio.legal ?? {})) {
    const alternativas = Object.fromEntries(activos.filter((i) => l.path?.[i]).map((i) => [i, l.path[i]]))
    const reducido = sitioParaPagina(sitio, { legalClave: l.key })
    for (const idioma of Object.keys(alternativas)) {
      pagina({ ruta: alternativas[idioma], idioma, alternativas, tituloBase: t(l.title, idioma), seo: l.seo ?? {}, reducido })
      archivos.set(datosDeRuta(alternativas[idioma], idioma), JSON.stringify({ ruta: alternativas[idioma], legal: reducido.legal[l.key] }))
      nPaginas++
    }
  }

  // Datos comunes de cada idioma (menú, pie, listas…), para navegar sin recargar.
  const global = sitioParaPagina(sitio)
  for (const idioma of activos) archivos.set(`data/${idioma}/_global.json`, JSON.stringify(global))

  // 404: sin canonical ni og:url, con noindex (anexo E.2).
  {
    const { html: crudo, datos } = render('/__no-encontrada', { sitio: global, baseMedios })
    const { precargas, html } = separarPrecargas(crudo)
    const titulo = textoInterfaz('no_encontrada_titulo', IDIOMA_POR_DEFECTO, sitio.ajustes?.interfaz ?? {})
    archivos.set('404.html', montarHtml(plantilla, { lang: datosIdioma(sitio, IDIOMA_POR_DEFECTO).html_lang, titulo, cabeza: `${precargaFuente}\n    ${precargas.join('\n    ')}`, cuerpo: html, datos, noindex: true }))
  }

  // sitemap.xml con las alternativas de idioma (xhtml:link).
  const fecha = String(instantanea.generated_at ?? '').slice(0, 10)
  const abs = (r) => escapar(`${dominio}${r === '/' ? '' : r}` || dominio)
  const urls = sitemap.map(({ ruta, alternativas }) => {
    const alt = Object.keys(alternativas).length > 1
      ? Object.entries(alternativas).map(([l, r]) => `\n    <xhtml:link rel="alternate" hreflang="${escapar(datosIdioma(sitio, l).html_lang)}" href="${abs(r)}" />`).join('')
      : ''
    return `  <url>\n    <loc>${abs(ruta)}</loc>${fecha ? `\n    <lastmod>${fecha}</lastmod>` : ''}${alt}\n  </url>`
  })
  archivos.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`)
  // Sin «Disallow: /admin»: si Google no lee la página, no ve su noindex (anexo E.7).
  archivos.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${dominio}/sitemap.xml\n`)

  // _redirects: las del panel (/admin) y las de la instantánea, sin comodín.
  const redirecciones = (sitio.redirecciones ?? []).filter((r) => /^\/\S*$/.test(r.from) && /^\/\S*$/.test(r.to))
  archivos.set('_redirects', `${redirectsBase.trimEnd()}\n\n# Redirecciones de la web: las crea el panel al publicar (automáticas) o se añaden a mano.\n${redirecciones.map((r) => `${r.from}   ${r.to}   ${r.status === 302 ? 302 : 301}`).join('\n')}\n`)

  // _headers: las de public/_headers, los datos y version.json sin caché, y la CSP (§13.7).
  // Ojo: cada regla (/*, /admin*…) va UNA sola vez; si se repite, la última
  // sustituye a la anterior (comprobado con wrangler). Por eso se añade a las suyas.
  let cabeceras = headersBase.trimEnd()
  cabeceras = anadirCabeceras(cabeceras, '/*', [`Content-Security-Policy: ${politicaSeguridad({ baseMedios, servicios: sitio.servicios })}`])
  // El panel tiene sus propias necesidades (vista previa, imágenes al subirlas): sin esta CSP.
  cabeceras = anadirCabeceras(cabeceras, '/admin*', ['! Content-Security-Policy'])
  cabeceras = anadirCabeceras(cabeceras, '/data/*', ['! Cache-Control', 'Cache-Control: no-cache'], 'Datos para navegar: siempre al día.')
  cabeceras = anadirCabeceras(cabeceras, '/version.json', ['! Cache-Control', 'Cache-Control: no-cache'], 'Número de la versión publicada: siempre al día (lo consulta el panel).')
  archivos.set('_headers', `${cabeceras}\n`)

  archivos.set('version.json', `${JSON.stringify({ snapshot: instantanea.id, generated_at: instantanea.generated_at })}\n`)

  // Las páginas de los artículos llegan con el blog (fase 7): de momento, ninguna.
  const nArticulos = 0
  const resumen = { paginas: nPaginas, idiomas: activos.length, articulos: nArticulos, sitemap: sitemap.length, redirecciones: redirecciones.length }
  const linea = `[prerender] OK: ${nPaginas} páginas en ${activos.length} ${activos.length === 1 ? 'idioma' : 'idiomas'}, ${nArticulos} artículos, sitemap con ${sitemap.length} URL, ${redirecciones.length} redirecciones`
  return { archivos, resumen, pendientes, linea }
}
