// La web generada al publicar (especificación §8.5 y anexo 02, E y F):
// src/build/prerender.js con los componentes de verdad (src/entry-server.jsx)
// y una instantánea hecha con los datos iniciales.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { act } from 'react'
import { hydrateRoot } from 'react-dom/client'
import Sitio from '../../src/site/Sitio.jsx'
import { render } from '../../src/entry-server.jsx'
import { generarWeb, archivoDeRuta, datosDeRuta, separarPrecargas, anadirCabeceras, politicaSeguridad } from '../../src/build/prerender.js'
import { sitioPublicable, partesInstantanea, serializarPartes } from '../../src/shared/snapshot.js'
import { leerDatosPagina } from '../../src/site/arranque.js'
import { sitioSeed } from '../ayuda/sitio-seed.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
// La plantilla como la deja Vite (dist/index.html): la de la raíz con sus scripts.
const PLANTILLA = readFileSync('index.html', 'utf8')
const REDIRECTS = readFileSync('public/_redirects', 'utf8')
const HEADERS = readFileSync('public/_headers', 'utf8')

function instantanea(cambiar, redirecciones = []) {
  const s = sitioSeed(cambiar)
  const partes = Object.fromEntries(serializarPartes(partesInstantanea(sitioPublicable(s), redirecciones)).map(([k, t]) => [k, JSON.parse(t)]))
  return { id: 7, generated_at: '2026-11-29T18:00:00.000Z', parts: partes }
}
function generar(o = {}) {
  return generarWeb({ instantanea: instantanea(o.cambiar, o.redirecciones), plantilla: PLANTILLA, render, redirectsBase: REDIRECTS, headersBase: HEADERS, fuente: '/assets/tiktok-sans-latin-standard-normal-x.woff2', ...o.extra })
}
const web = generar()
const doc = (html) => new DOMParser().parseFromString(html, 'text/html')
const PAGINAS_HTML = [...web.archivos.keys()].filter((k) => k.endsWith('.html') && k !== '404.html')

describe('archivos', () => {
  it('una página por dirección, sin barra final (anexo E.2)', () => {
    expect(archivoDeRuta('/')).toBe('index.html')
    expect(archivoDeRuta('/stands')).toBe('stands.html')
    expect(archivoDeRuta('/stands/stands-para-ferias')).toBe('stands/stands-para-ferias.html')
    expect(archivoDeRuta('/en')).toBe('en.html')
    expect(datosDeRuta('/en/stands', 'en')).toBe('data/en/stands.json')
    expect(datosDeRuta('/', 'es')).toBe('data/es/index.json')
    for (const f of ['index.html', 'stands.html', 'retail/diseno-de-tiendas.html', 'legal/privacidad.html', '404.html', 'sitemap.xml', 'robots.txt', '_redirects', '_headers', 'version.json', 'data/es/_global.json', 'data/es/stands.json']) {
      expect(web.archivos.has(f), f).toBe(true)
    }
    expect(web.linea).toMatch(/^\[prerender\] OK: \d+ páginas en 1 idioma, 0 artículos, sitemap con \d+ URL, 0 redirecciones$/)
  })
  it('las páginas ocultas no se generan; las legales sí', () => {
    const w = generar({ cambiar: (f) => { f.paginas.find((p) => p.id === 'pag_nosotros').visible = false } })
    expect(w.archivos.has('nosotros.html')).toBe(false)
    expect(w.archivos.get('sitemap.xml')).not.toContain('/nosotros')
    expect(w.archivos.has('legal/aviso-legal.html')).toBe(true)
  })
  it('version.json lleva el número de la instantánea', () => {
    expect(JSON.parse(web.archivos.get('version.json'))).toEqual({ snapshot: 7, generated_at: '2026-11-29T18:00:00.000Z' })
  })
  it('avisa de los textos de relleno', () => {
    expect(web.pendientes).toContain('/nosotros')
  })
})

describe.each(PAGINAS_HTML)('%s', (archivo) => {
  const html = web.archivos.get(archivo)
  const d = doc(html)
  it('title, description, canonical sin www ni barra final, hreflang y Open Graph', () => {
    expect(d.title.length).toBeGreaterThan(3)
    expect(d.querySelector('meta[name="description"]')?.getAttribute('content')?.length).toBeGreaterThan(10)
    const canonica = d.querySelector('link[rel="canonical"]').getAttribute('href')
    expect(canonica).toMatch(/^https:\/\/outstandesign\.com(\/[a-z0-9/-]*[a-z0-9])?$/)
    expect(canonica).not.toMatch(/www\.|\/$/)
    const hreflang = [...d.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => l.getAttribute('hreflang'))
    expect(hreflang).toEqual(['es-ES', 'x-default'])
    expect(d.querySelector('meta[property="og:url"]').getAttribute('content')).toBe(canonica)
    expect(d.documentElement.getAttribute('lang')).toBe('es-ES')
  })
  it('se lee sin JavaScript: el título principal y el texto están en el HTML', () => {
    const raiz = d.getElementById('root')
    expect(raiz.querySelectorAll('h1')).toHaveLength(1)
    expect(raiz.querySelector('h1').textContent.trim().length).toBeGreaterThan(2)
    expect(raiz.querySelector('main').textContent.replace(/\s+/g, ' ').trim().length).toBeGreaterThan(40)
    expect(raiz.querySelector('nav, header')).not.toBe(null)
  })
  it('las precargas (fuente y primera imagen) van en el <head>, no delante del HTML', () => {
    const cuerpo = html.slice(html.indexOf('<body'))
    expect(cuerpo).not.toMatch(/<link\b[^>]*rel="preload"/)
    expect(d.head.querySelector('link[rel="preload"][as="font"]')).not.toBe(null)
  })
  it('lleva sus datos para arrancar (y sin «<» que cierre el script)', () => {
    const datos = d.getElementById('datos-pagina')
    expect(datos.getAttribute('type')).toBe('application/json')
    expect(datos.textContent).not.toContain('<')
    expect(leerDatosPagina(d).ruta).toMatch(/^\//)
  })
  it('sin noindex en el HTML (hasta el lanzamiento lo pone la cabecera X-Robots-Tag)', () => {
    expect(d.querySelector('meta[name="robots"]')).toBe(null)
  })
})

describe('datos de cada página: solo lo que necesita', () => {
  it('las demás páginas van sin sus secciones', () => {
    const d = doc(web.archivos.get('stands.html'))
    const { sitio } = leerDatosPagina(d)
    expect(sitio.paginas.pag_stands.secciones.length).toBeGreaterThan(3)
    expect(sitio.paginas.pag_retail.secciones).toEqual([])
    expect(sitio.paginas.pag_retail.path.es).toBe('/retail')
    expect(sitio.redirecciones).toBeUndefined()
  })
})

describe('datos estructurados', () => {
  const ld = (archivo) => [...doc(web.archivos.get(archivo)).querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent))
  it('Organization en Inicio y BreadcrumbList en los subservicios y trabajos', () => {
    expect(ld('index.html')[0]).toMatchObject({ '@type': 'Organization', name: 'Outstand', url: 'https://outstandesign.com' })
    const migas = ld('stands/stands-para-ferias.html')[0]
    expect(migas['@type']).toBe('BreadcrumbList')
    expect(migas.itemListElement.map((x) => x.item)).toEqual(['https://outstandesign.com', 'https://outstandesign.com/stands', 'https://outstandesign.com/stands/stands-para-ferias'])
    expect(ld('stands.html')).toEqual([])
  })
})

describe('404, sitemap, robots, _redirects y _headers', () => {
  it('404.html: noindex, sin canonical ni og:url', () => {
    const d = doc(web.archivos.get('404.html'))
    expect(d.querySelector('meta[name="robots"]').getAttribute('content')).toMatch(/noindex/)
    expect(d.querySelector('link[rel="canonical"]')).toBe(null)
    expect(d.querySelector('meta[property="og:url"]')).toBe(null)
    expect(d.querySelector('h1').textContent).toBe('Página no encontrada')
  })
  it('sitemap.xml con todas las páginas publicadas y las legales, sin el panel', () => {
    const s = web.archivos.get('sitemap.xml')
    for (const r of ['https://outstandesign.com</loc>', 'https://outstandesign.com/stands</loc>', 'https://outstandesign.com/legal/privacidad</loc>']) expect(s).toContain(r)
    expect(s).not.toContain('/admin')
    expect(s.match(/<url>/g)).toHaveLength(PAGINAS_HTML.length)
  })
  it('robots.txt apunta al sitemap y no bloquea /admin (anexo E.7)', () => {
    expect(web.archivos.get('robots.txt')).toBe('User-agent: *\nAllow: /\n\nSitemap: https://outstandesign.com/sitemap.xml\n')
  })
  it('_redirects: las del panel y las 301 de la instantánea, sin comodín', () => {
    const w = generar({ redirecciones: [{ from_path: '/stands/ferias', to_path: '/stands/stands-para-ferias' }] })
    const r = w.archivos.get('_redirects')
    expect(r).toMatch(/^\/admin\/\*\s+\/admin\s+200$/m)
    expect(r).toMatch(/^\/stands\/ferias\s+\/stands\/stands-para-ferias\s+301$/m)
    expect(r).not.toMatch(/^\/\*\s/m)
    expect(w.linea).toMatch(/1 redirecciones$/)
  })
  it('_headers: la CSP va en la regla /* (sin repetirla), el panel sin CSP y los datos sin caché', () => {
    const h = web.archivos.get('_headers')
    const reglas = h.split('\n').filter((l) => /^\S/.test(l) && !l.startsWith('#'))
    expect(new Set(reglas).size).toBe(reglas.length) // ninguna regla repetida: la última pisaría a la primera
    const bloque = (regla) => { const i = h.split('\n').indexOf(regla); const r = []; for (const l of h.split('\n').slice(i + 1)) { if (!/^\s+\S/.test(l)) break; r.push(l.trim()) } return r }
    expect(bloque('/*')).toEqual(expect.arrayContaining(['Cache-Control: no-cache', 'X-Robots-Tag: noindex, nofollow', expect.stringMatching(/^Content-Security-Policy: default-src 'self'; script-src 'self' https:\/\/challenges\.cloudflare\.com;/)]))
    expect(bloque('/admin*')).toEqual(expect.arrayContaining(['X-Robots-Tag: noindex, nofollow', '! Content-Security-Policy']))
    expect(bloque('/data/*')).toEqual(['! Cache-Control', 'Cache-Control: no-cache'])
    expect(bloque('/version.json')).toEqual(['! Cache-Control', 'Cache-Control: no-cache'])
    expect(bloque('/assets/*')).toEqual(['! Cache-Control', 'Cache-Control: public, max-age=31536000, immutable'])
  })
  it('la CSP solo añade Google o Meta si su servicio está activo, y el dominio de las imágenes en producción', () => {
    expect(politicaSeguridad()).not.toMatch(/google|facebook/)
    const p = politicaSeguridad({ baseMedios: 'https://media.outstandesign.com', servicios: [{ provider: 'ga4' }] })
    expect(p).toMatch(/img-src 'self' data: https:\/\/media\.outstandesign\.com/)
    expect(p).toMatch(/script-src 'self' https:\/\/challenges\.cloudflare\.com https:\/\/www\.googletagmanager\.com/)
    expect(p).not.toMatch(/facebook/)
  })
  it('anadirCabeceras crea la regla si no existe', () => {
    expect(anadirCabeceras('/*\n  A: 1', '/x', ['B: 2'], 'nota')).toBe('/*\n  A: 1\n\n# nota\n/x\n  B: 2')
    expect(anadirCabeceras('/*\n  A: 1\n\n/y\n  C: 3', '/*', ['B: 2'])).toBe('/*\n  A: 1\n  B: 2\n\n/y\n  C: 3')
  })
})

describe('idiomas', () => {
  it('con el inglés encendido: /en/…, hreflang de los dos y x-default al español', () => {
    const w = generar({ cambiar: (f) => { f.idiomas.find((i) => i.code === 'en').enabled = true } })
    expect(w.archivos.has('en.html')).toBe(true)
    expect(w.archivos.has('en/stands.html')).toBe(true)
    expect(w.archivos.has('data/en/_global.json')).toBe(true)
    const d = doc(w.archivos.get('en/stands.html'))
    expect(d.documentElement.getAttribute('lang')).toBe('en')
    const alt = Object.fromEntries([...d.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]))
    expect(alt).toEqual({ 'es-ES': 'https://outstandesign.com/stands', en: 'https://outstandesign.com/en/stands', 'x-default': 'https://outstandesign.com/stands' })
    expect(w.archivos.get('sitemap.xml')).toContain('<xhtml:link rel="alternate" hreflang="en" href="https://outstandesign.com/en/stands" />')
  })
  it('con el inglés apagado no hay nada en inglés', () => {
    expect([...web.archivos.keys()].some((k) => k.startsWith('en') || k.startsWith('data/en'))).toBe(false)
  })
})

describe('separarPrecargas', () => {
  it('saca las que React pone delante del HTML', () => {
    const r = separarPrecargas('<link rel="preload" as="image" imageSrcSet="a 1w"/><link rel="preload" as="image" href="b"/><div>Hola</div>')
    expect(r.precargas).toHaveLength(2)
    expect(r.html).toBe('<div>Hola</div>')
  })
})

describe('hydrateRoot sobre el HTML generado: sin diferencias ni errores', () => {
  let errores
  let consola
  let raiz
  beforeEach(() => {
    errores = []
    consola = vi.spyOn(console, 'error').mockImplementation((...a) => errores.push(a.map(String).join(' ')))
  })
  afterEach(async () => {
    if (raiz) await act(async () => raiz.unmount())
    raiz = null
    consola.mockRestore()
    document.body.innerHTML = ''
  })
  it.each(['index.html', 'stands.html', 'stands/stands-para-ferias.html', 'retail.html', 'trabajos/lumina.html', 'contacto.html', 'legal/privacidad.html', '404.html'])('%s', async (archivo) => {
    const html = web.archivos.get(archivo)
    document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'))
    const datos = leerDatosPagina(document)
    const contenedor = document.getElementById('root')
    const antes = contenedor.innerHTML
    await act(async () => {
      raiz = hydrateRoot(contenedor, <Sitio sitio={datos.sitio} ruta={datos.ruta} baseMedios={datos.baseMedios} />, {
        onRecoverableError: (e) => errores.push(`recuperable: ${e.message}`),
      })
    })
    expect(errores).toEqual([])
    expect(contenedor.innerHTML).toBe(antes)
  })
})
