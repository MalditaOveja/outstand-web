// Pruebas de seguridad de la API del panel (especificación §13.3 y §13.8).
// Cada bloque corresponde a una regla del §13.3. Al final, apuntadas como
// PENDIENTES («todo»), las del §13.8 que dependen de fases posteriores.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { api, get, post, put, cargarDatos, lineasRegistro, DEV } from './ayuda/api.js'
import { ENTORNO_PRUEBAS, ORIGEN_PRUEBAS, EQUIPO, AUD, URL_CLAVES, crearClave, firmar, datosToken, sinFirma, servirClaves } from './ayuda/jwt.js'
import { verificarTokenAccess, normalizarEquipo, _vaciarCacheClaves } from '../src/server/access.js'
import { first, all } from './ayuda/db.js'
import { subir, formulario, archivo, bytesDe, fotoValida } from './ayuda/medios.js'

const SILVANA = 'silvana@outstand.test'
let clave
let estadoClaves
let espia

/** Petición en el entorno de pruebas (con Access) con el token indicado. */
const conToken = (metodo, ruta, token, o = {}) =>
  api(metodo, ruta, { ...o, origen: o.origen ?? ORIGEN_PRUEBAS, entorno: { ...ENTORNO_PRUEBAS, ...o.entorno }, cabeceras: { ...(token ? { 'Cf-Access-Jwt-Assertion': token } : {}), ...o.cabeceras } })

beforeEach(async () => {
  await cargarDatos()
  await env.DB.prepare(`INSERT INTO admins (email, name) VALUES (?, 'Silvana')`).bind(SILVANA).run()
  _vaciarCacheClaves()
  clave ??= await crearClave('clave-1')
  estadoClaves = { claves: [clave], caido: false }
  espia = servirClaves(estadoClaves)
})
afterEach(() => vi.restoreAllMocks())

describe('Regla 1 · token de Cloudflare Access', () => {
  it('con un token válido, la API responde', async () => {
    const r = await conToken('GET', '/yo', await firmar(clave))
    expect(r.status).toBe(200)
    expect(r.cuerpo.email).toBe(SILVANA)
    expect(espia).toHaveBeenCalledWith(URL_CLAVES, expect.anything())
  })
  it('sin token: 401', async () => {
    const r = await conToken('GET', '/paginas', null)
    expect(r.status).toBe(401)
    expect(r.cuerpo).toEqual({ ok: false, error: 'Tienes que entrar para usar el panel.' })
  })
  it('token caducado: 401', async () => {
    const ahora = Math.floor(Date.now() / 1000)
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ exp: ahora - 3600 })))).status).toBe(401)
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ exp: undefined })))).status).toBe(401)
  })
  it('token que aún no es válido (nbf en el futuro): 401', async () => {
    const ahora = Math.floor(Date.now() / 1000)
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ nbf: ahora + 3600 })))).status).toBe(401)
  })
  it('token mal firmado (otra clave con el mismo kid): 401', async () => {
    const impostora = await crearClave('clave-1')
    expect((await conToken('GET', '/yo', await firmar(impostora))).status).toBe(401)
  })
  it('token manipulado después de firmarlo: 401', async () => {
    const [c, , f] = (await firmar(clave)).split('.')
    const otro = btoa(JSON.stringify(datosToken({ email: DEV }))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect((await conToken('GET', '/yo', `${c}.${otro}.${f}`)).status).toBe(401)
  })
  it('token de otra aplicación (aud): 401', async () => {
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ aud: ['otra-aplicacion'] })))).status).toBe(401)
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ aud: undefined })))).status).toBe(401)
  })
  it('token de otro equipo (iss): 401', async () => {
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ iss: 'https://otro.cloudflareaccess.com' })))).status).toBe(401)
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ iss: `http://${EQUIPO}` })))).status).toBe(401)
  })
  it('token sin firma (alg «none») o con otro algoritmo: 401', async () => {
    expect((await conToken('GET', '/yo', sinFirma(datosToken(), 'clave-1'))).status).toBe(401)
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken(), { alg: 'HS256' }))).status).toBe(401)
  })
  it('token con un kid que no está entre las claves del equipo: 401', async () => {
    const desconocida = await crearClave('clave-desconocida')
    expect((await conToken('GET', '/yo', await firmar(desconocida))).status).toBe(401)
  })
  it('basura en la cabecera: 401', async () => {
    for (const t of ['x', 'a.b.c', 'a.b', '....', `${'a'.repeat(9000)}.b.c`, 'eyJhbGciOiJSUzI1NiJ9.e30.']) {
      expect((await conToken('GET', '/yo', t)).status, t.slice(0, 20)).toBe(401)
    }
  })
  it('si Access no responde al pedir las claves: 401 (no 500)', async () => {
    estadoClaves.caido = true
    expect((await conToken('GET', '/yo', await firmar(clave))).status).toBe(401)
  })
  it('cuando Cloudflare rota las claves, la API descarga las nuevas (busca por kid)', async () => {
    expect((await conToken('GET', '/yo', await firmar(clave))).status).toBe(200)
    const nueva = await crearClave('clave-2')
    estadoClaves.claves = [clave, nueva]
    // La caché aún no tiene «clave-2»: se vuelve a descargar (respetando la espera mínima).
    const ahora = Date.now()
    const r = await verificarTokenAccess(await firmar(nueva), { equipo: EQUIPO, aud: AUD, ahoraMs: ahora + 31_000 })
    expect(r.ok).toBe(true)
  })
  it('un kid desconocido no provoca descargas sin límite (como mucho una cada 30 s)', async () => {
    const desconocida = await crearClave('clave-x')
    const ahora = Date.now()
    await verificarTokenAccess(await firmar(clave), { equipo: EQUIPO, aud: AUD, ahoraMs: ahora })
    const antes = espia.mock.calls.length
    for (let i = 0; i < 5; i++) await verificarTokenAccess(await firmar(desconocida), { equipo: EQUIPO, aud: AUD, ahoraMs: ahora + i })
    expect(espia.mock.calls.length).toBe(antes)
  })
  it('el dominio del equipo debe ser *.cloudflareaccess.com (si no, 503)', async () => {
    expect(normalizarEquipo('https://Outstand.cloudflareaccess.com/')).toBe('outstand.cloudflareaccess.com')
    for (const malo of ['evil.com', 'outstand.cloudflareaccess.com.evil.com', 'https://evil.com/cloudflareaccess.com', '']) expect(normalizarEquipo(malo)).toBeNull()
    const r = await conToken('GET', '/yo', await firmar(clave), { entorno: { ACCESS_TEAM_DOMAIN: 'evil.com' } })
    expect(r.status).toBe(503)
    expect(espia).not.toHaveBeenCalled()
  })
})

describe('Regla 2 · lista de administradoras', () => {
  it('un correo que no está en «admins»: 403', async () => {
    const r = await conToken('GET', '/yo', await firmar(clave, datosToken({ email: 'otra@persona.com' })))
    expect(r.status).toBe(403)
    expect(r.cuerpo.error).toBe('Acceso no autorizado.')
  })
  it('una administradora desactivada: 403', async () => {
    await env.DB.prepare(`UPDATE admins SET active = 0 WHERE email = ?`).bind(SILVANA).run()
    expect((await conToken('GET', '/yo', await firmar(clave))).status).toBe(403)
  })
  it('el correo se compara en minúsculas', async () => {
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ email: 'Silvana@Outstand.TEST' })))).status).toBe(200)
  })
  it('un token sin correo (p. ej. de servicio): 403', async () => {
    expect((await conToken('GET', '/yo', await firmar(clave, datosToken({ email: undefined, common_name: 'servicio' })))).status).toBe(403)
  })
  it('se anota el último acceso como mucho una vez por hora (y queda en el registro)', async () => {
    const token = await firmar(clave)
    await conToken('GET', '/yo', token)
    const primero = (await first(`SELECT last_seen_at FROM admins WHERE email = ?`, SILVANA)).last_seen_at
    expect(primero).toBeTruthy()
    await conToken('GET', '/yo', token)
    expect((await first(`SELECT last_seen_at FROM admins WHERE email = ?`, SILVANA)).last_seen_at).toBe(primero)
    expect(await lineasRegistro('acceso')).toBe(1)
    await env.DB.prepare(`UPDATE admins SET last_seen_at = '2000-01-01T00:00:00.000Z' WHERE email = ?`).bind(SILVANA).run()
    await conToken('GET', '/yo', token)
    expect((await first(`SELECT last_seen_at FROM admins WHERE email = ?`, SILVANA)).last_seen_at).not.toBe('2000-01-01T00:00:00.000Z')
    expect(await lineasRegistro('acceso')).toBe(2)
  })
  it('anotar el acceso no cuenta como «cambios sin publicar»', async () => {
    await env.DB.prepare(`UPDATE site_state SET last_change_at = '2000-01-01T00:00:00.000Z'`).run()
    await conToken('GET', '/yo', await firmar(clave))
    expect((await first(`SELECT last_change_at FROM site_state`)).last_change_at).toBe('2000-01-01T00:00:00.000Z')
  })
})

describe('Regla 3 · cerrada también en *.pages.dev', () => {
  it('en outstand-web.pages.dev (sin Access delante) sigue pidiendo un token válido', async () => {
    for (const origen of ['https://outstand-web.pages.dev', 'https://abc123.outstand-web.pages.dev', 'https://outstandesign.com']) {
      expect((await conToken('GET', '/paginas', null, { origen })).status, origen).toBe(401)
      expect((await conToken('GET', '/paginas', 'falso', { origen })).status, origen).toBe(401)
      expect((await conToken('GET', '/yo', await firmar(clave), { origen })).status, origen).toBe(200)
    }
  })
})

describe('Regla 4 · escrituras solo desde el propio panel', () => {
  const guardarColor = async (cabeceras, origen) => {
    const { updated_at } = await first(`SELECT updated_at FROM brand_tokens WHERE key = 'lima'`)
    return put('/marca/colores/lima', { value: '#88EE00', updated_at }, { cabeceras, origen })
  }
  it('con Origin propio, X-Outstand-Panel: 1 y Content-Type: application/json, se guarda', async () => {
    expect((await guardarColor({})).status).toBe(200)
  })
  it('sin X-Outstand-Panel: 403', async () => {
    expect((await guardarColor({ 'X-Outstand-Panel': null })).status).toBe(403)
    expect((await guardarColor({ 'X-Outstand-Panel': '0' })).status).toBe(403)
  })
  it('con Origin de otra web o sin Origin: 403', async () => {
    expect((await guardarColor({ Origin: 'https://otra-web.com' })).status).toBe(403)
    expect((await guardarColor({ Origin: 'http://localhost:5173' })).status).toBe(403)
    expect((await guardarColor({ Origin: 'null' })).status).toBe(403)
    expect((await guardarColor({ Origin: null })).status).toBe(403)
  })
  it('con otro Content-Type (formularios de otra web): 403', async () => {
    for (const tipo of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', null]) {
      expect((await guardarColor({ 'Content-Type': tipo })).status, String(tipo)).toBe(403)
    }
    expect((await guardarColor({ 'Content-Type': 'application/json; charset=utf-8' })).status).toBe(200)
  })
  it('lo rechazado no ha cambiado nada', async () => {
    await guardarColor({ 'X-Outstand-Panel': null })
    expect((await first(`SELECT value FROM brand_tokens WHERE key = 'lima'`)).value).toBe('#99FF00')
  })
  it('también en el entorno de pruebas, con token válido', async () => {
    const token = await firmar(clave)
    const { updated_at } = await first(`SELECT updated_at FROM brand_tokens WHERE key = 'lima'`)
    const cuerpo = { value: '#88EE00', updated_at }
    expect((await conToken('PUT', '/marca/colores/lima', token, { cuerpo, cabeceras: { Origin: 'https://otra-web.com' } })).status).toBe(403)
    expect((await conToken('PUT', '/marca/colores/lima', token, { cuerpo })).status).toBe(200)
  })
  it('PATCH y DELETE también son escrituras', async () => {
    expect((await api('DELETE', '/mensajes/abc', { cabeceras: { 'X-Outstand-Panel': null } })).status).toBe(403)
    expect((await api('PATCH', '/paginas/pag_stands', { cabeceras: { Origin: 'https://otra-web.com' } })).status).toBe(403)
  })
  it('las lecturas no necesitan esas cabeceras; otros métodos: 405', async () => {
    expect((await get('/paginas')).status).toBe(200)
    expect((await api('OPTIONS', '/paginas')).status).toBe(405)
  })
})

describe('Regla 5 · validación de todo lo que se guarda', () => {
  const seccion = async () => first(`SELECT id, updated_at FROM page_sections WHERE page_id = 'pag_stands' AND type = 'texto' ORDER BY sort_order LIMIT 1`)
  it('un campo desconocido: 400', async () => {
    const s = await seccion()
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { titulo: { es: 'x' }, inventado: 1 } })
    expect(r.status).toBe(400)
    expect(r.cuerpo.errores).toEqual([{ campo: 'content.inventado', mensaje: 'Campo desconocido.' }])
    expect((await put(`/secciones/${s.id}`, { updated_at: s.updated_at, color: 'rojo' })).status).toBe(400)
  })
  it('un texto demasiado largo: 400', async () => {
    const s = await seccion()
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { titulo: { es: 'x'.repeat(5000) } } })
    expect(r.status).toBe(400)
  })
  it('HTML con <script> o javascript: se guarda saneado', async () => {
    const s = await seccion()
    const r = await put(`/secciones/${s.id}`, {
      updated_at: s.updated_at,
      content: { texto: { es: '<p>Hola<script>alert(1)</script> <a href="javascript:alert(1)">clic</a> <img src=x onerror=alert(1)></p>' } },
    })
    expect(r.status).toBe(200)
    expect(r.cuerpo.seccion.content.texto.es).toBe('<p>Hola clic </p>')
    const guardado = (await first(`SELECT content FROM page_sections WHERE id = ?`, s.id)).content
    expect(guardado).not.toMatch(/script|javascript|onerror/i)
  })
  it('una imagen o una página que no existen: 400', async () => {
    const s = await seccion()
    expect((await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { texto: { es: '<p>x</p>' }, boton: { tipo: 'pagina', page_id: 'pag_inexistente' } } })).status).toBe(400)
    const img = await first(`SELECT id, updated_at FROM page_sections WHERE type = 'imagen_ancha' LIMIT 1`)
    expect((await put(`/secciones/${img.id}`, { updated_at: img.updated_at, content: { imagen: { media: 'ffffffffffffffffffffffffffffffff' } } })).status).toBe(400)
  })
  it('un cuerpo que no es JSON o no es un objeto: 400', async () => {
    expect((await api('POST', '/paginas', { crudo: '{no es json' })).status).toBe(400)
    expect((await api('POST', '/paginas', { crudo: '[1,2]' })).status).toBe(400)
    expect((await api('POST', '/paginas', { crudo: '"texto"' })).status).toBe(400)
  })
  it('un cuerpo de más de 1 MB: 413', async () => {
    expect((await api('POST', '/paginas', { crudo: JSON.stringify({ x: 'a'.repeat(1_100_000) }) })).status).toBe(413)
  })
})

describe('Regla 6 · SQL siempre con parámetros', () => {
  it("un texto con comillas y '; DROP TABLE pages; -- se guarda tal cual, como texto", async () => {
    const malicioso = `O'Reilly "comillas" '; DROP TABLE pages; --`
    const p = await first(`SELECT updated_at FROM pages WHERE id = 'pag_nosotros'`)
    const r = await put('/paginas/pag_nosotros', { updated_at: p.updated_at, internal_name: malicioso, title: { es: malicioso } })
    expect(r.status).toBe(200)
    expect((await first(`SELECT internal_name FROM pages WHERE id = 'pag_nosotros'`)).internal_name).toBe(malicioso)
    expect((await first(`SELECT count(*) AS n FROM pages`)).n).toBe(24)
  })
  it('un id con trucos de SQL en la dirección no llega a la base de datos: 404', async () => {
    for (const id of ["pag_stands' OR '1'='1", 'pag_stands;DROP', '..%2f..%2fadmins', 'PAG_STANDS']) {
      expect((await get(`/paginas/${encodeURIComponent(id)}`)).status, id).toBe(404)
    }
    expect((await first(`SELECT count(*) AS n FROM pages`)).n).toBe(24)
  })
})

describe('Regla 7 · dos personas a la vez', () => {
  it('guardar con un updated_at antiguo: 409, y no se cambia nada', async () => {
    const s = await first(`SELECT id, updated_at, content FROM page_sections WHERE page_id = 'pag_inicio' AND type = 'texto'`)
    const primera = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { texto: { es: '<p>Mireia</p>' } } })
    expect(primera.status).toBe(200)
    const segunda = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { texto: { es: '<p>Silvana</p>' } } })
    expect(segunda.status).toBe(409)
    expect(segunda.cuerpo.error).toMatch(/Otra persona ha cambiado esto/)
    expect(segunda.cuerpo).toMatchObject({ updated_at: primera.cuerpo.seccion.updated_at, updated_by: DEV }) // para «Mireia ha cambiado esta sección»
    expect(JSON.parse((await first(`SELECT content FROM page_sections WHERE id = ?`, s.id)).content).texto.es).toBe('<p>Mireia</p>')
  })
  it('sin updated_at: 400', async () => {
    const r = await put('/paginas/pag_stands', { internal_name: 'Stands' })
    expect(r.status).toBe(400)
    expect(r.cuerpo.errores[0].campo).toBe('updated_at')
  })
  it('vale para páginas, bloques, ajustes, colores, idiomas y legal', async () => {
    const casos = [
      ['/paginas/pag_stands', { internal_name: 'X' }],
      ['/bloques/blq_cifras', { name: 'X' }],
      ['/ajustes/contacto', { value: { correo: 'x@y.com' } }],
      ['/marca/colores/lima', { value: '#000000' }],
      ['/idiomas/en', { enabled: true }],
      ['/legal/paginas/aviso_legal', { title: { es: 'X' } }],
    ]
    for (const [ruta, cuerpo] of casos) {
      expect((await put(ruta, { ...cuerpo, updated_at: '2000-01-01T00:00:00.000Z' })).status, ruta).toBe(409)
    }
  })
})

describe('Regla 8 · cada escritura queda en el registro de actividad', () => {
  it('quién, qué y cuándo, sin datos personales', async () => {
    const antes = await lineasRegistro()
    const p = await first(`SELECT updated_at FROM pages WHERE id = 'pag_nosotros'`)
    await put('/paginas/pag_nosotros', { updated_at: p.updated_at, visible: false })
    expect(await lineasRegistro()).toBe(antes + 1)
    const linea = await first(`SELECT * FROM audit_log WHERE action <> 'acceso' ORDER BY id DESC LIMIT 1`)
    expect(linea).toMatchObject({ actor: DEV, action: 'editar', entity: 'pagina', entity_id: 'pag_nosotros' })
    expect(JSON.parse(linea.detail)).toEqual({ campos: ['visible'] })
    expect(linea.at).toMatch(/^\d{4}-\d\d-\d\dT/)
  })
  it('una escritura rechazada no deja línea', async () => {
    const antes = await lineasRegistro()
    await put('/paginas/pag_nosotros', { updated_at: 'viejo', visible: false })
    await put('/paginas/pag_nosotros', { inventado: 1 })
    expect(await lineasRegistro()).toBe(antes)
  })
})

describe('Regla 9 · errores genéricos', () => {
  it('un fallo interno responde 500 sin detalles de la base de datos', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {})
    await env.DB.prepare(`DROP TABLE page_sections`).run()
    const r = await get('/paginas')
    expect(r.status).toBe(500)
    expect(JSON.stringify(r.cuerpo)).not.toMatch(/page_sections|SQLITE|D1_ERROR|no such table/i)
    expect(r.cuerpo).toEqual({ ok: false, error: 'Se ha producido un error. Inténtalo de nuevo más tarde.' })
    expect(consola).toHaveBeenCalled() // el detalle sí queda en los registros
  })
  it('un rechazo de la base de datos se traduce a un mensaje para el panel', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const p = await first(`SELECT updated_at FROM pages WHERE id = 'pag_nosotros'`)
    const r = await put('/paginas/pag_nosotros', { updated_at: p.updated_at, slug: { es: 'stands' } })
    expect(r.status).toBe(409)
    expect(r.cuerpo.error).toBe('Ya hay otra página con esa dirección.')
  })
  it('las respuestas llevan las cabeceras de seguridad y no se guardan en caché', async () => {
    const r = await get('/paginas')
    expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(r.headers.get('X-Frame-Options')).toBe('DENY')
    expect(r.headers.get('Cache-Control')).toBe('no-store')
  })
})

describe('Regla 10 · identidad de desarrollo solo en local', () => {
  it('con ENVIRONMENT=local, en localhost y en 127.0.0.1, entra la identidad de desarrollo', async () => {
    for (const origen of ['http://localhost:8788', 'http://127.0.0.1:8788']) {
      const r = await get('/yo', { origen })
      expect(r.status, origen).toBe(200)
      expect(r.cuerpo.email).toBe(DEV)
    }
  })
  it('con ENVIRONMENT=local pero en otra dirección (red local, pages.dev): no funciona', async () => {
    for (const origen of ['http://192.168.1.20:8788', 'http://0.0.0.0:8788', 'https://outstand-web.pages.dev', 'http://localhost.evil.com']) {
      const r = await get('/yo', { origen })
      expect(r.status, origen).toBe(503) // sin configuración de Access: cerrada
    }
    // Y con Access configurado, pide token.
    const r = await get('/yo', { origen: 'http://192.168.1.20:8788', entorno: { ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD } })
    expect(r.status).toBe(401)
  })
  it('con ENVIRONMENT distinto de local, la identidad de desarrollo no funciona ni en localhost', async () => {
    for (const ENVIRONMENT of ['pruebas', 'produccion', 'LOCAL', 'local ', '', undefined]) {
      expect((await get('/yo', { entorno: { ENVIRONMENT } })).status, String(ENVIRONMENT)).toBe(503)
      expect((await get('/yo', { entorno: { ENVIRONMENT, ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD } })).status, String(ENVIRONMENT)).toBe(401)
    }
  })
  it('fuera de local, si falta ACCESS_TEAM_DOMAIN o ACCESS_AUD: 503 (nunca abierta)', async () => {
    const token = await firmar(clave)
    expect((await conToken('GET', '/yo', token, { entorno: { ACCESS_AUD: undefined } })).status).toBe(503)
    expect((await conToken('GET', '/yo', token, { entorno: { ACCESS_TEAM_DOMAIN: undefined } })).status).toBe(503)
    expect((await conToken('GET', '/yo', token, { entorno: { ACCESS_AUD: '  ' } })).status).toBe(503)
    expect((await conToken('GET', '/yo', token, { entorno: { ENVIRONMENT: 'produccion', ACCESS_AUD: undefined, ACCESS_TEAM_DOMAIN: undefined } })).status).toBe(503)
  })
  it('en local, la identidad de desarrollo también tiene que estar en «admins»', async () => {
    expect((await get('/yo', { entorno: { DEV_ADMIN_EMAIL: 'otra@persona.com' } })).status).toBe(403)
    await env.DB.prepare(`UPDATE admins SET active = 0 WHERE email = ?`).bind(DEV).run()
    expect((await get('/yo')).status).toBe(403)
  })
  it('en local sin DEV_ADMIN_EMAIL: 503', async () => {
    expect((await get('/yo', { entorno: { DEV_ADMIN_EMAIL: undefined } })).status).toBe(503)
    expect((await get('/yo', { entorno: { DEV_ADMIN_EMAIL: '' } })).status).toBe(503)
  })
  it('en local no se consulta Access', async () => {
    await get('/yo')
    expect(espia).not.toHaveBeenCalled()
  })
})

describe('Regla 11 · lo que la API no ofrece', () => {
  it('no se pueden dar de alta, cambiar ni borrar administradoras', async () => {
    expect((await post('/administradoras', { email: 'intrusa@x.com' })).status).toBe(405)
    expect((await put('/administradoras', { email: 'intrusa@x.com' })).status).toBe(405)
    expect((await api('DELETE', '/administradoras')).status).toBe(405)
    expect((await post('/admins', { email: 'intrusa@x.com' })).status).toBe(404)
    expect(await all(`SELECT email FROM admins ORDER BY email`)).toEqual([{ email: DEV }, { email: SILVANA }])
  })
  it('la lista de administradoras es de solo lectura y no tiene nada secreto', async () => {
    const r = await get('/administradoras')
    expect(r.status).toBe(200)
    expect(Object.keys(r.cuerpo.administradoras[0]).sort()).toEqual(['active', 'created_at', 'email', 'last_seen_at', 'name'])
  })
  it('no hay rutas para SQL libre ni para leer secretos', async () => {
    for (const ruta of ['/sql', '/consulta', '/secretos', '/env', '/config', '/debug']) {
      expect((await get(ruta)).status, ruta).toBe(404)
      expect((await post(ruta, { sql: 'SELECT * FROM admins' })).status, ruta).toBe(404)
    }
  })
  it('una ruta desconocida de /api/admin: 401 sin sesión (no revela nada) y 404 con sesión', async () => {
    expect((await conToken('GET', '/lo-que-sea', null)).status).toBe(401)
    expect((await conToken('GET', '/lo-que-sea', await firmar(clave))).status).toBe(404)
  })
  it('ninguna respuesta enseña las variables del entorno', async () => {
    const r = await get('/yo', { entorno: { ACCESS_AUD: 'secreto-aud', RESEND_API_KEY: 're_secreta' } })
    expect(JSON.stringify(r.cuerpo)).not.toMatch(/secreto-aud|re_secreta/)
  })
})

// ── §13.2: subida de imágenes (fase 3, parte 2; el detalle, en tests/api-medios.test.js) ──
describe('Subida de imágenes (§13.2)', () => {
  it('tipo real por la firma, como máximo 4 MB por archivo, SVG saneado y la clave en R2 la genera la API', async () => {
    const noImagen = await subir(formulario({ title: 'x', width: 480, height: 320 }, { w480: archivo(new TextEncoder().encode('<html>'.padEnd(64))) }))
    expect(noImagen.status).toBe(400)
    const grande = new Uint8Array(4 * 1024 * 1024 + 1)
    grande.set(bytesDe('webp480').subarray(0, 64))
    expect((await subir(formulario({ title: 'x', width: 480, height: 320 }, { w480: archivo(grande) }))).status).toBe(400)
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    expect((await subir(formulario({ title: 'x' }, { svg: archivo(new TextEncoder().encode(svg)) }))).status).toBe(400)
    const bien = await subir(fotoValida(), { cabeceras: {} })
    expect(bien.status).toBe(201)
    expect(bien.cuerpo.medio.variants.map((v) => v.key)).toEqual([`media/${bien.cuerpo.medio.id}/480.webp`, `media/${bien.cuerpo.medio.id}/600.webp`])
    expect((await subir(fotoValida(), { cabeceras: { 'X-Outstand-Panel': null } })).status).toBe(403)
  })
})

// ── §13.8: pruebas que llegan en fases posteriores ──────────────────
// Ya cubiertas en la parte 1 (tests/funciones.test.js): /media/ no lista el
// bucket ni sirve claves fuera de media/; una ruta de /api desconocida da 404.
describe('Pendientes de fases posteriores (§13.8)', () => {
  it.todo('Fase 4 · La instantánea pública no contiene borradores, páginas o secciones ocultas, idiomas apagados, mensajes, suscriptores, administradoras ni registros')
  it.todo('Fase 4 · Segunda publicación antes de 2 minutos: 429')
  it.todo('Fase 4 · El dist/ no contiene ningún secreto ni la URL del Deploy Hook')
  it.todo('Fase 8 · Formulario sin Turnstile, con un token de otro dominio o sin consentimiento: 400')
  it.todo('Fase 8 · Sexto envío del formulario en 10 minutos: 429')
  it.todo('Fase 9 · Newsletter con el módulo apagado: responde que está desactivada; un alta por correo cada 10 minutos')
})
