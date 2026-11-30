// Historial de publicaciones y «Volver a esta versión» (especificación §3.17,
// §8.2 y §8.3; boceto: tableros K y L, tira 7 del J):
//   GET  /api/admin/historial
//   GET  /api/admin/historial/:id
//   POST /api/admin/publicar con { from }
//   GET  /api/admin/estado → no_coincide
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { api, get, post, cargarDatos, ORIGEN_LOCAL } from './ayuda/api.js'
import { ENTORNO_PRUEBAS, ORIGEN_PRUEBAS, crearClave, firmar, datosToken, servirClaves } from './ayuda/jwt.js'
import { _vaciarCacheClaves } from '../src/server/access.js'
import * as publico from '../functions/api/public/snapshot.js'
import { redireccionesAlVolver } from '../src/server/admin/publicar.js'
import { resolverRuta } from '../src/shared/sitio.js'

const SILVANA = 'silvana@outstand.test'
const sql = (q, ...b) => env.DB.prepare(q).bind(...b).run()
const uno = (q, ...b) => env.DB.prepare(q).bind(...b).first()
/** Como si la última publicación hubiera sido hace 5 minutos (para no esperar los 2 de verdad). */
const pasarTiempo = () => sql(`UPDATE deploy_log SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 minutes')`)
const publicar = (cuerpo = { confirmar_avisos: true }) => post('/publicar', cuerpo)
const titulo = (texto) => sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', ?) WHERE id = 'pag_stands_s01'`, texto)
const cambiarSlug = (id, slug, ruta) => sql(`UPDATE pages SET slug = json_set(slug, '$.es', ?), path = json_set(path, '$.es', ?) WHERE id = ?`, slug, ruta, id)
async function instantaneaPublica() {
  const r = await publico.onRequest({ request: new Request(`${ORIGEN_LOCAL}/api/public/snapshot`), env })
  return r.json()
}

/** Dos versiones: la 1 con «Versión uno» y la 2 con «Versión dos» (la que está en la web). */
async function dosVersiones() {
  await titulo('Versión uno')
  await publicar({ confirmar_avisos: true, nota: 'Primera versión' })
  await titulo('Versión dos')
  await pasarTiempo()
  await publicar({ confirmar_avisos: true, nota: 'Fotos nuevas de Retail' })
}

beforeEach(cargarDatos)
afterEach(() => vi.restoreAllMocks())

describe('GET /historial', () => {
  it('sin publicar nada, la lista está vacía', async () => {
    const r = await get('/historial')
    expect(r.status).toBe(200)
    expect(r.cuerpo.versiones).toEqual([])
    expect(r.cuerpo.espera).toBe(0)
  })
  it('las versiones, la más nueva primero, con fecha, quién, nota, tipo y cuál está en la web', async () => {
    await dosVersiones()
    const r = await get('/historial')
    expect(r.cuerpo.versiones).toHaveLength(2)
    const [dos, unaV] = r.cuerpo.versiones
    expect(dos).toMatchObject({ id: 2, por: 'dev@outstand.local', nota: 'Fotos nuevas de Retail', tipo: 'publicar', desde: null, actual: true })
    expect(unaV).toMatchObject({ id: 1, nota: 'Primera versión', tipo: 'publicar', actual: false })
    expect(dos.fecha).toMatch(/^\d{4}-\d\d-\d\dT/)
    expect(typeof dos.nombre === 'string' || dos.nombre === null).toBe(true)
    // Recién publicado: hay que esperar para volver a una versión.
    expect(r.cuerpo.espera).toBeGreaterThan(100)
  })
  it('una vuelta atrás sale como «republicar», con la versión de la que viene y sin la nota automática', async () => {
    await dosVersiones()
    await pasarTiempo()
    await publicar({ from: 1 })
    const [tres] = (await get('/historial')).cuerpo.versiones
    expect(tres).toMatchObject({ id: 3, tipo: 'republicar', desde: 1, nota: '', actual: true })
  })
  it('solo las administradoras: sin entrar, 401; con un correo que no está en la lista, 403', async () => {
    await dosVersiones()
    await sql(`INSERT INTO admins (email, name) VALUES (?, 'Silvana')`, SILVANA)
    _vaciarCacheClaves()
    const clave = await crearClave('clave-h')
    servirClaves({ claves: [clave], caido: false })
    const conToken = (ruta, token) => api('GET', ruta, { origen: ORIGEN_PRUEBAS, entorno: ENTORNO_PRUEBAS, cabeceras: token ? { 'Cf-Access-Jwt-Assertion': token } : {} })
    for (const ruta of ['/historial', '/historial/1']) {
      expect((await conToken(ruta, null)).status).toBe(401)
      expect((await conToken(ruta, await firmar(clave, datosToken({ email: 'otra@persona.com' })))).status).toBe(403)
      expect((await conToken(ruta, await firmar(clave))).status).toBe(200)
    }
    await sql(`UPDATE admins SET active = 0 WHERE email = ?`, SILVANA)
    expect((await conToken('/historial', await firmar(clave))).status).toBe(403)
  })
  it('es solo de lectura: otro método da 405', async () => {
    expect((await post('/historial', {})).status).toBe(405)
    expect((await api('DELETE', '/historial/1')).status).toBe(405)
  })
})

describe('GET /historial/:id («Ver»)', () => {
  it('enseña esa versión y no el borrador', async () => {
    await dosVersiones()
    await titulo('Borrador sin publicar')
    const r = await get('/historial/1')
    expect(r.status).toBe(200)
    expect(r.cuerpo.version).toMatchObject({ id: 1, nota: 'Primera versión', actual: false })
    const texto = JSON.stringify(r.cuerpo.sitio)
    expect(texto).toContain('Versión uno')
    expect(texto).not.toContain('Versión dos')
    expect(texto).not.toContain('Borrador sin publicar')
    // Se puede dibujar como la web: la página está y tiene sus secciones.
    const destino = resolverRuta(r.cuerpo.sitio, '/stands')
    expect(destino.tipo).toBe('pagina')
    expect(destino.pagina.secciones.length).toBeGreaterThan(3)
    // Y no trae nada privado (es lo publicado).
    expect(texto).not.toContain('internal_name":"Stands')
  })
  it('una versión que no existe o mal escrita: 404', async () => {
    await dosVersiones()
    expect((await get('/historial/99')).status).toBe(404)
    expect((await get('/historial/0')).status).toBe(404)
    expect((await get('/historial/abc')).status).toBe(404)
  })
})

describe('«Volver a esta versión»', () => {
  it('crea una versión nueva (el historial no se borra), no toca el borrador y la web enseña la antigua', async () => {
    await dosVersiones()
    await titulo('Lo que estoy preparando')
    const borradorAntes = (await get('/vista-previa')).cuerpo.sitio
    const ultimoCambio = (await uno(`SELECT last_change_at FROM site_state`)).last_change_at
    await pasarTiempo()
    const r = await publicar({ from: 1 })
    expect(r.status).toBe(200)
    expect(r.cuerpo.publicacion).toMatchObject({ id: 3, tipo: 'republicar' })
    expect((await uno(`SELECT count(*) AS n FROM site_snapshots`)).n).toBe(3)
    expect((await get('/vista-previa')).cuerpo.sitio).toEqual(borradorAntes)
    expect((await uno(`SELECT last_change_at FROM site_state`)).last_change_at).toBe(ultimoCambio)
    const web = JSON.stringify(await instantaneaPublica())
    expect(web).toContain('Versión uno')
    expect(web).not.toContain('Versión dos')
    expect(web).not.toContain('Lo que estoy preparando')
  })
  it('respeta los 2 minutos: 429 con los segundos que faltan, y no crea nada', async () => {
    await dosVersiones()
    const r = await publicar({ from: 1 })
    expect(r.status).toBe(429)
    expect(r.cuerpo.espera).toBeGreaterThan(100)
    expect((await uno(`SELECT count(*) AS n FROM site_snapshots`)).n).toBe(2)
  })
  it('una versión que ya no está: 404; una mal escrita: 400', async () => {
    await dosVersiones()
    await pasarTiempo()
    expect((await publicar({ from: 99 })).status).toBe(404)
    expect((await publicar({ from: 'uno' })).status).toBe(400)
    expect((await publicar({ from: 0 })).status).toBe(400)
  })
  it('las direcciones de la versión que se quita llevan a las de la que vuelve (sin 404)', async () => {
    await publicar()
    await cambiarSlug('pag_stands_ferias', 'ferias', '/stands/ferias')
    await pasarTiempo(); await publicar()
    await pasarTiempo()
    expect((await publicar({ from: 1 })).status).toBe(200)
    const { parts } = await instantaneaPublica()
    expect(parts['page:pag_stands_ferias'].path.es).toBe('/stands/stands-para-ferias')
    expect(parts.redirects).toEqual([{ from: '/stands/ferias', to: '/stands/stands-para-ferias', status: 301 }])
    // La tabla del borrador no cambia: sigue con la de la versión 2.
    expect((await env.DB.prepare(`SELECT from_path, to_path FROM redirects`).all()).results)
      .toEqual([{ from_path: '/stands/stands-para-ferias', to_path: '/stands/ferias' }])
  })
  it('redireccionesAlVolver: conserva las de la web, acorta cadenas y quita las que vuelven a ser página', () => {
    const pagina = (id, ruta, madre = null) => ({ [`page:${id}`]: { id, path: { es: ruta }, parent_id: madre, secciones: [] } })
    const locales = [{ code: 'es', enabled: true, is_default: true }]
    const actuales = { locales, ...pagina('a', '/nueva'), ...pagina('b', '/b'), redirects: [{ from: '/vieja', to: '/nueva', status: 301 }, { from: '/antigua', to: '/b', status: 301 }] }
    const viejas = { locales, ...pagina('a', '/vieja'), ...pagina('b', '/b'), redirects: [] }
    expect(redireccionesAlVolver(actuales, viejas)).toEqual([
      { from: '/antigua', to: '/b', status: 301 },
      { from: '/nueva', to: '/vieja', status: 301 },
    ])
  })
})

describe('«Lo publicado no coincide con el borrador» (tira 7 del J)', () => {
  it('después de volver a una versión distinta del borrador, /estado lo dice (y no «Todo publicado»)', async () => {
    await dosVersiones()
    let e = (await get('/estado')).cuerpo
    expect(e).toMatchObject({ cambios_sin_publicar: false, no_coincide: false })
    await pasarTiempo()
    await publicar({ from: 1 })
    e = (await get('/estado')).cuerpo
    expect(e.cambios_sin_publicar).toBe(false)
    expect(e.no_coincide).toBe(true)
  })
  it('vuelve a «Todo publicado» al volver a una versión igual al borrador', async () => {
    await dosVersiones()
    await pasarTiempo(); await publicar({ from: 1 })
    await pasarTiempo(); await publicar({ from: 2 })
    expect((await get('/estado')).cuerpo).toMatchObject({ cambios_sin_publicar: false, no_coincide: false })
  })
  it('y al publicar el borrador', async () => {
    await dosVersiones()
    await pasarTiempo(); await publicar({ from: 1 })
    await pasarTiempo(); await publicar()
    expect((await get('/estado')).cuerpo).toMatchObject({ cambios_sin_publicar: false, no_coincide: false })
  })
  it('si se sigue cambiando el borrador, sigue sin coincidir (y hay cambios sin publicar)', async () => {
    await dosVersiones()
    await pasarTiempo(); await publicar({ from: 1 })
    await titulo('Otro cambio')
    expect((await get('/estado')).cuerpo).toMatchObject({ cambios_sin_publicar: true, no_coincide: true })
  })
  it('una publicación normal nunca dice que no coincide', async () => {
    await dosVersiones()
    await titulo('Cambio después')
    expect((await get('/estado')).cuerpo).toMatchObject({ cambios_sin_publicar: true, no_coincide: false })
  })
})
