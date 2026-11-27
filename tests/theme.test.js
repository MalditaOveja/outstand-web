// Pruebas de src/shared/theme.js: contraste WCAG y colores automáticos según
// el fondo (especificación §4.2). Las cifras son las de la tabla de la
// especificación y del documento de requisitos.
import { env } from 'cloudflare:test'
import { describe, it, expect } from 'vitest'
import {
  TOKENS_POR_DEFECTO, RUTAS_DTCG, FONDOS, MINIMOS, contraste, luminancia, hexARgb, rgbAHex, formatearContraste,
  completarTokens, coloresDeFondo, tema, revisarContraste, oscurecimientoPildora, cssMarca, claseFondo,
} from '../src/shared/theme.js'
import { medios } from '../seed/datos/ayuda.js'

const T = TOKENS_POR_DEFECTO
const r1 = (n) => Math.round(n * 10) / 10
const r2 = (n) => Math.round(n * 100) / 100

// Valores del archivo DTCG de Outstand (claude/outstand-tokens.colors.dtcg.json), fuente de verdad.
const DTCG = {
  'colors.surface.100': '#f9fcf6', 'colors.surface.50': '#ffffff', 'colors.surface.800': '#171915', 'colors.surface.900': '#15170b',
  'colors.accent.800': '#242424', 'colors.primary.500': '#99ff00', 'colors.secondary.400': '#ff6b42', 'colors.secondary.500': '#f3633b',
  'colors.accent.500': '#595959', 'colors.accent.300': '#b8b8b8',
}

describe('colores de Marca', () => {
  it('los 10 colores por defecto son los del archivo DTCG', () => {
    expect(Object.keys(T)).toHaveLength(10)
    for (const [clave, ruta] of Object.entries(RUTAS_DTCG)) expect(T[clave].toLowerCase(), clave).toBe(DTCG[ruta])
  })
  it('y coinciden con la tabla brand_tokens de la migración (valor, original y ruta DTCG)', async () => {
    const { results } = await env.DB.prepare('SELECT key, value, default_value, dtcg_path FROM brand_tokens').all()
    expect(results).toHaveLength(10)
    for (const f of results) {
      expect(f.value, f.key).toBe(T[f.key])
      expect(f.default_value, f.key).toBe(T[f.key])
      expect(f.dtcg_path, f.key).toBe(RUTAS_DTCG[f.key])
    }
  })
  it('completarTokens rellena los que faltan o no son válidos y pone mayúsculas', () => {
    expect(completarTokens({ lima: '#aabbcc', texto: 'rojo', fondo: '#12345' })).toEqual({ ...T, lima: '#AABBCC' })
    expect(completarTokens()).toEqual(T)
  })
})

describe('contraste WCAG', () => {
  it('blanco y negro: 21:1; un color consigo mismo: 1:1', () => {
    expect(contraste('#FFFFFF', '#000000')).toBeCloseTo(21, 5)
    expect(contraste('#99FF00', '#99FF00')).toBe(1)
    expect(contraste('#000000', '#FFFFFF')).toBe(contraste('#FFFFFF', '#000000'))
  })
  it('luminancia, conversión de colores y formato', () => {
    expect(luminancia('#000000')).toBe(0)
    expect(luminancia('#ffffff')).toBeCloseTo(1, 10)
    expect(hexARgb('#99FF00')).toEqual([153, 255, 0])
    expect(rgbAHex([153, 255, 0])).toBe('#99FF00')
    expect(() => hexARgb('lima')).toThrow()
    expect(formatearContraste(3.0526)).toBe('3,05')
    expect(formatearContraste(17.13)).toBe('17,1')
    expect(formatearContraste(4.5)).toBe('4,5')
    expect(formatearContraste(3)).toBe('3')
  })
  it('las cifras del documento de requisitos', () => {
    expect(r1(contraste(T.texto, T.fondo))).toBe(17.1)
    expect(r1(contraste(T.texto, T.blanco))).toBe(17.7)
    expect(r1(contraste(T.texto, T.lima))).toBe(14.0)
    expect(r1(contraste(T.texto, T.naranja))).toBe(6.3)
    expect(r1(contraste(T.fondo, T.oscuro))).toBe(17.5)
    expect(r1(contraste(T.fondo, T.gris_oscuro))).toBe(15.0)
    expect(r2(contraste(T.naranja_enlace, T.fondo))).toBe(3.05)
    expect(r2(contraste(T.naranja_enlace, T.blanco))).toBe(3.15)
    expect(r1(contraste(T.naranja_enlace, T.oscuro))).toBe(5.7)
    expect(r1(contraste(T.naranja_enlace, T.gris_oscuro))).toBe(4.9)
    expect(r1(contraste(T.naranja_enlace, T.lima))).toBe(2.5)
    expect(r2(contraste(T.naranja, T.fondo))).toBe(2.73)
    expect(r1(contraste(T.texto_secundario, T.fondo))).toBe(6.8)
    expect(r1(contraste(T.texto_pie, T.oscuro))).toBe(9.1)
    expect(r1(contraste(T.blanco, T.gris_oscuro))).toBe(15.5)
  })
})

describe('colores automáticos según el fondo (§4.2)', () => {
  it('texto: oscuro en Fondo, Blanco, Lima y Naranja; claro en Oscuro y Gris oscuro', () => {
    for (const f of ['fondo', 'blanco', 'lima', 'naranja']) expect(coloresDeFondo(f).texto, f).toBe(T.texto)
    for (const f of ['oscuro', 'gris_oscuro']) expect(coloresDeFondo(f).texto, f).toBe(T.fondo)
  })
  it('texto secundario: gris en claros y gris del pie en oscuros, si llegan a 4,5:1; si no, el texto', () => {
    expect(coloresDeFondo('fondo').texto_secundario).toBe(T.texto_secundario)
    expect(coloresDeFondo('oscuro').texto_secundario).toBe(T.texto_pie)
    expect(coloresDeFondo('naranja').texto_secundario).toBe(T.texto) // el gris solo da 2,5:1
  })
  it('enlaces grandes: naranja si llega a 3:1; en Lima y Naranja, el texto subrayado', () => {
    for (const f of ['fondo', 'blanco', 'oscuro', 'gris_oscuro']) {
      expect(coloresDeFondo(f).enlace_grande, f).toBe(T.naranja_enlace)
      expect(coloresDeFondo(f).enlace_grande_subrayado, f).toBe(false)
    }
    for (const f of ['lima', 'naranja']) {
      expect(coloresDeFondo(f).enlace_grande, f).toBe(T.texto)
      expect(coloresDeFondo(f).enlace_grande_subrayado, f).toBe(true)
    }
  })
  it('enlaces dentro de un párrafo: siempre el color del texto', () => {
    for (const f of FONDOS) expect(coloresDeFondo(f).enlace_parrafo).toBe(coloresDeFondo(f).texto)
  })
  it('botón: gris oscuro con texto blanco en claros, Lima y Naranja; lima con texto oscuro en Oscuro y Gris oscuro', () => {
    for (const f of ['fondo', 'blanco', 'lima', 'naranja']) {
      expect(coloresDeFondo(f).boton_fondo, f).toBe(T.gris_oscuro)
      expect(coloresDeFondo(f).boton_texto, f).toBe(T.blanco)
    }
    for (const f of ['oscuro', 'gris_oscuro']) {
      expect(coloresDeFondo(f).boton_fondo, f).toBe(T.lima)
      expect(coloresDeFondo(f).boton_texto, f).toBe(T.texto)
    }
  })
  it('foco del teclado: el texto en claros, lima en oscuros', () => {
    for (const f of ['fondo', 'blanco', 'lima', 'naranja']) expect(coloresDeFondo(f).foco, f).toBe(T.texto)
    for (const f of ['oscuro', 'gris_oscuro']) expect(coloresDeFondo(f).foco, f).toBe(T.lima)
  })
})

describe('prueba automática de contraste (todos los fondos y elementos)', () => {
  it('con los colores de Outstand, todo cumple WCAG 2.2 AA', () => {
    expect(revisarContraste()).toEqual([])
    const t = tema()
    for (const f of FONDOS) {
      const c = t[f].contrastes
      expect(c.texto, `texto en ${f}`).toBeGreaterThanOrEqual(MINIMOS.texto)
      expect(c.texto_secundario, `secundario en ${f}`).toBeGreaterThanOrEqual(MINIMOS.texto)
      expect(c.enlace_grande, `enlaces grandes en ${f}`).toBeGreaterThanOrEqual(MINIMOS.grande)
      expect(c.boton, `botón en ${f}`).toBeGreaterThanOrEqual(MINIMOS.interfaz)
      expect(c.boton_texto, `texto del botón en ${f}`).toBeGreaterThanOrEqual(MINIMOS.texto)
      expect(c.foco, `foco en ${f}`).toBeGreaterThanOrEqual(MINIMOS.interfaz)
    }
  })
  it('las tarjetas (fondo Blanco sobre Lima, como en el modelo) también cumplen', () => {
    expect(contraste(coloresDeFondo('blanco').texto, T.blanco)).toBeGreaterThanOrEqual(MINIMOS.texto)
  })
  it('si un color de Marca deja una combinación por debajo del mínimo, avisa con la cifra', () => {
    // Un naranja de marca de tono medio: ni el texto oscuro (4,1:1) ni el claro (4,2:1) llegan a 4,5:1.
    const avisos = revisarContraste({ naranja: '#D0502A' })
    expect(avisos.length).toBeGreaterThan(0)
    const a = avisos.find((x) => x.fondo === 'naranja' && x.elemento === 'texto')
    expect(a).toBeTruthy()
    expect(a.contraste).toBeLessThan(4.5)
    expect(a.mensaje).toMatch(/^El texto sobre Naranja queda en \d+(,\d+)?:1; el mínimo es 4,5:1\.$/)
  })
  it('si el color «Fondo» se cambia por un gris medio, el texto se queda en 3,95:1 y lo avisa', () => {
    const gris = { fondo: '#777777' }
    const c = coloresDeFondo('fondo', gris)
    expect(c.texto).toBe(T.texto) // el claro sería el propio gris (1:1)
    expect(r2(c.contrastes.texto)).toBe(3.95)
    expect(revisarContraste(gris).some((a) => a.fondo === 'fondo' && a.elemento === 'texto')).toBe(true)
  })
})

describe('píldoras con imagen: oscurecimiento automático', () => {
  it('entre el 35 % y el 75 %, el mínimo que da 4,5:1 al texto blanco', () => {
    for (const m of medios) {
      const a = oscurecimientoPildora(m.dominant_color)
      expect(a, m.nombre).toBeGreaterThanOrEqual(0.35)
      expect(a, m.nombre).toBeLessThanOrEqual(0.75)
      const [r, g, b] = hexARgb(m.dominant_color)
      const final = rgbAHex([r * (1 - a), g * (1 - a), b * (1 - a)])
      expect(contraste('#FFFFFF', final), m.nombre).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('una foto oscura se queda en el 35 %; una blanca (o sin color dominante) necesita más que el 42 % del modelo', () => {
    expect(oscurecimientoPildora('#101010')).toBe(0.35)
    const blanca = oscurecimientoPildora('#FFFFFF')
    expect(blanca).toBeGreaterThan(0.42)
    expect(oscurecimientoPildora(null)).toBe(blanca)
  })
})

describe('hoja de estilos de Marca', () => {
  it('pone los colores como variables y una clase por fondo, todo bajo .os-site', () => {
    const css = cssMarca()
    expect(css).toContain('--os-c-lima:#99FF00')
    for (const f of FONDOS) expect(css).toContain(`.os-site .${claseFondo(f)}`.replace('.os-site .os-f-fondo', '.os-site .os-f-fondo'))
    expect(css).toMatch(/\.os-site \.os-f-lima\{[^}]*--os-btn-bg:#242424/)
    expect(css).toMatch(/\.os-site \.os-f-oscuro\{[^}]*--os-btn-bg:#99FF00/)
    expect(css).toMatch(/\.os-site \.os-f-lima\{[^}]*--os-en-deco:underline/)
    // Nada fuera de .os-site: no toca el panel.
    for (const regla of css.split('\n')) expect(regla.startsWith('.os-site')).toBe(true)
  })
  it('cambiar un color de Marca cambia la hoja', () => {
    expect(cssMarca({ lima: '#00FF00' })).toContain('--os-c-lima:#00FF00')
    expect(claseFondo('gris_oscuro')).toBe('os-f-gris-oscuro')
    expect(claseFondo('inventado')).toBe('os-f-fondo')
  })
})
