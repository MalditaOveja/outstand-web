// API del panel: páginas (§3.3, §3.4, §6.1 y §7.3 «URL de las páginas»).
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { get, post, put, del, cargarDatos, lineasRegistro, DEV } from './ayuda/api.js'
import { first, all } from './ayuda/db.js'

beforeEach(cargarDatos)

const version = async (id) => (await first(`SELECT updated_at FROM pages WHERE id = ?`, id)).updated_at
const ruta = async (id) => JSON.parse((await first(`SELECT path FROM pages WHERE id = ?`, id)).path)

describe('GET /paginas', () => {
  it('devuelve el árbol de páginas y las plantillas', async () => {
    const r = await get('/paginas')
    expect(r.status).toBe(200)
    expect(r.cuerpo.paginas).toHaveLength(24)
    const stands = r.cuerpo.paginas.find((p) => p.id === 'pag_stands')
    expect(stands).toMatchObject({ kind: 'servicio', parent_id: null, visible: true, path: { es: '/stands' }, n_secciones: 10 })
    expect(stands.cambios_sin_publicar).toBe(true) // nunca se ha publicado
    expect(r.cuerpo.plantillas.map((p) => p.clave)).toEqual(['servicio', 'subservicio', 'pagina', 'contacto', 'indice_trabajos', 'trabajo', 'indice_blog'])
  })
})

describe('GET /paginas/:id', () => {
  it('devuelve la página con sus secciones en orden, ya en JSON', async () => {
    const r = await get('/paginas/pag_inicio')
    expect(r.status).toBe(200)
    const p = r.cuerpo.pagina
    expect(p.header_style).toBe('oscura')
    expect(p.secciones.map((s) => s.type)).toEqual(['portada_logo', 'imagen_ancha', 'texto', 'bloque_global', 'bloque_global', 'lista_enlaces', 'imagen_ancha', 'bloque_global', 'bloque_global'])
    expect(p.secciones[3].bloque).toMatchObject({ key: 'cifras', type: 'cifras' })
    expect(p.secciones[0].content.frase).toEqual({ es: 'Somos la empresa de espacios de marca.' })
    expect(typeof p.secciones[0].hidden).toBe('boolean')
  })
  it('una página que no existe: 404', async () => {
    expect((await get('/paginas/no_existe')).status).toBe(404)
  })
})

describe('POST /paginas (nueva página desde una plantilla)', () => {
  it('crea un subservicio con las secciones de la plantilla y su URL anidada', async () => {
    const antes = await lineasRegistro()
    const r = await post('/paginas', { plantilla: 'subservicio', parent_id: 'pag_retail', internal_name: 'Ventanas efímeras' })
    expect(r.status).toBe(201)
    const p = r.cuerpo.pagina
    expect(p).toMatchObject({ kind: 'subservicio', parent_id: 'pag_retail', slug: { es: 'ventanas-efimeras' }, visible: false, updated_by: DEV })
    expect(p.path).toEqual({ es: '/retail/ventanas-efimeras', en: '/en/retail/ventanas-efimeras', ca: '/ca/retail/ventanas-efimeras' })
    expect(p.secciones.map((s) => s.type)).toEqual(['titulo_pagina', 'galeria', 'texto', 'bloque_global', 'pildoras', 'columnas', 'bloque_global', 'lista_enlaces'])
    expect(p.secciones[0].content.titulo).toEqual({ es: 'Ventanas efímeras' })
    expect(JSON.stringify(p.secciones)).toContain('[PENDIENTE:')
    expect(p.sort_order).toBe(8) // detrás de los 7 subservicios de Retail
    expect(await lineasRegistro()).toBe(antes + 1)
  })
  it('un trabajo cuelga solo de la página Trabajos', async () => {
    const r = await post('/paginas', { plantilla: 'trabajo', internal_name: 'Feria de Valencia', slug: { es: 'feria-valencia' } })
    expect(r.status).toBe(201)
    expect(r.cuerpo.pagina).toMatchObject({ kind: 'trabajo', parent_id: 'pag_trabajos', path: { es: '/trabajos/feria-valencia' } })
    expect(r.cuerpo.pagina.secciones[0].type).toBe('ficha_trabajo')
  })
  it('«Añadir al menú principal» añade la página al final del menú', async () => {
    const r = await post('/paginas', { plantilla: 'pagina', internal_name: 'Estudio', en_menu: true })
    expect(r.status).toBe(201)
    const menu = JSON.parse((await first(`SELECT content FROM global_blocks WHERE key = 'menu'`)).content)
    expect(menu.elementos.at(-1).enlace).toEqual({ tipo: 'pagina', page_id: r.cuerpo.pagina.id })
    expect(menu.elementos).toHaveLength(7)
  })
  it('las reglas de la jerarquía y de las direcciones', async () => {
    expect((await post('/paginas', { plantilla: 'subservicio', internal_name: 'Sin madre' })).status).toBe(400)
    const r = await post('/paginas', { plantilla: 'subservicio', parent_id: 'pag_nosotros', internal_name: 'Madre que no es servicio' })
    expect(r.status).toBe(400)
    expect(r.cuerpo.error).toBe('Un subservicio debe colgar de un servicio.')
    expect((await post('/paginas', { plantilla: 'pagina', internal_name: 'Admin', slug: { es: 'admin' } })).status).toBe(400)
    expect((await post('/paginas', { plantilla: 'pagina', internal_name: 'En', slug: { es: 'otra', en: 'api' } })).status).toBe(400)
    const repetida = await post('/paginas', { plantilla: 'pagina', internal_name: 'Otra Stands', slug: { es: 'stands' } })
    expect(repetida.status).toBe(409)
    expect(repetida.cuerpo.error).toBe('Ya hay otra página con esa dirección.')
    expect((await post('/paginas', { plantilla: 'inicio', internal_name: 'Otra portada' })).status).toBe(400)
    expect((await post('/paginas', { plantilla: 'pagina', internal_name: '¿?' })).status).toBe(400) // sin dirección posible
    expect((await post('/paginas', { plantilla: 'pagina', internal_name: 'x', system_key: 'inicio' })).status).toBe(400)
    expect((await first(`SELECT count(*) AS n FROM pages`)).n).toBe(24)
  })
})

describe('PUT /paginas/:id (ajustes de la página)', () => {
  it('guarda solo lo que se envía y devuelve la página con su nuevo updated_at', async () => {
    const v = await version('pag_nosotros')
    const r = await put('/paginas/pag_nosotros', {
      updated_at: v,
      title: { es: 'Nosotras', ca: 'Nosaltres' },
      seo: { es: { title: 'Nosotras · Outstand', description: 'Estudio de diseño.' }, noindex: false },
      header_style: 'oscura',
    })
    expect(r.status).toBe(200)
    expect(r.cuerpo.pagina).toMatchObject({ title: { es: 'Nosotras', ca: 'Nosaltres' }, header_style: 'oscura', internal_name: 'Nosotros', updated_by: DEV })
    expect(r.cuerpo.pagina.updated_at).not.toBe(v)
  })
  it('al cambiar la dirección se recalculan la URL de la página y las de todas sus subpáginas', async () => {
    const v = await version('pag_stands')
    const r = await put('/paginas/pag_stands', { updated_at: v, slug: { es: 'stands', ca: 'estands' } })
    expect(r.status).toBe(200)
    expect(r.cuerpo.pagina.path).toEqual({ es: '/stands', en: '/en/stands', ca: '/ca/estands' })
    expect(await ruta('pag_stands_ferias')).toEqual({ es: '/stands/stands-para-ferias', en: '/en/stands/stands-para-ferias', ca: '/ca/estands/stands-para-ferias' })
    const r2 = await put('/paginas/pag_stands', { updated_at: r.cuerpo.pagina.updated_at, slug: { es: 'disenyo-stands' } })
    expect(r2.status).toBe(200)
    const hijas = await all(`SELECT json_extract(path, '$.es') AS es FROM pages WHERE parent_id = 'pag_stands' ORDER BY sort_order`)
    expect(hijas.every((h) => h.es.startsWith('/disenyo-stands/'))).toBe(true)
    expect(hijas).toHaveLength(6)
  })
  it('mover un subservicio a otro servicio cambia su URL', async () => {
    const r = await put('/paginas/pag_retail_popup', { updated_at: await version('pag_retail_popup'), parent_id: 'pag_stands' })
    expect(r.status).toBe(200)
    expect(r.cuerpo.pagina.path.es).toBe('/stands/pop-up-stores')
  })
  it('no se puede romper la jerarquía ni cambiar la plantilla', async () => {
    const v = await version('pag_retail_popup')
    expect((await put('/paginas/pag_retail_popup', { updated_at: v, parent_id: null })).status).toBe(400)
    expect((await put('/paginas/pag_retail_popup', { updated_at: v, parent_id: 'pag_retail_popup' })).status).toBe(400)
    expect((await put('/paginas/pag_retail_popup', { updated_at: v, parent_id: 'no_existe' })).status).toBe(400)
    expect((await put('/paginas/pag_retail_popup', { updated_at: v, kind: 'servicio' })).status).toBe(400)
    expect((await put('/paginas/pag_retail_popup', { updated_at: v, path: { es: '/hackeada' } })).status).toBe(400)
    expect((await put('/paginas/pag_inicio', { updated_at: await version('pag_inicio'), slug: { es: 'portada' } })).status).toBe(400)
    expect((await ruta('pag_retail_popup')).es).toBe('/retail/pop-up-stores')
  })
  it('la ficha (meta) depende del tipo de página', async () => {
    const r = await put('/paginas/pag_trabajo_lumina', {
      updated_at: await version('pag_trabajo_lumina'),
      meta: { cliente: 'Lumina', anio: 2025, servicios: ['pag_stands'], destacado: false },
    })
    expect(r.status).toBe(200)
    expect((await put('/paginas/pag_stands', { updated_at: await version('pag_stands'), meta: { cliente: 'x' } })).status).toBe(400)
    expect((await put('/paginas/pag_trabajo_lumina', { updated_at: r.cuerpo.pagina.updated_at, meta: { servicios: ['no_existe'] } })).status).toBe(400)
  })
})

describe('PUT /paginas/orden', () => {
  it('ordena las hermanas', async () => {
    const ids = ['pag_retail_pdv', 'pag_retail_tiendas', 'pag_retail_rediseno', 'pag_retail_popup', 'pag_retail_escaparates', 'pag_retail_shopinshop', 'pag_retail_showrooms']
    const r = await put('/paginas/orden', { parent_id: 'pag_retail', ids })
    expect(r.status).toBe(200)
    expect((await all(`SELECT id FROM pages WHERE parent_id = 'pag_retail' ORDER BY sort_order`)).map((x) => x.id)).toEqual(ids)
  })
  it('si la lista no son exactamente las hermanas: 409', async () => {
    expect((await put('/paginas/orden', { parent_id: 'pag_retail', ids: ['pag_retail_pdv'] })).status).toBe(409)
    expect((await put('/paginas/orden', { parent_id: null, ids: ['pag_stands', 'pag_stands'] })).status).toBe(400)
  })
})

describe('POST /paginas/:id/duplicar', () => {
  it('copia la página (oculta) con sus secciones y una dirección libre', async () => {
    const r = await post('/paginas/pag_stands_ferias/duplicar')
    expect(r.status).toBe(201)
    const copia = r.cuerpo.pagina
    expect(copia).toMatchObject({ internal_name: 'Diseño de stands para ferias (copia)', visible: false, parent_id: 'pag_stands', path: { es: '/stands/stands-para-ferias-copia' } })
    expect(copia.secciones).toHaveLength(8)
    const otra = await post('/paginas/pag_stands_ferias/duplicar')
    expect(otra.cuerpo.pagina.path.es).toBe('/stands/stands-para-ferias-copia-2')
  })
  it('la página de inicio no se duplica', async () => {
    expect((await post('/paginas/pag_inicio/duplicar')).status).toBe(409)
  })
})

describe('DELETE /paginas/:id', () => {
  it('borra la página y sus secciones', async () => {
    const r = await del('/paginas/pag_stands_efimera')
    expect(r.status).toBe(200)
    expect(await first(`SELECT id FROM pages WHERE id = 'pag_stands_efimera'`)).toBeNull()
    expect((await first(`SELECT count(*) AS n FROM page_sections WHERE page_id = 'pag_stands_efimera'`)).n).toBe(0)
    expect((await first(`SELECT action, entity FROM audit_log ORDER BY id DESC LIMIT 1`))).toEqual({ action: 'borrar', entity: 'pagina' })
  })
  it('con «redirigir a», crea la redirección 301 de su URL (idiomas activos)', async () => {
    const r = await del('/paginas/pag_stands_efimera', { redirigir_a: 'pag_stands' })
    expect(r.status).toBe(200)
    expect(await all(`SELECT from_path, to_path, status, auto FROM redirects`)).toEqual([{ from_path: '/stands/arquitectura-efimera', to_path: '/stands', status: 301, auto: 1 }])
  })
  it('no se borran las páginas del sistema ni las que tienen subpáginas', async () => {
    for (const id of ['pag_inicio', 'pag_contacto', 'pag_blog', 'pag_trabajos']) expect((await del(`/paginas/${id}`)).status, id).toBe(409)
    expect((await del('/paginas/pag_stands')).status).toBe(409)
    expect((await del('/paginas/no_existe')).status).toBe(404)
    expect((await first(`SELECT count(*) AS n FROM pages`)).n).toBe(24)
  })
})
