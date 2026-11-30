// «Descartar cambios de esta página» (especificación §7.3; decisión 28;
// tablero L, 1, 2 y 4) y la copia privada del borrador al publicar:
//   POST /api/admin/publicar              guarda también «borrador:<id>» de cada página
//   GET  /api/public/snapshot              nunca las enseña
//   GET  /api/admin/paginas/:id/descartar  ¿se puede? y qué se perdería
//   POST /api/admin/paginas/:id/descartar  { huella }
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { api, get, post, put, cargarDatos, ORIGEN_LOCAL } from './ayuda/api.js'
import { ENTORNO_PRUEBAS, ORIGEN_PRUEBAS, crearClave, firmar, datosToken, servirClaves } from './ayuda/jwt.js'
import { _vaciarCacheClaves } from '../src/server/access.js'
import * as publico from '../functions/api/public/snapshot.js'
import { copiaDePagina, canonico, frasesPerdidas, PREFIJO_COPIA } from '../src/shared/descartar.js'

const STANDS = 'pag_stands'
const FERIAS = 'pag_stands_ferias'
const SILVANA = 'silvana@outstand.test'
const sql = (q, ...b) => env.DB.prepare(q).bind(...b).run()
const uno = (q, ...b) => env.DB.prepare(q).bind(...b).first()
const todas = (q, ...b) => env.DB.prepare(q).bind(...b).all().then((r) => r.results)
const pasarTiempo = () => sql(`UPDATE deploy_log SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 minutes')`)
const publicar = (cuerpo = { confirmar_avisos: true }) => post('/publicar', cuerpo)
/** Espera a que cambie el milisegundo (las fechas de D1 van en milisegundos). */
const tic = () => new Promise((r) => setTimeout(r, 5))

async function instantaneaPublica() {
  const r = await publico.onRequest({ request: new Request(`${ORIGEN_LOCAL}/api/public/snapshot`), env })
  return r.json()
}

/** La página como la guarda la copia (filas de D1). */
async function paginaEnD1(id) {
  const fila = await uno(`SELECT * FROM pages WHERE id = ?`, id)
  const secciones = await todas(`SELECT * FROM page_sections WHERE page_id = ? ORDER BY sort_order, created_at`, id)
  return copiaDePagina(fila, secciones)
}

/** Todo lo que no es esta página (para comprobar que no se toca). */
async function todoMenos(id) {
  const tablas = {
    paginas: await todas(`SELECT * FROM pages WHERE id <> ? ORDER BY id`, id),
    secciones: await todas(`SELECT * FROM page_sections WHERE page_id <> ? ORDER BY id`, id),
    bloques: await todas(`SELECT * FROM global_blocks ORDER BY id`),
    medios: await todas(`SELECT * FROM media ORDER BY id`),
    ajustes: await todas(`SELECT * FROM site_settings ORDER BY key`),
    colores: await todas(`SELECT * FROM brand_tokens ORDER BY key`),
    redirecciones: await todas(`SELECT * FROM redirects ORDER BY id`),
    instantaneas: await todas(`SELECT * FROM site_snapshots ORDER BY id`),
    partes: await todas(`SELECT snapshot_id, part_key, data FROM snapshot_parts ORDER BY snapshot_id, part_key`),
  }
  return tablas
}

/** Una sección oculta con un texto en inglés (idioma apagado), antes de publicar. */
async function prepararOcultaYTraduccion() {
  await sql(`UPDATE page_sections SET hidden = 1, content = json_set(content, '$.titulo.en', 'Hidden title') WHERE id = 'pag_stands_s07'`)
  await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.en', 'Stands in English') WHERE id = 'pag_stands_s01'`)
}

/**
 * Los cambios del recorrido: un texto, una sección nueva, una borrada, una
 * oculta, los Ajustes de la página (dirección y descripción) y un ajuste fino.
 */
async function cambiarVariasCosas() {
  await tic()
  await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Título cambiado') WHERE id = 'pag_stands_s01'`)
  const nueva = await post(`/paginas/${STANDS}/secciones`, { type: 'texto', despues_de: 'pag_stands_s02' })
  expect(nueva.status).toBe(201)
  await sql(`DELETE FROM page_sections WHERE id = 'pag_stands_s05'`)
  await sql(`UPDATE page_sections SET hidden = 1 WHERE id = 'pag_stands_s03'`)
  await sql(`UPDATE page_sections SET design = json_set(design, '$.finos', json('{"escritorio":{"seccion":{"aire_arriba":120}}}')) WHERE id = 'pag_stands_s04'`)
  const p = await get(`/paginas/${STANDS}`)
  const seo = { ...p.cuerpo.pagina.seo, es: { ...(p.cuerpo.pagina.seo.es ?? {}), description: 'Otra descripción para buscadores.' } }
  const r = await put(`/paginas/${STANDS}`, { updated_at: p.cuerpo.pagina.updated_at, slug: { ...p.cuerpo.pagina.slug, es: 'stands-nuevos' }, seo })
  expect(r.status).toBe(200)
  return nueva.cuerpo.seccion.id
}

async function descartar(id = STANDS) {
  const g = await get(`/paginas/${id}/descartar`)
  return post(`/paginas/${id}/descartar`, { huella: g.cuerpo.huella })
}

beforeEach(cargarDatos)

describe('la copia privada del borrador al publicar', () => {
  it('cada página del borrador tiene su copia, con su nombre interno, sus secciones ocultas y los textos de los idiomas apagados', async () => {
    await prepararOcultaYTraduccion()
    expect((await publicar()).status).toBe(200)
    const actual = await uno(`SELECT id FROM site_snapshots WHERE is_current = 1`)
    const claves = (await todas(`SELECT part_key FROM snapshot_parts WHERE snapshot_id = ? AND part_key LIKE 'borrador:%'`, actual.id)).map((r) => r.part_key)
    const paginas = (await todas(`SELECT id FROM pages`)).map((r) => `${PREFIJO_COPIA}${r.id}`)
    expect(claves.sort()).toEqual(paginas.sort())
    const copia = JSON.parse((await uno(`SELECT data FROM snapshot_parts WHERE snapshot_id = ? AND part_key = ?`, actual.id, `borrador:${STANDS}`)).data)
    expect(copia).toEqual(await paginaEnD1(STANDS))
    expect(copia.internal_name).toBeTruthy()
    const oculta = copia.secciones.find((s) => s.id === 'pag_stands_s07')
    expect(oculta.hidden).toBe(true)
    expect(oculta.content.titulo.en).toBe('Hidden title')
  })

  it('NUNCA sale en /api/public/snapshot: ni las partes, ni el nombre interno, ni las secciones ocultas, ni el inglés apagado', async () => {
    await prepararOcultaYTraduccion()
    await publicar()
    const r = await instantaneaPublica()
    expect(Object.keys(r.parts).some((k) => k.startsWith(PREFIJO_COPIA))).toBe(false)
    const texto = JSON.stringify(r)
    expect(texto).not.toContain('borrador:')
    expect(texto).not.toContain('Hidden title')
    expect(texto).not.toContain('Stands in English')
    expect(texto).not.toContain('internal_name')
    expect(texto).not.toContain('pag_stands_s07')
  })

  it('tampoco en «Ver» del Historial ni después de «Volver a esta versión»; «Volver» se lleva la copia', async () => {
    await prepararOcultaYTraduccion()
    await publicar()
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Versión dos') WHERE id = 'pag_stands_s01'`)
    await pasarTiempo()
    await publicar()
    const ver = await get('/historial/1')
    expect(JSON.stringify(ver.cuerpo)).not.toContain('Hidden title')
    expect(JSON.stringify(ver.cuerpo)).not.toContain('borrador:')
    await pasarTiempo()
    expect((await publicar({ from: 1 })).status).toBe(200)
    const copias1 = await todas(`SELECT part_key, data FROM snapshot_parts WHERE snapshot_id = 1 AND part_key LIKE 'borrador:%' ORDER BY part_key`)
    const copias3 = await todas(`SELECT part_key, data FROM snapshot_parts WHERE snapshot_id = 3 AND part_key LIKE 'borrador:%' ORDER BY part_key`)
    expect(copias3.length).toBeGreaterThan(0)
    expect(copias3).toEqual(copias1)
    const fila = await uno(`SELECT parts_count FROM site_snapshots WHERE id = 3`)
    expect(fila.parts_count).toBe((await uno(`SELECT count(*) AS n FROM snapshot_parts WHERE snapshot_id = 3`)).n)
    const r = await instantaneaPublica()
    expect(JSON.stringify(r)).not.toContain('Hidden title')
  })

  it('una foto que solo guarda la copia sigue «en uso»: no se puede borrar y «Dónde se usa» lo dice', async () => {
    // Una foto que, en el borrador, solo usa la sección 2 de Stands (en las demás, otra).
    const [foto, otra] = (await todas(`SELECT id FROM media WHERE kind <> 'svg' ORDER BY id`)).map((r) => r.id)
    await sql(`UPDATE page_sections SET content = json_set(content, '$.imagenes[0].imagen.media', ?) WHERE id = 'pag_stands_s02'`, foto)
    for (const t of ['page_sections', 'global_blocks']) await sql(`UPDATE ${t} SET content = replace(content, ?, ?), design = replace(design, ?, ?) WHERE id <> 'pag_stands_s02'`, foto, otra, foto, otra)
    await sql(`UPDATE pages SET meta = replace(meta, ?, ?), seo = replace(seo, ?, ?)`, foto, otra, foto, otra)
    await sql(`UPDATE site_settings SET value = replace(value, ?, ?)`, foto, otra)
    await sql(`UPDATE page_sections SET hidden = 1 WHERE id = 'pag_stands_s02'`)
    await publicar()
    // Después de publicar, la sección se borra: solo la copia guarda la foto.
    await sql(`DELETE FROM page_sections WHERE id = 'pag_stands_s02'`)
    const usos = await get(`/media/${foto}`)
    expect(usos.cuerpo.usos).toEqual([{ tipo: 'copia', pagina_id: STANDS, pagina: expect.any(String) }])
    const borrar = await api('DELETE', `/media/${foto}`, { cuerpo: { updated_at: usos.cuerpo.medio.updated_at } })
    expect(borrar.status).toBe(409)
  })
})

describe('GET /paginas/:id/descartar: solo existe con cambios publicados', () => {
  it('sin publicar nunca: no está disponible', async () => {
    const r = await get(`/paginas/${STANDS}/descartar`)
    expect(r.status).toBe(200)
    expect(r.cuerpo).toMatchObject({ disponible: false, motivo: 'nunca_publicada', perdidas: null })
    expect(r.cuerpo.huella).toMatch(/^[0-9a-f]{16}$/)
  })
  it('publicada y sin cambios: no está disponible', async () => {
    await publicar()
    const r = await get(`/paginas/${STANDS}/descartar`)
    expect(r.cuerpo).toMatchObject({ disponible: false, motivo: 'sin_cambios' })
  })
  it('una página nueva (creada después de publicar) u oculta en la web: no está disponible', async () => {
    await sql(`UPDATE pages SET visible = 0 WHERE id = 'pag_nosotros'`)
    await publicar()
    const nueva = await post('/paginas', { plantilla: 'pagina', nombre: 'Página nueva', slug: { es: 'pagina-nueva' } })
    const id = nueva.cuerpo?.pagina?.id
    if (id) expect((await get(`/paginas/${id}/descartar`)).cuerpo.motivo).toBe('nunca_publicada')
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Otro') WHERE page_id = 'pag_nosotros'`)
    expect((await get('/paginas/pag_nosotros/descartar')).cuerpo.motivo).toBe('nunca_publicada')
  })
  it('una versión publicada sin copia (de antes): no está disponible', async () => {
    await publicar()
    await sql(`DELETE FROM snapshot_parts WHERE part_key LIKE 'borrador:%'`)
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Otro') WHERE id = 'pag_stands_s01'`)
    const r = await get(`/paginas/${STANDS}/descartar`)
    expect(r.cuerpo).toMatchObject({ disponible: false, motivo: 'sin_copia' })
    expect(r.cuerpo.mensaje).toMatch(/antes de poder descartar/)
  })
  it('con cambios: qué se perdería, sección por sección, y los Ajustes de la página', async () => {
    await publicar()
    const nueva = await cambiarVariasCosas()
    const r = await get(`/paginas/${STANDS}/descartar`)
    expect(r.cuerpo.disponible).toBe(true)
    expect(r.cuerpo.publicacion).toMatchObject({ id: 1, por: 'dev@outstand.local' })
    const p = r.cuerpo.perdidas
    expect(p.cambiadas.map((c) => [c.id, c.partes])).toEqual([
      ['pag_stands_s01', ['contenido']],
      ['pag_stands_s03', ['ocultada']],
      ['pag_stands_s04', ['finos']],
    ])
    expect(p.cambiadas.map((c) => c.nombre)).toEqual(['Título de página', 'Texto', 'Columnas'])
    expect(p.nuevas).toEqual([{ id: nueva, numero: 3, nombre: 'Texto' }])
    expect(p.vuelven).toEqual([{ id: 'pag_stands_s05', numero: 5, nombre: 'Lista de enlaces' }])
    expect(p.orden).toBe(false)
    expect(p.ajustes).toEqual(['slug', 'descripcion_buscadores'])
    expect(frasesPerdidas(p)).toEqual([
      'Lo cambiado en 3 secciones: Título de página, Texto (n.º 4) (ocultada) y Columnas (ajustes finos).',
      'La sección nueva «Texto (n.º 3)».',
      'El borrado de la sección «Lista de enlaces»: vuelve a la página.',
      'Los cambios de los Ajustes de la página (dirección y descripción para buscadores).',
    ])
  })
  it('el orden cuenta; el orden de la página en la lista de Páginas, no', async () => {
    await publicar()
    await sql(`UPDATE page_sections SET sort_order = 5 WHERE id = 'pag_stands_s03'`)
    expect((await get(`/paginas/${STANDS}/descartar`)).cuerpo.perdidas.orden).toBe(true)
    await sql(`UPDATE page_sections SET sort_order = 30 WHERE id = 'pag_stands_s03'`)
    await sql(`UPDATE pages SET sort_order = 99 WHERE id = ?`, STANDS)
    expect((await get(`/paginas/${STANDS}/descartar`)).cuerpo.motivo).toBe('sin_cambios')
  })
  it('cambiar un texto y dejarlo como estaba no cuenta como cambio', async () => {
    await publicar()
    const antes = (await uno(`SELECT content FROM page_sections WHERE id = 'pag_stands_s01'`)).content
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Algo') WHERE id = 'pag_stands_s01'`)
    await sql(`UPDATE page_sections SET content = ? WHERE id = 'pag_stands_s01'`, antes)
    expect((await get(`/paginas/${STANDS}/descartar`)).cuerpo.motivo).toBe('sin_cambios')
  })
  it('404 si la página no existe', async () => {
    expect((await get('/paginas/no_existe/descartar')).status).toBe(404)
  })
})

describe('POST /paginas/:id/descartar', () => {
  it('deja la página EXACTAMENTE como en la última publicación: secciones, ocultas, traducciones en preparación, orden, Ajustes y ajustes finos', async () => {
    await prepararOcultaYTraduccion()
    await publicar()
    const copia = await paginaEnD1(STANDS)
    await cambiarVariasCosas()
    await sql(`UPDATE page_sections SET sort_order = 1 WHERE id = 'pag_stands_s08'`)
    const r = await descartar()
    expect(r.status).toBe(200)
    expect(r.cuerpo).toMatchObject({ descartado: true, publicacion: { id: 1 } })
    const ahora = await paginaEnD1(STANDS)
    // También las fechas: la página sale de «Cambios sin publicar».
    expect(canonico({ ...ahora, path: null })).toBe(canonico({ ...copia, path: null }))
    expect(ahora.path).toEqual(copia.path)
    expect(ahora.secciones.find((s) => s.id === 'pag_stands_s07')).toMatchObject({ hidden: true, content: expect.objectContaining({ titulo: expect.objectContaining({ en: 'Hidden title' }) }) })
    expect((await get(`/paginas/${STANDS}/descartar`)).cuerpo.motivo).toBe('sin_cambios')
  })

  it('no toca nada más: otras páginas (salvo la dirección de sus subpáginas), bloques globales, fotos, ajustes, redirecciones ni lo publicado', async () => {
    await publicar()
    const antes = await todoMenos(STANDS)
    await cambiarVariasCosas()
    expect((await descartar()).status).toBe(200)
    const despues = await todoMenos(STANDS)
    for (const k of ['secciones', 'bloques', 'medios', 'ajustes', 'colores', 'redirecciones', 'instantaneas', 'partes']) expect(despues[k], k).toEqual(antes[k])
    // Las subpáginas vuelven a su dirección y a su fecha (como en la web).
    expect(despues.paginas).toEqual(antes.paginas)
  })

  it('si cambió la dirección, se recalculan las de sus subpáginas', async () => {
    await publicar()
    await cambiarVariasCosas()
    const cambiada = JSON.parse((await uno(`SELECT path FROM pages WHERE id = ?`, FERIAS)).path)
    expect(cambiada.es, JSON.stringify(cambiada)).toBe('/stands-nuevos/stands-para-ferias')
    const r = await descartar()
    expect(r.cuerpo.subpaginas_con_nueva_url).toBe(6)
    expect(JSON.parse((await uno(`SELECT path FROM pages WHERE id = ?`, FERIAS)).path).es).toBe('/stands/stands-para-ferias')
  })

  it('si su dirección la usa ya otra página: error claro y no cambia nada', async () => {
    await publicar()
    await cambiarVariasCosas()
    const p = await get('/paginas/pag_retail')
    expect((await put('/paginas/pag_retail', { updated_at: p.cuerpo.pagina.updated_at, slug: { ...p.cuerpo.pagina.slug, es: 'stands' } })).status).toBe(200)
    const antes = await paginaEnD1(STANDS)
    const r = await descartar()
    expect(r.status).toBe(409)
    expect(r.cuerpo.error).toMatch(/La dirección \/stands la usa ahora «Retail»/)
    expect(await paginaEnD1(STANDS)).toEqual(antes)
  })

  it('si el bloque global que usaba se ha borrado: error claro', async () => {
    await publicar()
    await sql(`DELETE FROM page_sections WHERE id = 'pag_stands_s09'`)
    await sql(`DELETE FROM page_sections WHERE global_block_id = 'blq_presupuesto'`)
    await sql(`DELETE FROM global_blocks WHERE id = 'blq_presupuesto'`)
    const r = await descartar()
    expect(r.status).toBe(409)
    expect(r.cuerpo.error).toMatch(/bloque global «.+», que ya se ha borrado/)
  })

  it('dos personas a la vez: si alguien cambia la página desde que se abrió la ventana, 409 (y no cambia nada)', async () => {
    await publicar()
    await cambiarVariasCosas()
    const g = await get(`/paginas/${STANDS}/descartar`)
    await tic()
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Mireia escribe'), updated_by = 'mireia@outstand.test' WHERE id = 'pag_stands_s01'`)
    const antes = await paginaEnD1(STANDS)
    const r = await post(`/paginas/${STANDS}/descartar`, { huella: g.cuerpo.huella })
    expect(r.status).toBe(409)
    expect(r.cuerpo).toMatchObject({ updated_by: 'mireia@outstand.test' })
    expect(r.cuerpo.error).toMatch(/Otra persona ha cambiado esto/)
    expect(await paginaEnD1(STANDS)).toEqual(antes)
  })

  it('dos ventanas abiertas: la primera descarta; la segunda recibe 409', async () => {
    await publicar()
    await cambiarVariasCosas()
    const a = await get(`/paginas/${STANDS}/descartar`)
    const b = await get(`/paginas/${STANDS}/descartar`)
    expect((await post(`/paginas/${STANDS}/descartar`, { huella: a.cuerpo.huella })).status).toBe(200)
    expect((await post(`/paginas/${STANDS}/descartar`, { huella: b.cuerpo.huella })).status).toBe(409)
  })

  it('sin cambios, sin publicar o sin copia: 409 con el motivo; sin huella: 400', async () => {
    let r = await descartar()
    expect(r.status).toBe(409)
    expect(r.cuerpo.error).toMatch(/no está en la web/)
    await publicar()
    r = await descartar()
    expect(r.status).toBe(409)
    expect(r.cuerpo.error).toMatch(/no tiene cambios/)
    expect((await post(`/paginas/${STANDS}/descartar`, {})).status).toBe(400)
    expect((await post(`/paginas/${STANDS}/descartar`, { huella: 'x' })).status).toBe(400)
    expect((await post(`/paginas/${STANDS}/descartar`, { huella: '0123456789abcdef', otra: 1 })).status).toBe(400)
  })

  it('deja su línea en audit_log: «editar» la página con «descartar» en el detalle', async () => {
    await publicar()
    await cambiarVariasCosas()
    await descartar()
    const l = await uno(`SELECT * FROM audit_log WHERE entity = 'pagina' AND entity_id = ? ORDER BY id DESC LIMIT 1`, STANDS)
    expect(l.action).toBe('editar')
    expect(l.actor).toBe('dev@outstand.local')
    expect(JSON.parse(l.detail)).toMatchObject({ descartar: true, version: 1, secciones_cambiadas: 3, secciones_quitadas: 1, secciones_recuperadas: 1, ajustes: ['slug', 'descripcion_buscadores'] })
  })

  it('la barra al día: si solo había cambios en esta página, «Todo publicado»; si había otros, siguen', async () => {
    await publicar()
    await cambiarVariasCosas()
    expect((await get('/estado')).cuerpo.cambios_sin_publicar).toBe(true)
    await descartar()
    const e = await get('/estado')
    expect(e.cuerpo.cambios_sin_publicar).toBe(false)
    expect(e.cuerpo.cambios.paginas).toEqual([])

    await pasarTiempo()
    await publicar()
    await cambiarVariasCosas()
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Retail cambiado') WHERE page_id = 'pag_retail' AND sort_order = (SELECT min(sort_order) FROM page_sections WHERE page_id = 'pag_retail')`)
    await descartar()
    const e2 = await get('/estado')
    expect(e2.cuerpo.cambios_sin_publicar).toBe(true)
    expect(e2.cuerpo.cambios.paginas.map((p) => p.id)).toEqual(['pag_retail'])
  })

  it('una sección borrada en otra página (sin fecha que lo diga) también mantiene «Cambios sin publicar»', async () => {
    await publicar()
    await cambiarVariasCosas()
    await sql(`DELETE FROM page_sections WHERE id = (SELECT id FROM page_sections WHERE page_id = 'pag_retail' AND hidden = 0 ORDER BY sort_order DESC LIMIT 1)`)
    await descartar()
    expect((await get('/estado')).cuerpo.cambios_sin_publicar).toBe(true)
  })

  it('después de «Volver a esta versión», descarta a lo de esa versión', async () => {
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Versión uno') WHERE id = 'pag_stands_s01'`)
    await publicar()
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Versión dos') WHERE id = 'pag_stands_s01'`)
    await pasarTiempo()
    await publicar()
    await pasarTiempo()
    await publicar({ from: 1 })
    const r = await descartar()
    expect(r.status).toBe(200)
    const titulo = JSON.parse((await uno(`SELECT content FROM page_sections WHERE id = 'pag_stands_s01'`)).content).titulo.es
    expect(titulo).toBe('Versión uno')
  })

  it('solo las administradoras: sin entrar, 401; con un correo de fuera o desactivado, 403', async () => {
    await publicar()
    await cambiarVariasCosas()
    await sql(`INSERT INTO admins (email, name) VALUES (?, 'Silvana')`, SILVANA)
    _vaciarCacheClaves()
    const clave = await crearClave('clave-d')
    servirClaves({ claves: [clave], caido: false })
    const llamar = (metodo, token, cuerpo) => api(metodo, `/paginas/${STANDS}/descartar`, {
      origen: ORIGEN_PRUEBAS, entorno: ENTORNO_PRUEBAS, cuerpo, cabeceras: token ? { 'Cf-Access-Jwt-Assertion': token } : {},
    })
    const g = await get(`/paginas/${STANDS}/descartar`)
    for (const metodo of ['GET', 'POST']) {
      const cuerpo = metodo === 'POST' ? { huella: g.cuerpo.huella } : undefined
      expect((await llamar(metodo, null, cuerpo)).status).toBe(401)
      expect((await llamar(metodo, await firmar(clave, datosToken({ email: 'otra@persona.com' })), cuerpo)).status).toBe(403)
    }
    await sql(`UPDATE admins SET active = 0 WHERE email = ?`, SILVANA)
    expect((await llamar('POST', await firmar(clave), { huella: g.cuerpo.huella })).status).toBe(403)
    // Nada ha cambiado.
    expect((await get(`/paginas/${STANDS}/descartar`)).cuerpo.disponible).toBe(true)
    await sql(`UPDATE admins SET active = 1 WHERE email = ?`, SILVANA)
    expect((await llamar('POST', await firmar(clave), { huella: g.cuerpo.huella })).status).toBe(200)
  })

  it('PUT y DELETE no existen (405)', async () => {
    expect((await api('PUT', `/paginas/${STANDS}/descartar`, { cuerpo: {} })).status).toBe(405)
    expect((await api('DELETE', `/paginas/${STANDS}/descartar`)).status).toBe(405)
  })
})
