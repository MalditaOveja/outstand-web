// Pruebas de las funciones comunes: cabeceras de seguridad, 404 de /api y /media/.
import { env, createPagesEventContext } from 'cloudflare:test'
import { describe, it, expect } from 'vitest'
import * as middleware from '../functions/_middleware.js'
import * as apiDesconocida from '../functions/api/[[path]].js'
import * as media from '../functions/media/[[path]].js'

const KEY = 'media/0123456789abcdef0123456789abcdef/480.webp'
const BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4])

function pedirMedia(path, { method = 'GET', headers = {}, entorno } = {}) {
  const request = new Request(`http://localhost:8788/media/${path.join('/')}`, { method, headers })
  const ctx = createPagesEventContext({ request, params: { path } })
  if (entorno !== undefined) ctx.env = { ...env, ENVIRONMENT: entorno }
  return media.onRequest(ctx)
}

describe('Cabeceras y errores comunes (_middleware)', () => {
  it('añade las cabeceras de seguridad a las respuestas de las funciones', async () => {
    const ctx = createPagesEventContext({
      request: new Request('http://localhost/api/x'),
      next: () => new Response('hola'),
    })
    const r = await middleware.onRequest(ctx)
    expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(r.headers.get('X-Frame-Options')).toBe('DENY')
    expect(r.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(r.headers.get('Permissions-Policy')).toContain('camera=()')
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(await r.text()).toBe('hola')
  })
  it('si una función falla, responde 500 sin dar detalles internos', async () => {
    const ctx = createPagesEventContext({
      request: new Request('http://localhost/api/x'),
      next: () => { throw new Error('SQLITE: tabla secreta_interna no existe') },
    })
    const r = await middleware.onRequest(ctx)
    expect(r.status).toBe(500)
    const texto = await r.text()
    expect(texto).not.toContain('secreta_interna')
    expect(JSON.parse(texto).ok).toBe(false)
  })
})

describe('Rutas de /api que no existen', () => {
  it('responden 404 con cualquier método', async () => {
    for (const method of ['GET', 'POST', 'DELETE']) {
      const ctx = createPagesEventContext({ request: new Request('http://localhost/api/lo-que-sea', { method }), params: { path: ['lo-que-sea'] } })
      const r = await apiDesconocida.onRequest(ctx)
      expect(r.status).toBe(404)
      expect(await r.json()).toEqual({ ok: false, error: 'No encontrado.' })
    }
  })
})

describe('/media/ (imágenes desde R2 en local y pruebas)', () => {
  it('sirve una imagen existente con su tipo y caché larga', async () => {
    await env.MEDIA.put(KEY, BYTES)
    const r = await pedirMedia(KEY.split('/').slice(1))
    expect(r.status).toBe(200)
    expect(r.headers.get('Content-Type')).toBe('image/webp')
    expect(r.headers.get('Cache-Control')).toContain('immutable')
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(BYTES)
  })
  it('responde 304 si el navegador ya tiene la misma versión', async () => {
    await env.MEDIA.put(KEY, BYTES)
    const primera = await pedirMedia(KEY.split('/').slice(1))
    const etag = primera.headers.get('ETag')
    await primera.arrayBuffer()
    const r = await pedirMedia(KEY.split('/').slice(1), { headers: { 'If-None-Match': etag } })
    expect(r.status).toBe(304)
  })
  it('una imagen que no existe: 404', async () => {
    const r = await pedirMedia(['ffffffffffffffffffffffffffffffff', '480.webp'])
    expect(r.status).toBe(404)
  })
  it('no lista el contenido del bucket', async () => {
    await env.MEDIA.put(KEY, BYTES)
    for (const path of [[], ['0123456789abcdef0123456789abcdef'], ['0123456789abcdef0123456789abcdef', '']]) {
      const r = await pedirMedia(path)
      expect(r.status).toBe(404)
      expect(await r.text()).not.toContain('480.webp')
    }
  })
  it('no sirve claves fuera de media/ ni con «..»', async () => {
    await env.MEDIA.put('secreto.txt', 'no')
    await env.MEDIA.put('backups/copia.sql', 'no')
    for (const path of [['..', 'secreto.txt'], ['..', 'backups', 'copia.sql'], ['%2e%2e', 'secreto.txt'], ['a', 'b', 'c.webp'], ['abc', 'x.txt'], ['ABC', 'x.webp']]) {
      expect((await pedirMedia(path)).status).toBe(404)
    }
  })
  it('es de solo lectura', async () => {
    await env.MEDIA.put(KEY, BYTES)
    for (const method of ['POST', 'PUT', 'DELETE']) {
      expect((await pedirMedia(KEY.split('/').slice(1), { method })).status).toBe(405)
    }
    expect(await env.MEDIA.head(KEY)).not.toBeNull()
  })
  it('HEAD responde sin cuerpo', async () => {
    await env.MEDIA.put(KEY, BYTES)
    const r = await pedirMedia(KEY.split('/').slice(1), { method: 'HEAD' })
    expect(r.status).toBe(200)
    expect(r.body).toBeNull()
  })
  it('los SVG llevan una política que impide ejecutar código', async () => {
    const svg = 'media/0123456789abcdef0123456789abcdef/logo.svg'
    await env.MEDIA.put(svg, '<svg xmlns="http://www.w3.org/2000/svg"/>')
    const r = await pedirMedia(svg.split('/').slice(1))
    expect(r.headers.get('Content-Type')).toBe('image/svg+xml')
    expect(r.headers.get('Content-Security-Policy')).toContain('sandbox')
  })
  it('en producción (o sin entorno configurado) esta ruta no existe', async () => {
    await env.MEDIA.put(KEY, BYTES)
    for (const entorno of ['produccion', '', null]) {
      expect((await pedirMedia(KEY.split('/').slice(1), { entorno })).status).toBe(404)
    }
  })
  it('en pruebas sí sirve imágenes', async () => {
    await env.MEDIA.put(KEY, BYTES)
    expect((await pedirMedia(KEY.split('/').slice(1), { entorno: 'pruebas' })).status).toBe(200)
  })
})
