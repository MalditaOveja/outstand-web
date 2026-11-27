// Cliente único de la API del panel (src/admin/api.js).
// 1) Con un «fetch» simulado: cabeceras de escritura, updated_at, rutas
//    permitidas y cómo se traduce cada error (401/403, 409, 400, 404, 500, red).
// 2) De principio a fin contra la API real (las mismas funciones que en
//    Cloudflare, con la base de datos de pruebas): que la API acepta las
//    escrituras del cliente y que sus errores llegan bien al panel.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { crearCliente, ErrorPanel, errorDeRespuesta, erroresPorCampo, textoConflicto, TEXTOS } from '../src/admin/api.js'
import { describir } from '../src/admin/formularios.js'
import { esquemaDe } from '../src/shared/schemas/index.js'
import { cargarDatos, fetchDelNavegador, ejecutar, DEV } from './ayuda/api.js'
import { ENTORNO_PRUEBAS, ORIGEN_PRUEBAS } from './ayuda/jwt.js'
import { first } from './ayuda/db.js'

/** fetch simulado que responde lo indicado y apunta lo que recibe. */
function simulado(status = 200, cuerpo = { ok: true }, { tipo = 'basic', texto } = {}) {
  const llamadas = []
  const f = vi.fn(async (url, opciones) => {
    llamadas.push({ url, ...opciones })
    return {
      ok: status >= 200 && status < 300,
      status,
      type: tipo,
      text: async () => (texto !== undefined ? texto : cuerpo === undefined ? '' : JSON.stringify(cuerpo)),
    }
  })
  return { f, llamadas }
}

const atrapar = async (promesa) => {
  try {
    await promesa
  } catch (e) {
    return e
  }
  throw new Error('Se esperaba un error')
}

describe('Cliente: peticiones', () => {
  it('las lecturas van a /api/admin, sin cabeceras de escritura ni cuerpo', async () => {
    const { f, llamadas } = simulado()
    const api = crearCliente({ fetch: f })
    await api.get('/paginas')
    expect(llamadas[0].url).toBe('/api/admin/paginas')
    expect(llamadas[0].method).toBe('GET')
    expect(llamadas[0].headers).not.toHaveProperty('X-Outstand-Panel')
    expect(llamadas[0].headers).not.toHaveProperty('Content-Type')
    expect(llamadas[0].body).toBeUndefined()
    expect(llamadas[0]).toMatchObject({ mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', redirect: 'manual' })
  })
  it.each([['post', 'POST'], ['put', 'PUT'], ['del', 'DELETE']])('%s lleva X-Outstand-Panel: 1, Content-Type: application/json y cuerpo JSON', async (metodo, http) => {
    const { f, llamadas } = simulado()
    const api = crearCliente({ fetch: f })
    await api[metodo]('/x', metodo === 'del' ? undefined : { a: 1 })
    const ll = llamadas[0]
    expect(ll.method).toBe(http)
    expect(ll.headers['X-Outstand-Panel']).toBe('1')
    expect(ll.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(ll.body)).toEqual(metodo === 'del' ? {} : { a: 1 })
    // Origin la pone el navegador: el cliente nunca intenta fijarla.
    expect(ll.headers).not.toHaveProperty('Origin')
  })
  it('guardar() añade el updated_at leído y lo exige', async () => {
    const { f, llamadas } = simulado()
    const api = crearCliente({ fetch: f })
    await api.guardar('/secciones/s1', { hidden: true }, '2026-11-27T10:00:00.000Z')
    expect(JSON.parse(llamadas[0].body)).toEqual({ hidden: true, updated_at: '2026-11-27T10:00:00.000Z' })
    await api.guardar('/ajustes/contacto', { value: {} }, null)
    expect(JSON.parse(llamadas[1].body)).toEqual({ value: {}, updated_at: null })
    await expect(api.guardar('/secciones/s1', { hidden: true })).rejects.toThrow(/updated_at/)
    await expect(api.guardar('/secciones/s1', { hidden: true }, 123)).rejects.toThrow(/updated_at/)
    expect(llamadas).toHaveLength(2)
  })
  it('solo acepta rutas del propio panel', async () => {
    const { f } = simulado()
    const api = crearCliente({ fetch: f })
    for (const ruta of ['//otra-web.com/x', 'https://otra-web.com', 'paginas', '/../secretos', '/a b', '/a#b', '\\\\x', null]) {
      await expect(api.get(ruta), String(ruta)).rejects.toThrow(TypeError)
    }
    expect(f).not.toHaveBeenCalled()
    await api.get('/mensajes?filtro=no_leidos&pagina=2')
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('avisa tras cada escritura correcta (para refrescar «Cambios sin publicar»), no tras lecturas ni errores', async () => {
    const alEscribir = vi.fn()
    const bien = crearCliente({ fetch: simulado().f, alEscribir })
    await bien.get('/estado')
    expect(alEscribir).not.toHaveBeenCalled()
    await bien.post('/paginas', {})
    expect(alEscribir).toHaveBeenCalledWith('POST', '/paginas')
    const mal = crearCliente({ fetch: simulado(400, { ok: false, error: 'x' }).f, alEscribir })
    await atrapar(mal.put('/x', {}))
    expect(alEscribir).toHaveBeenCalledTimes(1)
  })
})

describe('Cliente: errores', () => {
  it.each([401, 403])('%i → «Acceso no autorizado» y aviso para enseñar el botón de salir', async (status) => {
    const alSinAcceso = vi.fn()
    const api = crearCliente({ fetch: simulado(status, { ok: false, error: 'Tienes que entrar para usar el panel.' }).f, alSinAcceso })
    const e = await atrapar(api.get('/yo'))
    expect(e).toBeInstanceOf(ErrorPanel)
    expect(e).toMatchObject({ tipo: 'sin_acceso', status, message: 'Acceso no autorizado.' })
    expect(alSinAcceso).toHaveBeenCalledWith(e)
  })
  it('una redirección (sesión de Access caducada) → «Tu sesión ha caducado»', async () => {
    const alSinAcceso = vi.fn()
    const api = crearCliente({ fetch: simulado(0, undefined, { tipo: 'opaqueredirect' }).f, alSinAcceso })
    const e = await atrapar(api.get('/yo'))
    expect(e.tipo).toBe('sesion')
    expect(e.message).toBe(TEXTOS.sesion)
    expect(alSinAcceso).toHaveBeenCalled()
  })
  it('409 por versión → conflicto con quién y cuándo', async () => {
    const api = crearCliente({ fetch: simulado(409, { ok: false, error: 'Otra persona ha cambiado esto mientras lo editabas. Recarga para ver los cambios.', updated_at: '2026-11-27T11:00:00.000Z', updated_by: 'mireia@outstand.test' }).f })
    const e = await atrapar(api.guardar('/secciones/s1', {}, 'viejo'))
    expect(e.tipo).toBe('conflicto')
    expect(e.actual).toEqual({ updated_at: '2026-11-27T11:00:00.000Z', updated_by: 'mireia@outstand.test' })
    expect(textoConflicto(e, { nombres: { 'mireia@outstand.test': 'Mireia' } })).toBe('Mireia ha cambiado esto.')
    expect(textoConflicto(e, { nombres: {} })).toBe('mireia@outstand.test ha cambiado esto.')
    expect(textoConflicto(e, { yo: 'mireia@outstand.test' })).toBe('Has cambiado esto en otra pestaña o ventana.')
  })
  it('409 por versión sin saber quién (detectado dentro del lote) → «Otra persona ha cambiado esto.»', () => {
    const e = errorDeRespuesta(409, { ok: false, error: 'Otra persona ha cambiado esto mientras lo editabas. Recarga para ver los cambios.' })
    expect(e.tipo).toBe('conflicto')
    expect(textoConflicto(e, { nombres: { x: 'X' } })).toBe('Otra persona ha cambiado esto.')
  })
  it('otros 409 («ya hay otra página con esa dirección») → rechazo con el texto de la API', () => {
    const e = errorDeRespuesta(409, { ok: false, error: 'Ya hay otra página con esa dirección.' })
    expect(e).toMatchObject({ tipo: 'rechazo', message: 'Ya hay otra página con esa dirección.' })
  })
  it('400 → errores por campo', async () => {
    const api = crearCliente({ fetch: simulado(400, { ok: false, error: 'Hay datos que no son válidos.', errores: [{ campo: 'content.titulo.es', mensaje: 'Es demasiado largo.' }, { campo: 'design.fondo', mensaje: 'Opción no válida.' }, { campo: 'content.titulo.es', mensaje: 'Otra cosa.' }, { nada: 1 }] }).f })
    const e = await atrapar(api.post('/x', {}))
    expect(e.tipo).toBe('validacion')
    expect(e.message).toBe(TEXTOS.validacion)
    expect(e.porCampo).toEqual({ 'content.titulo.es': 'Es demasiado largo. Otra cosa.', 'design.fondo': 'Opción no válida.' })
  })
  it('400 con un motivo concreto lo enseña tal cual', () => {
    expect(errorDeRespuesta(400, { ok: false, error: 'El idioma por defecto no se puede apagar.' }).message).toBe('El idioma por defecto no se puede apagar.')
  })
  it('404 → no encontrado', () => {
    expect(errorDeRespuesta(404, { ok: false, error: 'No encontrado.' })).toMatchObject({ tipo: 'no_encontrado', message: TEXTOS.noEncontrado })
  })
  it.each([500, 502, 503])('%i → mensaje genérico de error del servidor (sin detalles internos)', async (status) => {
    const api = crearCliente({ fetch: simulado(status, undefined, { texto: '<html>Bad gateway</html>' }).f })
    const e = await atrapar(api.get('/paginas'))
    expect(e).toMatchObject({ tipo: 'servidor', message: TEXTOS.servidor })
  })
  it('sin conexión → error de red', async () => {
    const api = crearCliente({ fetch: async () => { throw new TypeError('Failed to fetch') } })
    const e = await atrapar(api.get('/paginas'))
    expect(e).toMatchObject({ tipo: 'red', message: TEXTOS.red })
  })
  it('una respuesta 200 que no es JSON de la API → error claro', async () => {
    const api = crearCliente({ fetch: simulado(200, undefined, { texto: '<!doctype html>' }).f })
    expect((await atrapar(api.get('/paginas'))).tipo).toBe('servidor')
  })
  it('erroresPorCampo ignora lo que no tiene forma de error', () => {
    expect(erroresPorCampo([null, { campo: 1 }, { campo: 'a', mensaje: 'b' }])).toEqual({ a: 'b' })
  })
})

describe('Cliente contra la API real (de principio a fin)', () => {
  beforeEach(cargarDatos)

  const cliente = (o = {}) => crearCliente({ fetch: fetchDelNavegador(o) })

  it('lee y guarda: la API acepta las cabeceras del cliente (regla 4) y el updated_at (regla 7)', async () => {
    const api = cliente()
    const { colores } = await api.get('/marca/colores')
    const lima = colores.find((c) => c.key === 'lima')
    const r = await api.guardar('/marca/colores/lima', { value: '#88ee00' }, lima.updated_at)
    expect(r.color.value).toBe('#88EE00')
    // Con la versión ya vieja: 409 con quién lo cambió.
    const e = await atrapar(api.guardar('/marca/colores/lima', { value: '#77DD00' }, lima.updated_at))
    expect(e.tipo).toBe('conflicto')
    expect((await first(`SELECT value FROM brand_tokens WHERE key = 'lima'`)).value).toBe('#88EE00')
  })
  it('un 409 de una sección dice quién la cambió', async () => {
    const api = cliente()
    const { pagina } = await api.get('/paginas/pag_nosotros')
    const s = pagina.secciones.find((x) => x.type !== 'bloque_global')
    await env.DB.prepare(`UPDATE page_sections SET hidden = 1, updated_by = 'mireia@outstand.test' WHERE id = ?`).bind(s.id).run()
    const e = await atrapar(api.guardar(`/secciones/${s.id}`, { hidden: false }, s.updated_at))
    expect(e.tipo).toBe('conflicto')
    expect(e.actual.updated_by).toBe('mireia@outstand.test')
    expect(textoConflicto(e, { nombres: { 'mireia@outstand.test': 'Mireia' }, yo: DEV })).toBe('Mireia ha cambiado esto.')
  })
  it('borrar con el cliente (DELETE con Content-Type) funciona', async () => {
    const api = cliente()
    const { pagina } = await api.get('/paginas/pag_nosotros')
    const r = await api.del(`/secciones/${pagina.secciones.at(-1).id}`)
    expect(r.ok).toBe(true)
  })
  it('los errores 400 de la API caen en los mismos campos que dibuja el formulario', async () => {
    const api = cliente()
    const { pagina } = await api.get('/paginas/pag_stands')
    const s = pagina.secciones.find((x) => x.type === 'tarjetas')
    const contenido = structuredClone(s.content)
    contenido.tarjetas[0].titulo = { es: 'x'.repeat(500) }
    contenido.boton = { tipo: 'url', url: 'javascript:alert(1)' }
    const e = await atrapar(api.guardar(`/secciones/${s.id}`, { content: contenido, design: { ...s.design, fondo: 'morado' } }, s.updated_at))
    expect(e.tipo).toBe('validacion')
    const nodos = describir(esquemaDe('tarjetas').contenido, contenido, { prefijo: 'content' })
    const tarjetas = nodos.find((n) => n.clave === 'tarjetas')
    const titulo = tarjetas.elementos[0].hijos.find((n) => n.clave === 'titulo')
    expect(e.porCampo[titulo.rutaIdioma]).toMatch(/demasiado largo/)
    const boton = nodos.find((n) => n.clave === 'boton')
    expect(Object.keys(e.porCampo).some((c) => c.startsWith(`${boton.ruta}.`))).toBe(true)
    const diseno = describir(esquemaDe('tarjetas').diseno, {}, { prefijo: 'design' })
    expect(e.porCampo[diseno.find((n) => n.clave === 'fondo').ruta]).toMatch(/Opción no válida/)
  })
  it('sin la cabecera Origin del navegador, la API rechaza la escritura (y el cliente lo trata como sin acceso)', async () => {
    // Un «navegador» que no pusiera Origin: la API responde 403 (regla 4).
    const f = (url, o) => ejecutar(new Request(new URL(url, 'http://localhost:8788'), { method: o.method, headers: new Headers(o.headers), body: o.body }))
    const alSinAcceso = vi.fn()
    const api = crearCliente({ fetch: f, alSinAcceso })
    const e = await atrapar(api.post('/paginas', { plantilla: 'pagina', internal_name: 'X' }))
    expect(e).toMatchObject({ tipo: 'sin_acceso', status: 403 })
    expect(alSinAcceso).toHaveBeenCalled()
    expect((await first(`SELECT count(*) AS n FROM pages WHERE internal_name = 'X'`)).n).toBe(0)
  })
  it('fuera de local y sin entrar por Access: 401 → «Acceso no autorizado»', async () => {
    const api = crearCliente({ fetch: fetchDelNavegador({ origen: ORIGEN_PRUEBAS, entorno: ENTORNO_PRUEBAS }) })
    const e = await atrapar(api.get('/yo'))
    expect(e).toMatchObject({ tipo: 'sin_acceso', status: 401, message: 'Acceso no autorizado.' })
  })
})
