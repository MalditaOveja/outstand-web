// Pruebas de src/shared/links.js: enlaces internos por id y externos seguros.
import { describe, it, expect } from 'vitest'
import { crearEnlazador, atributosExterno } from '../src/shared/links.js'
import { sitioSeed } from './ayuda/sitio-seed.js'
import { rutaVistaPrevia } from '../src/admin/rutas.js'

const sitio = sitioSeed()
const es = crearEnlazador(sitio, 'es')
const en = crearEnlazador(sitio, 'en')

describe('enlaces a páginas (por id)', () => {
  it('llevan a la dirección actual de la página en cada idioma', () => {
    expect(es.resolver({ tipo: 'pagina', page_id: 'pag_stands' })).toMatchObject({ href: '/stands', etiqueta: 'Stands', externo: false })
    expect(en.resolver({ tipo: 'pagina', page_id: 'pag_stands' }).href).toBe('/en/stands')
    expect(es.aPagina('pag_inicio')).toBe('/')
    expect(en.aPagina('pag_inicio')).toBe('/en')
    expect(es.aPagina('pag_stands_ferias')).toBe('/stands/stands-para-ferias')
  })
  it('si la página cambia de dirección, el enlace la sigue', () => {
    const otro = sitioSeed((f) => { f.paginas.find((p) => p.id === 'pag_stands').path = { es: '/estands', en: '/en/estands', ca: '/ca/estands' } })
    expect(crearEnlazador(otro, 'es').resolver({ tipo: 'pagina', page_id: 'pag_stands' }).href).toBe('/estands')
  })
  it('la etiqueta: la del enlace en el idioma, o el título de la página', () => {
    expect(es.resolver({ tipo: 'pagina', page_id: 'pag_retail', etiqueta: { es: 'RETAIL', en: 'RETAIL EN' } }).etiqueta).toBe('RETAIL')
    expect(en.resolver({ tipo: 'pagina', page_id: 'pag_retail', etiqueta: { es: 'RETAIL', en: 'RETAIL EN' } }).etiqueta).toBe('RETAIL EN')
    expect(en.resolver({ tipo: 'pagina', page_id: 'pag_retail' }).etiqueta).toBe('Diseño de espacios retail')
  })
  it('con #ancla', () => {
    expect(es.resolver({ tipo: 'pagina', page_id: 'pag_contacto', ancla: 'formulario' }).href).toBe('/contacto#formulario')
    expect(es.resolver({ tipo: 'pagina', page_id: 'pag_contacto', ancla: 'no vale' }).href).toBe('/contacto')
  })
  it('páginas borradas, ocultas o hijas de una oculta: no se dibujan (null)', () => {
    expect(es.resolver({ tipo: 'pagina', page_id: 'pag_borrada' })).toBeNull()
    const oculta = sitioSeed((f) => { f.paginas.find((p) => p.id === 'pag_stands').visible = false })
    const e = crearEnlazador(oculta, 'es')
    expect(e.resolver({ tipo: 'pagina', page_id: 'pag_stands' })).toBeNull()
    expect(e.resolver({ tipo: 'pagina', page_id: 'pag_stands_ferias' })).toBeNull()
    expect(crearEnlazador(oculta, 'es', { permitirOcultas: true }).aPagina('pag_stands')).toBe('/stands')
  })
})

describe('otros enlaces', () => {
  it('url externa https: se marca como externa; las del propio dominio no', () => {
    expect(es.resolver({ tipo: 'url', url: 'https://www.instagram.com/outstand' })).toMatchObject({ href: 'https://www.instagram.com/outstand', externo: true, etiqueta: 'www.instagram.com/outstand' })
    expect(es.resolver({ tipo: 'url', url: 'https://outstandesign.com/blog' }).externo).toBe(false)
    expect(atributosExterno(true)).toEqual({ target: '_blank', rel: 'noopener noreferrer' })
    expect(atributosExterno(false)).toEqual({})
  })
  it('nada de javascript:, http:// ni datos raros', () => {
    expect(es.resolver({ tipo: 'url', url: 'javascript:alert(1)' })).toBeNull()
    expect(es.resolver({ tipo: 'url', url: 'http://inseguro.com' })).toBeNull()
    expect(es.resolver({ tipo: 'url', url: '//otra-web.com' })).toBeNull()
    expect(es.resolver({ tipo: 'inventado' })).toBeNull()
    expect(es.resolver(null)).toBeNull()
  })
  it('correo, teléfono y ancla', () => {
    expect(es.resolver({ tipo: 'correo', url: 'hola@outstandesign.com' })).toMatchObject({ href: 'mailto:hola@outstandesign.com', etiqueta: 'hola@outstandesign.com' })
    expect(es.resolver({ tipo: 'telefono', url: '+34 600 000 000', etiqueta: { es: 'Llámanos' } })).toMatchObject({ href: 'tel:+34600000000', etiqueta: 'Llámanos' })
    expect(es.resolver({ tipo: 'correo', url: 'no-es-correo' })).toBeNull()
    expect(es.resolver({ tipo: 'ancla', ancla: 'presupuesto', etiqueta: { es: 'Ir' } })).toMatchObject({ href: '#presupuesto' })
  })
  it('el menú marca la página actual y sus madres', () => {
    const ferias = sitio.paginas.pag_stands_ferias
    expect(es.esActual({ tipo: 'pagina', page_id: 'pag_stands' }, ferias, [sitio.paginas.pag_stands])).toBe(true)
    expect(es.esActual({ tipo: 'pagina', page_id: 'pag_retail' }, ferias, [sitio.paginas.pag_stands])).toBe(false)
  })
})

describe('en la vista previa, los enlaces internos se quedan en la vista previa', () => {
  it('rutaA convierte las direcciones', () => {
    const vp = crearEnlazador(sitio, 'es', { rutaA: rutaVistaPrevia })
    expect(vp.aPagina('pag_stands')).toBe('/admin/vista-previa/es/stands')
    expect(vp.aPagina('pag_inicio')).toBe('/admin/vista-previa/es')
    expect(crearEnlazador(sitio, 'en', { rutaA: rutaVistaPrevia }).aPagina('pag_stands_ferias')).toBe('/admin/vista-previa/en/stands/stands-para-ferias')
    expect(vp.resolver({ tipo: 'pagina', page_id: 'pag_contacto', ancla: 'form' }).href).toBe('/admin/vista-previa/es/contacto#form')
    expect(vp.resolver({ tipo: 'url', url: 'https://instagram.com/x' }).href).toBe('https://instagram.com/x')
  })
})
