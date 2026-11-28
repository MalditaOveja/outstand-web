// Ajustes finos (decisiones 18 y 19): reglas de los datos en src/shared/finos.js,
// que usan el panel, la API y el build. Sin navegador.
import { describe, it, expect } from 'vitest'
import {
  elementosDelTipo, tieneFinos, claseDe, propiedadesDe, validarFinos, normalizarFinos, limpiarFinos,
  valoresDe, estiloFinos, tamanoImagenDe, conFinos, LIMITES, PROPORCIONES,
} from '../src/shared/finos.js'
import { validarSeccion } from '../src/shared/validate.js'
import { proporcionesDe } from '../src/shared/encuadre.js'
import { TIPOS_CATALOGO, esquemaDe } from '../src/shared/schemas/index.js'

const TARJETAS = { tarjetas: [{ id: 'k3f9', titulo: { es: 'Stand modular' } }, { id: 'a1', titulo: { es: 'A medida' } }] }

describe('Qué se puede ajustar en cada tipo', () => {
  it('cada tipo del catálogo declara sus elementos y todos existen en su contenido', () => {
    for (const { tipo } of TIPOS_CATALOGO) {
      const e = esquemaDe(tipo)
      if (e.finos === false) continue
      const elementos = elementosDelTipo(tipo)
      expect(elementos.seccion, tipo).toBe('seccion')
      for (const clave of Object.keys(elementos)) {
        if (clave === 'seccion') continue
        const campo = clave.split('.')[0]
        expect(Object.hasOwn(e.contenido, campo), `${tipo}: ${clave}`).toBe(true)
        if (clave.includes('*')) expect(e.contenido[campo].tipo, `${tipo}: ${clave}`).toBe('lista')
      }
    }
  })
  it('el menú y los bloques globales no tienen; el pie, solo la sección', () => {
    expect(tieneFinos('menu')).toBe(false)
    expect(tieneFinos('bloque_global')).toBe(false)
    expect(elementosDelTipo('pie')).toEqual({ seccion: 'seccion' })
    expect(tieneFinos('texto')).toBe(true)
  })
  it('clase y propiedades de cada elemento (también los de una lista, por su id)', () => {
    expect(claseDe('texto', 'titulo')).toBe('texto')
    expect(propiedadesDe('texto', 'titulo')).toEqual(['aire_arriba', 'aire_abajo', 'ancho', 'mover_x'])
    expect(propiedadesDe('texto', 'boton')).toEqual(['aire_arriba', 'aire_abajo'])
    expect(propiedadesDe('texto_imagen', 'imagen')).toEqual(['aire_arriba', 'aire_abajo', 'alto', 'proporcion'])
    expect(propiedadesDe('pildoras', 'pildoras')).toEqual(['aire_arriba', 'aire_abajo', 'alto'])
    expect(claseDe('tarjetas', 'tarjetas.k3f9.titulo', TARJETAS)).toBe('aire')
    expect(claseDe('tarjetas', 'tarjetas.zz.titulo', TARJETAS)).toBe(null) // no existe ese elemento
    expect(claseDe('tarjetas', 'tarjetas.*.titulo')).toBe(null) // el patrón no es un elemento
    expect(claseDe('texto', 'inventado')).toBe(null)
    expect(claseDe('texto', 'titulo.k3f9.x')).toBe(null)
  })
})

describe('Validación (panel, API y build): 400 junto al campo', () => {
  it('acepta lo de la decisión 19 y quita los grupos vacíos', () => {
    const finos = {
      escritorio: { seccion: { aire_arriba: 96, aire_abajo: 64 }, titulo: { aire_abajo: 24, mover_x: 0, ancho: 960 }, 'tarjetas.k3f9.titulo': { aire_abajo: 32 }, introduccion: {} },
      movil: { titulo: { aire_abajo: 12 } },
    }
    const r = validarFinos('tarjetas', finos, TARJETAS)
    expect(r.errores).toEqual([])
    expect(r.valor).toEqual({
      escritorio: { seccion: { aire_arriba: 96, aire_abajo: 64 }, titulo: { aire_abajo: 24, mover_x: 0, ancho: 960 }, 'tarjetas.k3f9.titulo': { aire_abajo: 32 } },
      movil: { titulo: { aire_abajo: 12 } },
    })
  })
  it('rechaza dispositivos, elementos y propiedades desconocidos, con la ruta del campo', () => {
    const r = validarFinos('texto', { tableta: {}, escritorio: { inventado: { aire_arriba: 1 }, boton: { ancho: 300 }, titulo: { color: 'red' } } })
    expect(r.errores.map((e) => e.campo)).toEqual([
      'design.finos.tableta',
      'design.finos.escritorio.inventado',
      'design.finos.escritorio.boton.ancho',
      'design.finos.escritorio.titulo.color',
    ])
  })
  it('enteros dentro de los topes de cada dispositivo', () => {
    const [, maxE] = LIMITES.escritorio.aire_arriba
    const [, maxM] = LIMITES.movil.aire_arriba
    expect(validarFinos('texto', { escritorio: { titulo: { aire_arriba: maxE } } }).errores).toEqual([])
    expect(validarFinos('texto', { escritorio: { titulo: { aire_arriba: maxE + 1 } } }).errores[0]).toMatchObject({ campo: 'design.finos.escritorio.titulo.aire_arriba', mensaje: 'Entre 0 y 400 px.' })
    expect(validarFinos('texto', { movil: { titulo: { aire_arriba: maxM + 1 } } }).errores[0].mensaje).toBe('Entre 0 y 200 px.')
    expect(validarFinos('texto', { escritorio: { titulo: { aire_arriba: -1 } } }).errores).toHaveLength(1)
    expect(validarFinos('texto', { escritorio: { titulo: { aire_arriba: 1.5 } } }).errores[0].mensaje).toMatch(/entero/)
    expect(validarFinos('texto', { escritorio: { titulo: { aire_arriba: '10' } } }).errores).toHaveLength(1)
    expect(validarFinos('texto', { movil: { titulo: { ancho: 391 } } }).errores).toHaveLength(1)
    expect(validarFinos('texto', { escritorio: { titulo: { mover_x: -721 } } }).errores).toHaveLength(1)
  })
  it('alto o proporción, nunca los dos; proporciones de la lista', () => {
    expect(validarFinos('imagen_ancha', { escritorio: { imagen: { alto: 600, proporcion: '4:3' } } }).errores[0]).toMatchObject({ campo: 'design.finos.escritorio.imagen.alto' })
    expect(validarFinos('imagen_ancha', { escritorio: { imagen: { proporcion: '2:1' } } }).errores).toHaveLength(1)
    for (const p of PROPORCIONES) expect(validarFinos('imagen_ancha', { escritorio: { imagen: { proporcion: p } } }).errores).toEqual([])
  })
  it('al borrar un elemento de una lista, sus ajustes se quitan sin error', () => {
    const finos = { escritorio: { 'tarjetas.k3f9.titulo': { aire_abajo: 32 }, 'tarjetas.a1.titulo': { aire_abajo: 8 } } }
    const sinK3f9 = { tarjetas: [TARJETAS.tarjetas[1]] }
    const r = validarFinos('tarjetas', finos, sinK3f9)
    expect(r.errores).toEqual([])
    expect(r.valor).toEqual({ escritorio: { 'tarjetas.a1.titulo': { aire_abajo: 8 } } })
    // limpiarFinos (el panel, al quitar el elemento) hace lo mismo.
    expect(limpiarFinos('tarjetas', { fondo: 'lima', finos }, sinK3f9)).toEqual({ fondo: 'lima', finos: { escritorio: { 'tarjetas.a1.titulo': { aire_abajo: 8 } } } })
    expect(limpiarFinos('tarjetas', { finos: { escritorio: { 'tarjetas.k3f9.titulo': { aire_abajo: 32 } } } }, sinK3f9)).toEqual({})
  })
  it('validarSeccion valida design.finos con el resto del diseño', () => {
    const ok = validarSeccion('texto', { design: { fondo: 'lima', finos: { escritorio: { titulo: { ancho: 600 } } } }, content: {} })
    expect(ok.ok).toBe(true)
    expect(ok.valor.design).toEqual({ fondo: 'lima', finos: { escritorio: { titulo: { ancho: 600 } } } })
    const mal = validarSeccion('texto', { design: { finos: { escritorio: { titulo: { ancho: 5000 } } } }, content: {} })
    expect(mal.ok).toBe(false)
    expect(mal.errores[0].campo).toBe('design.finos.escritorio.titulo.ancho')
    expect(validarSeccion('texto', { design: { finos: 'mucho' }, content: {} }).errores[0].campo).toBe('design.finos')
  })
  it('normalizarFinos (web y build) se queda con lo válido y nunca dibuja fuera de los topes', () => {
    const n = normalizarFinos('texto', { escritorio: { titulo: { ancho: 9999, aire_abajo: 20 }, nada: { x: 1 } }, raro: {} })
    expect(n).toEqual({ escritorio: { titulo: { aire_abajo: 20 } } })
    expect(normalizarFinos('texto', 'no')).toEqual({})
    expect(conFinos({ finos: { escritorio: {} } })).toBe(false)
    expect(conFinos({ finos: { movil: { titulo: { ancho: 200 } } } })).toBe(true)
  })
})

describe('Escritorio y móvil por separado', () => {
  const finos = { escritorio: { titulo: { aire_arriba: 48, aire_abajo: 25, ancho: 960, mover_x: 40 }, imagen: { alto: 600 } } }
  it('el móvil hereda la mitad del aire (y del alto) mientras no se toque; anchos y desplazamientos no', () => {
    expect(valoresDe(finos, 'titulo', 'movil')).toEqual({ valores: { aire_arriba: 24, aire_abajo: 13 }, heredados: ['aire_arriba', 'aire_abajo'] })
    expect(valoresDe(finos, 'imagen', 'movil').valores).toEqual({ alto: 300 })
  })
  it('lo tocado en el móvil manda; lo demás sigue heredando', () => {
    const conMovil = { ...finos, movil: { titulo: { aire_abajo: 4, ancho: 300 } } }
    expect(valoresDe(conMovil, 'titulo', 'movil')).toEqual({ valores: { aire_abajo: 4, ancho: 300, aire_arriba: 24 }, heredados: ['aire_arriba'] })
  })
  it('la proporción se hereda igual; una proporción o alto propios del móvil cortan la herencia', () => {
    const f = { escritorio: { imagen: { proporcion: '4:3' } } }
    expect(valoresDe(f, 'imagen', 'movil').valores).toEqual({ proporcion: '4:3' })
    expect(valoresDe({ ...f, movil: { imagen: { alto: 200 } } }, 'imagen', 'movil').valores).toEqual({ alto: 200 })
  })
  it('estiloFinos: clases por dispositivo y variables propias (sin heredar las de otro elemento)', () => {
    const e = estiloFinos(finos, 'titulo')
    expect(e.className.split(' ')).toEqual(['os-fe-mt', 'os-fe-mb', 'os-fe-w', 'os-fe-cen', 'os-fm-mt', 'os-fm-mb'])
    expect(e.style).toEqual({ '--fe-t': 48, '--fe-b': 25, '--fe-w': 960, '--fe-x': 40, '--fm-t': 24, '--fm-b': 13 })
    expect(estiloFinos(finos, 'titulo', { alineacion: 'izquierda' }).className).toContain('os-fe-izq')
    expect(estiloFinos({ escritorio: { seccion: { aire_arriba: 96 } } }, 'seccion', { relleno: true }).className).toBe('os-fe-pt os-fm-pt')
    expect(estiloFinos(finos, 'imagen', { parte: 'caja' })).toBe(null)
    expect(estiloFinos(finos, 'imagen', { parte: 'imagen' })).toEqual({ className: 'os-fe-h os-fm-h', style: { '--fe-h': 600, '--fm-h': 300 } })
    expect(estiloFinos({ escritorio: { imagen: { proporcion: '17:10' } } }, 'imagen').style['--fe-r']).toBe('17 / 10')
    expect(estiloFinos(finos, 'nada')).toBe(null)
  })
})

describe('La proporción elegida llega a «Cambiar imagen» (proporcionesDe)', () => {
  it('manda sobre la de Diseño, en escritorio y en móvil', () => {
    const base = proporcionesDe({ tipo: 'texto_imagen', design: { proporcion: '17:10' } })
    expect(base.escritorio).toEqual({ ancho: 17, alto: 10 })
    const p = proporcionesDe({ tipo: 'texto_imagen', design: { proporcion: '17:10', finos: { escritorio: { imagen: { proporcion: '3:4' } } } } })
    expect(p.escritorio).toEqual({ ancho: 3, alto: 4 })
    expect(p.movil).toEqual({ ancho: 3, alto: 4 }) // el móvil la hereda
    expect(p.etiquetaEscritorio).toMatch(/3:4 \(ajuste fino\)/)
  })
  it('un alto fijo se convierte en la proporción de su caja; galería y píldoras, toda la lista', () => {
    const a = proporcionesDe({ tipo: 'imagen_ancha', design: { finos: { escritorio: { imagen: { alto: 600 } } } } })
    expect(a.escritorio).toEqual({ ancho: 1440, alto: 600 })
    expect(a.movil).toEqual({ ancho: 390, alto: 300 })
    const g = proporcionesDe({ tipo: 'galeria', design: { columnas: 3, finos: { escritorio: { imagenes: { proporcion: '1:1' } }, movil: { imagenes: { proporcion: '16:9' } } } } })
    expect(g.escritorio).toEqual({ ancho: 1, alto: 1 })
    expect(g.movil).toEqual({ ancho: 16, alto: 9 })
    expect(tamanoImagenDe({ escritorio: { pildoras: { alto: 300 } } }, 'pildoras')).toEqual({ escritorio: { alto: 300 }, movil: { alto: 150 } })
  })
  it('sin ajustes finos, lo de siempre', () => {
    expect(proporcionesDe({ tipo: 'galeria', design: { columnas: 3 } })).toEqual(proporcionesDe({ tipo: 'galeria', design: { columnas: 3, finos: {} } }))
  })
})
