// Turno de edición en el panel (src/admin/turno.js y la cabecera de src/admin/api.js).
// Sin servidor: un cliente de mentira y un reloj simulado. De principio a fin
// con la API de verdad: tests/panel-turno.test.js.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { crearTurno, nuevoToken, rutaTurno, SENAL_MS, TOKEN_PESTANA } from '../../src/admin/turno.js'
import { crearCliente, errorDeRespuesta } from '../../src/admin/api.js'

const TOKEN = 'a'.repeat(32)

/** Reloj de mentira: poner/quitar intervalos y hacerlos saltar a mano. */
function crearReloj() {
  const activos = new Map()
  let n = 0
  return {
    poner: (fn, ms) => { activos.set(++n, { fn, ms }); return n },
    quitar: (id) => activos.delete(id),
    saltar: () => { for (const { fn } of [...activos.values()]) fn() },
    get cuantos() { return activos.size },
  }
}

function crearCliente0({ respuesta = { tuyo: true } } = {}) {
  return {
    put: vi.fn(async (ruta) => ({ ok: true, turno: { recurso: ruta, ...respuesta } })),
    post: vi.fn(async (ruta) => ({ ok: true, turno: { recurso: ruta, tuyo: false, esperando: true } })),
    del: vi.fn(async () => ({ ok: true, turno: { libre: true } })),
    alSalir: vi.fn(async () => ({ ok: true })),
  }
}

const vaciar = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => vi.restoreAllMocks())

describe('número de la pestaña', () => {
  it('32 cifras hexadecimales, distinto cada vez; uno fijo por carga del panel', () => {
    expect(TOKEN_PESTANA).toMatch(/^[0-9a-f]{32}$/)
    const a = nuevoToken()
    expect(a).toMatch(/^[0-9a-f]{32}$/)
    expect(nuevoToken()).not.toBe(a)
  })
  it('ruta de la API', () => {
    expect(rutaTurno('pagina', 'pag_stands')).toBe('/turnos/pagina/pag_stands')
    expect(rutaTurno('bloque', 'blq_cta')).toBe('/turnos/bloque/blq_cta')
  })
})

describe('crearTurno', () => {
  it('al abrir el editor da señal enseguida y después cada 5 s', async () => {
    const cliente = crearCliente0()
    const reloj = crearReloj()
    const alCambiar = vi.fn()
    const t = crearTurno({ cliente, tipo: 'pagina', id: 'pag_stands', token: TOKEN, reloj, alCambiar, ventana: null })
    t.empezar()
    await vaciar()
    expect(cliente.put).toHaveBeenCalledTimes(1)
    expect(cliente.put).toHaveBeenLastCalledWith('/turnos/pagina/pag_stands', { token: TOKEN })
    expect(alCambiar).toHaveBeenLastCalledWith({ recurso: '/turnos/pagina/pag_stands', tuyo: true })
    expect(t.estado).toEqual({ recurso: '/turnos/pagina/pag_stands', tuyo: true })
    expect(SENAL_MS).toBe(5000)
    reloj.saltar(); await vaciar()
    reloj.saltar(); await vaciar()
    expect(cliente.put).toHaveBeenCalledTimes(3)
  })

  it('al cerrar el editor suelta el turno y deja de dar señal', async () => {
    const cliente = crearCliente0()
    const reloj = crearReloj()
    const t = crearTurno({ cliente, tipo: 'bloque', id: 'blq_cifras', token: TOKEN, reloj, ventana: null })
    t.empezar()
    await vaciar()
    await t.terminar()
    expect(cliente.del).toHaveBeenCalledWith('/turnos/bloque/blq_cifras', { token: TOKEN })
    expect(reloj.cuantos).toBe(0)
    await t.senal()
    expect(cliente.put).toHaveBeenCalledTimes(1)
    await t.terminar() // dos veces no hace nada
    expect(cliente.del).toHaveBeenCalledTimes(1)
  })

  it('al cerrar la pestaña o recargar (pagehide) suelta el turno con una petición que sobrevive al cierre', async () => {
    const cliente = crearCliente0()
    const reloj = crearReloj()
    const ventana = new EventTarget()
    const t = crearTurno({ cliente, tipo: 'pagina', id: 'pag_stands', token: TOKEN, reloj, ventana })
    t.empezar()
    await vaciar()
    ventana.dispatchEvent(new Event('pagehide'))
    expect(cliente.alSalir).toHaveBeenCalledWith('DELETE', '/turnos/pagina/pag_stands', { token: TOKEN })
    expect(reloj.cuantos).toBe(0)
    ventana.dispatchEvent(new Event('pagehide'))
    await t.terminar()
    expect(cliente.alSalir).toHaveBeenCalledTimes(1)
    expect(cliente.del).not.toHaveBeenCalled()
  })

  it('al volver a la pestaña da señal enseguida (los temporizadores de las pestañas escondidas van más lentos)', async () => {
    const cliente = crearCliente0()
    const t = crearTurno({ cliente, tipo: 'pagina', id: 'pag_stands', token: TOKEN, reloj: crearReloj(), ventana: null })
    t.empezar()
    await vaciar()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await vaciar()
    expect(cliente.put).toHaveBeenCalledTimes(2)
    await t.terminar()
    document.dispatchEvent(new Event('visibilitychange'))
    await vaciar()
    expect(cliente.put).toHaveBeenCalledTimes(2)
  })

  it('sin conexión no falla: lo intenta en la siguiente señal y conserva el último estado', async () => {
    const cliente = crearCliente0()
    const reloj = crearReloj()
    const t = crearTurno({ cliente, tipo: 'pagina', id: 'pag_stands', token: TOKEN, reloj, ventana: null })
    t.empezar()
    await vaciar()
    cliente.put.mockRejectedValueOnce(new Error('sin red'))
    reloj.saltar(); await vaciar()
    expect(t.estado).toEqual({ recurso: '/turnos/pagina/pag_stands', tuyo: true })
    reloj.saltar(); await vaciar()
    expect(cliente.put).toHaveBeenCalledTimes(3)
    cliente.del.mockRejectedValueOnce(new Error('sin red'))
    await expect(t.terminar()).resolves.toBeUndefined()
  })

  it('nunca hay dos señales a la vez', async () => {
    let soltar
    const cliente = crearCliente0()
    cliente.put.mockImplementationOnce(() => new Promise((r) => { soltar = () => r({ ok: true, turno: { tuyo: true } }) }))
    const reloj = crearReloj()
    const t = crearTurno({ cliente, tipo: 'pagina', id: 'pag_stands', token: TOKEN, reloj, ventana: null })
    t.empezar()
    reloj.saltar(); reloj.saltar()
    expect(cliente.put).toHaveBeenCalledTimes(1)
    soltar(); await vaciar()
    reloj.saltar(); await vaciar()
    expect(cliente.put).toHaveBeenCalledTimes(2)
  })

  it('«Editar yo» pide el turno', async () => {
    const cliente = crearCliente0({ respuesta: { tuyo: false } })
    const alCambiar = vi.fn()
    const t = crearTurno({ cliente, tipo: 'pagina', id: 'pag_stands', token: TOKEN, reloj: crearReloj(), alCambiar, ventana: null })
    const r = await t.pedir()
    expect(cliente.post).toHaveBeenCalledWith('/turnos/pagina/pag_stands/pedir', { token: TOKEN })
    expect(r).toMatchObject({ esperando: true })
    expect(alCambiar).toHaveBeenLastCalledWith(r)
  })
})

describe('cliente de la API', () => {
  function fetchEspia(respuesta = { ok: true }) {
    return vi.fn(async () => new Response(JSON.stringify(respuesta), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  }

  it('cada escritura lleva el número de la pestaña (X-Outstand-Turno); las lecturas, no', async () => {
    const f = fetchEspia()
    const c = crearCliente({ fetch: f, turno: TOKEN })
    await c.get('/paginas')
    await c.guardar('/secciones/x', { hidden: true }, 'v1')
    await c.post('/paginas', {})
    await c.del('/secciones/x')
    const cabeceras = f.mock.calls.map(([, o]) => o.headers['X-Outstand-Turno'])
    expect(cabeceras).toEqual([undefined, TOKEN, TOKEN, TOKEN])
  })

  it('sin número de pestaña, no se manda la cabecera', async () => {
    const f = fetchEspia()
    await crearCliente({ fetch: f }).put('/paginas/orden', {})
    expect(f.mock.calls[0][1].headers).not.toHaveProperty('X-Outstand-Turno')
  })

  it('alSalir: la petición sigue aunque se cierre la pestaña (keepalive)', async () => {
    const f = fetchEspia()
    await crearCliente({ fetch: f, turno: TOKEN }).alSalir('DELETE', '/turnos/pagina/pag_stands', { token: TOKEN })
    const [url, o] = f.mock.calls[0]
    expect(url).toBe('/api/admin/turnos/pagina/pag_stands')
    expect(o).toMatchObject({ method: 'DELETE', keepalive: true })
    expect(o.headers).toMatchObject({ 'X-Outstand-Panel': '1', 'Content-Type': 'application/json' })
  })

  it('un 409 por el turno es su propio tipo de error, con quién lo tiene', () => {
    const e = errorDeRespuesta(409, {
      ok: false, codigo: 'sin_turno', error: 'Mireia está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».',
      recurso: 'pagina:pag_stands', de: { email: 'mireia@outstand.test', nombre: 'Mireia' }, desde: '2030-03-04T10:42:00.000Z', misma_persona: false,
    })
    expect(e.tipo).toBe('sin_turno')
    expect(e.message).toBe('Mireia está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».')
    expect(e.turno).toEqual({ recurso: 'pagina:pag_stands', de: { email: 'mireia@outstand.test', nombre: 'Mireia' }, desde: '2030-03-04T10:42:00.000Z', misma_persona: false })
    // Un 409 por versión sigue siendo «conflicto».
    expect(errorDeRespuesta(409, { ok: false, error: 'Otra persona ha cambiado esto mientras lo editabas.', updated_at: 'x' }).tipo).toBe('conflicto')
  })
})
