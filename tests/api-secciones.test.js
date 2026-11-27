// API del panel: secciones (§3.4) y bloques globales (§3.6 y §3.7).
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { get, post, put, del, cargarDatos } from './ayuda/api.js'
import { first, all } from './ayuda/db.js'

beforeEach(cargarDatos)

const ordenDe = async (pageId) => (await all(`SELECT id, type, sort_order, updated_at FROM page_sections WHERE page_id = ? ORDER BY sort_order`, pageId))
const seccion = async (id) => first(`SELECT * FROM page_sections WHERE id = ?`, id)

describe('Secciones: crear', () => {
  it('añade una sección al final con el contenido inicial del catálogo', async () => {
    const r = await post('/paginas/pag_nosotros/secciones', { type: 'cta' })
    expect(r.status).toBe(201)
    expect(r.cuerpo.seccion).toMatchObject({ page_id: 'pag_nosotros', type: 'cta', hidden: false, design: {}, content: { texto: { es: '[PENDIENTE: texto]' } } })
    expect((await ordenDe('pag_nosotros')).at(-1).id).toBe(r.cuerpo.seccion.id)
  })
  it('después de otra sección, sin tocar las demás (usa un hueco del orden)', async () => {
    const antes = await ordenDe('pag_nosotros')
    const r = await post('/paginas/pag_nosotros/secciones', { type: 'texto', despues_de: antes[0].id, content: { texto: { es: '<p>Hola</p>' } } })
    expect(r.status).toBe(201)
    const despues = await ordenDe('pag_nosotros')
    expect(despues.map((s) => s.id)).toEqual([antes[0].id, r.cuerpo.seccion.id, ...antes.slice(1).map((s) => s.id)])
    for (const s of antes) expect(despues.find((d) => d.id === s.id).updated_at).toBe(s.updated_at)
  })
  it('al principio y, si no quedan huecos, renumera', async () => {
    const primera = (await ordenDe('pag_nosotros'))[0]
    for (let i = 0; i < 5; i++) {
      const r = await post('/paginas/pag_nosotros/secciones', { type: 'texto', despues_de: primera.id })
      expect(r.status).toBe(201)
    }
    const al_principio = await post('/paginas/pag_nosotros/secciones', { type: 'cifras', despues_de: null })
    const orden = await ordenDe('pag_nosotros')
    expect(orden[0].id).toBe(al_principio.cuerpo.seccion.id)
    expect(new Set(orden.map((s) => s.sort_order)).size).toBe(orden.length)
    expect(orden.length).toBe(4 + 6)
  })
  it('una sección que apunta a un bloque global', async () => {
    const r = await post('/paginas/pag_nosotros/secciones', { type: 'bloque_global', global_block_id: 'blq_presupuesto' })
    expect(r.status).toBe(201)
    expect(r.cuerpo.seccion.bloque).toMatchObject({ key: 'presupuesto', type: 'texto_imagen' })
    expect((await post('/paginas/pag_nosotros/secciones', { type: 'bloque_global' })).status).toBe(400)
    const menu = await first(`SELECT id FROM global_blocks WHERE key = 'menu'`)
    expect((await post('/paginas/pag_nosotros/secciones', { type: 'bloque_global', global_block_id: menu.id })).status).toBe(400)
    expect((await post('/paginas/pag_nosotros/secciones', { type: 'bloque_global', global_block_id: 'blq_cifras', content: { x: 1 } })).status).toBe(400)
  })
  it('tipos que no se pueden poner: desconocidos, menú, pie, ficha fuera de un trabajo, newsletter con el módulo apagado', async () => {
    for (const type of ['carrusel', 'menu', 'pie', 'ficha_trabajo', 'newsletter', '__proto__']) {
      expect((await post('/paginas/pag_nosotros/secciones', { type })).status, type).toBe(400)
    }
    expect((await post('/paginas/pag_trabajo_lumina/secciones', { type: 'ficha_trabajo' })).status).toBe(201)
    await env.DB.prepare(`UPDATE site_settings SET value = '{"blog":true,"trabajos":true,"newsletter":true}' WHERE key = 'modulos'`).run()
    expect((await post('/paginas/pag_nosotros/secciones', { type: 'newsletter' })).status).toBe(201)
  })
  it('en una página que no existe: 404', async () => {
    expect((await post('/paginas/no_existe/secciones', { type: 'texto' })).status).toBe(404)
  })
})

describe('Secciones: editar, ocultar, ordenar, duplicar, copiar y borrar', () => {
  it('guarda diseño y contenido validados, y oculta/muestra', async () => {
    const s = (await ordenDe('pag_nosotros')).find((x) => x.type === 'titulo_pagina')
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, design: { fondo: 'lima', tamano: 'medio' }, content: { titulo: { es: 'Nosotras' } } })
    expect(r.status).toBe(200)
    expect(r.cuerpo.seccion).toMatchObject({ design: { fondo: 'lima', tamano: 'medio' }, content: { titulo: { es: 'Nosotras' } } })
    const r2 = await put(`/secciones/${s.id}`, { updated_at: r.cuerpo.seccion.updated_at, hidden: true })
    expect(r2.cuerpo.seccion.hidden).toBe(true)
    expect(r2.cuerpo.seccion.design.fondo).toBe('lima') // no se toca lo que no se envía
    expect((await put(`/secciones/${s.id}`, { updated_at: r2.cuerpo.seccion.updated_at, hidden: 'sí' })).status).toBe(400)
  })
  it('una sección de bloque global no tiene contenido propio (se edita en el bloque)', async () => {
    const s = (await ordenDe('pag_nosotros')).find((x) => x.type === 'bloque_global')
    expect((await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { texto: { es: 'x' } } })).status).toBe(400)
    expect((await put(`/secciones/${s.id}`, { updated_at: s.updated_at, hidden: true })).status).toBe(200)
  })
  it('ordena todas las secciones de la página', async () => {
    const ids = (await ordenDe('pag_nosotros')).map((s) => s.id).reverse()
    expect((await put('/paginas/pag_nosotros/secciones/orden', { ids })).status).toBe(200)
    expect((await ordenDe('pag_nosotros')).map((s) => s.id)).toEqual(ids)
    expect((await put('/paginas/pag_nosotros/secciones/orden', { ids: ids.slice(1) })).status).toBe(409)
    expect((await put('/paginas/pag_nosotros/secciones/orden', { ids: [...ids.slice(1), 'pag_stands_s01'] })).status).toBe(409)
  })
  it('duplica justo debajo', async () => {
    const [a, b] = await ordenDe('pag_nosotros')
    const r = await post(`/secciones/${a.id}/duplicar`)
    expect(r.status).toBe(201)
    const orden = (await ordenDe('pag_nosotros')).map((s) => s.id)
    expect(orden.slice(0, 3)).toEqual([a.id, r.cuerpo.seccion.id, b.id])
    expect(r.cuerpo.seccion.content).toEqual(JSON.parse((await seccion(a.id)).content))
  })
  it('copia al final de otra página (y respeta dónde se puede poner cada tipo)', async () => {
    const s = (await ordenDe('pag_inicio')).find((x) => x.type === 'portada_logo')
    const r = await post(`/secciones/${s.id}/copiar`, { page_id: 'pag_contacto' })
    expect(r.status).toBe(201)
    expect((await ordenDe('pag_contacto')).at(-1).id).toBe(r.cuerpo.seccion.id)
    const ficha = (await ordenDe('pag_trabajo_lumina')).find((x) => x.type === 'ficha_trabajo')
    expect((await post(`/secciones/${ficha.id}/copiar`, { page_id: 'pag_contacto' })).status).toBe(400)
    expect((await post(`/secciones/${s.id}/copiar`, { page_id: 'no_existe' })).status).toBe(404)
  })
  it('borra', async () => {
    const s = (await ordenDe('pag_nosotros'))[1]
    expect((await del(`/secciones/${s.id}`)).status).toBe(200)
    expect(await seccion(s.id)).toBeNull()
    expect((await del(`/secciones/${s.id}`)).status).toBe(404)
  })
})

describe('Secciones ↔ bloques globales', () => {
  it('«Convertir en bloque global» y «Desvincular»', async () => {
    const s = (await ordenDe('pag_stands')).find((x) => x.type === 'tarjetas')
    const original = JSON.parse((await seccion(s.id)).content)
    const r = await post(`/secciones/${s.id}/convertir-en-bloque`, { updated_at: s.updated_at, key: 'modalidades', name: 'Modalidades de stand' })
    expect(r.status).toBe(201)
    expect(r.cuerpo.seccion).toMatchObject({ type: 'bloque_global', content: {}, bloque: { key: 'modalidades', type: 'tarjetas' } })
    const bloque = await first(`SELECT * FROM global_blocks WHERE key = 'modalidades'`)
    expect(JSON.parse(bloque.content)).toEqual(original)

    const d = await post(`/secciones/${s.id}/desvincular`, { updated_at: r.cuerpo.seccion.updated_at })
    expect(d.status).toBe(200)
    expect(d.cuerpo.seccion).toMatchObject({ type: 'tarjetas', global_block_id: null, content: original })
  })
  it('no se convierten secciones que no pueden ser bloque, ni con claves reservadas o repetidas', async () => {
    const ficha = (await ordenDe('pag_trabajo_lumina')).find((x) => x.type === 'ficha_trabajo')
    expect((await post(`/secciones/${ficha.id}/convertir-en-bloque`, { updated_at: ficha.updated_at, key: 'ficha', name: 'Ficha' })).status).toBe(400)
    const s = (await ordenDe('pag_stands')).find((x) => x.type === 'tarjetas')
    expect((await post(`/secciones/${s.id}/convertir-en-bloque`, { updated_at: s.updated_at, key: 'menu', name: 'X' })).status).toBe(400)
    expect((await post(`/secciones/${s.id}/convertir-en-bloque`, { updated_at: s.updated_at, key: 'Mal clave', name: 'X' })).status).toBe(400)
    expect((await post(`/secciones/${s.id}/convertir-en-bloque`, { updated_at: s.updated_at, key: 'cifras', name: 'Repetida' })).status).toBe(409)
    expect((await seccion(s.id)).type).toBe('tarjetas') // el lote entero se deshizo
  })
})

describe('Bloques globales', () => {
  it('lista con «Usado en»', async () => {
    const r = await get('/bloques')
    expect(r.status).toBe(200)
    expect(r.cuerpo.bloques.map((b) => b.key).sort()).toEqual(['cifras', 'cta_contacto', 'logos_clientes', 'menu', 'pie', 'presupuesto'])
    const presupuesto = r.cuerpo.bloques.find((b) => b.key === 'presupuesto')
    expect(presupuesto.usado_en.length).toBeGreaterThanOrEqual(16)
    expect(presupuesto.usado_en[0]).toEqual({ page_id: 'pag_inicio', internal_name: 'Inicio' })
    expect(r.cuerpo.bloques.find((b) => b.key === 'menu')).toMatchObject({ system: true, usado_en: [] })
  })
  it('guarda el contenido validado con el esquema de su tipo (también menú y pie)', async () => {
    const cifras = await first(`SELECT updated_at FROM global_blocks WHERE id = 'blq_cifras'`)
    const r = await put('/bloques/blq_cifras', { updated_at: cifras.updated_at, content: { cifras: [{ id: 'a', valor: { es: '+200' } }, { id: 'b', valor: { es: '+20' } }] } })
    expect(r.status).toBe(200)
    expect(r.cuerpo.bloque.content.cifras[0].valor.es).toBe('+200')

    const pie = await first(`SELECT id, updated_at, content FROM global_blocks WHERE key = 'pie'`)
    const contenido = JSON.parse(pie.content)
    const ok = await put(`/bloques/${pie.id}`, { updated_at: pie.updated_at, content: { ...contenido, redes: [{ id: 'ig', red: 'instagram', url: 'https://instagram.com/outstand' }] } })
    expect(ok.status).toBe(200)
    expect((await put(`/bloques/${pie.id}`, { updated_at: ok.cuerpo.bloque.updated_at, content: { ...contenido, redes: [{ id: 'ig', red: 'instagram', url: 'javascript:alert(1)' }] } })).status).toBe(400)
    expect((await put(`/bloques/${pie.id}`, { updated_at: ok.cuerpo.bloque.updated_at, content: { ...contenido, script: '<script>' } })).status).toBe(400)
  })
  it('crea un bloque nuevo y lo borra cuando nadie lo usa', async () => {
    const r = await post('/bloques', { key: 'cta_blog', name: 'CTA del blog', type: 'cta' })
    expect(r.status).toBe(201)
    expect(r.cuerpo.bloque.content.texto).toEqual({ es: '[PENDIENTE: texto]' })
    expect((await post('/bloques', { key: 'x', name: 'X', type: 'menu' })).status).toBe(400)
    expect((await post('/bloques', { key: 'x', name: 'X', type: 'bloque_global' })).status).toBe(400)
    expect((await post('/bloques', { key: 'cta_blog', name: 'Otra', type: 'cta' })).status).toBe(409)
    expect((await del(`/bloques/${r.cuerpo.bloque.id}`)).status).toBe(200)
  })
  it('no se borran los bloques del sistema ni los que se usan', async () => {
    const menu = await first(`SELECT id FROM global_blocks WHERE key = 'menu'`)
    expect((await del(`/bloques/${menu.id}`)).status).toBe(409)
    const r = await del('/bloques/blq_presupuesto')
    expect(r.status).toBe(409)
    expect(r.cuerpo.usado_en.length).toBeGreaterThan(0)
  })
})
