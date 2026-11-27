// Guardado automático (src/admin/guardado.js), sin navegador ni API: con un
// reloj simulado (vi.useFakeTimers) y una función guardar de mentira.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { crearGuardador, estadoConjunto, cambiosArriba, ESPERA_GUARDADO } from '../../src/admin/guardado.js'
import { ErrorPanel } from '../../src/admin/api.js'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

/** Una API de mentira: cada guardado devuelve la versión v1, v2… */
function api({ fallar } = {}) {
  let n = 0
  const llamadas = []
  const pendientes = []
  const guardar = vi.fn((valor, version, base) => {
    llamadas.push({ valor, version, base })
    if (fallar) {
      const e = fallar(llamadas.length)
      if (e) return Promise.reject(e)
    }
    n += 1
    return Promise.resolve({ version: `v${n}`, respuesta: { n } })
  })
  return { guardar, llamadas, pendientes }
}

const fases = (g) => g.estado.fase

describe('guardar 1,5 s después de dejar de escribir', () => {
  it('la espera por defecto es de 1,5 s', () => {
    expect(ESPERA_GUARDADO).toBe(1500)
  })

  it('muchos cambios seguidos = un solo guardado, con el último valor y la versión leída', async () => {
    const a = api()
    const g = crearGuardador({ valor: { t: '' }, version: 'v0', guardar: a.guardar })
    expect(fases(g)).toBe('guardado')
    expect(g.estado.guardadoEn).toBeNull()
    for (const t of ['H', 'Ho', 'Hol', 'Hola']) {
      g.cambiar({ t })
      await vi.advanceTimersByTimeAsync(500)
    }
    expect(a.guardar).not.toHaveBeenCalled()
    expect(fases(g)).toBe('pendiente')
    // 500 ms después del último cambio: aún no; a los 1500 ms, sí.
    await vi.advanceTimersByTimeAsync(999)
    expect(a.guardar).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(a.guardar).toHaveBeenCalledTimes(1)
    expect(a.llamadas[0]).toEqual({ valor: { t: 'Hola' }, version: 'v0', base: { t: '' } })
    expect(fases(g)).toBe('guardado')
    expect(g.version).toBe('v1')
    expect(g.estado.guardadoEn).not.toBeNull()
  })

  it('«inmediato» (ocultar o mostrar) no espera', async () => {
    const a = api()
    const g = crearGuardador({ valor: { hidden: false }, version: 'v0', guardar: a.guardar })
    g.cambiar({ hidden: true }, { inmediato: true })
    await vi.advanceTimersByTimeAsync(0)
    expect(a.guardar).toHaveBeenCalledTimes(1)
  })

  it('pasa por «guardando» mientras la API responde', async () => {
    let soltar
    const g = crearGuardador({ valor: 1, version: 'v0', guardar: () => new Promise((r) => { soltar = r }) })
    g.cambiar(2)
    await vi.advanceTimersByTimeAsync(1500)
    expect(fases(g)).toBe('guardando')
    expect(g.pendiente).toBe(true)
    soltar({ version: 'v1' })
    await vi.advanceTimersByTimeAsync(0)
    expect(fases(g)).toBe('guardado')
    expect(g.pendiente).toBe(false)
  })

  it('si se cambia algo mientras se guarda, se espera a la respuesta y se guarda otra vez con la versión nueva', async () => {
    const respuestas = []
    const llamadas = []
    const g = crearGuardador({
      valor: 'a', version: 'v0',
      guardar: (v, version) => { llamadas.push([v, version]); return new Promise((r) => respuestas.push(r)) },
    })
    g.cambiar('b')
    await vi.advanceTimersByTimeAsync(1500)
    expect(llamadas).toEqual([['b', 'v0']])
    g.cambiar('c')
    await vi.advanceTimersByTimeAsync(1500)
    // Nunca dos guardados a la vez de lo mismo.
    expect(llamadas).toHaveLength(1)
    respuestas[0]({ version: 'v1' })
    await vi.advanceTimersByTimeAsync(0)
    expect(llamadas).toEqual([['b', 'v0'], ['c', 'v1']])
    respuestas[1]({ version: 'v2' })
    await vi.advanceTimersByTimeAsync(0)
    expect(fases(g)).toBe('guardado')
    expect(g.version).toBe('v2')
  })

  it('lo que responde la API no sustituye a lo que hay en pantalla', async () => {
    let soltar
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: () => new Promise((r) => { soltar = r }) })
    g.cambiar('Hola ')
    await vi.advanceTimersByTimeAsync(1500)
    g.cambiar('Hola mundo')
    soltar({ version: 'v1', respuesta: { valor: 'Hola' } })
    await vi.advanceTimersByTimeAsync(0)
    expect(g.valor).toBe('Hola mundo')
  })

  it('volver exactamente a lo guardado (deshaciendo) no guarda nada', async () => {
    const a = api()
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: a.guardar })
    g.cambiar('b')
    await vi.advanceTimersByTimeAsync(500)
    g.cambiar('a')
    await vi.advanceTimersByTimeAsync(3000)
    expect(a.guardar).not.toHaveBeenCalled()
    expect(fases(g)).toBe('guardado')
  })

  it('ya() guarda al momento lo pendiente (al salir de la pantalla)', async () => {
    const a = api()
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: a.guardar })
    g.cambiar('b')
    const fase = await g.ya()
    expect(fase).toBe('guardado')
    expect(a.guardar).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3000)
    expect(a.guardar).toHaveBeenCalledTimes(1)
  })
})

describe('cuando algo falla', () => {
  const conflicto = () => new ErrorPanel({ tipo: 'conflicto', status: 409, mensaje: 'Otra persona ha cambiado esto.', actual: { updated_at: 'x', updated_by: 'mireia@outstand.test' } })

  it('409: se para, conserva lo escrito y no vuelve a intentarlo hasta «Recargar»', async () => {
    const a = api({ fallar: () => conflicto() })
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: a.guardar })
    g.cambiar('b')
    await vi.advanceTimersByTimeAsync(1500)
    expect(fases(g)).toBe('conflicto')
    expect(g.estado.error.actual.updated_by).toBe('mireia@outstand.test')
    g.cambiar('c')
    await vi.advanceTimersByTimeAsync(5000)
    await g.ya()
    g.reintentar()
    await vi.advanceTimersByTimeAsync(0)
    expect(a.guardar).toHaveBeenCalledTimes(1)
    expect(g.valor).toBe('c')
    // «Recargar»: al llegar los datos nuevos, se toman (y se pierde lo de pantalla).
    g.recargar()
    expect(fases(g)).toBe('recargando')
    expect(g.sincronizar({ valor: 'de Mireia', version: 'v9' })).toBe(true)
    expect(g.valor).toBe('de Mireia')
    expect(g.version).toBe('v9')
    expect(fases(g)).toBe('guardado')
  })

  it('400: espera al siguiente cambio para volver a intentarlo', async () => {
    const a = api({ fallar: (n) => (n === 1 ? new ErrorPanel({ tipo: 'validacion', status: 400, mensaje: 'x', errores: [{ campo: 'content.titulo.es', mensaje: 'Largo' }] }) : null) })
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: a.guardar })
    g.cambiar('demasiado largo')
    await vi.advanceTimersByTimeAsync(1500)
    expect(fases(g)).toBe('invalido')
    expect(g.estado.error.porCampo).toEqual({ 'content.titulo.es': 'Largo' })
    await vi.advanceTimersByTimeAsync(10000)
    expect(a.guardar).toHaveBeenCalledTimes(1)
    g.cambiar('corto')
    await vi.advanceTimersByTimeAsync(1500)
    expect(a.guardar).toHaveBeenCalledTimes(2)
    expect(fases(g)).toBe('guardado')
    expect(g.estado.error).toBeNull()
  })

  it('sin conexión: «Reintentar» lo vuelve a enviar con la versión de antes', async () => {
    const a = api({ fallar: (n) => (n === 1 ? new ErrorPanel({ tipo: 'red', mensaje: 'Sin conexión' }) : null) })
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: a.guardar })
    g.cambiar('b')
    await vi.advanceTimersByTimeAsync(1500)
    expect(fases(g)).toBe('error')
    await g.reintentar()
    expect(a.llamadas.map((l) => [l.valor, l.version])).toEqual([['b', 'v0'], ['b', 'v0']])
    expect(fases(g)).toBe('guardado')
  })
})

describe('datos nuevos de la API (al recargar la pantalla)', () => {
  it('con la misma versión no cambia nada', () => {
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: vi.fn() })
    expect(g.sincronizar({ valor: 'a', version: 'v0' })).toBe(false)
  })
  it('sin nada pendiente, toma lo nuevo (lo ha cambiado otra persona)', () => {
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: vi.fn() })
    expect(g.sincronizar({ valor: 'b', version: 'v1' })).toBe(true)
    expect(g.valor).toBe('b')
  })
  it('con algo pendiente, se queda con lo de pantalla (el guardado dará el aviso de conflicto)', () => {
    const g = crearGuardador({ valor: 'a', version: 'v0', guardar: vi.fn(() => new Promise(() => {})) })
    g.cambiar('mío')
    expect(g.sincronizar({ valor: 'suyo', version: 'v1' })).toBe(false)
    expect(g.valor).toBe('mío')
    expect(g.version).toBe('v0')
  })
})

describe('utilidades', () => {
  it('cambiosArriba: solo las claves de primer nivel que cambian', () => {
    const base = { design: { fondo: 'fondo' }, content: { t: 'a' }, hidden: false }
    expect(cambiosArriba(base, { ...base, hidden: true })).toEqual({ hidden: true })
    expect(cambiosArriba(base, { ...base, content: { t: 'b' } })).toEqual({ content: { t: 'b' } })
    expect(cambiosArriba(base, base)).toEqual({})
  })
  it('estadoConjunto: conflicto > error > inválido > guardando > guardado > nada', () => {
    const con = (fase, guardadoEn = null) => ({ estado: { fase, guardadoEn } })
    expect(estadoConjunto([]).fase).toBe('nada')
    expect(estadoConjunto([con('guardado')]).fase).toBe('nada')
    expect(estadoConjunto([con('guardado', 5)]).fase).toBe('guardado')
    expect(estadoConjunto([con('guardado', 5), con('pendiente')]).fase).toBe('guardando')
    expect(estadoConjunto([con('guardando'), con('invalido')]).fase).toBe('invalido')
    expect(estadoConjunto([con('invalido'), con('error')]).fase).toBe('error')
    expect(estadoConjunto([con('error'), con('conflicto')]).fase).toBe('conflicto')
    expect(estadoConjunto([con('recargando')]).fase).toBe('conflicto')
  })
})
