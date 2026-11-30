// Redirecciones en Ajustes (especificación §3.17 y §7.3; boceto: tablero K):
//   GET    /api/admin/redirecciones
//   POST   /api/admin/redirecciones
//   DELETE /api/admin/redirecciones/:id
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { api, get, post, del, put, cargarDatos, ORIGEN_LOCAL } from './ayuda/api.js'
import * as publico from '../functions/api/public/snapshot.js'
import { validarRedireccion, normalizarDireccion, errorFormato } from '../src/shared/redirecciones.js'

const sql = (q, ...b) => env.DB.prepare(q).bind(...b).run()
const uno = (q, ...b) => env.DB.prepare(q).bind(...b).first()
const pasarTiempo = () => sql(`UPDATE deploy_log SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 minutes')`)
const publicar = (cuerpo = { confirmar_avisos: true }) => post('/publicar', cuerpo)
const anadir = (desde, hacia) => post('/redirecciones', { desde, hacia })
const tabla = async () => (await env.DB.prepare(`SELECT from_path, to_path, auto FROM redirects ORDER BY from_path`).all()).results
const ultimaLinea = () => uno(`SELECT action, entity, entity_id, actor FROM audit_log ORDER BY id DESC LIMIT 1`)
const errorDe = (r, campo) => r.cuerpo.errores?.find((e) => e.campo === campo)?.mensaje
async function instantaneaPublica() {
  const r = await publico.onRequest({ request: new Request(`${ORIGEN_LOCAL}/api/public/snapshot`), env })
  return r.json()
}

beforeEach(cargarDatos)
afterEach(() => vi.restoreAllMocks())

describe('GET /redirecciones', () => {
  it('las automáticas y las de a mano, con su tipo y desde qué versión están en la web', async () => {
    await sql(`INSERT INTO redirects (from_path, to_path, auto) VALUES ('/servicios-antiguos', '/stands', 0)`)
    await publicar()
    await sql(`UPDATE pages SET slug = json_set(slug, '$.es', 'ferias'), path = json_set(path, '$.es', '/stands/ferias') WHERE id = 'pag_stands_ferias'`)
    await pasarTiempo(); await publicar()
    const r = await get('/redirecciones')
    expect(r.status).toBe(200)
    expect(r.cuerpo.redirecciones.map(({ desde, hacia, automatica, version }) => ({ desde, hacia, automatica, version }))).toEqual([
      { desde: '/stands/stands-para-ferias', hacia: '/stands/ferias', automatica: true, version: 2 },
      { desde: '/servicios-antiguos', hacia: '/stands', automatica: false, version: 1 },
    ])
  })
  it('una de a mano que aún no se ha publicado no tiene versión', async () => {
    await publicar()
    await anadir('/servicios-antiguos', '/stands')
    const [r] = (await get('/redirecciones')).cuerpo.redirecciones
    expect(r).toMatchObject({ desde: '/servicios-antiguos', automatica: false, version: null })
  })
  it('trae las direcciones a las que se puede llevar: las páginas publicadas, no las ocultas', async () => {
    await sql(`UPDATE pages SET visible = 0 WHERE id = 'pag_retail_popup'`)
    const { destinos } = (await get('/redirecciones')).cuerpo
    const lista = destinos.map((d) => d.direccion)
    expect(lista).toContain('/')
    expect(lista).toContain('/stands')
    expect(lista).toContain('/legal/privacidad')
    expect(lista).not.toContain('/retail/pop-up-stores')
    expect(destinos.find((d) => d.direccion === '/stands').nombre).toBeTruthy()
    // Y las que ya son páginas (también las ocultas), para que el panel avise antes de enviar.
    const { ocupadas, no_publicadas: noPublicadas } = (await get('/redirecciones')).cuerpo
    expect(ocupadas).toContain('/retail/pop-up-stores')
    expect(ocupadas).toContain('/stands')
    expect(noPublicadas).toContain('/retail/pop-up-stores')
  })
})

describe('POST /redirecciones: se validan', () => {
  it('una buena se guarda como «de a mano», deja audit_log y enciende «Cambios sin publicar»', async () => {
    await publicar()
    const r = await anadir('/servicios-antiguos/', '/stands')
    expect(r.status).toBe(201)
    expect(r.cuerpo.redireccion).toMatchObject({ desde: '/servicios-antiguos', hacia: '/stands', automatica: false })
    expect(await tabla()).toEqual([{ from_path: '/servicios-antiguos', to_path: '/stands', auto: 0 }])
    expect(await ultimaLinea()).toMatchObject({ action: 'crear', entity: 'redireccion', actor: 'dev@outstand.local' })
    expect((await get('/estado')).cuerpo.cambios_sin_publicar).toBe(true)
  })
  it('se puede pegar la dirección entera de la web antigua', async () => {
    const r = await anadir('https://outstandesign.com/servicios.html', '/stands')
    expect(r.status).toBe(201)
    expect(r.cuerpo.redireccion.desde).toBe('/servicios.html')
  })
  it('formato: sin / al principio, con espacios, con ? o # y demasiado larga: 400 junto al campo', async () => {
    for (const malo of ['servicios', '/con espacio', '/a?b=1', '/a#b', '/dos//barras', '/tílde', `/${'a'.repeat(300)}`, '']) {
      const r = await anadir(malo, '/stands')
      expect(r.status, malo).toBe(400)
      expect(errorDe(r, 'desde'), malo).toBeTruthy()
    }
    const r = await anadir('/vieja', 'stands')
    expect(errorDe(r, 'hacia')).toMatch(/empieza por \//)
    expect(await tabla()).toEqual([])
  })
  it('sin bucles: una dirección no puede llevar a sí misma', async () => {
    const r = await anadir('/vieja', '/vieja/')
    expect(r.status).toBe(400)
    expect(errorDe(r, 'hacia')).toMatch(/sí misma/)
  })
  it('sin bucles: la que saldría de la página de destino hacia la nueva se quita', async () => {
    // /stands-nuevo es una página del borrador que aún no está en la web; quedaba una vieja que llevaba de ella a /vieja.
    await sql(`INSERT INTO redirects (from_path, to_path, auto) VALUES ('/stands', '/vieja', 0)`)
    const r = await anadir('/vieja', '/stands')
    expect(r.status).toBe(201)
    expect(r.cuerpo.quitadas).toBe(1)
    expect(await tabla()).toEqual([{ from_path: '/vieja', to_path: '/stands', auto: 0 }])
  })
  it('sin cadenas: las que llegaban a la dirección antigua van directas al destino', async () => {
    await sql(`INSERT INTO redirects (from_path, to_path, auto) VALUES ('/muy-vieja', '/vieja', 0)`)
    const r = await anadir('/vieja', '/stands')
    expect(r.status).toBe(201)
    expect(r.cuerpo.acortadas).toBe(1)
    expect(await tabla()).toEqual([
      { from_path: '/muy-vieja', to_path: '/stands', auto: 0 },
      { from_path: '/vieja', to_path: '/stands', auto: 0 },
    ])
  })
  it('sin pisar una dirección real: ni una página (aunque esté oculta), ni una legal, ni lo de la web, ni Inicio', async () => {
    await sql(`UPDATE pages SET visible = 0 WHERE id = 'pag_retail_popup'`)
    for (const real of ['/stands', '/retail/pop-up-stores', '/legal/privacidad', '/admin', '/admin/paginas', '/api/x', '/media/a.webp', '/data/es/_global.json', '/sitemap.xml', '/version.json', '/']) {
      const r = await anadir(real, '/retail')
      expect(r.status, real).toBe(400)
      expect(errorDe(r, 'desde'), real).toBeTruthy()
    }
  })
  it('tampoco una dirección que está ahora en la web aunque el borrador la haya cambiado', async () => {
    await publicar()
    await sql(`UPDATE pages SET slug = json_set(slug, '$.es', 'ferias'), path = json_set(path, '$.es', '/stands/ferias') WHERE id = 'pag_stands_ferias'`)
    const r = await anadir('/stands/stands-para-ferias', '/stands')
    expect(r.status).toBe(400)
    expect(errorDe(r, 'desde')).toMatch(/página de la web/)
  })
  it('el destino tiene que ser una página publicada', async () => {
    await sql(`UPDATE pages SET visible = 0 WHERE id = 'pag_retail_popup'`)
    let r = await anadir('/vieja', '/retail/pop-up-stores')
    expect(errorDe(r, 'hacia')).toMatch(/oculta/)
    r = await anadir('/vieja', '/no-existe')
    expect(errorDe(r, 'hacia')).toMatch(/no es una página/)
    r = await anadir('/vieja', 'https://otra-web.com/x')
    expect(r.status).toBe(400)
  })
  it('no se repite: ya hay una desde esa dirección (y si es automática, lo dice)', async () => {
    await anadir('/vieja', '/stands')
    let r = await anadir('/vieja', '/retail')
    expect(errorDe(r, 'desde')).toMatch(/Ya hay una redirección/)
    await sql(`INSERT INTO redirects (from_path, to_path, auto) VALUES ('/auto', '/stands', 1)`)
    r = await anadir('/auto', '/retail')
    expect(errorDe(r, 'desde')).toMatch(/automática/)
  })
  it('campos de más o que no son texto: 400', async () => {
    expect((await post('/redirecciones', { desde: '/a', hacia: '/stands', auto: true })).status).toBe(400)
    expect((await post('/redirecciones', { desde: 3, hacia: '/stands' })).status).toBe(400)
  })
})

describe('se conservan al publicar y llegan a la web', () => {
  it('la de a mano está en la instantánea después de publicar, y sigue después de otra publicación', async () => {
    await anadir('/servicios-antiguos', '/stands')
    await publicar()
    expect((await instantaneaPublica()).parts.redirects).toEqual([{ from: '/servicios-antiguos', to: '/stands', status: 301 }])
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Otro') WHERE id = 'pag_stands_s01'`)
    await pasarTiempo(); await publicar()
    expect(await tabla()).toEqual([{ from_path: '/servicios-antiguos', to_path: '/stands', auto: 0 }])
    expect((await instantaneaPublica()).parts.redirects).toEqual([{ from: '/servicios-antiguos', to: '/stands', status: 301 }])
    expect((await get('/estado')).cuerpo.cambios_sin_publicar).toBe(false)
  })
  it('si su página de destino cambia de dirección, va directa a la nueva (sigue siendo de a mano)', async () => {
    await anadir('/viejo-ferias', '/stands/stands-para-ferias')
    await publicar()
    await sql(`UPDATE pages SET slug = json_set(slug, '$.es', 'ferias'), path = json_set(path, '$.es', '/stands/ferias') WHERE id = 'pag_stands_ferias'`)
    await pasarTiempo(); await publicar()
    expect(await tabla()).toEqual([
      { from_path: '/stands/stands-para-ferias', to_path: '/stands/ferias', auto: 1 },
      { from_path: '/viejo-ferias', to_path: '/stands/ferias', auto: 0 },
    ])
  })
})

describe('DELETE /redirecciones/:id', () => {
  it('quita una de a mano y deja audit_log', async () => {
    const { cuerpo } = await anadir('/vieja', '/stands')
    const r = await del(`/redirecciones/${cuerpo.redireccion.id}`)
    expect(r.status).toBe(200)
    expect(r.cuerpo.borrada).toMatchObject({ desde: '/vieja', hacia: '/stands' })
    expect(await tabla()).toEqual([])
    expect(await ultimaLinea()).toMatchObject({ action: 'borrar', entity: 'redireccion', entity_id: cuerpo.redireccion.id })
  })
  it('las automáticas no se pueden quitar (409) ni editar (no hay forma: 405)', async () => {
    await sql(`INSERT INTO redirects (id, from_path, to_path, auto) VALUES ('auto1', '/auto', '/stands', 1)`)
    const r = await del('/redirecciones/auto1')
    expect(r.status).toBe(409)
    expect(r.cuerpo.error).toMatch(/automáticas/)
    expect((await put('/redirecciones/auto1', { desde: '/auto', hacia: '/retail' })).status).toBe(405)
    expect(await tabla()).toEqual([{ from_path: '/auto', to_path: '/stands', auto: 1 }])
  })
  it('una que no existe: 404', async () => {
    expect((await del('/redirecciones/noexiste')).status).toBe(404)
    expect((await api('DELETE', '/redirecciones/NO-VALE')).status).toBe(404)
  })
})

describe('shared/redirecciones.js (lo que usa también el panel)', () => {
  it('normaliza lo escrito', () => {
    expect(normalizarDireccion('  /servicios/  ')).toBe('/servicios')
    expect(normalizarDireccion('https://www.outstandesign.com/a/b/?x=1')).toBe('https://www.outstandesign.com/a/b/?x=1')
    expect(normalizarDireccion('https://www.outstandesign.com/a/b/')).toBe('/a/b')
    expect(normalizarDireccion('http://outstandesign.com')).toBe('/')
  })
  it('explica el formato', () => {
    expect(errorFormato('/servicios-antiguos')).toBeNull()
    expect(errorFormato('/Servicios_2019/index.html')).toBeNull()
    expect(errorFormato('servicios')).toMatch(/empieza por/)
    expect(errorFormato('/a b')).toMatch(/Sin espacios/)
  })
  it('sin destino válido no hay redirección', () => {
    const v = validarRedireccion({ desde: '/a', hacia: '/b', destinos: new Set(['/c']) })
    expect(v.errores).toEqual([{ campo: 'hacia', mensaje: expect.stringMatching(/no es una página/) }])
  })
})
