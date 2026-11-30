// Turno de edición (decisión 30): que dos personas no editen a la vez la
// misma página o el mismo bloque global.
//   PUT    /api/admin/turnos/:tipo/:id         señal (y coger el turno si está suelto)
//   POST   /api/admin/turnos/:tipo/:id/pedir   «Editar yo»
//   DELETE /api/admin/turnos/:tipo/:id         soltar (si alguien lo pidió, pasa a esa persona)
// y la exigencia en todas las rutas que cambian páginas, secciones y bloques.
//
// El reloj es simulado (vi.setSystemTime): el minuto sin señal y los 15 s de
// «Editar yo» se prueban sin esperar.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { api, get, cargarDatos, DEV } from './ayuda/api.js'
import { ENTORNO_PRUEBAS, ORIGEN_PRUEBAS, crearClave, firmar, datosToken, servirClaves } from './ayuda/jwt.js'
import { _vaciarCacheClaves } from '../src/server/access.js'
import { SIN_SENAL_MS, ESPERA_CEDER_MS, RENOVAR_MS, dbConTurno, recursoPagina } from '../src/server/admin/turnos.js'
import { ejecutarLote } from '../src/server/admin/comun.js'

const STANDS = 'pag_stands'
const SECCION = 'pag_stands_s03'
const PRESUPUESTO = 'blq_presupuesto'
const OTRA = 'otra@outstand.local'
const A = 'a'.repeat(32) // pestaña de Desarrollo
const A2 = 'c'.repeat(32) // otra pestaña de Desarrollo
const B = 'b'.repeat(32) // pestaña de Segunda persona
const T0 = Date.parse('2030-03-04T10:42:00.000Z')

const uno = (q, ...b) => env.DB.prepare(q).bind(...b).first()
const sql = (q, ...b) => env.DB.prepare(q).bind(...b).run()

/** Como la segunda identidad de desarrollo (cookie os_identidad_local=2). */
const COMO_OTRA = { entorno: { DEV_ADMIN_2_EMAIL: OTRA }, cabeceras: { Cookie: 'os_identidad_local=2' } }
const comoOtra = (o = {}) => ({ ...o, entorno: { ...COMO_OTRA.entorno, ...o.entorno }, cabeceras: { ...COMO_OTRA.cabeceras, ...o.cabeceras } })

const senal = (token, o = {}, recurso = `pagina/${STANDS}`) => api('PUT', `/turnos/${recurso}`, { ...o, cuerpo: { token } })
const pedir = (token, o = {}, recurso = `pagina/${STANDS}`) => api('POST', `/turnos/${recurso}/pedir`, { ...o, cuerpo: { token } })
const soltar = (token, o = {}, recurso = `pagina/${STANDS}`) => api('DELETE', `/turnos/${recurso}`, { ...o, cuerpo: { token } })
const conTurno = (token, o = {}) => ({ ...o, cabeceras: { ...o.cabeceras, 'X-Outstand-Turno': token } })
const avanzar = (ms) => vi.setSystemTime(Date.now() + ms)
const registrosTurno = async () => (await env.DB.prepare(`SELECT actor, entity_id, detail FROM audit_log WHERE entity = 'turno' ORDER BY id`).all()).results.map((r) => ({ ...r, detail: JSON.parse(r.detail) }))

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
  await cargarDatos()
  await sql(`INSERT INTO admins (email, name) VALUES (?, 'Segunda persona')`, OTRA)
})
afterEach(() => vi.useRealTimers())

describe('migración 0003: tabla edit_turns', () => {
  it('existe, empieza vacía y rechaza datos mal formados', async () => {
    expect((await uno(`SELECT count(*) AS n FROM edit_turns`)).n).toBe(0)
    await expect(sql(`INSERT INTO edit_turns (resource, token, holder, since, last_beat) VALUES ('otra:x', ?, 'a', 'x', 'x')`, A)).rejects.toThrow(/CHECK/)
    await expect(sql(`INSERT INTO edit_turns (resource, token, holder, since, last_beat) VALUES ('pagina:x', 'CORTO', 'a', 'x', 'x')`)).rejects.toThrow(/CHECK/)
  })

  it('no marca «cambios sin publicar» ni cambia el borrador', async () => {
    const antes = (await uno(`SELECT last_change_at FROM site_state`)).last_change_at
    expect((await senal(A)).status).toBe(200)
    expect((await uno(`SELECT last_change_at FROM site_state`)).last_change_at).toBe(antes)
  })
})

describe('dos identidades en local', () => {
  it('con la cookie y DEV_ADMIN_2_EMAIL entra la segunda persona', async () => {
    expect((await get('/yo', COMO_OTRA)).cuerpo).toMatchObject({ email: OTRA, name: 'Segunda persona' })
    expect((await get('/yo')).cuerpo.email).toBe(DEV)
  })

  it('sin DEV_ADMIN_2_EMAIL, la cookie no hace nada', async () => {
    expect((await get('/yo', { cabeceras: { Cookie: 'os_identidad_local=2' } })).cuerpo.email).toBe(DEV)
  })

  it('fuera de localhost o fuera de local, la cookie no da acceso', async () => {
    // Fuera de localhost no hay identidad de desarrollo: sin Access configurado, la API se cierra (503).
    expect((await get('/yo', comoOtra({ origen: 'https://outstand.example' }))).status).toBe(503)
    expect((await get('/yo', comoOtra({ entorno: { ...ENTORNO_PRUEBAS, DEV_ADMIN_2_EMAIL: OTRA }, origen: ORIGEN_PRUEBAS }))).status).toBe(401)
  })
})

describe('coger el turno y la señal', () => {
  it('la primera pestaña que abre la página tiene el turno; la otra persona, no', async () => {
    const a = await senal(A)
    expect(a.status).toBe(200)
    expect(a.cuerpo.turno).toMatchObject({ recurso: `pagina:${STANDS}`, tuyo: true, libre: false, de: { email: DEV, nombre: 'Desarrollo' }, desde: new Date(T0).toISOString() })

    const b = await senal(B, COMO_OTRA)
    expect(b.cuerpo.turno).toMatchObject({ tuyo: false, de: { email: DEV, nombre: 'Desarrollo' }, misma_persona: false, esperando: false })
  })

  it('otra pestaña de la misma persona tampoco lo tiene (el turno es por pestaña)', async () => {
    await senal(A)
    const r = await senal(A2)
    expect(r.cuerpo.turno).toMatchObject({ tuyo: false, misma_persona: true })
  })

  it('la señal se escribe como mucho cada 10 s', async () => {
    await senal(A)
    avanzar(RENOVAR_MS - 1000)
    await senal(A)
    expect((await uno(`SELECT last_beat FROM edit_turns`)).last_beat).toBe(new Date(T0).toISOString())
    avanzar(2000)
    await senal(A)
    expect((await uno(`SELECT last_beat FROM edit_turns`)).last_beat).toBe(new Date(T0 + RENOVAR_MS + 1000).toISOString())
  })

  it('se suelta solo tras 1 minuto sin señal, y lo coge quien lo pida', async () => {
    await senal(A)
    avanzar(SIN_SENAL_MS - 1000)
    expect((await senal(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(false)
    avanzar(1000)
    const b = await senal(B, COMO_OTRA)
    expect(b.cuerpo.turno).toMatchObject({ tuyo: true, de: { email: OTRA, nombre: 'Segunda persona' } })
    // La pestaña que se quedó sin señal ya no lo tiene.
    expect((await senal(A)).cuerpo.turno).toMatchObject({ tuyo: false, de: { email: OTRA } })
  })

  it('con señal cada pocos segundos no se pierde nunca', async () => {
    await senal(A)
    for (let i = 0; i < 30; i++) { avanzar(15_000); await senal(A) }
    expect((await senal(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(false)
  })

  it('una pestaña que perdió la señal y nadie cogió el turno lo recupera sola', async () => {
    await senal(A)
    avanzar(SIN_SENAL_MS + 5000)
    expect((await senal(A)).cuerpo.turno.tuyo).toBe(true)
  })

  it('al soltarlo (cerrar la página o la pestaña) queda libre y lo coge quien mira', async () => {
    await senal(A)
    expect((await senal(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(false)
    const s = await soltar(A)
    expect(s.cuerpo.turno.libre).toBe(true)
    expect((await uno(`SELECT count(*) AS n FROM edit_turns`)).n).toBe(0)
    expect((await senal(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(true)
  })

  it('soltar el de otra pestaña no hace nada', async () => {
    await senal(A)
    await soltar(B, COMO_OTRA)
    expect((await senal(A)).cuerpo.turno.tuyo).toBe(true)
  })

  it('los bloques globales tienen su propio turno', async () => {
    await senal(A)
    const b = await senal(B, COMO_OTRA, `bloque/${PRESUPUESTO}`)
    expect(b.cuerpo.turno).toMatchObject({ recurso: `bloque:${PRESUPUESTO}`, tuyo: true })
    expect((await senal(A, {}, `bloque/${PRESUPUESTO}`)).cuerpo.turno.tuyo).toBe(false)
  })

  it('página o bloque que no existe: 404; tipo o número mal formados: 404 o 400', async () => {
    expect((await senal(A, {}, 'pagina/no_existe')).status).toBe(404)
    expect((await senal(A, {}, 'bloque/no_existe')).status).toBe(404)
    expect((await senal(A, {}, `seccion/${STANDS}`)).status).toBe(404)
    expect((await senal('CORTO')).status).toBe(400)
    expect((await api('PUT', `/turnos/pagina/${STANDS}`, { cuerpo: { token: A, otra: 1 } })).status).toBe(400)
  })

  it('audit_log: queda quién coge el turno (al abrir y al quitárselo a otra), no las señales ni soltarlo', async () => {
    await senal(A)
    avanzar(20_000); await senal(A)
    await soltar(A)
    await senal(B, COMO_OTRA)
    await pedir(A)
    await soltar(B, COMO_OTRA)
    const r = await registrosTurno()
    expect(r).toEqual([
      { actor: DEV, entity_id: `pagina:${STANDS}`, detail: { tomado: true } },
      { actor: OTRA, entity_id: `pagina:${STANDS}`, detail: { tomado: true } },
      { actor: DEV, entity_id: `pagina:${STANDS}`, detail: { tomado: true, quitado_a: OTRA, cedido: true } },
    ])
    expect((await uno(`SELECT action FROM audit_log WHERE entity = 'turno' LIMIT 1`)).action).toBe('editar')
  })
})

describe('«Editar yo»', () => {
  beforeEach(async () => { await senal(A) })

  it('se apunta la petición; quien tiene el turno lo ve en su señal', async () => {
    const p = await pedir(B, COMO_OTRA)
    expect(p.cuerpo.turno).toMatchObject({ tuyo: false, esperando: true })
    const a = await senal(A)
    expect(a.cuerpo.turno).toMatchObject({ tuyo: true, pedido: { email: OTRA, nombre: 'Segunda persona', misma_persona: false } })
  })

  it('al soltarlo (después de guardar lo pendiente), pasa directamente a quien lo pidió', async () => {
    await pedir(B, COMO_OTRA)
    avanzar(3000)
    await soltar(A)
    const b = await pedir(B, COMO_OTRA)
    expect(b.cuerpo.turno).toMatchObject({ tuyo: true, de: { email: OTRA }, desde: new Date(T0 + 3000).toISOString(), esperando: false })
    // La pestaña que lo soltó no lo recupera con su señal.
    expect((await senal(A)).cuerpo.turno).toMatchObject({ tuyo: false, de: { email: OTRA } })
  })

  it('si la otra pestaña no lo suelta en 15 s, pasa igual', async () => {
    await pedir(B, COMO_OTRA)
    avanzar(ESPERA_CEDER_MS - 1000)
    await senal(A) // sigue dando señal, pero no lo suelta
    expect((await pedir(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(false)
    avanzar(1000)
    expect((await pedir(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(true)
    const ultimo = (await registrosTurno()).at(-1)
    expect(ultimo).toEqual({ actor: OTRA, entity_id: `pagina:${STANDS}`, detail: { tomado: true, quitado_a: DEV, sin_respuesta: true } })
  })

  it('pedirlo otra vez no reinicia los 15 s', async () => {
    await pedir(B, COMO_OTRA)
    avanzar(10_000); await pedir(B, COMO_OTRA)
    avanzar(6000)
    expect((await pedir(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(true)
  })

  it('si está libre, «Editar yo» lo coge al momento', async () => {
    await soltar(A)
    expect((await pedir(B, COMO_OTRA)).cuerpo.turno.tuyo).toBe(true)
  })

  it('desde otra pestaña de la misma persona («Editar aquí») funciona igual', async () => {
    await pedir(A2)
    expect((await senal(A)).cuerpo.turno.pedido).toMatchObject({ email: DEV, misma_persona: true })
    await soltar(A)
    expect((await pedir(A2)).cuerpo.turno.tuyo).toBe(true)
  })

  it('si quien lo pidió cierra su editor, la petición se olvida', async () => {
    await pedir(B, COMO_OTRA)
    await soltar(B, COMO_OTRA)
    expect((await senal(A)).cuerpo.turno.pedido).toBeNull()
    await soltar(A)
    expect((await uno(`SELECT count(*) AS n FROM edit_turns`)).n).toBe(0)
  })
})

describe('la API rechaza los cambios sin turno', () => {
  // Todas las rutas que cambian una página, sus secciones o un bloque global.
  const RUTAS = [
    ['PUT', `/paginas/${STANDS}`],
    ['DELETE', `/paginas/${STANDS}`],
    ['POST', `/paginas/${STANDS}/descartar`],
    ['POST', `/paginas/${STANDS}/secciones`],
    ['PUT', `/paginas/${STANDS}/secciones/orden`],
    ['PUT', `/secciones/${SECCION}`],
    ['DELETE', `/secciones/${SECCION}`],
    ['POST', `/secciones/${SECCION}/duplicar`],
    ['POST', `/secciones/${SECCION}/convertir-en-bloque`],
    ['POST', `/secciones/${SECCION}/desvincular`],
  ]

  it.each(RUTAS)('%s %s: 409 con el mensaje claro y nada cambia', async (metodo, ruta) => {
    await senal(B, COMO_OTRA)
    const antes = await uno(`SELECT (SELECT group_concat(id || updated_at || sort_order) FROM page_sections WHERE page_id = ?1) AS s, (SELECT updated_at FROM pages WHERE id = ?1) AS p`, STANDS)
    for (const o of [{}, conTurno(A)]) {
      const r = await api(metodo, ruta, { ...o, cuerpo: {} })
      expect(r.status).toBe(409)
      expect(r.cuerpo).toMatchObject({ ok: false, codigo: 'sin_turno', recurso: `pagina:${STANDS}`, de: { email: OTRA, nombre: 'Segunda persona' }, misma_persona: false })
      expect(r.cuerpo.error).toBe('Segunda persona está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».')
    }
    expect(await uno(`SELECT (SELECT group_concat(id || updated_at || sort_order) FROM page_sections WHERE page_id = ?1) AS s, (SELECT updated_at FROM pages WHERE id = ?1) AS p`, STANDS)).toEqual(antes)
  })

  it('copiar una sección a una página que otra persona está editando: 409', async () => {
    await senal(B, COMO_OTRA)
    const r = await api('POST', `/secciones/pag_retail_s03/copiar`, { cuerpo: { page_id: STANDS } })
    expect(r.status).toBe(409)
    expect(r.cuerpo.codigo).toBe('sin_turno')
  })

  it.each([['PUT'], ['DELETE']])('%s de un bloque global que otra persona está editando: 409', async (metodo) => {
    await senal(B, COMO_OTRA, `bloque/${PRESUPUESTO}`)
    const r = await api(metodo, `/bloques/${PRESUPUESTO}`, { cuerpo: {} })
    expect(r.status).toBe(409)
    expect(r.cuerpo).toMatchObject({ codigo: 'sin_turno', recurso: `bloque:${PRESUPUESTO}` })
    expect(r.cuerpo.error).toBe('Segunda persona está editando «Presupuesto». Para cambiarlo, ábrelo y pulsa «Editar yo».')
  })

  it('desde otra pestaña de la misma persona, el mensaje lo dice', async () => {
    await senal(A)
    const r = await api('PUT', `/secciones/${SECCION}`, conTurno(A2, { cuerpo: {} }))
    expect(r.status).toBe(409)
    expect(r.cuerpo).toMatchObject({ codigo: 'sin_turno', misma_persona: true })
    expect(r.cuerpo.error).toBe('Ya estás editando «Stands» en otra pestaña. Haz el cambio allí, o pulsa «Editar aquí» en esta.')
  })

  it('con el turno, el cambio se guarda', async () => {
    await senal(A)
    const s = await uno(`SELECT content, updated_at FROM page_sections WHERE id = ?`, SECCION)
    const content = JSON.parse(s.content)
    content.titulo = { ...content.titulo, es: 'Título con turno' }
    const r = await api('PUT', `/secciones/${SECCION}`, conTurno(A, { cuerpo: { content, updated_at: s.updated_at } }))
    expect(r.status).toBe(200)
    expect(JSON.parse((await uno(`SELECT content FROM page_sections WHERE id = ?`, SECCION)).content).titulo.es).toBe('Título con turno')
  })

  it('si nadie tiene la página abierta, el cambio pasa (p. ej. desde Páginas)', async () => {
    const s = await uno(`SELECT updated_at FROM page_sections WHERE id = ?`, SECCION)
    expect((await api('PUT', `/secciones/${SECCION}`, { cuerpo: { hidden: true, updated_at: s.updated_at } })).status).toBe(200)
    // También si el turno lleva 1 minuto sin señal.
    await senal(B, COMO_OTRA)
    avanzar(SIN_SENAL_MS)
    const s2 = await uno(`SELECT updated_at FROM page_sections WHERE id = ?`, SECCION)
    expect((await api('PUT', `/secciones/${SECCION}`, { cuerpo: { hidden: false, updated_at: s2.updated_at } })).status).toBe(200)
  })

  it('el turno de otra página no impide nada aquí; ordenar Páginas no exige turno', async () => {
    await senal(B, COMO_OTRA, 'pagina/pag_retail')
    const s = await uno(`SELECT updated_at FROM page_sections WHERE id = ?`, SECCION)
    expect((await api('PUT', `/secciones/${SECCION}`, { cuerpo: { hidden: true, updated_at: s.updated_at } })).status).toBe(200)
    await senal(B, COMO_OTRA)
    const orden = (await env.DB.prepare(`SELECT id FROM pages WHERE kind = 'servicio' ORDER BY sort_order`).all()).results.map((p) => p.id)
    expect((await api('PUT', '/paginas/orden', { cuerpo: { parent_id: null, orden: orden } })).status).not.toBe(409)
  })

  it('una cabecera de turno mal formada: 400', async () => {
    expect((await api('PUT', `/secciones/${SECCION}`, conTurno('NO VALE', { cuerpo: {} }))).status).toBe(400)
  })

  it('guarda dentro del lote: si otra pestaña coge el turno entre la comprobación y el lote, no se guarda nada', async () => {
    await senal(A)
    const admin = { email: DEV, name: 'Desarrollo' }
    const db = dbConTurno(env.DB, [recursoPagina(STANDS)], A, admin)
    // Mientras tanto, la otra persona se queda con el turno (p. ej. tras 1 minuto sin señal).
    await sql(`UPDATE edit_turns SET token = ?, holder = ?, last_beat = ?`, B, OTRA, new Date(T0).toISOString())
    const antes = (await uno(`SELECT count(*) AS n FROM audit_log`)).n
    const e = await ejecutarLote(db, [env.DB.prepare(`INSERT INTO audit_log (actor, action, entity) VALUES ('x', 'editar', 'prueba')`)]).catch((x) => x)
    expect(e.status).toBe(409)
    expect(e.extra.codigo).toBe('sin_turno')
    expect((await uno(`SELECT count(*) AS n FROM audit_log`)).n).toBe(antes)
  })
})

describe('solo las administradoras', () => {
  it('sin acceso no se puede ni coger, ni pedir, ni soltar el turno', async () => {
    const fuera = { entorno: { DEV_ADMIN_EMAIL: 'nadie@outstand.local' } }
    expect((await senal(A, fuera)).status).toBe(403)
    expect((await pedir(A, fuera)).status).toBe(403)
    expect((await soltar(A, fuera)).status).toBe(403)
  })

  it('con Access: sin token 401, con un correo que no es administradora 403, con uno que sí 200', async () => {
    _vaciarCacheClaves()
    const clave = await crearClave('k1')
    const espia = servirClaves({ claves: [clave] })
    try {
      const pruebas = (o = {}) => ({ entorno: ENTORNO_PRUEBAS, origen: ORIGEN_PRUEBAS, ...o })
      expect((await senal(A, pruebas())).status).toBe(401)
      const ajeno = await firmar(clave, datosToken({ email: 'intrusa@ejemplo.com' }))
      expect((await senal(A, pruebas({ cabeceras: { 'Cf-Access-Jwt-Assertion': ajeno } }))).status).toBe(403)
      const propio = await firmar(clave, datosToken({ email: DEV }))
      expect((await senal(A, pruebas({ cabeceras: { 'Cf-Access-Jwt-Assertion': propio } }))).status).toBe(200)
    } finally {
      espia.mockRestore()
    }
  })

  it('las escrituras del turno siguen las reglas del panel (Origin y X-Outstand-Panel)', async () => {
    expect((await api('PUT', `/turnos/pagina/${STANDS}`, { cuerpo: { token: A }, cabeceras: { 'X-Outstand-Panel': null } })).status).toBe(403)
    expect((await api('PUT', `/turnos/pagina/${STANDS}`, { cuerpo: { token: A }, origen: 'http://localhost:8788', cabeceras: { Origin: 'https://otra.web' } })).status).toBe(403)
  })
})
