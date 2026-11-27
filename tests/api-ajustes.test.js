// API del panel: ajustes, colores, idiomas, legal, cookies y servicios
// externos, mensajes, registro de actividad y estado del borrador.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { get, post, put, del, cargarDatos, DEV } from './ayuda/api.js'
import { first, all } from './ayuda/db.js'

beforeEach(cargarDatos)

const v = async (tabla, col, clave) => (await first(`SELECT updated_at FROM ${tabla} WHERE ${col} = ?`, clave)).updated_at

describe('Ajustes generales', () => {
  it('devuelve todas las claves con su versión', async () => {
    const r = await get('/ajustes')
    expect(r.status).toBe(200)
    expect(Object.keys(r.cuerpo.ajustes)).toEqual(['general', 'contacto', 'marca', 'seo', 'modulos', 'formulario', 'consentimiento', 'newsletter', 'legal', 'interfaz'])
    expect(r.cuerpo.ajustes.modulos.value).toEqual({ blog: true, trabajos: true, newsletter: false })
    expect(r.cuerpo.ajustes.modulos.updated_at).toBeTruthy()
  })
  it('guarda un ajuste validado (los textos con formato, saneados)', async () => {
    const r = await put('/ajustes/formulario', {
      updated_at: await v('site_settings', 'key', 'formulario'),
      value: { casilla: { es: 'Acepto la <a href="/legal/privacidad">política</a><script>x</script>' }, mostrar_telefono: false },
    })
    expect(r.status).toBe(200)
    expect(r.cuerpo.value).toEqual({ casilla: { es: 'Acepto la <a href="/legal/privacidad">política</a>' }, mostrar_telefono: false })
  })
  it('rechaza claves desconocidas, campos desconocidos y valores no válidos', async () => {
    expect((await put('/ajustes/secretos', { value: {}, updated_at: null })).status).toBe(404)
    const version = await v('site_settings', 'key', 'general')
    expect((await put('/ajustes/general', { updated_at: version, value: { nombre: 'Outstand', deploy_hook: 'https://x' } })).status).toBe(400)
    expect((await put('/ajustes/general', { updated_at: version, value: { nombre: '' } })).status).toBe(400)
    expect((await put('/ajustes/modulos', { updated_at: await v('site_settings', 'key', 'modulos'), value: { blog: 'sí' } })).status).toBe(400)
    expect((await put('/ajustes/marca', { updated_at: await v('site_settings', 'key', 'marca'), value: { logo_claro: 'ffffffffffffffffffffffffffffffff' } })).status).toBe(400)
  })
  it('crea un ajuste que aún no existe (con updated_at: null)', async () => {
    await env.DB.prepare(`DELETE FROM site_settings WHERE key = 'contacto'`).run()
    const r = await put('/ajustes/contacto', { updated_at: null, value: { correo: 'hola@outstandesign.com' } })
    expect(r.status).toBe(200)
    expect((await put('/ajustes/contacto', { updated_at: null, value: { correo: 'otra@x.com' } })).status).toBe(409)
  })
})

describe('Colores de marca', () => {
  it('lista los 10 colores y cambia uno (en mayúsculas)', async () => {
    const r = await get('/marca/colores')
    expect(r.cuerpo.colores).toHaveLength(10)
    const g = await put('/marca/colores/lima', { updated_at: await v('brand_tokens', 'key', 'lima'), value: '#88ee00' })
    expect(g.status).toBe(200)
    expect(g.cuerpo.color).toMatchObject({ key: 'lima', value: '#88EE00', default_value: '#99FF00' })
  })
  it('solo hexadecimal de 6 cifras; no se crean ni se borran colores', async () => {
    const version = await v('brand_tokens', 'key', 'lima')
    for (const value of ['#fff', 'red', '#99FF00; background:url(x)', 'rgb(0,0,0)', '']) {
      expect((await put('/marca/colores/lima', { updated_at: version, value })).status, value).toBe(400)
    }
    expect((await put('/marca/colores/morado', { updated_at: version, value: '#800080' })).status).toBe(404)
    expect((await post('/marca/colores', { key: 'morado' })).status).toBe(405)
    expect((await del('/marca/colores/lima')).status).toBe(405)
  })
})

describe('Idiomas', () => {
  it('enciende y apaga EN; el español no se apaga', async () => {
    const r = await put('/idiomas/en', { updated_at: await v('site_locales', 'code', 'en'), enabled: true })
    expect(r.status).toBe(200)
    expect(r.cuerpo.idioma).toMatchObject({ code: 'en', enabled: true })
    const es = await put('/idiomas/es', { updated_at: await v('site_locales', 'code', 'es'), enabled: false })
    expect(es.status).toBe(400)
    expect((await get('/idiomas')).cuerpo.idiomas.map((i) => [i.code, i.enabled])).toEqual([['es', true], ['en', true], ['ca', false]])
    expect((await put('/idiomas/fr', { updated_at: 'x', enabled: true })).status).toBe(404)
  })
})

describe('Legal', () => {
  it('titulares: añadir (con NIF comprobado), cambiar y quitar; el registro no guarda el NIF', async () => {
    const r = await post('/legal/titulares', { full_name: 'Persona de Prueba', nif: '12345678-z', address: 'Calle Falsa 1, Madrid' })
    expect(r.status).toBe(201)
    expect(r.cuerpo.titular).toMatchObject({ full_name: 'Persona de Prueba', nif: '12345678Z' })
    expect((await post('/legal/titulares', { full_name: 'X', nif: '12345678A', address: 'Y' })).status).toBe(400)
    expect((await post('/legal/titulares', { full_name: 'X' })).status).toBe(400)
    const id = r.cuerpo.titular.id
    const g = await put(`/legal/titulares/${id}`, { updated_at: r.cuerpo.titular.updated_at, address: 'Otra calle 2' })
    expect(g.status).toBe(200)
    const registro = (await all(`SELECT detail FROM audit_log WHERE entity = 'titular'`)).map((f) => f.detail).join(' ')
    expect(registro).not.toMatch(/12345678|Falsa|Otra calle/)
    expect((await del(`/legal/titulares/${id}`)).status).toBe(200)
  })
  it('al cambiar los titulares, se actualiza sola la fecha de las páginas legales que los usan', async () => {
    await env.DB.prepare(`UPDATE legal_pages SET content_updated_at = '2000-01-01'`).run()
    await post('/legal/titulares', { full_name: 'Persona de Prueba', nif: '12345678Z', address: 'Calle 1' })
    const r = await get('/legal/paginas')
    expect(r.cuerpo.paginas.map((p) => p.key)).toEqual(['aviso_legal', 'privacidad', 'cookies', 'accesibilidad'])
    expect(r.cuerpo.paginas.every((p) => p.content_updated_at !== '2000-01-01')).toBe(true)
  })
  it('páginas legales: texto saneado, marcadores intactos y direcciones sin repetir', async () => {
    const version = await v('legal_pages', 'key', 'privacidad')
    const r = await put('/legal/paginas/privacidad', {
      updated_at: version,
      body_html: { es: '<h2>Responsables</h2><p>{{titulares}}</p><p onclick="x">{{correo}}</p><iframe src="x"></iframe><p>{{fecha_actualizacion}}</p>' },
    })
    expect(r.status).toBe(200)
    expect(r.cuerpo.pagina.body_html.es).toBe('<h2>Responsables</h2><p>{{titulares}}</p><p>{{correo}}</p><p>{{fecha_actualizacion}}</p>')
    expect((await put('/legal/paginas/privacidad', { updated_at: r.cuerpo.pagina.updated_at, slug: { es: 'cookies' } })).status).toBe(409)
    expect((await put('/legal/paginas/privacidad', { updated_at: r.cuerpo.pagina.updated_at, slug: { en: 'privacy' } })).status).toBe(400)
    expect((await put('/legal/paginas/condiciones', { updated_at: 'x', title: { es: 'X' } })).status).toBe(404)
  })
})

describe('Cookies y servicios externos', () => {
  it('tabla de cookies: añadir, cambiar y quitar', async () => {
    const r = await post('/cookies', { name: 'os_consent', provider: 'Outstand', party: 'propia', category: 'tecnica', purpose: { es: 'Guarda la elección de cookies.' }, duration: { es: '12 meses' } })
    expect(r.status).toBe(201)
    expect(r.cuerpo.cookie).toMatchObject({ name: 'os_consent', script_id: null })
    const g = await put(`/cookies/${r.cuerpo.cookie.id}`, { updated_at: r.cuerpo.cookie.updated_at, category: 'preferencias' })
    expect(g.cuerpo.cookie.category).toBe('preferencias')
    expect((await post('/cookies', { name: 'x', provider: 'y', category: 'espionaje' })).status).toBe(400)
    expect((await post('/cookies', { name: 'x', provider: 'y', category: 'analitica', script_id: 'no_existe' })).status).toBe(400)
    expect((await del(`/cookies/${r.cuerpo.cookie.id}`)).status).toBe(200)
  })
  it('servicios externos solo por identificador, nunca código (D8)', async () => {
    const r = await post('/servicios-externos', { provider: 'ga4', label: 'Analytics', category: 'analitica', config: { id: 'g-abc123xyz9' } })
    expect(r.status).toBe(201)
    expect(r.cuerpo.servicio).toMatchObject({ config: { id: 'G-ABC123XYZ9' }, enabled: false })
    for (const id of ['<script>alert(1)</script>', 'G-ABC"><img src=x>', 'UA-12345-1', 'GTM-ABC1234']) {
      expect((await post('/servicios-externos', { provider: 'ga4', label: 'X', category: 'analitica', config: { id } })).status, id).toBe(400)
    }
    expect((await post('/servicios-externos', { provider: 'ga4', label: 'X', category: 'analitica', config: { id: 'G-ABC123', codigo: '<script>' } })).status).toBe(400)
    expect((await post('/servicios-externos', { provider: 'hotjar', label: 'X', category: 'analitica', config: { id: '123' } })).status).toBe(400)
    // Cambiar de proveedor exige un identificador de su formato.
    expect((await put(`/servicios-externos/${r.cuerpo.servicio.id}`, { updated_at: r.cuerpo.servicio.updated_at, provider: 'gtm' })).status).toBe(400)
  })
  it('el banner se activa solo cuando hay algún servicio activo', async () => {
    expect((await get('/cookies')).cuerpo.banner_activo).toBe(false)
    const r = await post('/servicios-externos', { provider: 'meta_pixel', label: 'Píxel', category: 'publicidad', config: { id: '123456789012345' } })
    await post('/cookies', { name: '_fbp', provider: 'Meta', party: 'tercero', category: 'publicidad', script_id: r.cuerpo.servicio.id })
    const a = await put(`/servicios-externos/${r.cuerpo.servicio.id}`, { updated_at: r.cuerpo.servicio.updated_at, enabled: true })
    expect(a.status).toBe(200)
    expect((await get('/cookies')).cuerpo.banner_activo).toBe(true)
    // Al quitar el servicio se quitan también sus cookies.
    expect((await del(`/servicios-externos/${r.cuerpo.servicio.id}`)).status).toBe(200)
    expect((await get('/cookies')).cuerpo.cookies).toEqual([])
  })
})

describe('Mensajes del formulario', () => {
  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO contact_messages (id, name, email, message, created_at) VALUES ('m1', 'Ana', 'ana@x.com', 'Hola', '2020-01-01T00:00:00.000Z')`),
      env.DB.prepare(`INSERT INTO contact_messages (id, name, email, message) VALUES ('m2', 'Luis', 'luis@x.com', 'Quiero un stand')`),
    ])
  })
  it('lista (los más nuevos primero), avisa de los que superan el plazo y filtra', async () => {
    const r = await get('/mensajes')
    expect(r.status).toBe(200)
    expect(r.cuerpo.mensajes.map((m) => m.id)).toEqual(['m2', 'm1'])
    expect(r.cuerpo).toMatchObject({ total: 2, no_leidos: 2, conservacion_meses: 12, fuera_de_plazo: 1 })
    expect((await get('/mensajes?filtro=raro')).status).toBe(400)
    expect((await get('/mensajes?pagina=-1')).status).toBe(400)
  })
  it('marca como leído / no leído y borra; el registro no guarda el contenido', async () => {
    const r = await put('/mensajes/m2', { leido: true })
    expect(r.cuerpo.mensaje.read_at).toBeTruthy()
    expect((await get('/mensajes?filtro=no_leidos')).cuerpo.mensajes.map((m) => m.id)).toEqual(['m1'])
    expect((await put('/mensajes/m2', { leido: false })).cuerpo.mensaje.read_at).toBeNull()
    expect((await del('/mensajes/m1')).status).toBe(200)
    expect((await del('/mensajes/m1')).status).toBe(404)
    const registro = (await all(`SELECT detail FROM audit_log WHERE entity = 'mensaje'`)).map((f) => f.detail).join(' ')
    expect(registro).not.toMatch(/Ana|ana@x|Hola|Luis|stand/)
  })
})

describe('Quién soy, actividad y estado del borrador', () => {
  it('GET /yo', async () => {
    expect((await get('/yo')).cuerpo).toEqual({ ok: true, email: DEV, name: 'Desarrollo', entorno: 'local' })
  })
  it('GET /actividad: lo último primero, de 50 en 50, con filtro por tipo', async () => {
    await put('/marca/colores/lima', { updated_at: await v('brand_tokens', 'key', 'lima'), value: '#88EE00' })
    await post('/paginas/pag_nosotros/secciones', { type: 'texto' })
    const r = await get('/actividad')
    expect(r.cuerpo.actividad.map((a) => a.entity).slice(0, 2)).toEqual(['seccion', 'color'])
    expect(r.cuerpo.actividad[1].detail).toEqual({ antes: '#99FF00', despues: '#88EE00' })
    expect((await get('/actividad?entidad=color')).cuerpo.actividad).toHaveLength(1)
    expect((await get('/actividad?entidad=admins')).status).toBe(400)
  })
  it('GET /estado: sin publicar nunca, todo son cambios sin publicar', async () => {
    const r = await get('/estado')
    expect(r.cuerpo).toMatchObject({ publicado: null, cambios_sin_publicar: true })
  })
  it('GET /estado: después de una publicación, lista lo que se ha tocado', async () => {
    // (La publicación llega en la fase 4: aquí se simula una instantánea actual.)
    await env.DB.prepare(`INSERT INTO site_snapshots (is_current, note, created_by, created_at) VALUES (1, 'Primera', 'dev@outstand.local', strftime('%Y-%m-%dT%H:%M:%fZ','now', '+1 second'))`).run()
    await env.DB.prepare(`UPDATE site_state SET last_change_at = '2000-01-01T00:00:00.000Z'`).run()
    let r = await get('/estado')
    expect(r.cuerpo).toMatchObject({ cambios_sin_publicar: false, publicado: { nota: 'Primera' }, cambios: { paginas: [], bloques: [], ajustes: [], otros: [] } })

    await new Promise((ok) => setTimeout(ok, 1100))
    const s = await first(`SELECT id, updated_at FROM page_sections WHERE page_id = 'pag_stands' AND type = 'texto' LIMIT 1`)
    await put(`/secciones/${s.id}`, { updated_at: s.updated_at, hidden: true })
    await put('/marca/colores/lima', { updated_at: await v('brand_tokens', 'key', 'lima'), value: '#88EE00' })
    r = await get('/estado')
    expect(r.cuerpo.cambios_sin_publicar).toBe(true)
    expect(r.cuerpo.cambios.paginas).toEqual([{ id: 'pag_stands', internal_name: 'Stands' }])
    expect(r.cuerpo.cambios.otros).toEqual(['colores'])
    expect((await get('/paginas')).cuerpo.paginas.filter((p) => p.cambios_sin_publicar).map((p) => p.id)).toEqual(['pag_stands'])
  })
})
