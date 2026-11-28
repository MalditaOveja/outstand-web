// HTML del editor de texto con botones (fase 3, parte 4; src/admin/editor/html.js):
// lo que sale de la caja (siempre por el saneador, el mismo HTML de §5.1), las
// fichas de los marcadores de Legal, lo pegado desde Word, Google Docs u otra
// web (limpio al momento) y las reglas de la ventana del enlace.
import { describe, it, expect } from 'vitest'
import { aEditor, desdeEditor, limpiarPegado, hrefDe, datosDeHref, describirHref, htmlFicha } from '../../src/admin/editor/html.js'
import { sanearHtml } from '../../src/shared/sanitize.js'
import { ZWSP } from '../../src/admin/editor/dom.js'

const caja = (html) => {
  const d = document.createElement('div')
  d.innerHTML = html
  return d
}

describe('de la caja a lo que se guarda (desdeEditor)', () => {
  it('sale saneado, en la forma canónica (sanear otra vez no cambia nada)', () => {
    const h = desdeEditor(caja('<p style="color:red" class="x">Hola <b>mundo</b> <span style="font-size:30px">grande</span><script>alert(1)</script></p><div>dos</div>'), { perfil: 'rico' })
    expect(h).toBe('<p>Hola <strong>mundo</strong> grande</p><p>dos</p>')
    expect(sanearHtml(h, { perfil: 'rico' })).toBe(h)
  })

  it('«rico» solo admite p strong em a br: títulos y listas se quedan en texto', () => {
    expect(desdeEditor(caja('<h2>Tí</h2><ul><li>uno</li></ul>'), { perfil: 'rico' })).toBe('Tíuno')
    expect(desdeEditor(caja('<h2>Tí</h2><ul><li>uno</li></ul>'), { perfil: 'rico_largo' })).toBe('<h2>Tí</h2><ul><li>uno</li></ul>')
  })

  it('lo suelto va en un párrafo; sin el <br> final del navegador, los espacios duros ni la marca invisible', () => {
    expect(desdeEditor(caja(`hola${ZWSP}&nbsp; <strong>${ZWSP}</strong>mundo<br>`), { perfil: 'rico' })).toBe('<p>hola mundo</p>')
    expect(desdeEditor(caja('<p><br></p>'), { perfil: 'rico' })).toBe('')
    expect(desdeEditor(caja('<p>uno<br>dos</p>'), { perfil: 'rico' })).toBe('<p>uno<br>dos</p>')
  })

  it('los enlaces a páginas se guardan por id (pagina:<id>); los externos, con rel y target', () => {
    const h = desdeEditor(caja('<p><a href="pagina:pag_retail#precios">Retail</a> y <a href="https://ejemplo.com">otra web</a> y <a href="javascript:alert(1)">malo</a></p>'), { perfil: 'rico' })
    expect(h).toBe('<p><a href="pagina:pag_retail#precios">Retail</a> y <a href="https://ejemplo.com" rel="noopener noreferrer" target="_blank">otra web</a> y malo</p>')
  })

  it('las fichas vuelven a ser {{marcadores}} en Legal; fuera de Legal no se guardan', () => {
    const html = `<p>De ${htmlFicha('titulares')} (${htmlFicha('correo')})</p><p>${htmlFicha('tabla_cookies')}</p><p>${htmlFicha('fecha_actualizacion')}</p>`
    expect(desdeEditor(caja(html), { perfil: 'rico_largo', marcadores: true }))
      .toBe('<p>De {{titulares}} ({{correo}})</p><p>{{tabla_cookies}}</p><p>{{fecha_actualizacion}}</p>')
    expect(desdeEditor(caja(html), { perfil: 'rico_largo' })).toBe('<p>De ()</p>')
    expect(desdeEditor(caja('<p><span data-marcador="otro">x</span></p>'), { perfil: 'rico_largo', marcadores: true })).toBe('')
  })

  it('las imágenes de la biblioteca se guardan con src y alt (nada más)', () => {
    expect(desdeEditor(caja('<p><img src="/media/abc123/960.webp" alt="Stand" width="10" style="x" onerror="y"></p>'), { perfil: 'rico_largo' }))
      .toBe('<p><img src="/media/abc123/960.webp" alt="Stand" loading="lazy"></p>')
  })
})

describe('de lo guardado a la caja (aEditor)', () => {
  it('los marcadores del texto se ven como fichas (no los de dentro de una etiqueta)', () => {
    const h = aEditor('<p>{{titulares}} <a href="https://x.com/{{correo}}">x</a> {{otro}}</p>', { marcadores: true })
    expect(h).toBe(`<p>${htmlFicha('titulares')} <a href="https://x.com/{{correo}}">x</a> {{otro}}</p>`)
    expect(htmlFicha('correo')).toBe('<span class="op-ficha" contenteditable="false" data-marcador="correo">Correo de privacidad</span>')
  })
  it('vacío: un párrafo vacío para poder escribir; sin marcadores, el HTML tal cual', () => {
    expect(aEditor('')).toBe('<p><br></p>')
    expect(aEditor(undefined)).toBe('<p><br></p>')
    expect(aEditor('<p>{{titulares}}</p>')).toBe('<p>{{titulares}}</p>')
  })
  it('ida y vuelta: lo guardado → caja → guardado no cambia', () => {
    const g = '<h2>Datos</h2><p>Titulares: {{titulares}}. <strong>Correo</strong>: <a href="pagina:pag_contacto">{{correo}}</a></p><ul><li>uno</li></ul><blockquote>cita</blockquote><p>{{tabla_cookies}}</p>'
    expect(desdeEditor(caja(aEditor(g, { marcadores: true })), { perfil: 'rico_largo', marcadores: true })).toBe(g)
  })
})

describe('pegar (limpiarPegado)', () => {
  const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal{font-family:Calibri}</style></head><body>
<!--StartFragment--><p class=MsoNormal style="margin:0"><b><span style='font-family:"Arial";color:#333'>Negrita de Word</span></b><span style='color:red'> y normal</span><o:p></o:p></p>
<h1 style="font-size:40px">Título grande</h1><p class=MsoListParagraph><i>cursiva</i> <a href="javascript:alert(1)">malo</a> <a href="https://ejemplo.com">bueno</a></p>
<img src="https://otra.web/foto.png"><script>alert(1)</script><!--EndFragment--></body></html>`

  it('Word: quita estilos, fuentes, colores, scripts y enlaces peligrosos; deja negrita, cursiva, títulos y enlaces buenos', () => {
    const { html, imagenesQuitadas } = limpiarPegado({ html: WORD }, { perfil: 'rico_largo' })
    expect(html).toBe('<p><strong>Negrita de Word</strong> y normal</p><h2>Título grande</h2><p><em>cursiva</em> malo <a href="https://ejemplo.com" rel="noopener noreferrer" target="_blank">bueno</a></p>')
    expect(html).not.toMatch(/style|class|font|script|javascript|Mso/i)
    expect(imagenesQuitadas).toBe(1)
  })

  it('Google Docs: el <b style="font-weight:normal"> que lo envuelve todo no es negrita; los estilos de negrita y cursiva sí', () => {
    const gdocs = '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-weight:400">Normal </span><span style="font-weight:700">negrita</span> <span style="font-style:italic">cursiva</span></p></b>'
    expect(limpiarPegado({ html: gdocs }, { perfil: 'rico' }).html).toBe('<p>Normal <strong>negrita</strong> <em>cursiva</em></p>')
  })

  it('en un campo «rico», los títulos y listas pegados se quedan en texto; las imágenes se quitan', () => {
    const { html, imagenesQuitadas } = limpiarPegado({ html: '<h2>Tít</h2><p>a <img src="/media/x/960.webp" alt=""></p>' }, { perfil: 'rico' })
    expect(html).toBe('Tít<p>a</p>')
    expect(imagenesQuitadas).toBe(1)
  })

  it('las imágenes de la propia biblioteca se pueden pegar en un texto largo', () => {
    const { html, imagenesQuitadas } = limpiarPegado({ html: '<p><img src="/media/abc/960.webp" alt="Stand"></p>' }, { perfil: 'rico_largo' })
    expect(html).toBe('<p><img src="/media/abc/960.webp" alt="Stand" loading="lazy"></p>')
    expect(imagenesQuitadas).toBe(0)
  })

  it('texto sin formato: una línea va en la línea; con líneas en blanco, párrafos; un salto, <br>', () => {
    expect(limpiarPegado({ texto: 'hola <b>no</b> & co' }).html).toBe('hola &lt;b&gt;no&lt;/b&gt; &amp; co')
    expect(limpiarPegado({ texto: 'uno\r\ndos\n\ntres' }).html).toBe('<p>uno<br>dos</p><p>tres</p>')
  })

  it('en Legal, los {{marcadores}} pegados (o las fichas copiadas del propio editor) son fichas', () => {
    expect(limpiarPegado({ texto: 'A {{correo}}' }, { marcadores: true }).html).toBe(`A ${htmlFicha('correo')}`)
    expect(limpiarPegado({ html: `<p>De ${htmlFicha('titulares')}</p>` }, { perfil: 'rico_largo', marcadores: true }).html).toBe(`<p>De ${htmlFicha('titulares')}</p>`)
    expect(limpiarPegado({ texto: 'A {{correo}}' }).html).toBe('A {{correo}}')
  })
})

describe('la ventana del enlace (hrefDe), con las reglas del saneador', () => {
  it('página de la web: por id, con un ancla opcional', () => {
    expect(hrefDe({ tipo: 'pagina', page_id: 'pag_retail' })).toEqual({ href: 'pagina:pag_retail' })
    expect(hrefDe({ tipo: 'pagina', page_id: 'pag_retail', ancla: '#Precios' })).toEqual({ href: 'pagina:pag_retail#precios' })
    expect(hrefDe({ tipo: 'pagina', page_id: '' })).toMatchObject({ campo: 'page_id' })
    expect(hrefDe({ tipo: 'pagina', page_id: 'p', ancla: 'con espacios' })).toMatchObject({ campo: 'ancla' })
  })
  it('dirección web: solo https://', () => {
    expect(hrefDe({ tipo: 'url', url: ' https://ejemplo.com/a?b=1 ' })).toEqual({ href: 'https://ejemplo.com/a?b=1' })
    expect(hrefDe({ tipo: 'url', url: 'http://ejemplo.com' }).error).toMatch(/https:\/\//)
    expect(hrefDe({ tipo: 'url', url: 'ejemplo.com' }).error).toMatch(/Página de la web/)
    expect(hrefDe({ tipo: 'url', url: 'javascript:alert(1)' })).toMatchObject({ campo: 'url' })
    expect(hrefDe({ tipo: 'url', url: 'https://ejem plo.com' })).toMatchObject({ campo: 'url' })
    expect(hrefDe({ tipo: 'url', url: '' })).toMatchObject({ campo: 'url' })
  })
  it('correo y teléfono', () => {
    expect(hrefDe({ tipo: 'correo', url: 'hola@outstandesign.com' })).toEqual({ href: 'mailto:hola@outstandesign.com' })
    expect(hrefDe({ tipo: 'correo', url: 'hola@' })).toMatchObject({ campo: 'url' })
    expect(hrefDe({ tipo: 'telefono', url: '+34 600 00 00 00' })).toEqual({ href: 'tel:+34600000000' })
    expect(hrefDe({ tipo: 'telefono', url: 'llámame' })).toMatchObject({ campo: 'url' })
    expect(hrefDe({ tipo: 'otro' })).toMatchObject({ campo: 'tipo' })
  })
  it('de un enlace que ya existe a la ventana, y su descripción', () => {
    expect(datosDeHref('pagina:pag_retail#precios')).toMatchObject({ tipo: 'pagina', page_id: 'pag_retail', ancla: 'precios' })
    expect(datosDeHref('mailto:a@b.es')).toMatchObject({ tipo: 'correo', url: 'a@b.es' })
    expect(datosDeHref('tel:+34600')).toMatchObject({ tipo: 'telefono', url: '+34600' })
    expect(datosDeHref('https://x.com')).toMatchObject({ tipo: 'url', url: 'https://x.com' })
    const paginas = [{ id: 'pag_retail', internal_name: 'Retail', path: { es: '/retail' } }]
    expect(describirHref('pagina:pag_retail#precios', paginas)).toBe('Retail (/retail#precios)')
    expect(describirHref('pagina:borrada', paginas)).toBe('una página que ya no existe')
  })
})
