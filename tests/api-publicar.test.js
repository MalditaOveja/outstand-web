// Publicar (especificación §7.3, §8.3, §8.4, §13.2 y §13.8):
//   GET  /api/admin/revision
//   POST /api/admin/publicar
//   GET  /api/public/snapshot
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { get, post, api, cargarDatos, ORIGEN_LOCAL, DEV } from './ayuda/api.js'
import * as publico from '../functions/api/public/snapshot.js'

beforeEach(cargarDatos)
afterEach(() => vi.restoreAllMocks())

const sql = (q, ...b) => env.DB.prepare(q).bind(...b).run()
const uno = (q, ...b) => env.DB.prepare(q).bind(...b).first()
/** Como si la última publicación hubiera sido hace 5 minutos (para no esperar los 2 de verdad). */
const pasarTiempo = () => sql(`UPDATE deploy_log SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 minutes')`)
const publicar = (cuerpo = { confirmar_avisos: true }) => post('/publicar', cuerpo)
async function instantaneaPublica() {
  const r = await publico.onRequest({ request: new Request(`${ORIGEN_LOCAL}/api/public/snapshot`), env })
  return { status: r.status, cuerpo: await r.json(), headers: r.headers }
}

describe('GET /revision', () => {
  it('con los datos iniciales no hay nada rojo, y sí avisos de relleno y de los titulares', async () => {
    const r = await get('/revision')
    expect(r.status).toBe(200)
    expect(r.cuerpo.revision.rojos).toEqual([])
    const claves = r.cuerpo.revision.ambar.map((g) => g.clave)
    expect(claves).toContain('relleno')
    expect(claves).toContain('legal')
    expect(r.cuerpo.espera).toBe(0)
  })
  it('cada aviso dice dónde está y lleva un enlace al panel', async () => {
    const { cuerpo } = await get('/revision')
    for (const g of cuerpo.revision.ambar) {
      expect(g.titulo).toBeTruthy()
      expect(g.total).toBeGreaterThan(0)
      for (const e of g.elementos) {
        expect(e.texto).toBeTruthy()
        expect(e.enlace).toMatch(/^\/admin(\/|$)/)
      }
    }
  })
})

describe('POST /publicar', () => {
  it('con avisos sin confirmar no publica (409, con la revisión)', async () => {
    const r = await publicar({})
    expect(r.status).toBe(409)
    expect(r.cuerpo.revision.ambar.length).toBeGreaterThan(0)
    expect((await uno(`SELECT count(*) AS n FROM site_snapshots`)).n).toBe(0)
  })
  it('publica: instantánea actual, sus partes, deploy_log y audit_log', async () => {
    const r = await publicar({ confirmar_avisos: true, nota: 'Primera versión' })
    expect(r.status).toBe(200)
    expect(r.cuerpo.publicacion).toMatchObject({ id: 1, nota: 'Primera versión', por: DEV, tipo: 'publicar' })
    expect(r.cuerpo.construccion).toBe('sin_aviso') // en las pruebas no hay Deploy Hook
    const s = await uno(`SELECT * FROM site_snapshots WHERE is_current = 1`)
    expect(s).toMatchObject({ id: 1, note: 'Primera versión', created_by: DEV })
    const partes = await env.DB.prepare(`SELECT part_key FROM snapshot_parts WHERE snapshot_id = 1`).all()
    const claves = partes.results.map((p) => p.part_key)
    expect(s.parts_count).toBe(claves.length)
    for (const c of ['settings', 'tokens', 'locales', 'globals', 'legal', 'cookies', 'scripts', 'media', 'redirects', 'page:pag_inicio', 'page:pag_stands']) expect(claves).toContain(c)
    expect(await uno(`SELECT requested_by, snapshot_id, kind, ok FROM deploy_log`)).toEqual({ requested_by: DEV, snapshot_id: 1, kind: 'publicar', ok: 1 })
    const a = await uno(`SELECT actor, action, entity, entity_id, detail FROM audit_log WHERE action = 'publicar'`)
    expect(a).toMatchObject({ actor: DEV, entity: 'publicacion', entity_id: '1' })
    expect(JSON.parse(a.detail).nota).toBe('Primera versión')
  })
  it('después de publicar, «Todo publicado»; al cambiar algo, «Cambios sin publicar»', async () => {
    await publicar()
    let e = await get('/estado')
    expect(e.cuerpo.cambios_sin_publicar).toBe(false)
    expect(e.cuerpo.publicado.id).toBe(1)
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Otro') WHERE id = 'pag_stands_s01'`)
    e = await get('/estado')
    expect(e.cuerpo.cambios_sin_publicar).toBe(true)
  })
  it('la segunda publicación antes de 2 minutos da 429 con los segundos que faltan', async () => {
    expect((await publicar()).status).toBe(200)
    const r = await publicar()
    expect(r.status).toBe(429)
    expect(r.cuerpo.espera).toBeGreaterThan(100)
    expect(r.cuerpo.espera).toBeLessThanOrEqual(120)
    expect((await get('/estado')).cuerpo.espera_publicar).toBeGreaterThan(100)
    expect((await uno(`SELECT count(*) AS n FROM site_snapshots`)).n).toBe(1)
    await pasarTiempo()
    expect((await publicar()).status).toBe(200)
    expect((await get('/estado')).cuerpo.espera_publicar).toBeGreaterThan(100)
  })
  it('una nota demasiado larga o un campo desconocido: 400; sin la cabecera del panel: 403', async () => {
    expect((await publicar({ nota: 'x'.repeat(201), confirmar_avisos: true })).status).toBe(400)
    expect((await publicar({ confirmar_avisos: true, borrar: true })).status).toBe(400)
    expect((await publicar({ confirmar_avisos: 'sí' })).status).toBe(400)
    expect((await api('POST', '/publicar', { cuerpo: { confirmar_avisos: true }, cabeceras: { 'X-Outstand-Panel': null } })).status).toBe(403)
    expect((await uno(`SELECT count(*) AS n FROM site_snapshots`)).n).toBe(0)
  })
  it('se conservan las 30 últimas instantáneas', async () => {
    for (let i = 0; i < 30; i++) await sql(`INSERT INTO site_snapshots (is_current, note) VALUES (0, ?)`, `vieja ${i}`)
    await publicar()
    const { n, minimo } = await uno(`SELECT count(*) AS n, min(id) AS minimo FROM site_snapshots`)
    expect(n).toBe(30)
    expect(minimo).toBe(2)
  })
})

describe('lo que impide publicar (rojo)', () => {
  it('un enlace a una página borrada', async () => {
    await sql(`UPDATE page_sections SET content = json_set(content, '$.boton', json('{"tipo":"pagina","page_id":"pag_borrada","etiqueta":{"es":"Ir"}}')) WHERE id = 'pag_stands_s03'`)
    const r = await publicar()
    expect(r.status).toBe(409)
    expect(r.cuerpo.revision.rojos.map((g) => g.clave)).toEqual(['enlaces_borrados'])
    expect(r.cuerpo.revision.rojos[0].elementos[0].enlace).toBe('/admin/paginas/pag_stands?seccion=pag_stands_s03')
    expect((await uno(`SELECT count(*) AS n FROM site_snapshots`)).n).toBe(0)
  })
  it('un contenido obligatorio vacío en español', async () => {
    await sql(`UPDATE page_sections SET content = json_set(content, '$.texto.es', '<p> </p>') WHERE id = 'pag_stands_s03'`)
    const r = await publicar()
    expect(r.status).toBe(409)
    expect(r.cuerpo.revision.rojos[0]).toMatchObject({ clave: 'obligatorios' })
    expect(r.cuerpo.revision.rojos[0].elementos[0].texto).toMatch(/Stands › 3\. Texto · Párrafos/)
  })
})

describe('GET /api/public/snapshot (§13.8)', () => {
  it('antes de publicar: 404', async () => {
    expect((await instantaneaPublica()).status).toBe(404)
  })
  it('solo lo publicado: sin borradores, páginas o secciones ocultas, idiomas apagados ni datos privados', async () => {
    await sql(`UPDATE pages SET visible = 0 WHERE id = 'pag_retail'`) // y con ella sus 7 subpáginas
    await sql(`UPDATE page_sections SET hidden = 1, content = json_set(content, '$.titulo.es', 'SECCION OCULTA') WHERE id = 'pag_stands_s03'`)
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.en', 'ENGLISH TITLE') WHERE id = 'pag_stands_s01'`)
    await sql(`UPDATE pages SET seo = json_set(seo, '$.en', json('{"title":"ENGLISH SEO"}')), slug = json_set(slug, '$.en', 'stands-en') WHERE id = 'pag_stands'`)
    await sql(`INSERT INTO contact_messages (name, email, message) VALUES ('Persona', 'persona@example.com', 'MENSAJE PRIVADO')`)
    await sql(`INSERT INTO newsletter_subscribers (email, unsubscribe_token_hash, consent_text) VALUES ('suscrita@example.com', 'x', 'Acepto')`)
    await sql(`INSERT INTO blog_posts (title, slug, published) VALUES ('{"es":"ARTICULO BORRADOR"}', '{"es":"borrador"}', 0)`)
    await sql(`INSERT INTO third_party_scripts (provider, label, category, config, enabled) VALUES ('ga4', 'Analytics', 'analitica', '{"id":"G-APAGADO1"}', 0)`)
    await sql(`INSERT INTO media (r2_prefix, width, height, title) VALUES ('media/sinusar', 10, 10, 'FOTO SIN USAR')`)
    expect((await publicar()).status).toBe(200)

    const r = await instantaneaPublica()
    expect(r.status).toBe(200)
    expect(r.headers.get('Cache-Control')).toMatch(/no-store/)
    expect(r.cuerpo).toMatchObject({ id: 1 })
    const texto = JSON.stringify(r.cuerpo)
    const claves = Object.keys(r.cuerpo.parts)
    expect(claves).not.toContain('page:pag_retail')
    expect(claves.filter((c) => c.startsWith('page:pag_retail_'))).toEqual([])
    expect(claves).toContain('page:pag_stands')
    for (const prohibido of ['SECCION OCULTA', 'ENGLISH', 'stands-en', '/en/', 'MENSAJE PRIVADO', 'persona@example.com', 'suscrita@example.com',
      'ARTICULO BORRADOR', 'G-APAGADO1', 'FOTO SIN USAR', DEV, 'internal_name', 'updated_by', 'audit']) {
      expect(texto, prohibido).not.toContain(prohibido)
    }
    expect(r.cuerpo.parts.locales.map((l) => l.code)).toEqual(['es'])
    expect(r.cuerpo.parts['page:pag_stands'].secciones.map((s) => s.id)).not.toContain('pag_stands_s03')
  })
  it('con el inglés encendido, sus textos sí entran', async () => {
    await sql(`UPDATE site_locales SET enabled = 1 WHERE code = 'en'`)
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.en', 'ENGLISH TITLE') WHERE id = 'pag_stands_s01'`)
    expect((await publicar()).status).toBe(200)
    const { cuerpo } = await instantaneaPublica()
    expect(JSON.stringify(cuerpo)).toContain('ENGLISH TITLE')
    expect(cuerpo.parts['page:pag_stands'].path.en).toBe('/en/stands')
  })
  it('solo lectura: otro método da 405', async () => {
    const r = await publico.onRequest({ request: new Request(`${ORIGEN_LOCAL}/api/public/snapshot`, { method: 'POST' }), env })
    expect(r.status).toBe(405)
  })
})

describe('redirecciones 301 automáticas al publicar (§7.3, paso 4)', () => {
  const cambiarSlug = (id, slug, ruta) => sql(`UPDATE pages SET slug = json_set(slug, '$.es', ?), path = json_set(path, '$.es', ?) WHERE id = ?`, slug, ruta, id)
  const redirecciones = async () => (await env.DB.prepare(`SELECT from_path, to_path, status, auto FROM redirects ORDER BY from_path`).all()).results

  it('al cambiar una dirección publicada: 301 de la antigua a la nueva, en la tabla y en la instantánea', async () => {
    await publicar()
    expect(await redirecciones()).toEqual([])
    await cambiarSlug('pag_stands_ferias', 'ferias', '/stands/ferias')
    await pasarTiempo()
    expect((await publicar()).status).toBe(200)
    expect(await redirecciones()).toEqual([{ from_path: '/stands/stands-para-ferias', to_path: '/stands/ferias', status: 301, auto: 1 }])
    const { cuerpo } = await instantaneaPublica()
    expect(cuerpo.parts.redirects).toEqual([{ from: '/stands/stands-para-ferias', to: '/stands/ferias', status: 301 }])
    // «Cambios sin publicar» no se enciende por las redirecciones que crea la propia publicación.
    expect((await get('/estado')).cuerpo.cambios_sin_publicar).toBe(false)
  })
  it('las cadenas se acortan y una dirección que vuelve a existir deja de redirigirse', async () => {
    await publicar()
    await cambiarSlug('pag_stands_ferias', 'ferias', '/stands/ferias')
    await pasarTiempo(); await publicar()
    await cambiarSlug('pag_stands_ferias', 'ferias-y-congresos', '/stands/ferias-y-congresos')
    await pasarTiempo(); await publicar()
    expect(await redirecciones()).toEqual([
      { from_path: '/stands/ferias', to_path: '/stands/ferias-y-congresos', status: 301, auto: 1 },
      { from_path: '/stands/stands-para-ferias', to_path: '/stands/ferias-y-congresos', status: 301, auto: 1 },
    ])
    await cambiarSlug('pag_stands_ferias', 'stands-para-ferias', '/stands/stands-para-ferias')
    await pasarTiempo(); await publicar()
    expect(await redirecciones()).toEqual([
      { from_path: '/stands/ferias', to_path: '/stands/stands-para-ferias', status: 301, auto: 1 },
      { from_path: '/stands/ferias-y-congresos', to_path: '/stands/stands-para-ferias', status: 301, auto: 1 },
    ])
  })
  it('una página que se oculta lleva a su madre; las redirecciones a mano se conservan', async () => {
    await sql(`INSERT INTO redirects (from_path, to_path, auto) VALUES ('/servicios-antiguos', '/stands', 0)`)
    await publicar()
    await sql(`UPDATE pages SET visible = 0 WHERE id = 'pag_retail_popup'`)
    await pasarTiempo(); await publicar()
    expect(await redirecciones()).toEqual([
      { from_path: '/retail/pop-up-stores', to_path: '/retail', status: 301, auto: 1 },
      { from_path: '/servicios-antiguos', to_path: '/stands', status: 301, auto: 0 },
    ].map((r) => r).filter(Boolean).sort((a, b) => a.from_path.localeCompare(b.from_path)))
  })
})

describe('«Volver a esta versión» (POST /publicar con from)', () => {
  it('copia aquella instantánea como nueva actual y no cambia el borrador', async () => {
    await publicar()
    await sql(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Versión dos') WHERE id = 'pag_stands_s01'`)
    await pasarTiempo(); await publicar()
    const borradorAntes = (await get('/vista-previa')).cuerpo.sitio
    await pasarTiempo()
    const r = await publicar({ from: 1 })
    expect(r.status).toBe(200)
    expect(r.cuerpo.publicacion).toMatchObject({ id: 3, tipo: 'republicar', nota: 'Vuelta a la versión 1' })
    const partes = async (id) => (await env.DB.prepare(`SELECT part_key, data FROM snapshot_parts WHERE snapshot_id = ? ORDER BY part_key`).bind(id).all()).results
    expect(await partes(3)).toEqual(await partes(1))
    expect((await get('/vista-previa')).cuerpo.sitio).toEqual(borradorAntes)
    expect(JSON.stringify((await instantaneaPublica()).cuerpo)).not.toContain('Versión dos')
    expect(await uno(`SELECT kind FROM deploy_log ORDER BY id DESC LIMIT 1`)).toEqual({ kind: 'republicar' })
    expect((await uno(`SELECT count(*) AS n FROM audit_log WHERE action = 'republicar'`)).n).toBe(1)
  })
  it('una versión que no existe: 404', async () => {
    expect((await publicar({ from: 99 })).status).toBe(404)
  })
})

describe('aviso a Cloudflare (Deploy Hook)', () => {
  it('con DEPLOY_HOOK_URL, lo llama por POST con el número de la instantánea', async () => {
    const llamadas = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, o) => { llamadas.push([String(url), o.method, o.body]); return new Response('ok') })
    const r = await api('POST', '/publicar', { cuerpo: { confirmar_avisos: true }, entorno: { DEPLOY_HOOK_URL: 'https://gancho.example/publicar' } })
    expect(r.status).toBe(200)
    expect(r.cuerpo.construccion).toBe('lanzada')
    expect(llamadas).toEqual([['https://gancho.example/publicar', 'POST', JSON.stringify({ snapshot: 1 })]])
    expect(JSON.stringify(r.cuerpo)).not.toContain('gancho.example')
  })
  it('si el aviso falla, la instantánea queda publicada y deploy_log lo anota (ok = 0)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('no', { status: 500 }))
    const r = await api('POST', '/publicar', { cuerpo: { confirmar_avisos: true }, entorno: { DEPLOY_HOOK_URL: 'https://gancho.example/publicar' } })
    expect(r.status).toBe(200)
    expect(r.cuerpo.construccion).toBe('fallo')
    expect(await uno(`SELECT ok FROM deploy_log`)).toEqual({ ok: 0 })
  })
})
