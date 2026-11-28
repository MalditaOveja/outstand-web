// Piezas de la biblioteca de imágenes que comparten el panel y la API:
// firma real de los archivos (shared/firmas.js), saneador de SVG
// (shared/svg.js) y reglas de la subida y de «dónde se usa» (shared/medios.js).
import { describe, it, expect } from 'vitest'
import { tipoPorFirma, dimensiones, metadatos } from '../src/shared/firmas.js'
import { sanearSvg } from '../src/shared/svg.js'
import {
  anchosPara, altoPara, colorDominante, nombreDesdeArchivo, validarDatosSubida, validarCambiosMedio, idsEnValor,
} from '../src/shared/medios.js'
import { bytesDe } from './ayuda/medios.js'

const texto = (t) => new TextEncoder().encode(t)

describe('Firma real de los archivos', () => {
  it('reconoce WebP (con pérdida, sin pérdida y con transparencia), JPEG y PNG por sus bytes', () => {
    expect(tipoPorFirma(bytesDe('webp480'))).toBe('webp')
    expect(tipoPorFirma(bytesDe('webp600'))).toBe('webp')
    expect(tipoPorFirma(bytesDe('webp480alfa'))).toBe('webp')
    expect(tipoPorFirma(bytesDe('jpeg480'))).toBe('jpeg')
    expect(tipoPorFirma(bytesDe('png480'))).toBe('png')
  })
  it('un SVG es texto que empieza por <?xml, <svg, <!DOCTYPE o un comentario', () => {
    expect(tipoPorFirma(texto('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe('svg')
    expect(tipoPorFirma(texto('\uFEFF  <svg viewBox="0 0 1 1"></svg>'))).toBe('svg')
    expect(tipoPorFirma(texto('<!-- Illustrator --><svg>        </svg>'))).toBe('svg')
  })
  it('lo demás no es una imagen', () => {
    for (const t of ['%PDF-1.7 aaaaaaaaaa', '<!doctype html><html></html>', 'GIF89a.........', 'texto cualquiera', '<html><svg></svg></html>']) {
      expect(tipoPorFirma(texto(t)), t).toBe(null)
    }
    expect(tipoPorFirma(new Uint8Array(4))).toBe(null)
    expect(tipoPorFirma(null)).toBe(null)
  })
  it('lee las medidas de la cabecera de cada formato', () => {
    expect(dimensiones(bytesDe('webp480'), 'webp')).toEqual({ ancho: 480, alto: 320 }) // VP8
    expect(dimensiones(bytesDe('webp600'), 'webp')).toEqual({ ancho: 600, alto: 400 }) // VP8L
    expect(dimensiones(bytesDe('webp480alfa'), 'webp')).toEqual({ ancho: 480, alto: 320 }) // VP8X
    expect(dimensiones(bytesDe('jpeg480'), 'jpeg')).toEqual({ ancho: 480, alto: 320 })
    expect(dimensiones(bytesDe('png600'), 'png')).toEqual({ ancho: 600, alto: 400 })
    expect(dimensiones(texto('RIFF....WEBPnada'), 'webp')).toBe(null)
  })
  it('detecta los datos de la cámara o de ubicación (EXIF)', () => {
    expect(metadatos(bytesDe('jpeg480exif'), 'jpeg')).toEqual(['EXIF'])
    expect(metadatos(bytesDe('jpeg480'), 'jpeg')).toEqual([])
    expect(metadatos(bytesDe('webp480'), 'webp')).toEqual([])
    expect(metadatos(bytesDe('png480'), 'png')).toEqual([])
  })
})

describe('Saneador de SVG', () => {
  it('conserva un logo normal (con estilos de Illustrator) y le quita lo que sobra', () => {
    const r = sanearSvg('<?xml version="1.0"?><!-- Generador --><svg id="Capa_1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 50"><defs><style>.cls-1{fill:#99ff00;}</style><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><title>Logo</title><path class="cls-1" d="M0 0h200v50H0z"/><rect fill="url(#g)" width="10" height="10"/><use xlink:href="#g"/></svg>')
    expect(r.ok).toBe(true)
    expect(r.peligroso).toBe(false)
    expect(r.quitado).toEqual([])
    expect([r.ancho, r.alto]).toEqual([200, 50])
    expect(r.svg).toBe('<svg id="Capa_1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 50"><defs><style>.cls-1{fill:#99ff00;}</style><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><title>Logo</title><path class="cls-1" d="M0 0h200v50H0z"/><rect fill="url(#g)" width="10" height="10"/><use xlink:href="#g"/></svg>')
  })
  it('quita scripts, foreignObject, on…, enlaces y referencias externas, y avisa de que era peligroso', () => {
    const r = sanearSvg('<svg width="100" height="40" onload="alert(1)"><script type="text/javascript"><![CDATA[alert(2)]]></script><foreignObject><iframe src="https://x"></iframe></foreignObject><a xlink:href="javascript:alert(3)"><text>X</text></a><image href="https://x/y.png"/><use href="https://otra.web/s.svg#a"/><rect style="fill:url(https://x/p)" onclick="b()"/><style>@import url(https://x.css);</style></svg>')
    expect(r.ok).toBe(true)
    expect(r.peligroso).toBe(true)
    expect(r.svg).not.toMatch(/script|alert|foreignObject|iframe|https:|onload|onclick|javascript|@import|<a|<image/i)
    expect(r.quitado).toEqual(expect.arrayContaining(['scripts', 'contenido HTML (foreignObject)', 'acciones (atributos on…)', 'referencias externas', 'elementos «a»', 'elementos «image»']))
    expect([r.ancho, r.alto]).toEqual([100, 40])
  })
  it('no se deja engañar por trucos de escritura', () => {
    const trucos = [
      '<svg><SCRIPT>alert(1)</SCRIPT></svg>',
      '<svg><svg:script>alert(1)</svg:script></svg>',
      '<svg><rect ONLOAD="alert(1)"/></svg>',
      '<svg><use href=" javascript:alert(1)"/></svg>',
      '<svg><use href="&#106;avascript:alert(1)"/></svg>',
      '<svg><rect fill="url( &quot;https://x&quot; )"/></svg>',
      '<svg><rect style="background:url(&#104;ttps://x)"/></svg>',
      '<svg><scr<script>ipt>alert(1)</script></svg>',
      '<svg><style>rect{background:url("https://x")}</style></svg>',
      '<svg><text>&lt;script&gt;alert(1)&lt;/script&gt;</text></svg>',
    ]
    for (const t of trucos) {
      const r = sanearSvg(t)
      expect(r.ok, t).toBe(true)
      expect(r.svg, t).not.toMatch(/<script|onload=|javascript:|https:\/\/x/i)
    }
  })
  it('quita sin avisar los metadatos de los programas de diseño', () => {
    const r = sanearSvg('<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="x" sodipodi:docname="a.svg"><metadata><rdf:RDF><cc:Work/></rdf:RDF></metadata><sodipodi:namedview/><path d="M0 0"/></svg>')
    expect(r).toMatchObject({ ok: true, peligroso: false, quitado: [] })
    expect(r.svg).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>')
  })
  it('rechaza las entidades (<!DOCTYPE>, <!ENTITY>) y lo que no es un único <svg>', () => {
    expect(sanearSvg('<!DOCTYPE svg [<!ENTITY a "b">]><svg/>')).toMatchObject({ ok: false, error: expect.stringMatching(/entidades/) })
    expect(sanearSvg('<svg/><svg/>').ok).toBe(false)
    expect(sanearSvg('hola').ok).toBe(false)
    expect(sanearSvg(42).ok).toBe(false)
  })
  it('sin medidas, 512 × 512; con px, sin la unidad', () => {
    expect(sanearSvg('<svg></svg>')).toMatchObject({ ancho: 512, alto: 512 })
    expect(sanearSvg('<svg width="120px" height="30.4px"></svg>')).toMatchObject({ ancho: 120, alto: 30 })
  })
})

describe('Reglas de la subida', () => {
  it('cuatro anchos como máximo y nunca más grandes que el original', () => {
    expect(anchosPara(3000)).toEqual([480, 960, 1440, 2048])
    expect(anchosPara(2048)).toEqual([480, 960, 1440, 2048])
    expect(anchosPara(1600)).toEqual([480, 960, 1440, 1600])
    expect(anchosPara(987)).toEqual([480, 960, 987])
    expect(anchosPara(480)).toEqual([480])
    expect(anchosPara(300)).toEqual([300])
    expect(anchosPara(0)).toEqual([])
    expect(altoPara(480, 1600, 1067)).toBe(320)
  })
  it('color dominante: el grupo de colores con más píxeles, sin contar los transparentes', () => {
    const px = (lista) => Uint8ClampedArray.from(lista.flat())
    const verde = [153, 255, 0, 255]
    const oscuro = [21, 23, 11, 255]
    const transparente = [255, 0, 0, 0]
    expect(colorDominante(px([verde, verde, verde, oscuro, transparente, transparente, transparente, transparente]))).toBe('#99ff00')
    expect(colorDominante(px([transparente]))).toBe(null)
  })
  it('el nombre de la imagen sale del nombre del archivo', () => {
    expect(nombreDesdeArchivo('Stand Natura_final.JPG')).toBe('Stand Natura_final')
    expect(nombreDesdeArchivo('C:\\fotos\\feria  ifema.webp')).toBe('feria ifema')
    expect(nombreDesdeArchivo('.png')).toBe('Imagen')
  })
  it('los datos de una subida: campos cerrados y con su formato', () => {
    expect(validarDatosSubida({ title: ' Foto ', width: 10, height: 20, dominant_color: '#aabbcc', alt: { es: ' Hola  mundo ', en: '' } }))
      .toEqual({ ok: true, errores: [], valor: { title: 'Foto', width: 10, height: 20, dominant_color: '#aabbcc', alt: { es: 'Hola mundo' } } })
    expect(validarDatosSubida({ width: 20000, height: 1 }).errores[0].campo).toBe('width')
    expect(validarDatosSubida({ width: 10000, height: 10000 }).errores[0].mensaje).toMatch(/60 megapíxeles/)
    expect(validarDatosSubida({ title: 'x' }, { svg: true }).ok).toBe(true)
    expect(validarDatosSubida('hola').ok).toBe(false)
    expect(validarCambiosMedio({ alt: { ca: 'Hola' }, updated_at: 'x' })).toEqual({ ok: true, errores: [], valor: { alt: { ca: 'Hola' } } })
  })
})

describe('Dónde se usa: buscar ids en el borrador', () => {
  const A = 'a'.repeat(32)
  const B = 'b'.repeat(32)
  const ids = new Set([A, B])
  it('encuentra el id en campos de imagen, logos y textos con «media/<id>/»', () => {
    expect(idsEnValor({ imagenes: [{ id: 'k1', imagen: { media: A, x: 50 } }] }, ids)).toEqual(new Set([A]))
    expect(idsEnValor({ logo_claro: B }, ids)).toEqual(new Set([B]))
    expect(idsEnValor({ es: `<p><img src="/media/${A}/960.webp"></p>` }, ids)).toEqual(new Set([A]))
  })
  it('no confunde un id dentro de otro texto ni otras imágenes', () => {
    expect(idsEnValor({ es: `Mi referencia ${A} en un texto` }, ids)).toEqual(new Set())
    expect(idsEnValor({ media: 'c'.repeat(32) }, ids)).toEqual(new Set())
    expect(idsEnValor(null, ids)).toEqual(new Set())
  })
})
