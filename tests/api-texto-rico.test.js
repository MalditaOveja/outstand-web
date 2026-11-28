// Textos con formato (campos «rico» y «rico_largo», §5.1) escritos con el
// editor de texto con botones (fase 3, parte 4), contra la API de verdad:
//  - el saneador (el mismo del editor): lo peligroso se guarda saneado (§13.3, regla 5);
//  - los enlaces a páginas se guardan por id («pagina:<id>») y nada más con ese formato;
//  - las imágenes de la biblioteca dentro de un texto tienen que existir (400
//    junto al campo) y «Dónde se usa» las cuenta, también en las páginas legales;
//  - los marcadores de Legal se guardan como {{texto}}.
import { describe, it, expect, beforeEach } from 'vitest'
import { get, put, del, cargarDatos } from './ayuda/api.js'
import { subir, fotoValida } from './ayuda/medios.js'
import {
  sanearHtml, hrefRico, enlacePagina, imagenesEnHtml, paginasEnHtml, idImagenDe, textoPlano,
} from '../src/shared/sanitize.js'

const NATURA = '79cb00e80f65a00d0e636941d97783d0'
const NO_EXISTE = '0123456789abcdef0123456789abcdef'
const errorDe = (r, campo) => r.cuerpo?.errores?.find((e) => e.campo === campo)?.mensaje ?? ''

describe('saneador: enlaces a páginas por id e imágenes de la biblioteca', () => {
  it('«pagina:<id>» y «pagina:<id>#ancla» se conservan; cualquier otra cosa con «pagina:» se quita', () => {
    expect(sanearHtml('<p><a href="pagina:pag_retail">a</a> <a href="pagina:pag_retail#precios">b</a></p>', { perfil: 'rico' }))
      .toBe('<p><a href="pagina:pag_retail">a</a> <a href="pagina:pag_retail#precios">b</a></p>')
    for (const malo of ['pagina:', 'pagina:../admin', 'pagina:a b', 'pagina:a#B C', 'pagina:a/b', 'pagina:x#', 'pagina://x.com', 'pagina:javascript:alert(1)']) {
      expect(sanearHtml(`<p><a href="${malo}">x</a></p>`, { perfil: 'rico' }), malo).toBe('<p>x</p>')
    }
    expect(hrefRico('PAGINA:Pag_Retail')).toBe('pagina:pag_retail')
    expect(enlacePagina('pagina:pag_retail#precios')).toEqual({ id: 'pag_retail', ancla: 'precios' })
    expect(enlacePagina('https://x.com')).toBeNull()
  })

  it('sanear dos veces da lo mismo (forma canónica), también con enlaces a páginas e imágenes', () => {
    const h = sanearHtml('<h2 style="x">T</h2><p><a href="pagina:pag_retail">r</a> <b>n</b><img src="/media/abc/960.webp"></p><blockquote>c</blockquote>', { perfil: 'rico_largo' })
    expect(sanearHtml(h, { perfil: 'rico_largo' })).toBe(h)
  })

  it('al dibujar, resolverEnlace da la dirección real (o quita el enlace y deja el texto)', () => {
    const resolver = (href) => (href === 'pagina:pag_retail' ? '/retail' : href.startsWith('pagina:') ? null : href)
    expect(sanearHtml('<p><a href="pagina:pag_retail">a</a> <a href="pagina:oculta">b</a> <a href="https://x.com">c</a></p>', { perfil: 'rico', resolverEnlace: resolver }))
      .toBe('<p><a href="/retail">a</a> b <a href="https://x.com" rel="noopener noreferrer" target="_blank">c</a></p>')
  })

  it('al dibujar, resolverImagen añade srcset, sizes, width y height (y el alt que diga)', () => {
    const h = sanearHtml('<p><img src="/media/abc/960.webp" alt="viejo"></p>', {
      perfil: 'rico_largo',
      resolverImagen: (src) => ({ src: `https://media.outstandesign.com${src}`, srcset: 'a 480w, b 960w', sizes: '100vw', width: 1600, height: 900, alt: 'nuevo' }),
    })
    expect(h).toBe('<p><img src="https://media.outstandesign.com/media/abc/960.webp" srcset="a 480w, b 960w" sizes="100vw" width="1600" height="900" alt="nuevo" loading="lazy" decoding="async"></p>')
  })

  it('qué imágenes y páginas hay en un texto', () => {
    const h = '<p><img src="/media/aaa/960.webp" alt=""><img src="https://media.outstandesign.com/media/bbb/480.webp" alt=""><img src="/otra/c.png" alt=""><a href="pagina:p1">x</a><a href="pagina:p2#a">y</a><a href="pagina:p1">z</a></p>'
    expect(imagenesEnHtml(h)).toEqual(['aaa', 'bbb'])
    expect(paginasEnHtml(h)).toEqual(['p1', 'p2'])
    expect(idImagenDe('/media/aaa/1440.webp')).toBe('aaa')
    expect(idImagenDe('/media/aaa/')).toBeNull()
    expect(textoPlano('<p>a <a href="pagina:p1">b</a></p>')).toBe('a b')
  })
})

describe('API: guardar textos con formato', () => {
  beforeEach(cargarDatos)

  const seccion = async (pagina, id) => (await get(`/paginas/${pagina}`)).cuerpo.pagina.secciones.find((s) => s.id === id)

  it('«rico»: lo que llega del editor se guarda igual; lo peligroso, saneado', async () => {
    const s = await seccion('pag_stands', 'pag_stands_s03')
    const r = await put(`/secciones/${s.id}`, {
      updated_at: s.updated_at,
      content: {
        ...s.content,
        texto: { es: '<p onclick="x()" style="color:red"><b>Diseñamos</b> <a href="pagina:pag_retail">stands</a> <a href="javascript:alert(1)">malo</a><script>alert(1)</script></p><h2>no</h2><img src="/media/x/960.webp">' },
      },
    })
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(200)
    expect(r.cuerpo.seccion.content.texto.es).toBe('<p><strong>Diseñamos</strong> <a href="pagina:pag_retail">stands</a> malo</p>no')
  })

  it('«rico_largo»: títulos, listas, cita, salto e imagen de la biblioteca; «Dónde se usa» la cuenta', async () => {
    const s = await seccion('pag_nosotros', 'pag_nosotros_s02')
    const cuerpo = `<h2>Quiénes</h2><p>Uno<br>dos</p><ul><li>a</li></ul><ol><li>b</li></ol><blockquote>cita</blockquote><p><img src="/media/${NATURA}/960.webp" alt="Stand" loading="lazy"></p>`
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { cuerpo: { es: cuerpo } } })
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(200)
    expect(r.cuerpo.seccion.content.cuerpo.es).toBe(cuerpo)
    const usos = (await get(`/media/${NATURA}`)).cuerpo.usos
    expect(usos).toContainEqual(expect.objectContaining({ tipo: 'seccion', pagina: 'Nosotros', seccion: 'Texto largo' }))
  })

  it('una imagen dentro del texto que no está en la biblioteca: 400 junto al campo y no se guarda', async () => {
    const s = await seccion('pag_nosotros', 'pag_nosotros_s02')
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { cuerpo: { es: `<p>x<img src="/media/${NO_EXISTE}/960.webp" alt=""></p>` } } })
    expect(r.status).toBe(400)
    expect(errorDe(r, 'content.cuerpo.es')).toMatch(/biblioteca/)
    expect((await seccion('pag_nosotros', 'pag_nosotros_s02')).content.cuerpo.es).toBe(s.content.cuerpo.es)
  })

  it('Legal: los marcadores se guardan como {{texto}} y una foto en el texto cuenta en «Dónde se usa» (no se puede borrar)', async () => {
    const subida = await subir(fotoValida())
    expect(subida.status, JSON.stringify(subida.cuerpo)).toBe(201)
    const id = subida.cuerpo.medio.id
    const pag = (await get('/legal/paginas')).cuerpo.paginas.find((p) => p.key === 'aviso_legal')
    const cuerpo = `<p>Titulares: {{titulares}}. Correo: {{correo}}.</p><p>{{tabla_cookies}}</p><p><img src="/media/${id}/960.webp" alt="Firma"></p><p>{{fecha_actualizacion}}</p>`
    let r = await put('/legal/paginas/aviso_legal', { updated_at: pag.updated_at, body_html: { es: cuerpo } })
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(200)
    expect(r.cuerpo.pagina.body_html.es).toBe(cuerpo.replace('alt="Firma">', 'alt="Firma" loading="lazy">'))
    const usos = (await get(`/media/${id}`)).cuerpo.usos
    expect(usos).toEqual([expect.objectContaining({ tipo: 'legal', clave: 'aviso_legal', pagina: 'Aviso legal' })])
    expect((await del(`/media/${id}`)).status).toBe(409)
    // Sin la foto en el texto, ya se puede borrar.
    r = await put('/legal/paginas/aviso_legal', { updated_at: r.cuerpo.pagina.updated_at, body_html: { es: '<p>{{titulares}}</p>' } })
    expect(r.status).toBe(200)
    expect((await get(`/media/${id}`)).cuerpo.usos).toEqual([])
    expect((await del(`/media/${id}`)).status).toBe(200)
  })
})
