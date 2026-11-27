// Pruebas de src/shared/i18n.js: textos por idioma con el español de respaldo (D7).
import { describe, it, expect } from 'vitest'
import { t, faltaTraduccion, textosSinTraducir, esTextoPorIdioma, esRelleno, formatearFecha, formatearNumero, textoInterfaz, TEXTOS_FIJOS, IDIOMAS } from '../src/shared/i18n.js'
import { PAGINAS } from '../seed/datos/paginas.js'

describe('t(valor, idioma)', () => {
  it('devuelve el texto del idioma', () => {
    expect(t({ es: 'Hola', en: 'Hello', ca: 'Hola!' }, 'en')).toBe('Hello')
    expect(t({ es: 'Hola', en: 'Hello', ca: 'Hola!' }, 'ca')).toBe('Hola!')
  })
  it('si falta (o está vacío) usa el español', () => {
    expect(t({ es: 'Hola' }, 'en')).toBe('Hola')
    expect(t({ es: 'Hola', en: '' }, 'en')).toBe('Hola')
    expect(t({ es: 'Hola', en: '   ' }, 'en')).toBe('Hola')
  })
  it('sin texto, cadena vacía; una cadena sin idioma, tal cual', () => {
    expect(t(undefined, 'es')).toBe('')
    expect(t(null, 'en')).toBe('')
    expect(t({}, 'ca')).toBe('')
    expect(t({ en: 'Only English' }, 'es')).toBe('')
    expect(t('hola@outstandesign.com', 'en')).toBe('hola@outstandesign.com')
  })
  it('por defecto, español', () => {
    expect(t({ es: 'Hola', en: 'Hello' })).toBe('Hola')
  })
})

describe('textos sin traducir', () => {
  it('detecta los objetos de texto por idioma', () => {
    expect(esTextoPorIdioma({ es: 'a' })).toBe(true)
    expect(esTextoPorIdioma({ es: 'a', en: 'b' })).toBe(true)
    expect(esTextoPorIdioma({ es: 'a', x: 'b' })).toBe(false)
    expect(esTextoPorIdioma({ media: 'x' })).toBe(false)
    expect(esTextoPorIdioma([])).toBe(false)
  })
  it('faltaTraduccion: hay español y falta el otro idioma', () => {
    expect(faltaTraduccion({ es: 'Hola' }, 'en')).toBe(true)
    expect(faltaTraduccion({ es: 'Hola', en: 'Hello' }, 'en')).toBe(false)
    expect(faltaTraduccion({ es: 'Hola' }, 'es')).toBe(false)
    expect(faltaTraduccion({}, 'en')).toBe(false)
  })
  it('lista las rutas de los textos que faltan en una sección', () => {
    const seccion = { content: { titulo: { es: 'T', en: 'T' }, tarjetas: [{ id: 'a', titulo: { es: 'Uno' } }, { id: 'b', titulo: { es: 'Dos', en: 'Two' } }], boton: { tipo: 'pagina', etiqueta: { es: 'Ir' } } } }
    expect(textosSinTraducir(seccion, 'en')).toEqual(['content.tarjetas[0].titulo', 'content.boton.etiqueta'])
    expect(textosSinTraducir(seccion, 'es')).toEqual([])
  })
  it('los datos iniciales están en español: en inglés falta todo lo que tiene texto', () => {
    const inicio = PAGINAS.find((p) => p.id === 'pag_inicio')
    expect(textosSinTraducir(inicio.sections, 'en').length).toBeGreaterThan(3)
  })
  it('detecta los textos de relleno', () => {
    expect(esRelleno('Lorem ipsum dolor')).toBe(true)
    expect(esRelleno('[PENDIENTE: título]')).toBe(true)
    expect(esRelleno('Stands')).toBe(false)
  })
})

describe('fechas y números con el formato de cada idioma', () => {
  it('siempre en hora de España (igual en el build y en el navegador)', () => {
    expect(formatearFecha('2026-11-27', 'es')).toBe('27 de noviembre de 2026')
    expect(formatearFecha('2026-11-27', 'en')).toMatch(/27.*November.*2026|November 27, 2026/)
    expect(formatearFecha('2026-11-27', 'ca')).toMatch(/27.*novembre.*2026/)
    // 23:30 UTC del 31/12 ya es 1 de enero en Madrid.
    expect(formatearFecha('2026-12-31T23:30:00Z', 'es')).toBe('1 de enero de 2027')
    expect(formatearFecha('', 'es')).toBe('')
    expect(formatearFecha('no es una fecha', 'es')).toBe('')
  })
  it('números', () => {
    expect(formatearNumero(1500, 'en')).toBe('1,500')
    expect(formatearNumero(15000, 'es')).toBe('15.000')
  })
})

describe('textos de la interfaz', () => {
  it('gana el de Ajustes; si no hay, el fijo del idioma', () => {
    expect(textoInterfaz('menu', 'es', { menu: { es: 'Menú principal' } })).toBe('Menú principal')
    expect(textoInterfaz('menu', 'en', {})).toBe('Menu')
    expect(textoInterfaz('nombre', 'ca', {})).toBe('Nom')
    expect(textoInterfaz('no_existe', 'es', {})).toBe('')
  })
  it('todos los textos fijos están en los tres idiomas', () => {
    for (const [clave, v] of Object.entries(TEXTOS_FIJOS)) for (const i of IDIOMAS) expect(v[i], `${clave}.${i}`).toBeTruthy()
  })
})
