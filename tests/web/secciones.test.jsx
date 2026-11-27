// Los componentes de la web (src/site/) se dibujan sin errores con TODOS los
// datos de seed/, con secciones nuevas (textos «[PENDIENTE: …]») y con cada
// opción de diseño. Se dibujan con renderToString, como en el build (fase 4).
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import Sitio from '../../src/site/Sitio.jsx'
import { COMPONENTES } from '../../src/site/sections/index.js'
import { TIPOS_CATALOGO, contenidoInicial, esquemaDe } from '../../src/shared/schemas/index.js'
import { FONDOS } from '../../src/shared/theme.js'
import { sitioSeed, PAGINAS } from '../ayuda/sitio-seed.js'

const sitio = sitioSeed()
const dibujar = (s, ruta, props = {}) => renderToString(<Sitio sitio={s} ruta={ruta} {...props} />)
const contar = (html, re) => (html.match(re) ?? []).length

/** Un sitio con una página de prueba que solo tiene estas secciones. */
function conSecciones(secciones, { kind = 'pagina', cambiar } = {}) {
  return sitioSeed((f) => {
    f.paginas.push({ id: 'pag_prueba', kind, parent_id: kind === 'trabajo' ? 'pag_trabajos' : null, internal_name: 'Prueba', title: { es: 'Prueba' }, slug: { es: 'prueba' },
      path: { es: '/prueba', en: '/en/prueba', ca: '/ca/prueba' }, seo: {}, meta: kind === 'trabajo' ? { cliente: 'Cliente', anio: 2025, servicios: ['pag_stands'] } : {},
      header_style: 'clara', visible: true, show_in_lists: true, sort_order: 99 })
    secciones.forEach((s, i) => f.secciones.push({ id: `sec_prueba_${i}`, page_id: 'pag_prueba', type: s.type, global_block_id: null, sort_order: i, hidden: false, design: s.design ?? {}, content: s.content ?? {} }))
    cambiar?.(f)
  })
}

describe('catálogo', () => {
  it('hay un componente para cada uno de los 19 tipos', () => {
    expect(Object.keys(COMPONENTES).sort()).toEqual(TIPOS_CATALOGO.map((e) => e.tipo).sort())
    expect(Object.keys(COMPONENTES)).toHaveLength(19)
  })
})

describe('todas las páginas de los datos iniciales', () => {
  const paginas = PAGINAS.map((p) => [p.internal_name, p.id])
  it.each(paginas)('%s se dibuja entera, con un solo h1, cabecera y pie', (_, id) => {
    const p = sitio.paginas[id]
    const html = dibujar(sitio, p.path.es)
    expect(html).toContain('class="os-site"')
    expect(contar(html, /<h1[\s>]/g)).toBe(1)
    expect(html).toContain('<header class="os-cab')
    expect(html).toContain('<footer class="os-pie')
    // Cada sección sale en el HTML (salvo una lista automática sin enlaces).
    for (const s of p.secciones) {
      const vacia = s.type === 'lista_enlaces' && !html.includes(`data-seccion="${s.id}"`) && !s.content.titulo
      if (!vacia) expect(html, s.id).toContain(`data-seccion="${s.id}"`)
    }
  })
  it.each(paginas)('%s también en inglés y catalán (con el español de respaldo)', (_, id) => {
    for (const idioma of ['en', 'ca']) {
      const html = dibujar(sitio, sitio.paginas[id].path[idioma])
      expect(html).toContain(`lang="${idioma === 'en' ? 'en' : 'ca-ES'}"`)
      expect(contar(html, /<h1[\s>]/g)).toBe(1)
    }
  })
  it('las páginas legales y la página no encontrada', () => {
    for (const l of Object.values(sitio.legal)) {
      const html = dibujar(sitio, l.path.es)
      expect(html).toContain(`<h1 class="os-legal__h1">${l.title.es}</h1>`)
      expect(html).not.toContain('{{')
    }
    const html = dibujar(sitio, '/no-existe')
    expect(html).toContain('Página no encontrada')
    expect(contar(html, /<h1[\s>]/g)).toBe(1)
  })
  it('la tabla de cookies sustituye a {{tabla_cookies}}', () => {
    const s = sitioSeed((f) => { f.cookies = [{ name: 'cf_clearance', provider: 'Cloudflare', party: 'tercero', category: 'tecnica', purpose: { es: 'Antispam' }, duration: { es: '1 año' } }] })
    const html = dibujar(s, '/legal/cookies')
    expect(html).toContain('<td>cf_clearance</td>')
    expect(html).toContain('<td>Técnica</td>')
  })
})

describe('cada tipo de sección', () => {
  const tipos = TIPOS_CATALOGO.map((e) => e.tipo)
  it.each(tipos)('%s: recién añadida desde la biblioteca (textos «[PENDIENTE: …]»)', (tipo) => {
    let n = 0
    const content = contenidoInicial(tipo, () => `n${n++}`)
    const s = conSecciones([{ type: tipo, content }], {
      kind: tipo === 'ficha_trabajo' ? 'trabajo' : 'pagina',
      cambiar: (f) => { f.ajustes.modulos = { ...f.ajustes.modulos, newsletter: true } },
    })
    // Una lista automática sin enlaces no sale en la web, pero sí en la vista previa (con un aviso).
    const html = dibujar(s, '/prueba', tipo === 'lista_enlaces' ? { modo: 'vista_previa' } : {})
    expect(html).toContain('data-seccion="sec_prueba_0"')
  })
  it.each(tipos)('%s: con contenido vacío no falla', (tipo) => {
    const s = conSecciones([{ type: tipo, content: {} }], { kind: tipo === 'ficha_trabajo' ? 'trabajo' : 'pagina' })
    expect(() => dibujar(s, '/prueba')).not.toThrow()
  })
  it.each(tipos)('%s: con cada fondo, a sangre y en caja, y cada valor de sus opciones de diseño', (tipo) => {
    const e = esquemaDe(tipo)
    const disenos = []
    for (const fondo of FONDOS) for (const extension of ['sangre', 'caja']) disenos.push({ fondo, extension })
    for (const [clave, campo] of Object.entries(e.diseno)) {
      if (campo.tipo === 'seleccion') for (const [v] of campo.opciones) disenos.push({ [clave]: v })
      if (campo.tipo === 'interruptor') disenos.push({ [clave]: !campo.defecto })
    }
    disenos.push({ ancla: 'mi-ancla', mayusculas: true, anchura_titulo: 'ancha', sin_espacio_arriba: true, sin_espacio_abajo: true, alineacion: 'izquierda', espaciado: 'amplio' })
    for (const design of disenos) {
      const s = conSecciones([{ type: tipo, design, content: contenidoInicial(tipo, () => 'x1') }], { kind: tipo === 'ficha_trabajo' ? 'trabajo' : 'pagina' })
      expect(() => dibujar(s, '/prueba'), JSON.stringify(design)).not.toThrow()
    }
  })
  it('newsletter: solo se dibuja con el módulo encendido', () => {
    const contenido = { titulo: { es: 'Suscríbete' } }
    expect(dibujar(conSecciones([{ type: 'newsletter', content: contenido }]), '/prueba')).not.toContain('Suscríbete')
    const encendido = conSecciones([{ type: 'newsletter', content: contenido }], { cambiar: (f) => { f.ajustes.modulos.newsletter = true } })
    expect(dibujar(encendido, '/prueba')).toContain('Suscríbete')
  })
  it('artículos del blog publicados', () => {
    const s = sitioSeed((f) => { f.articulos = [{ id: 'a1', title: { es: 'Primer artículo' }, slug: { es: 'primero' }, meta_description: { es: 'Resumen' }, cover: null, locales: ['es'], published: true, published_at: '2026-11-20T10:00:00Z' }] })
    const html = dibujar(s, '/blog')
    expect(html).toContain('Primer artículo')
    expect(html).toContain('20 de noviembre de 2026')
    expect(html).toContain('href="/blog/primero"')
  })
})

describe('diseño y colores', () => {
  it('el fondo a sangre va en la sección; en caja, dentro', () => {
    const s = conSecciones([{ type: 'cta', design: { fondo: 'naranja', extension: 'sangre' }, content: { texto: { es: 'A' } } }, { type: 'cta', design: { fondo: 'oscuro', extension: 'caja' }, content: { texto: { es: 'B' } } }])
    const html = dibujar(s, '/prueba')
    expect(html).toMatch(/<section[^>]*class="os-sec os-sec--cta os-f-naranja/)
    expect(html).toMatch(/<section[^>]*class="os-sec os-sec--cta os-sec--caja[^"]*"[^>]*><div class="os-caja os-f-oscuro"/)
  })
  it('los colores de Marca van en un <style> bajo .os-site', () => {
    const html = dibujar(sitioSeed((f) => { f.tokens.lima = '#00FF00' }), '/')
    expect(html).toContain('--os-c-lima:#00FF00')
    expect(dibujar(sitio, '/', { estiloMarca: false })).not.toContain('<style')
  })
  it('ancla, mayúsculas y título ancho', () => {
    const s = conSecciones([{ type: 'texto', design: { ancla: 'hola', mayusculas: true, anchura_titulo: 'ancha' }, content: { titulo: { es: 'T' }, texto: { es: '<p>x</p>' } } }])
    const html = dibujar(s, '/prueba')
    expect(html).toContain('id="hola"')
    expect(html).toMatch(/class="[^"]*os-titulo-ancho[^"]*os-mayus/)
  })
})

describe('contenido seguro', () => {
  it('los textos se escapan y el HTML con formato se sanea otra vez', () => {
    const s = conSecciones([{ type: 'texto', content: { titulo: { es: '<script>alert(1)</script>' }, texto: { es: '<p>ok<script>alert(2)</script><a href="javascript:alert(3)">x</a></p>' } } }])
    const html = dibujar(s, '/prueba')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toContain('javascript:')
  })
})

describe('cabecera y pie', () => {
  it('Inicio: cabecera oscura sin logo pequeño; Stands: clara con logo y STANDS marcado', () => {
    const inicio = dibujar(sitio, '/')
    expect(inicio).toContain('os-cab--oscura')
    expect(inicio).not.toContain('os-cab__logo-img')
    const stands = dibujar(sitio, '/stands')
    expect(stands).toContain('os-cab--clara')
    expect(stands).toContain('os-cab__logo-img')
    expect(stands).toMatch(/href="\/stands" class="os-cab__enlace" aria-current="page">STANDS</)
  })
  it('en un subservicio se marca su servicio', () => {
    expect(dibujar(sitio, '/retail/escaparates')).toMatch(/href="\/retail" class="os-cab__enlace" aria-current="page">RETAIL</)
  })
  it('el menú del móvil sale cerrado (hamburguesa con nombre «Menú» y panel oculto)', () => {
    const html = dibujar(sitio, '/stands')
    expect(html).toMatch(/<button[^>]*class="os-cab__boton"[^>]*aria-expanded="false"[^>]*><span class="os-icono-menu" aria-hidden="true">(<span><\/span>){3}<\/span><span class="os-oculto">Menú<\/span><\/button>/)
    expect(html).toMatch(/class="os-cab__panel os-f-oscuro" hidden=""/)
  })
  it('una página oculta no sale en el menú', () => {
    const s = sitioSeed((f) => { f.paginas.find((p) => p.id === 'pag_nosotros').visible = false })
    expect(dibujar(s, '/stands')).not.toContain('>NOSOTROS<')
    expect(dibujar(sitio, '/stands')).toContain('>NOSOTROS<')
  })
  it('el pie lleva los enlaces del bloque Pie y los legales automáticos', () => {
    const html = dibujar(sitio, '/')
    const nav = html.slice(html.indexOf('os-pie__nav'))
    for (const t of ['STANDS', 'BLOG', 'CONTACTO', 'Aviso legal', 'Política de privacidad', 'Política de cookies', 'Declaración de accesibilidad']) expect(nav).toContain(`>${t}</a>`)
    expect(html).toContain('href="mailto:hola@outstandesign.com"')
  })
  it('selector de idioma: solo con dos o más idiomas activos', () => {
    expect(dibujar(sitio, '/stands')).not.toContain('os-idioma')
    const s = sitioSeed((f) => { f.idiomas.find((i) => i.code === 'en').enabled = true })
    const html = dibujar(s, '/stands')
    expect(html).toContain('href="/en/stands"')
    expect(html).toMatch(/aria-current="true" class="os-idioma">ES</)
  })
})

describe('imágenes', () => {
  it('con srcset, sizes, ancho y alto; la primera con prioridad y las demás diferidas', () => {
    const html = dibujar(sitio, '/')
    const imgs = html.match(/<img [^>]*>/g)
    expect(imgs.length).toBeGreaterThan(4)
    for (const i of imgs) {
      expect(i).toMatch(/srcSet="[^"]+ 480w/)
      expect(i).toMatch(/width="\d+"/)
      expect(i).toMatch(/height="\d+"/)
      expect(i).toMatch(/alt="/)
    }
    const portada = imgs.find((i) => i.includes('os-portada__logo'))
    expect(portada).toContain('fetchPriority="high"')
    expect(portada).toContain('loading="eager"')
    expect(imgs.find((i) => i.includes('os-logos__unica'))).toContain('loading="lazy"')
  })
  it('las píldoras son decorativas (alt vacío) y su capa se ajusta a la foto', () => {
    const html = dibujar(sitio, '/retail')
    const pildoras = html.match(/<li class="os-pildora" style="--os-capa:[0-9.]+"/g)
    expect(pildoras).toHaveLength(6)
    expect(html.match(/<img [^>]*os-pildora__img[^>]*>/g).every((i) => i.includes('alt=""'))).toBe(true)
  })
  it('con la dirección de producción', () => {
    expect(dibujar(sitio, '/', { baseMedios: 'https://media.outstandesign.com' })).toContain('src="https://media.outstandesign.com/media/')
  })
})
