// GET /api/admin/vista-previa (especificación §8.2): el borrador entero como
// «sitio», el mismo formato que usan los componentes de la web.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { get, put, cargarDatos } from './ayuda/api.js'
import { ENTORNO_PRUEBAS, ORIGEN_PRUEBAS } from './ayuda/jwt.js'
import { sitioSeed } from './ayuda/sitio-seed.js'

beforeEach(cargarDatos)

/** Los ids de los bloques del sistema y las fechas de hoy cambian en cada carga: se quitan para comparar. */
function normalizar(sitio) {
  const s = structuredClone(sitio)
  s.bloques = Object.fromEntries(Object.values(s.bloques).map((b) => [b.key, { ...b, id: b.key }]))
  for (const l of Object.values(s.legal)) l.content_updated_at = 'hoy'
  return s
}

describe('GET /vista-previa', () => {
  it('devuelve el borrador como «sitio», igual que los datos iniciales', async () => {
    const r = await get('/vista-previa')
    expect(r.status).toBe(200)
    expect(r.headers.get('Cache-Control')).toMatch(/no-store/)
    expect(normalizar(r.cuerpo.sitio)).toEqual(normalizar(sitioSeed()))
  })
  it('las páginas llevan sus secciones en orden; las ocultas no vienen', async () => {
    await env.DB.prepare(`UPDATE page_sections SET hidden = 1 WHERE id = 'pag_stands_s03'`).run()
    const { cuerpo } = await get('/vista-previa')
    const ids = cuerpo.sitio.paginas.pag_stands.secciones.map((s) => s.id)
    expect(ids).not.toContain('pag_stands_s03')
    expect(ids[0]).toBe('pag_stands_s01')
    expect(ids).toEqual([...ids].sort())
  })
  it('enseña lo que se ha guardado, aunque no esté publicado', async () => {
    const { cuerpo: antes } = await get('/paginas/pag_stands')
    const s = antes.pagina.secciones[0]
    const r = await put(`/secciones/${s.id}`, { content: { ...s.content, titulo: { es: 'Stands nuevos' } }, updated_at: s.updated_at })
    expect(r.status).toBe(200)
    const { cuerpo } = await get('/vista-previa')
    expect(cuerpo.sitio.paginas.pag_stands.secciones[0].content.titulo.es).toBe('Stands nuevos')
  })
  it('trae los colores de Marca guardados', async () => {
    await env.DB.prepare(`UPDATE brand_tokens SET value = '#00FF00' WHERE key = 'lima'`).run()
    const { cuerpo } = await get('/vista-previa')
    expect(cuerpo.sitio.tokens.lima).toBe('#00FF00')
  })
  it('no trae nada privado: ni mensajes, ni administradoras, ni registros', async () => {
    const { cuerpo } = await get('/vista-previa')
    const texto = JSON.stringify(cuerpo)
    expect(texto).not.toContain('dev@outstand.local')
    expect(Object.keys(cuerpo.sitio).sort()).toEqual(['ajustes', 'articulos', 'bloques', 'cookies', 'idiomas', 'legal', 'medios', 'paginas', 'titulares', 'tokens'])
  })
  it('fuera de local y sin token de Access: 401', async () => {
    const r = await get('/vista-previa', { origen: ORIGEN_PRUEBAS, entorno: ENTORNO_PRUEBAS })
    expect(r.status).toBe(401)
  })
})
