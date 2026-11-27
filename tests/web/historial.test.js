// Deshacer y rehacer (src/admin/historial.js), sin navegador.
import { describe, it, expect, vi } from 'vitest'
import { crearHistorial, PAUSA_HISTORIAL } from '../../src/admin/historial.js'

/** Un reloj que avanza a mano y un «formulario» con un valor por clave. */
function preparar(o = {}) {
  let t = 0
  const h = crearHistorial({ ahora: () => t, ...o })
  const valores = { a: '', b: '' }
  const escribir = (clave, v, extra = {}) => {
    const antes = valores[clave]
    valores[clave] = v
    h.valor({ clave, antes, despues: v, etiqueta: `cambio en ${clave}`, aplicar: (x) => { valores[clave] = x }, ...extra })
  }
  return { h, valores, escribir, pasar: (ms) => { t += ms } }
}

describe('historial', () => {
  it('lo escrito sin pausa es un solo paso; cada pausa empieza otro', async () => {
    const { h, valores, escribir, pasar } = preparar()
    expect(PAUSA_HISTORIAL).toBe(1500)
    for (const v of ['H', 'Ho', 'Hol', 'Hola']) { escribir('a', v); pasar(200) }
    pasar(2000)
    for (const v of ['Hola ', 'Hola m', 'Hola mundo']) { escribir('a', v); pasar(200) }
    expect(h.tamano).toEqual({ atras: 2, adelante: 0 })
    await h.deshacer()
    expect(valores.a).toBe('Hola')
    await h.deshacer()
    expect(valores.a).toBe('')
    expect(h.puedeDeshacer).toBe(false)
    await h.rehacer()
    expect(valores.a).toBe('Hola')
    await h.rehacer()
    expect(valores.a).toBe('Hola mundo')
    expect(h.puedeRehacer).toBe(false)
  })

  it('cosas distintas son pasos distintos aunque no haya pausa', async () => {
    const { h, valores, escribir } = preparar()
    escribir('a', 'uno')
    escribir('b', 'dos')
    expect(h.tamano.atras).toBe(2)
    await h.deshacer()
    expect(valores).toEqual({ a: 'uno', b: '' })
  })

  it('un cambio nuevo después de deshacer borra lo que se podía rehacer', async () => {
    const { h, valores, escribir, pasar } = preparar()
    escribir('a', 'uno'); pasar(2000)
    escribir('a', 'dos'); pasar(2000)
    await h.deshacer()
    expect(h.puedeRehacer).toBe(true)
    escribir('a', 'tres')
    expect(h.puedeRehacer).toBe(false)
    await h.deshacer()
    expect(valores.a).toBe('uno')
  })

  it('después de deshacer, lo siguiente que se escribe no se junta con un paso anterior', async () => {
    const { h, valores, escribir } = preparar()
    escribir('a', 'uno')
    escribir('b', 'x')
    await h.deshacer() // b vuelve a ''
    escribir('a', 'unos') // sin pausa, pero tras deshacer: paso nuevo
    expect(h.tamano.atras).toBe(2)
    await h.deshacer()
    expect(valores.a).toBe('uno')
  })

  it('los pasos que no se agrupan (ocultar o mostrar) son siempre uno cada uno', () => {
    const { h, escribir } = preparar()
    escribir('a', 'oculta', { agrupar: false })
    escribir('a', 'visible', { agrupar: false })
    expect(h.tamano.atras).toBe(2)
  })

  it('las etiquetas dicen qué se va a deshacer o rehacer', async () => {
    const { h, escribir } = preparar()
    expect(h.siguienteDeshacer).toBeNull()
    escribir('a', 'x')
    expect(h.siguienteDeshacer).toBe('cambio en a')
    await h.deshacer()
    expect(h.siguienteRehacer).toBe('cambio en a')
  })

  it('acciones (ordenar): deshacer y rehacer llaman a sus funciones; si fallan, el paso se quita', async () => {
    const { h } = preparar()
    const deshacer = vi.fn(async () => {})
    const rehacer = vi.fn(async () => { throw new Error('Las secciones de la página han cambiado.') })
    h.accion({ clave: 'orden', etiqueta: 'Mover «3. Texto»', deshacer, rehacer })
    const paso = await h.deshacer()
    expect(paso.etiqueta).toBe('Mover «3. Texto»')
    expect(deshacer).toHaveBeenCalledTimes(1)
    await expect(h.rehacer()).rejects.toThrow(/han cambiado/)
    expect(h.tamano).toEqual({ atras: 0, adelante: 0 })
  })

  it('olvidar quita los pasos de una cosa (al borrarla o recargarla)', () => {
    const { h, escribir, pasar } = preparar()
    escribir('a', 'x'); pasar(2000)
    escribir('b', 'y'); pasar(2000)
    escribir('a', 'z')
    h.olvidar('a')
    expect(h.tamano.atras).toBe(1)
    expect(h.siguienteDeshacer).toBe('cambio en b')
  })

  it('tiene un límite de pasos', () => {
    const { h, escribir } = preparar({ limite: 3 })
    for (let i = 0; i < 10; i++) escribir('a', String(i), { agrupar: false })
    expect(h.tamano.atras).toBe(3)
  })

  it('avisa a quien escucha', () => {
    const { h, escribir } = preparar()
    const f = vi.fn()
    const quitar = h.suscribir(f)
    escribir('a', 'x')
    expect(f).toHaveBeenCalled()
    quitar()
  })
})
