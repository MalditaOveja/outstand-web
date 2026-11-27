// Pruebas de src/shared/images.js: srcset, encuadre y direcciones de R2.
import { describe, it, expect } from 'vitest'
import { urlArchivo, srcset, varianteSrc, variantes, encuadre, estiloEncuadre, atributosImagen, atributosMedio, tamanos, proporcionCss, BASE_PRODUCCION } from '../src/shared/images.js'
import { medios } from '../seed/datos/ayuda.js'

const porNombre = Object.fromEntries(medios.map((m) => [m.nombre, { ...m, variants: m.variants.map(({ w, key, bytes }) => ({ w, key, bytes })) }]))
const oasis = porNombre['stand-oasis-climatico']
const luz = porNombre['instalacion-luz']

describe('direcciones de las imágenes', () => {
  it('en local y pruebas, /media/… de la propia web; en producción, media.outstandesign.com', () => {
    const k = oasis.variants[0].key
    expect(urlArchivo(k)).toBe(`/${k}`)
    expect(urlArchivo(k, BASE_PRODUCCION)).toBe(`https://media.outstandesign.com/${k}`)
    expect(urlArchivo(k, 'https://media.outstandesign.com/')).toBe(`https://media.outstandesign.com/${k}`)
  })
  it('solo claves media/<id>/<nombre>.<extensión>', () => {
    expect(urlArchivo('media/../secreto.webp')).toBeNull()
    expect(urlArchivo('otra/abc/480.webp')).toBeNull()
    expect(urlArchivo('media/abc/480.exe')).toBeNull()
    expect(urlArchivo(undefined)).toBeNull()
  })
})

describe('srcset', () => {
  it('todas las variantes de menor a mayor, con su ancho', () => {
    const s = srcset(oasis)
    const anchos = [...s.matchAll(/ (\d+)w/g)].map((m) => Number(m[1]))
    expect(anchos).toEqual([...anchos].sort((a, b) => a - b))
    expect(anchos).toEqual(oasis.variants.map((v) => v.w).sort((a, b) => a - b))
    expect(s).toContain(`/media/${oasis.id}/480.webp 480w`)
  })
  it('src: la primera variante de 960 px o más (o la mayor que haya)', () => {
    expect(varianteSrc(oasis).w).toBe(960)
    expect(varianteSrc({ variants: [{ w: 480, key: 'media/a/480.webp' }] }).w).toBe(480)
    expect(varianteSrc({ variants: [] })).toBeNull()
  })
  it('descarta variantes rotas', () => {
    expect(variantes({ variants: [{ w: 480, key: 'media/a/480.webp' }, { w: 0, key: 'media/a/0.webp' }, { w: 960, key: '../x' }] })).toHaveLength(1)
  })
  it('todas las imágenes de los datos iniciales tienen srcset con al menos 2 tamaños', () => {
    for (const m of Object.values(porNombre)) expect(variantes(m).length, m.nombre).toBeGreaterThanOrEqual(2)
  })
})

describe('encuadre', () => {
  it('punto focal y zoom dentro de sus límites', () => {
    expect(encuadre({ x: 120, y: -5, zoom: 3 })).toEqual({ x: 100, y: 0, zoom: 2 })
    expect(encuadre({})).toEqual({ x: 50, y: 50, zoom: 1 })
    expect(encuadre({ x: 'a', zoom: 0.5 })).toEqual({ x: 50, y: 50, zoom: 1 })
  })
  it('object-position con el punto focal; el zoom escala desde ese punto', () => {
    expect(estiloEncuadre({ x: 50, y: 55, zoom: 1 })).toEqual({ objectPosition: '50% 55%' })
    expect(estiloEncuadre({ x: 20, y: 80, zoom: 1.5 })).toEqual({ objectPosition: '20% 80%', transform: 'scale(1.5)', transformOrigin: '20% 80%' })
  })
})

describe('atributos de <img>', () => {
  it('con texto alternativo del idioma, ancho y alto, y carga diferida', () => {
    const a = atributosImagen({ media: luz.id, x: 50, y: 55, zoom: 1 }, luz, { sizes: '100vw' })
    expect(a).toMatchObject({ width: 987, height: 1481, alt: 'Visitante ante una instalación de luz amarilla y neones de colores', loading: 'lazy', decoding: 'async', sizes: '100vw' })
    expect(a.src).toBe(`/media/${luz.id}/960.webp`)
    expect(a).not.toHaveProperty('fetchPriority')
  })
  it('la primera imagen de la página: sin carga diferida y con prioridad alta', () => {
    const a = atributosImagen({ media: oasis.id }, oasis, { prioridad: true })
    expect(a).toMatchObject({ loading: 'eager', fetchPriority: 'high' })
  })
  it('decorativa: alt vacío (los lectores de pantalla la saltan)', () => {
    expect(atributosImagen({ media: oasis.id, decorativa: true }, oasis).alt).toBe('')
    expect(atributosImagen({ media: oasis.id }, oasis, { decorativa: true }).alt).toBe('')
  })
  it('en inglés usa el alt en inglés o, si falta, el español', () => {
    expect(atributosImagen({ media: oasis.id }, { ...oasis, alt: { es: 'Hola', en: 'Hello' } }, { idioma: 'en' }).alt).toBe('Hello')
    expect(atributosImagen({ media: oasis.id }, oasis, { idioma: 'en' }).alt).toBe(oasis.alt.es)
  })
  it('sin imagen o sin variantes: null', () => {
    expect(atributosImagen(null, oasis)).toBeNull()
    expect(atributosImagen({ media: 'x' }, undefined)).toBeNull()
    expect(atributosImagen({ media: 'x' }, { variants: [] })).toBeNull()
  })
  it('logos (solo el id, sin encuadre)', () => {
    const logo = porNombre['logo-naranja']
    expect(atributosMedio(logo.id, logo).alt).toBe('OUTSTAND')
    expect(atributosMedio(null, logo)).toBeNull()
  })
  it('sizes y proporciones', () => {
    expect(tamanos({ movil: '100vw', escritorio: '33vw' })).toBe('(max-width: 640px) 100vw, 33vw')
    expect(tamanos({ movil: '100vw', tableta: '50vw', escritorio: '33vw', maximo: '440px' })).toBe('(max-width: 640px) 100vw, (max-width: 1024px) 50vw, min(33vw, 440px)')
    expect(proporcionCss('17:10')).toBe('17 / 10')
    expect(proporcionCss('libre')).toBeUndefined()
  })
})
