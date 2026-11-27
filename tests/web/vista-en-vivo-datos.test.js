// Cómo se monta «el sitio» de la vista previa en vivo con lo que hay en
// pantalla (src/admin/vista-en-vivo.js), sin tocar el borrador guardado.
import { describe, it, expect } from 'vitest'
import {
  ANCHOS, pxDe, escalaPara, rutaParaIdioma, idiomaValido, sitioConPagina, sitioConBloque, conPaginaDeEjemplo,
  seccionesConBloque, marcasDeBloque, paginasParaBloque, seccionDelClic, ID_EJEMPLO, ID_SECCION_EJEMPLO,
} from '../../src/admin/vista-en-vivo.js'
import { resolverRuta, publicada, hijas } from '../../src/shared/sitio.js'
import { sitioSeed, filasSeed, ID_BLOQUE_SISTEMA } from '../ayuda/sitio-seed.js'

const sitio = sitioSeed()
/** La página tal como la devuelve GET /paginas/:id (con todas sus secciones, también las ocultas). */
function paginaDelEditor(id, cambiar) {
  const filas = filasSeed()
  if (cambiar) cambiar(filas)
  return { ...filas.paginas.find((p) => p.id === id), secciones: filas.secciones.filter((s) => s.page_id === id) }
}

describe('anchos y escala', () => {
  it('los tres anchos de §3.4', () => {
    expect(ANCHOS.map((a) => [a.clave, a.px])).toEqual([['escritorio', 1440], ['tableta', 820], ['movil', 390]])
    expect(pxDe('tableta')).toBe(820)
    expect(pxDe('otro')).toBe(1440)
  })
  it('escala para caber, nunca mayor que el tamaño real', () => {
    expect(escalaPara(360, 1440)).toBeCloseTo(0.25)
    expect(escalaPara(390, 390)).toBe(1)
    expect(escalaPara(1200, 820)).toBe(1)
    expect(escalaPara(0, 1440)).toBeCloseTo(320 / 1440)
  })
  it('dirección de la página en cada idioma', () => {
    const p = sitio.paginas.pag_stands
    expect(rutaParaIdioma(p, 'es')).toBe('/stands')
    expect(rutaParaIdioma(p, 'en')).toBe('/en/stands')
    expect(rutaParaIdioma(sitio.paginas.pag_inicio, 'ca')).toBe('/ca')
    expect(rutaParaIdioma(null, 'en')).toBe('/en')
    expect(idiomaValido('fr')).toBe('es')
  })
})

describe('sitioConPagina', () => {
  it('sin cambios, la página es la misma que en el borrador', () => {
    const vivo = sitioConPagina(sitio, { pagina: paginaDelEditor('pag_stands') })
    expect(vivo.paginas.pag_stands).toEqual(sitio.paginas.pag_stands)
  })
  it('aplica el formulario a la sección elegida, sin tocar el original', () => {
    const antes = JSON.stringify(sitio)
    const borrador = { id: 'pag_stands_s01', design: { fondo: 'lima' }, content: { titulo: { es: 'Nuevo' } } }
    const vivo = sitioConPagina(sitio, { pagina: paginaDelEditor('pag_stands'), seleccion: 'pag_stands_s01', borrador })
    expect(vivo.paginas.pag_stands.secciones[0]).toMatchObject({ design: { fondo: 'lima' }, content: { titulo: { es: 'Nuevo' } } })
    expect(JSON.stringify(sitio)).toBe(antes)
    expect(vivo.paginas.pag_retail).toBe(sitio.paginas.pag_retail)
  })
  it('un borrador de otra sección (la anterior) no se aplica', () => {
    const borrador = { id: 'pag_stands_s01', design: {}, content: { titulo: { es: 'Viejo' } } }
    const vivo = sitioConPagina(sitio, { pagina: paginaDelEditor('pag_stands'), seleccion: 'pag_stands_s02', borrador })
    expect(vivo.paginas.pag_stands.secciones[0].content.titulo.es).toBe('Stands')
  })
  it('las ocultas no se ven, salvo la elegida', () => {
    const pagina = paginaDelEditor('pag_stands', (f) => { f.secciones.find((s) => s.id === 'pag_stands_s03').hidden = true })
    expect(sitioConPagina(sitio, { pagina }).paginas.pag_stands.secciones.map((s) => s.id)).not.toContain('pag_stands_s03')
    expect(sitioConPagina(sitio, { pagina, seleccion: 'pag_stands_s03' }).paginas.pag_stands.secciones.map((s) => s.id)).toContain('pag_stands_s03')
  })
  it('el orden y los ajustes de la página son los del editor', () => {
    const pagina = paginaDelEditor('pag_stands')
    pagina.secciones.reverse()
    pagina.header_style = 'oscura'
    const vivo = sitioConPagina(sitio, { pagina })
    expect(vivo.paginas.pag_stands.secciones.at(0).id).toBe(pagina.secciones[0].id)
    expect(vivo.paginas.pag_stands.header_style).toBe('oscura')
    expect(resolverRuta(vivo, '/stands').pagina.header_style).toBe('oscura')
  })
  it('una sección «bloque global» no recibe el formulario', () => {
    const pagina = paginaDelEditor('pag_inicio')
    const cta = pagina.secciones.find((s) => s.global_block_id === 'blq_cta_contacto')
    const vivo = sitioConPagina(sitio, { pagina, seleccion: cta.id, borrador: { id: cta.id, design: { fondo: 'oscuro' }, content: {} } })
    expect(vivo.paginas.pag_inicio.secciones.find((s) => s.id === cta.id).design).toEqual({})
  })
})

describe('bloques globales', () => {
  const bloque = (id) => ({ ...filasSeed().bloques.find((b) => b.id === id) })
  it('sitioConBloque aplica el formulario al bloque', () => {
    const b = bloque('blq_cta_contacto')
    const vivo = sitioConBloque(sitio, b, { id: b.id, design: { fondo: 'oscuro' }, content: { texto: { es: 'Hola' } } })
    expect(vivo.bloques.blq_cta_contacto).toMatchObject({ design: { fondo: 'oscuro' }, content: { texto: { es: 'Hola' } } })
    expect(sitio.bloques.blq_cta_contacto.design.fondo).not.toBe('oscuro')
    expect(sitioConBloque(sitio, b, { id: 'otro', design: {}, content: {} }).bloques.blq_cta_contacto.content).toEqual(b.content)
  })
  it('la página de ejemplo solo tiene el bloque y está oculta', () => {
    const vivo = conPaginaDeEjemplo(sitio, 'blq_logos')
    const p = vivo.paginas[ID_EJEMPLO]
    expect(p.secciones).toEqual([{ id: ID_SECCION_EJEMPLO, type: 'bloque_global', global_block_id: 'blq_logos', hidden: false, design: {}, content: {} }])
    expect(publicada(vivo, ID_EJEMPLO)).toBe(false)
    expect(resolverRuta(vivo, p.path.es).pagina.id).toBe(ID_EJEMPLO)
    expect(resolverRuta(vivo, p.path.en).idioma).toBe('en')
    // No aparece en ninguna lista ni choca con una página de verdad.
    expect(hijas(vivo, 'pag_inicio')).toEqual(hijas(sitio, 'pag_inicio'))
    expect(Object.values(sitio.paginas).some((x) => x.path.es === p.path.es)).toBe(false)
  })
  it('dónde se marca: cabecera, pie o las secciones que lo muestran', () => {
    expect(marcasDeBloque({ type: 'menu' })).toEqual(['cabecera'])
    expect(marcasDeBloque({ type: 'pie' })).toEqual(['pie'])
    const usos = seccionesConBloque(sitio.paginas.pag_inicio, 'blq_cta_contacto')
    expect(usos.length).toBeGreaterThan(0)
    expect(marcasDeBloque({ id: 'blq_cta_contacto', type: 'cta' }, sitio.paginas.pag_inicio)).toEqual(usos.map((seccion) => ({ seccion })))
  })
  it('páginas donde enseñarlo: donde se usa + ejemplo; el menú y el pie, en todas (Inicio primero)', () => {
    const b = { ...bloque('blq_cta_contacto'), usado_en: [{ page_id: 'pag_inicio', internal_name: 'Inicio' }, { page_id: 'no_existe', internal_name: 'X' }] }
    expect(paginasParaBloque(b, sitio)).toEqual([{ id: 'pag_inicio', nombre: 'Inicio' }, { id: ID_EJEMPLO, nombre: 'Página de ejemplo (solo el bloque)' }])
    const menu = { ...bloque(ID_BLOQUE_SISTEMA.menu), usado_en: [] }
    const lista = paginasParaBloque(menu, sitio)
    expect(lista[0].id).toBe('pag_inicio')
    expect(lista).toHaveLength(Object.keys(sitio.paginas).length)
  })
})

describe('seccionDelClic', () => {
  it('la sección más cercana con data-seccion, solo dentro de la vista previa', () => {
    document.body.innerHTML = '<div id="v"><section data-seccion="s1"><p><a href="#">x</a></p></section></div><section data-seccion="fuera"><b>y</b></section>'
    const v = document.getElementById('v')
    expect(seccionDelClic(v.querySelector('a'), v)).toBe('s1')
    expect(seccionDelClic(document.querySelector('b'), v)).toBeNull()
    expect(seccionDelClic(v, v)).toBeNull()
  })
})
