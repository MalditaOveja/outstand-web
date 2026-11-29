// Ajustes finos en el panel: lo que hacen las asas, las flechas y la pestaña
// con design.finos (src/admin/finos.js). Sin navegador.
import { describe, it, expect } from 'vitest'
import {
  pasoCifra, topeCifra, elementosParaPanel, fijarFinos, restablecerFinos, tieneAjustes, valoresActuales, pasoFlecha, arrastrarAsa,
  limitar, huecoLateral, unidad, dispositivoDeAncho, etiquetaCambio, textoValor, nombreCorto,
} from '../../src/admin/finos.js'

const CONTENIDO = { tarjetas: [{ id: 'k3f9', titulo: { es: 'Stand modular para ferias' } }, { id: 'a1', titulo: { es: 'A medida' } }] }

describe('Elementos, dispositivo y unidad', () => {
  it('lista los elementos en el orden del esquema; los de una lista, uno por elemento', () => {
    const e = elementosParaPanel('tarjetas', CONTENIDO, 'es')
    expect(e.map((x) => x.clave)).toEqual(['seccion', 'titulo', 'introduccion', 'tarjetas', 'tarjetas.k3f9.titulo', 'tarjetas.a1.titulo', 'tarjetas.k3f9.texto', 'tarjetas.a1.texto', 'boton'])
    expect(e.find((x) => x.clave === 'tarjetas.k3f9.titulo').etiqueta).toBe('Tarjetas 1 · Título («Stand modular para feri…»)')
    expect(e.find((x) => x.clave === 'tarjetas').etiqueta).toBe('Tarjetas (todas)')
    expect(nombreCorto('Tarjetas 1 · Título («Stand modular para feri…»)')).toBe('Tarjetas 1 · Título')
    expect(elementosParaPanel('menu', {})).toEqual([])
  })
  it('Escritorio y Tableta ajustan el escritorio; Móvil, el móvil. La tableta escala', () => {
    expect(dispositivoDeAncho('escritorio')).toBe('escritorio')
    expect(dispositivoDeAncho('tableta')).toBe('escritorio')
    expect(dispositivoDeAncho('movil')).toBe('movil')
    expect(unidad('escritorio', 1440)).toBe(1)
    expect(unidad('escritorio', 820)).toBeCloseTo(820 / 1440)
    expect(unidad('movil', 390)).toBe(1)
  })
})

describe('Cambiar y restablecer', () => {
  it('fijarFinos cambia solo lo pedido; null vuelve a lo automático; se quitan los grupos vacíos', () => {
    let d = fijarFinos({ fondo: 'lima' }, 'escritorio', 'titulo', { aire_abajo: 24 })
    expect(d).toEqual({ fondo: 'lima', finos: { escritorio: { titulo: { aire_abajo: 24 } } } })
    d = fijarFinos(d, 'movil', 'titulo', { aire_abajo: 12 })
    d = fijarFinos(d, 'escritorio', 'titulo', { aire_abajo: null })
    expect(d).toEqual({ fondo: 'lima', finos: { movil: { titulo: { aire_abajo: 12 } } } })
    expect(fijarFinos(d, 'movil', 'titulo', { aire_abajo: null })).toEqual({ fondo: 'lima' })
  })
  it('alto y proporción: poner uno quita el otro', () => {
    let d = fijarFinos({}, 'escritorio', 'imagen', { proporcion: '4:3' })
    d = fijarFinos(d, 'escritorio', 'imagen', { alto: 500 })
    expect(d.finos.escritorio.imagen).toEqual({ alto: 500 })
    d = fijarFinos(d, 'escritorio', 'imagen', { proporcion: '1:1' })
    expect(d.finos.escritorio.imagen).toEqual({ proporcion: '1:1' })
  })
  it('restablecer: un elemento en un dispositivo, o toda la sección', () => {
    const d = { fondo: 'oscuro', finos: { escritorio: { titulo: { ancho: 500 }, seccion: { aire_arriba: 10 } }, movil: { titulo: { ancho: 300 } } } }
    expect(restablecerFinos(d, { elemento: 'titulo', dispositivo: 'escritorio' })).toEqual({ fondo: 'oscuro', finos: { escritorio: { seccion: { aire_arriba: 10 } }, movil: { titulo: { ancho: 300 } } } })
    expect(restablecerFinos(d, { elemento: 'titulo' }).finos).toEqual({ escritorio: { seccion: { aire_arriba: 10 } } })
    expect(restablecerFinos(d)).toEqual({ fondo: 'oscuro' })
    expect(tieneAjustes(d, 'movil', 'titulo')).toBe(true)
    expect(tieneAjustes(d, 'movil', 'seccion')).toBe(false)
  })
  it('valoresActuales: lo propio, lo heredado del escritorio y lo medido (automático)', () => {
    const d = { finos: { escritorio: { titulo: { aire_abajo: 40 } } } }
    const v = valoresActuales(d, 'movil', 'titulo', { aire_arriba: 0, ancho: 350 })
    expect(v.aire_abajo).toEqual({ valor: 20, origen: 'heredado' })
    expect(v.aire_arriba).toEqual({ valor: 0, origen: 'automatico' })
    expect(v.ancho).toEqual({ valor: 350, origen: 'automatico' })
    expect(v.mover_x).toEqual({ valor: 0, origen: 'automatico' })
  })
})

describe('Flechas: dentro de su hueco, nunca posición libre', () => {
  const base = { design: { finos: { escritorio: { titulo: { aire_arriba: 5, aire_abajo: 20 } } } }, dispositivo: 'escritorio', elemento: 'titulo', clase: 'texto' }
  it('↑ ↓ pasan aire de arriba a abajo (1 px; 10 px con Mayús)', () => {
    expect(pasoFlecha({ ...base, tecla: 'ArrowUp' }).cambios).toEqual({ aire_arriba: 4, aire_abajo: 21 })
    expect(pasoFlecha({ ...base, tecla: 'ArrowDown', mayus: true }).cambios).toEqual({ aire_arriba: 15, aire_abajo: 10 })
  })
  it('al llegar al tope se queda en el límite y lo dice', () => {
    const r = pasoFlecha({ ...base, tecla: 'ArrowUp', mayus: true })
    expect(r.cambios).toEqual({ aire_arriba: 0, aire_abajo: 25 })
    expect(r.tope).toBe('arriba')
    expect(r.mensaje).toMatch(/Tope/)
    const sin = pasoFlecha({ ...base, design: { finos: { escritorio: { titulo: { aire_arriba: 0 } } } }, tecla: 'ArrowUp' })
    expect(sin.cambios).toBe(null)
    expect(sin.tope).toBe('arriba')
  })
  it('← → solo dentro del ancho libre de la columna; si era automático, fija su ancho', () => {
    const medidas = { ancho: 600, columna: 1000 }
    const r = pasoFlecha({ ...base, tecla: 'ArrowRight', mayus: true, medidas })
    expect(r.cambios).toEqual({ mover_x: 10, ancho: 600 })
    const d = { finos: { escritorio: { titulo: { ancho: 600, mover_x: 195 } } } }
    const tope = pasoFlecha({ ...base, design: d, tecla: 'ArrowRight', mayus: true, medidas })
    expect(tope.cambios).toEqual({ mover_x: 200 })
    expect(tope.tope).toBe('lados')
    expect(pasoFlecha({ ...base, design: { finos: { escritorio: { titulo: { ancho: 600, mover_x: 200 } } } }, tecla: 'ArrowRight', medidas }).cambios).toBe(null)
    // Alineado a la izquierda: de 0 a todo el hueco.
    expect(huecoLateral({ ancho: 600, columna: 1000, alineacion: 'izquierda' })).toEqual({ min: 0, max: 400 })
    expect(pasoFlecha({ ...base, tecla: 'ArrowLeft', medidas, alineacion: 'izquierda' }).cambios).toBe(null)
  })
  it('a todo el ancho no se mueve a los lados (primero hay que estrecharlo); un botón no se mueve a los lados', () => {
    expect(pasoFlecha({ ...base, tecla: 'ArrowRight', medidas: { ancho: 1000, columna: 1000 } }).mensaje).toMatch(/más estrecho/)
    expect(pasoFlecha({ ...base, clase: 'boton', elemento: 'boton', tecla: 'ArrowRight' }).cambios).toBe(null)
  })
})

describe('Asas', () => {
  const inicio = { aire_abajo: { valor: 24, origen: 'propio' }, ancho: { valor: 600, origen: 'propio' }, alto: { valor: 400, origen: 'automatico' } }
  it('aire: los px de la pantalla pasan a px del ajuste (escala de la vista previa y de la tableta)', () => {
    expect(arrastrarAsa({ asa: 'abajo', inicio, dx: 0, dy: 10, escala: 0.5, u: 1, dispositivo: 'escritorio' }).cambios).toEqual({ aire_abajo: 44 })
    expect(arrastrarAsa({ asa: 'abajo', inicio, dx: 0, dy: 10, escala: 1, u: 0.5, dispositivo: 'escritorio' }).cambios).toEqual({ aire_abajo: 44 })
    const tope = arrastrarAsa({ asa: 'abajo', inicio, dx: 0, dy: -100, escala: 1, u: 1, dispositivo: 'escritorio' })
    expect(tope.cambios).toEqual({ aire_abajo: 0 })
    expect(tope.tope).toBe('abajo')
    expect(arrastrarAsa({ asa: 'arriba', inicio: {}, dx: 0, dy: 900, dispositivo: 'movil' }).cambios).toEqual({ aire_arriba: 200 })
  })
  it('ancho: centrado crece por los dos lados; nunca más que su columna', () => {
    expect(arrastrarAsa({ asa: 'derecha', inicio, dx: 10, dy: 0, dispositivo: 'escritorio', medidas: { columna: 1300 } }).cambios).toEqual({ ancho: 620 })
    expect(arrastrarAsa({ asa: 'izquierda', inicio, dx: 10, dy: 0, dispositivo: 'escritorio', medidas: { columna: 1300 }, alineacion: 'izquierda' }).cambios).toEqual({ ancho: 590 })
    const tope = arrastrarAsa({ asa: 'derecha', inicio, dx: 900, dy: 0, dispositivo: 'escritorio', medidas: { columna: 1000 } })
    expect(tope.cambios.ancho).toBe(1000)
    expect(tope.tope).toBe('derecha')
    expect(tope.mensaje).toMatch(/columna/)
  })
  it('ancho: si al ensanchar no cabe el desplazamiento, se acerca al centro', () => {
    const conX = { ...inicio, mover_x: { valor: 150, origen: 'propio' } }
    expect(arrastrarAsa({ asa: 'derecha', inicio: conX, dx: 50, dy: 0, dispositivo: 'escritorio', medidas: { columna: 1000 } }).cambios).toEqual({ ancho: 700 })
    expect(arrastrarAsa({ asa: 'derecha', inicio: conX, dx: 100, dy: 0, dispositivo: 'escritorio', medidas: { columna: 1000 } }).cambios).toEqual({ ancho: 800, mover_x: 100 })
  })
  it('alto de una imagen, con sus topes', () => {
    expect(arrastrarAsa({ asa: 'alto', inicio, dx: 0, dy: 20, dispositivo: 'escritorio' }).cambios).toEqual({ alto: 420 })
    expect(arrastrarAsa({ asa: 'alto', inicio, dx: 0, dy: -1000, dispositivo: 'escritorio' }).cambios).toEqual({ alto: 80 })
  })
  it('limitar marca el tope al llegar al límite', () => {
    expect(limitar('escritorio', 'aire_arriba', 400)).toEqual({ valor: 400, tope: 'max' })
    expect(limitar('escritorio', 'aire_arriba', 12.4)).toEqual({ valor: 12, tope: null })
    expect(limitar('movil', 'ancho', 999, { max: 350 })).toEqual({ valor: 350, tope: 'max' })
  })
})

describe('Textos del deshacer y de los anuncios', () => {
  it('dicen qué, de qué elemento y en qué dispositivo', () => {
    expect(etiquetaCambio(['aire_abajo'], 'Título', 'escritorio')).toBe('Aire abajo de «Título» · escritorio')
    expect(etiquetaCambio(['aire_arriba', 'aire_abajo'], 'Imagen', 'movil')).toBe('Mover de «Imagen» · móvil')
    expect(textoValor('aire_abajo', 24)).toBe('Aire abajo: 24 px')
    expect(textoValor('mover_x', 12)).toBe('Mover: +12 px')
    expect(textoValor('proporcion', '4:3')).toBe('Proporción: 4:3')
  })
})

describe('− y + de la pestaña (fase 3, parte 5b)', () => {
  const base = { dispositivo: 'escritorio', elemento: 'titulo', clase: 'texto' }
  it('parten de lo que vale ahora (automático medido, heredado o propio): 1 px; con Mayús, 10 px', () => {
    expect(pasoCifra({ ...base, prop: 'aire_abajo', sentido: 1, design: {}, medidas: { aire_abajo: 48 } }).cambios).toEqual({ aire_abajo: 49 })
    expect(pasoCifra({ ...base, prop: 'aire_abajo', sentido: -1, mayus: true, design: { finos: { escritorio: { titulo: { aire_abajo: 24 } } } } }).cambios).toEqual({ aire_abajo: 14 })
    // En el móvil, lo heredado (la mitad del escritorio) pasa a ser propio.
    const movil = pasoCifra({ prop: 'aire_abajo', sentido: 1, dispositivo: 'movil', elemento: 'titulo', clase: 'texto', design: { finos: { escritorio: { titulo: { aire_abajo: 30 } } } } })
    expect(movil.cambios).toEqual({ aire_abajo: 16 })
  })
  it('nunca pasan de los topes, y el tope del ancho es su columna', () => {
    const r = pasoCifra({ ...base, prop: 'ancho', sentido: 1, mayus: true, design: { finos: { escritorio: { titulo: { ancho: 1290 } } } }, medidas: { columna: 1296 } })
    expect(r.cambios).toEqual({ ancho: 1296 })
    expect(r.mensaje).toBe('Tope: es el ancho de su columna (1296 px). Nada se sale de la pantalla.')
    const otra = pasoCifra({ ...base, prop: 'ancho', sentido: 1, design: { finos: { escritorio: { titulo: { ancho: 1296 } } } }, medidas: { columna: 1296 } })
    expect(otra.cambios).toBe(null)
    expect(pasoCifra({ ...base, prop: 'aire_arriba', sentido: 1, design: { finos: { escritorio: { titulo: { aire_arriba: 400 } } } } }).mensaje).toBe('Tope: es el máximo de aire.')
    // Aire a 0: se queda en 0 sin aviso (no es un tope que haya que explicar).
    expect(pasoCifra({ ...base, prop: 'aire_arriba', sentido: -1, design: { finos: { escritorio: { titulo: { aire_arriba: 0 } } } } })).toEqual({ cambios: null, tope: null, mensaje: null })
  })
  it('al ensanchar, el desplazamiento se acerca al centro si ya no cabe; mover usa las reglas de ← →', () => {
    const design = { finos: { escritorio: { titulo: { ancho: 1000, mover_x: 145 } } } }
    expect(pasoCifra({ ...base, prop: 'ancho', sentido: 1, mayus: true, design, medidas: { columna: 1296 } }).cambios).toEqual({ ancho: 1010, mover_x: 143 })
    expect(pasoCifra({ ...base, prop: 'mover_x', sentido: 1, design, medidas: { columna: 1296 } }).cambios).toEqual({ mover_x: 146 })
  })
  it('topeCifra: en ámbar solo lo propio en el límite; fuera de los límites es un error, no un tope', () => {
    const t = (prop, valor, medidas = {}, extra = {}) => topeCifra({ prop, actual: { valor, origen: 'propio' }, dispositivo: 'escritorio', medidas, ...extra })
    expect(t('ancho', 1296, { columna: 1296 })).toEqual({ lado: 'max', mensaje: 'Tope: es el ancho de su columna (1296 px). Nada se sale de la pantalla.' })
    expect(t('ancho', 120)?.lado).toBe('min')
    expect(t('aire_arriba', 400)?.lado).toBe('max')
    expect(t('aire_arriba', 0)).toBe(null)
    expect(t('aire_arriba', 999)).toBe(null)
    expect(t('mover_x', 148, { columna: 1296 }, { ancho: 1000 })?.lado).toBe('max')
    expect(t('mover_x', 0, { columna: 1296 }, { ancho: 1000 })).toBe(null)
    expect(topeCifra({ prop: 'ancho', actual: { valor: 1296, origen: 'automatico' }, dispositivo: 'escritorio', medidas: { columna: 1296 } })).toBe(null)
  })
})
