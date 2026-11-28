// Rutas de solo lectura añadidas en la fase 1, parte 3, para que el panel
// pueda enseñar datos reales en Blog y Medios: GET /blog y GET /media.
// Y una comprobación general: TODAS las rutas de lectura de la API exigen
// haber entrado (fuera de local, sin token de Access: 401).
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { api, get, post, cargarDatos } from './ayuda/api.js'
import { ENTORNO_PRUEBAS, ORIGEN_PRUEBAS } from './ayuda/jwt.js'
import { RUTAS } from '../src/server/admin/router.js'

beforeEach(cargarDatos)

describe('GET /blog', () => {
  it('sin artículos: lista vacía', async () => {
    const r = await get('/blog')
    expect(r.status).toBe(200)
    expect(r.cuerpo).toEqual({ ok: true, articulos: [] })
  })
  it('borradores primero y luego publicados, sin el cuerpo del artículo', async () => {
    const portada = JSON.stringify({ media: '76b19bcdf145ee1d6d0a95d86c81ddce', x: 50, y: 50, zoom: 1 })
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO blog_posts (id, title, slug, body_html, published) VALUES ('a1', '{"es":"Borrador"}', '{"es":"borrador"}', '{"es":"<p>Largo</p>"}', 0)`),
      env.DB.prepare(`INSERT INTO blog_posts (id, title, slug, body_html, cover, locales, published) VALUES ('a2', '{"es":"Publicado"}', '{"es":"publicado"}', '{"es":"<p>Largo</p>"}', ?, '["es","en"]', 1)`).bind(portada),
    ])
    const r = await get('/blog')
    expect(r.status).toBe(200)
    expect(r.cuerpo.articulos.map((a) => a.id)).toEqual(['a1', 'a2'])
    const [borrador, publicado] = r.cuerpo.articulos
    expect(borrador).toMatchObject({ title: { es: 'Borrador' }, slug: { es: 'borrador' }, published: false, published_at: null, cover: null, locales: ['es'] })
    expect(publicado).toMatchObject({ published: true, locales: ['es', 'en'], cover: { media: '76b19bcdf145ee1d6d0a95d86c81ddce' } })
    expect(publicado.published_at).toBeTruthy()
    expect(publicado).not.toHaveProperty('body_html')
  })
  it('es solo de lectura: escribir en /blog da 405', async () => {
    expect((await post('/blog', { title: { es: 'x' } })).status).toBe(405)
  })
})

describe('GET /media', () => {
  it('devuelve las 15 imágenes de los datos iniciales con sus tamaños', async () => {
    const r = await get('/media')
    expect(r.status).toBe(200)
    expect(r.cuerpo.medios).toHaveLength(15)
    for (const m of r.cuerpo.medios) {
      expect(m.id).toMatch(/^[a-z0-9]{32}$/)
      expect(m.width).toBeGreaterThan(0)
      expect(m.variants.length).toBeGreaterThan(0)
      for (const v of m.variants) expect(v.key).toMatch(new RegExp(`^media/${m.id}/[0-9]+\\.webp$`))
    }
    const logos = r.cuerpo.medios.find((m) => m.title === 'Logos de clientes')
    expect(logos.alt.es).toMatch(/Viladecans/)
  })
  it('no enseña datos internos de R2 (r2_prefix); subir es un formulario, no JSON (tests/api-medios.test.js)', async () => {
    const r = await get('/media')
    expect(r.cuerpo.medios[0]).not.toHaveProperty('r2_prefix')
    expect(r.cuerpo.medios[0]).toHaveProperty('usos')
    expect((await post('/media', {})).status).toBe(400)
  })
})

describe('Todas las rutas de lectura exigen haber entrado', () => {
  const LECTURAS = RUTAS.filter(([m]) => m === 'GET').map(([, p]) => p.replace(/:id/g, 'pag_inicio').replace(/:clave/g, 'general').replace(/:codigo/g, 'es'))
  it.each(LECTURAS)('GET %s sin token de Access: 401', async (ruta) => {
    const r = await api('GET', ruta, { origen: ORIGEN_PRUEBAS, entorno: ENTORNO_PRUEBAS })
    expect(r.status).toBe(401)
    expect(r.cuerpo).toEqual({ ok: false, error: 'Tienes que entrar para usar el panel.' })
  })
})
