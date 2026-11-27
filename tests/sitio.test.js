// Pruebas de src/shared/sitio.js (los datos de la web y sus consultas) y de
// las direcciones de la vista previa del panel (src/admin/rutas.js).
import { describe, it, expect } from 'vitest'
import {
  resolverRuta, normalizarRuta, idiomaDeRuta, hijas, hermanas, publicada, madres, trabajosDe, serviciosPublicados,
  idiomasActivos, rutaEnIdioma, rutaLegal, paginaDeSistema, construirSitio,
} from '../src/shared/sitio.js'
import { leerRutaVistaPrevia, rutaVistaPrevia, leerRuta } from '../src/admin/rutas.js'
import { sitioSeed, filasSeed } from './ayuda/sitio-seed.js'

const sitio = sitioSeed()
const titulos = (lista) => lista.map((p) => p.title.es)

describe('resolverRuta', () => {
  it('encuentra cada página por su dirección en cada idioma', () => {
    expect(resolverRuta(sitio, '/')).toMatchObject({ tipo: 'pagina', idioma: 'es', pagina: { id: 'pag_inicio' } })
    expect(resolverRuta(sitio, '/stands').pagina.id).toBe('pag_stands')
    expect(resolverRuta(sitio, '/stands/').pagina.id).toBe('pag_stands')
    expect(resolverRuta(sitio, '/en/stands')).toMatchObject({ idioma: 'en', pagina: { id: 'pag_stands' } })
    expect(resolverRuta(sitio, '/ca')).toMatchObject({ idioma: 'ca', pagina: { id: 'pag_inicio' } })
    expect(resolverRuta(sitio, '/retail/pop-up-stores').pagina.id).toBe('pag_retail_popup')
  })
  it('páginas legales en /legal/… y lo demás, no encontrada', () => {
    expect(resolverRuta(sitio, '/legal/privacidad')).toMatchObject({ tipo: 'legal', legal: { key: 'privacidad' } })
    expect(resolverRuta(sitio, '/en/legal/cookies')).toMatchObject({ tipo: 'legal', idioma: 'en' })
    expect(resolverRuta(sitio, '/no-existe')).toMatchObject({ tipo: 'no_encontrada', idioma: 'es' })
    expect(resolverRuta(sitio, '/en/no-existe').idioma).toBe('en')
  })
  it('normaliza direcciones', () => {
    expect(normalizarRuta('')).toBe('/')
    expect(normalizarRuta('stands//ferias/?x=1#a')).toBe('/stands/ferias')
    expect(idiomaDeRuta('/english')).toBe('es')
    expect(idiomaDeRuta('/en')).toBe('en')
  })
  it('rutas legales por idioma', () => {
    expect(rutaLegal({ es: 'privacidad', en: 'privacy' })).toEqual({ es: '/legal/privacidad', en: '/en/legal/privacy', ca: '/ca/legal/privacidad' })
  })
  it('la misma página en otro idioma o, si no hay, su inicio', () => {
    expect(rutaEnIdioma(sitio, resolverRuta(sitio, '/stands'), 'en')).toBe('/en/stands')
    expect(rutaEnIdioma(sitio, resolverRuta(sitio, '/nada'), 'ca')).toBe('/ca')
    expect(rutaEnIdioma(sitio, resolverRuta(sitio, '/nada'), 'es')).toBe('/')
  })
})

describe('jerarquía y listas automáticas', () => {
  it('subpáginas de Stands y de Retail, en orden', () => {
    expect(titulos(hijas(sitio, 'pag_stands'))).toEqual([
      'Diseño de stands para ferias', 'Diseño de stands para centros comerciales', 'Diseño de stands para exposiciones',
      'Stands corporativos', 'Stands experienciales', 'Arquitectura efímera',
    ])
    expect(hijas(sitio, 'pag_retail')).toHaveLength(7)
  })
  it('hermanas, sin la propia página', () => {
    const h = hermanas(sitio, 'pag_retail_popup')
    expect(h).toHaveLength(6)
    expect(h.map((p) => p.id)).not.toContain('pag_retail_popup')
    expect(hermanas(sitio, 'pag_stands')).toEqual([])
  })
  it('una página oculta (o hija de una oculta) no sale en las listas', () => {
    const s = sitioSeed((f) => {
      f.paginas.find((p) => p.id === 'pag_stands_ferias').visible = false
      f.paginas.find((p) => p.id === 'pag_retail').visible = false
    })
    expect(hijas(s, 'pag_stands')).toHaveLength(5)
    expect(publicada(s, 'pag_retail_popup')).toBe(false)
    expect(serviciosPublicados(s).map((p) => p.id)).toEqual(['pag_stands', 'pag_escenografia'])
  })
  it('«Aparecer en listas» apagado: fuera de las listas, pero sigue publicada', () => {
    const s = sitioSeed((f) => { f.paginas.find((p) => p.id === 'pag_stands_ferias').show_in_lists = false })
    expect(hijas(s, 'pag_stands')).toHaveLength(5)
    expect(publicada(s, 'pag_stands_ferias')).toBe(true)
  })
  it('madres, de la más alta a la más cercana', () => {
    expect(madres(sitio, 'pag_stands_ferias').map((p) => p.id)).toEqual(['pag_stands'])
    expect(madres(sitio, 'pag_inicio')).toEqual([])
  })
  it('trabajos por origen', () => {
    expect(trabajosDe(sitio).map((p) => p.id)).toEqual(['pag_trabajo_lumina', 'pag_trabajo_natura', 'pag_trabajo_oasis'])
    expect(trabajosDe(sitio, { maximo: 2 })).toHaveLength(2)
    expect(trabajosDe(sitio, { origen: 'servicio', servicio: 'pag_retail' })).toEqual([])
    expect(trabajosDe(sitio, { origen: 'servicio', servicio: 'pag_stands', excluir: 'pag_trabajo_lumina' })).toHaveLength(2)
    expect(trabajosDe(sitio, { origen: 'manual', seleccion: ['pag_trabajo_oasis', 'pag_inicio', 'x'] }).map((p) => p.id)).toEqual(['pag_trabajo_oasis'])
    expect(trabajosDe(sitio, { origen: 'destacados' })).toHaveLength(3)
  })
  it('páginas del sistema e idiomas activos', () => {
    expect(paginaDeSistema(sitio, 'contacto').id).toBe('pag_contacto')
    expect(idiomasActivos(sitio)).toEqual(['es'])
    const s = sitioSeed((f) => { f.idiomas.find((i) => i.code === 'ca').enabled = true })
    expect(idiomasActivos(s)).toEqual(['es', 'ca'])
  })
})

describe('construirSitio', () => {
  it('quita las secciones ocultas (salvo que se pidan) y ordena por sort_order', () => {
    const filas = filasSeed()
    filas.secciones.find((s) => s.id === 'pag_inicio_s03').hidden = true
    filas.secciones.find((s) => s.id === 'pag_inicio_s01').sort_order = 999
    const s = construirSitio(filas)
    const ids = s.paginas.pag_inicio.secciones.map((x) => x.id)
    expect(ids).not.toContain('pag_inicio_s03')
    expect(ids.at(-1)).toBe('pag_inicio_s01')
    expect(construirSitio(filas, { incluirOcultas: true }).paginas.pag_inicio.secciones.map((x) => x.id)).toContain('pag_inicio_s03')
  })
  it('solo los artículos publicados, con su dirección bajo el blog', () => {
    const filas = filasSeed()
    filas.articulos = [
      { id: 'a1', title: { es: 'Uno' }, slug: { es: 'uno', en: 'one' }, published: true, published_at: '2026-11-01T10:00:00Z' },
      { id: 'a2', title: { es: 'Dos' }, slug: { es: 'dos' }, published: false },
    ]
    const s = construirSitio(filas)
    expect(s.articulos).toHaveLength(1)
    expect(s.articulos[0].path).toEqual({ es: '/blog/uno', en: '/en/blog/one', ca: '/ca/blog/uno' })
  })
  it('el sitio es JSON normal (se puede guardar y enviar tal cual)', () => {
    expect(JSON.parse(JSON.stringify(sitio))).toEqual(sitio)
  })
})

describe('direcciones de la vista previa (/admin/vista-previa/<idioma>/<ruta>)', () => {
  it('de la dirección del panel a la de la web', () => {
    expect(leerRutaVistaPrevia('es/stands')).toEqual({ idioma: 'es', ruta: '/stands' })
    expect(leerRutaVistaPrevia('es')).toEqual({ idioma: 'es', ruta: '/' })
    expect(leerRutaVistaPrevia('')).toEqual({ idioma: 'es', ruta: '/' })
    expect(leerRutaVistaPrevia('en')).toEqual({ idioma: 'en', ruta: '/en' })
    expect(leerRutaVistaPrevia('ca/retail/pop-up-stores')).toEqual({ idioma: 'ca', ruta: '/ca/retail/pop-up-stores' })
    expect(leerRutaVistaPrevia('stands')).toEqual({ idioma: 'es', ruta: '/stands' })
  })
  it('de la dirección de la web a la del panel (y vuelta)', () => {
    for (const r of ['/', '/stands', '/en', '/en/stands', '/ca/retail/pop-up-stores', '/legal/privacidad']) {
      const vp = rutaVistaPrevia(r)
      expect(vp.startsWith('/admin/vista-previa/')).toBe(true)
      const { pantalla, params } = leerRuta(vp)
      expect(pantalla).toBe('vista_previa')
      expect(leerRutaVistaPrevia(params.ruta).ruta).toBe(r)
    }
    expect(rutaVistaPrevia('/stands#presupuesto')).toBe('/admin/vista-previa/es/stands#presupuesto')
    expect(rutaVistaPrevia('/stands/')).toBe('/admin/vista-previa/es/stands')
  })
})
