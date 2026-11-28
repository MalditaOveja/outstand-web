// Encuadre de las imágenes (§3.10, §4.2 y §5.1; fase 3, parte 3):
//  - las reglas de src/shared/encuadre.js (punto focal, teclas, zoom, proporción
//    real de cada uso) y sizes con el zoom (src/shared/images.js);
//  - que la web pinta el encuadre: object-position con el punto focal, el zoom
//    desde ese punto, srcset y sizes, width y height, alt vacío en las
//    decorativas, los logos enteros y el oscurecimiento de las píldoras según
//    el color dominante; y que la marca para «Cambiar imagen» solo sale en la
//    vista previa del panel, nunca en la web pública.
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import Sitio from '../../src/site/Sitio.jsx'
import { sitioSeed } from '../ayuda/sitio-seed.js'
import { atributosImagen, sizesConZoom } from '../../src/shared/images.js'
import {
  alCentro, campoConFoto, conEncuadre, encuadreParaGuardar, estaAlCentro, focoDesdePuntero, proporcionesDe, teclaEncuadre,
} from '../../src/shared/encuadre.js'
import { oscurecimientoPildora } from '../../src/shared/theme.js'
import { medios } from '../../seed/datos/ayuda.js'

const NATURA = '79cb00e80f65a00d0e636941d97783d0'

describe('Reglas del encuadre', () => {
  it('el punto focal sale de la posición del puntero sobre la foto, en % y dentro de 0–100', () => {
    const caja = { left: 100, top: 50, width: 400, height: 200 }
    expect(focoDesdePuntero(caja, 380, 120)).toEqual({ x: 70, y: 35 })
    expect(focoDesdePuntero(caja, 0, 999)).toEqual({ x: 0, y: 100 })
    expect(focoDesdePuntero({ width: 0 }, 10, 10)).toEqual({ x: 50, y: 50 })
  })
  it('flechas: 1 % (10 % con Mayús), sin salirse; Inicio al centro; + y − el zoom de 5 en 5 entre 100 y 200 %', () => {
    const c = { media: 'a', x: 50, y: 50, zoom: 1 }
    expect(teclaEncuadre(c, 'ArrowRight')).toMatchObject({ x: 51, y: 50 })
    expect(teclaEncuadre(c, 'ArrowUp', { mayus: true })).toMatchObject({ x: 50, y: 40 })
    expect(teclaEncuadre({ ...c, x: 98 }, 'ArrowRight', { mayus: true })).toMatchObject({ x: 100 })
    expect(teclaEncuadre({ ...c, y: 3 }, 'ArrowUp', { mayus: true })).toMatchObject({ y: 0 })
    expect(teclaEncuadre({ ...c, x: 10, y: 90 }, 'Home')).toMatchObject({ x: 50, y: 50 })
    expect(teclaEncuadre(c, '+')).toMatchObject({ zoom: 1.05 })
    expect(teclaEncuadre({ ...c, zoom: 2 }, '+')).toMatchObject({ zoom: 2 })
    expect(teclaEncuadre(c, '-')).toMatchObject({ zoom: 1 })
    expect(teclaEncuadre(c, 'a')).toBeNull()
    expect(teclaEncuadre(c, 'ArrowRight')).toHaveProperty('media', 'a')
  })
  it('al elegir otra foto, el encuadre vuelve al centro y al 100 %; «decorativa» se conserva', () => {
    expect(campoConFoto({ media: 'a', x: 10, y: 80, zoom: 1.6, decorativa: true }, 'b')).toEqual({ media: 'b', x: 50, y: 50, zoom: 1, decorativa: true })
    expect(campoConFoto(undefined, 'b')).toEqual({ media: 'b', x: 50, y: 50, zoom: 1, decorativa: false })
  })
  it('se guarda redondeado (x e y enteros, zoom con 2 decimales) y siempre dentro de los límites', () => {
    expect(encuadreParaGuardar({ x: 33.333, y: 101, zoom: 1.4449 })).toEqual({ x: 33, y: 100, zoom: 1.44 })
    expect(conEncuadre({ media: 'a', decorativa: true }, { zoom: 3 })).toEqual({ media: 'a', decorativa: true, x: 50, y: 50, zoom: 2 })
    expect(alCentro({ media: 'a', x: 10, y: 20, zoom: 1.5 })).toMatchObject({ x: 50, y: 50, zoom: 1 })
    expect(estaAlCentro({ media: 'a' })).toBe(true)
    expect(estaAlCentro({ media: 'a', zoom: 1.05 })).toBe(false)
  })
  it('proporción real de cada uso en escritorio (1440) y móvil (390)', () => {
    expect(proporcionesDe({ tipo: 'galeria', design: { columnas: 3, proporcion: 'libre' } })).toMatchObject({ recorta: true, escritorio: { ancho: 444, alto: 400 }, movil: { ancho: 4, alto: 3 } })
    expect(proporcionesDe({ tipo: 'galeria', design: { columnas: 2, proporcion: '3:4' } })).toMatchObject({ escritorio: { ancho: 3, alto: 4 }, movil: { ancho: 3, alto: 4 } })
    expect(proporcionesDe({ tipo: 'imagen_ancha', design: { altura: 'baja' } })).toMatchObject({ escritorio: { ancho: 1440, alto: 346 }, movil: { ancho: 390, alto: 200 } })
    expect(proporcionesDe({ tipo: 'imagen_ancha', design: { altura: 'foto' } }).recorta).toBe(false)
    expect(proporcionesDe({ tipo: 'texto_imagen', design: {} })).toMatchObject({ escritorio: { ancho: 17, alto: 10 } })
    expect(proporcionesDe({ tipo: 'pildoras' })).toMatchObject({ escritorio: { ancho: 321, alto: 250 }, movil: { ancho: 366, alto: 148 } })
    expect(proporcionesDe({ tipo: 'logos' }).recorta).toBe(false)
    expect(proporcionesDe({ uso: 'seo' })).toMatchObject({ escritorio: { ancho: 1200, alto: 630 } })
    expect(proporcionesDe({ uso: 'portada' })).toMatchObject({ escritorio: { ancho: 16, alto: 9 } })
  })
  it('sizes con el zoom: se agrandan los tamaños, nunca las condiciones', () => {
    expect(sizesConZoom('(max-width: 640px) 100vw, 33vw', 1.5)).toBe('(max-width: 640px) 150vw, 49.5vw')
    expect(sizesConZoom('(max-width: 640px) 760px, min(92vw, 1320px)', 2)).toBe('(max-width: 640px) 1520px, min(184vw, 2640px)')
    expect(sizesConZoom('100vw', 1)).toBe('100vw')
    expect(sizesConZoom('260px', 1.25)).toBe('325px')
  })
})

/** El sitio de los datos iniciales con la galería de Stands cambiada. */
function conGaleria(imagenes, cambiar) {
  return sitioSeed((f) => {
    const s = f.secciones.find((x) => x.id === 'pag_stands_s02')
    s.content = { ...s.content, imagenes: s.content.imagenes.map((el, i) => (imagenes[i] ? { ...el, imagen: imagenes[i] } : el)) }
    cambiar?.(f)
  })
}
const imgsDe = (html, idSeccion) => {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return [...doc.querySelectorAll(`[data-seccion="${idSeccion}"] img`)]
}

describe('La web pinta el encuadre', () => {
  const sitio = conGaleria([{ media: NATURA, x: 72, y: 35, zoom: 1.4, decorativa: false }, { media: '76b19bcdf145ee1d6d0a95d86c81ddce', x: 50, y: 50, zoom: 1, decorativa: true }])
  const html = renderToString(<Sitio sitio={sitio} ruta="/stands" />)
  const [a, b, c] = imgsDe(html, 'pag_stands_s02')

  it('object-position con el punto focal y el zoom desde ese punto', () => {
    expect(a.getAttribute('style')).toMatch(/object-position:\s*72% 35%/)
    expect(a.getAttribute('style')).toMatch(/transform:\s*scale\(1\.4\)/)
    expect(a.getAttribute('style')).toMatch(/transform-origin:\s*72% 35%/)
    expect(b.getAttribute('style')).toMatch(/object-position:\s*50% 50%/)
    expect(b.getAttribute('style')).not.toMatch(/transform/)
  })
  it('srcset con todos los tamaños, sizes (agrandado con el zoom), width y height', () => {
    const m = medios.find((x) => x.id === NATURA)
    expect(a.getAttribute('srcset').split(', ').map((x) => Number(x.split(' ')[1].replace('w', '')))).toEqual(m.variants.map((v) => v.w).sort((x, y) => x - y))
    expect(a.getAttribute('sizes')).toBe('(max-width: 640px) 140vw, 46.2vw')
    expect(b.getAttribute('sizes')).toBe('(max-width: 640px) 100vw, 33vw')
    expect(a.getAttribute('width')).toBe(String(m.width))
    expect(a.getAttribute('height')).toBe(String(m.height))
  })
  it('alt de la biblioteca; alt vacío en las decorativas', () => {
    const m = medios.find((x) => x.id === NATURA)
    expect(a.getAttribute('alt')).toBe(m.alt.es)
    expect(b.hasAttribute('alt')).toBe(true)
    expect(b.getAttribute('alt')).toBe('')
    expect(c.getAttribute('alt')).not.toBe('')
  })
  it('en la web pública no sale la marca de «Cambiar imagen»; en la vista previa del panel, sí (con la ruta del campo)', () => {
    expect(html).not.toContain('data-os-imagen')
    const previa = renderToString(<Sitio sitio={sitio} ruta="/stands" modo="vista_previa" />)
    const [p0, , p2] = imgsDe(previa, 'pag_stands_s02')
    expect(JSON.parse(p0.getAttribute('data-os-imagen'))).toEqual(['imagenes', 0, 'imagen'])
    expect(JSON.parse(p2.getAttribute('data-os-imagen'))).toEqual(['imagenes', 2, 'imagen'])
  })
  it('los logos se ven enteros: sin punto focal ni zoom aunque el campo los tenga', () => {
    const s = sitioSeed((f) => {
      const portada = f.secciones.find((x) => x.type === 'portada_logo')
      portada.content = { ...portada.content, logo: { ...portada.content.logo, x: 10, y: 10, zoom: 2 } }
    })
    const h = renderToString(<Sitio sitio={s} ruta="/" />)
    const logo = new DOMParser().parseFromString(h, 'text/html').querySelector('.os-portada__logo')
    expect(logo.getAttribute('style') ?? '').not.toMatch(/object-position|transform/)
    expect(logo.getAttribute('sizes')).toBe('(max-width: 1440px) 92vw, 1320px')
  })
  it('atributos de una imagen sin encuadre (logos de Marca): sin estilo', () => {
    const m = medios.find((x) => x.id === NATURA)
    expect(atributosImagen({ media: NATURA, x: 10, zoom: 2 }, m, { encuadre: false })).not.toHaveProperty('style')
  })
})

describe('Píldoras: el oscurecimiento sigue al color dominante de la foto que se elige', () => {
  const pildoras = (f) => f.secciones.find((x) => x.type === 'pildoras')
  const capas = (s, ruta) => {
    const doc = new DOMParser().parseFromString(renderToString(<Sitio sitio={s} ruta={ruta} />), 'text/html')
    return [...doc.querySelectorAll('.os-pildora')].map((li) => li.getAttribute('style'))
  }
  it('al cambiar la foto de una píldora por una muy clara, su capa se oscurece más (y siempre llega a 4,5:1)', () => {
    let ruta
    sitioSeed((f) => { const p = pildoras(f); ruta = f.paginas.find((x) => x.id === p.page_id).path.es })
    const con = (color) => sitioSeed((f) => {
      // Una foto nueva de la biblioteca con ese color dominante, puesta en la primera píldora.
      const copia = structuredClone(f.medios.find((m) => m.id === NATURA))
      copia.id = 'fotonueva'
      copia.dominant_color = color
      f.medios.push(copia)
      const p = pildoras(f)
      p.content = { ...p.content, pildoras: p.content.pildoras.map((el, i) => (i === 0 ? { ...el, imagen: { media: 'fotonueva', x: 50, y: 50, zoom: 1 } } : el)) }
    })
    const clara = '#f4f1e8'
    const oscura = '#1c1d18'
    expect(oscurecimientoPildora(clara)).toBeGreaterThan(oscurecimientoPildora(oscura))
    expect(capas(con(clara), ruta)[0]).toBe(`--os-capa:${oscurecimientoPildora(clara)}`)
    expect(capas(con(oscura), ruta)[0]).toBe(`--os-capa:${oscurecimientoPildora(oscura)}`)
    expect(oscurecimientoPildora(clara)).toBeGreaterThanOrEqual(0.35)
    expect(oscurecimientoPildora(clara)).toBeLessThanOrEqual(0.75)
    // Las fotos de las píldoras son siempre decorativas: alt vacío.
    const doc = new DOMParser().parseFromString(renderToString(<Sitio sitio={con(clara)} ruta={ruta} />), 'text/html')
    expect([...doc.querySelectorAll('.os-pildora img')].every((i) => i.getAttribute('alt') === '')).toBe(true)
  })
})
