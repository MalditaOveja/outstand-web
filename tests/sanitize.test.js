// Pruebas del saneador de HTML (anexo 02, C.3): el mismo para el navegador, la
// API y el build. Se prueba con los trucos habituales para colar código.
import { describe, it, expect } from 'vitest'
import { sanearHtml, hrefSeguro, srcSeguro, esExterno, textoPlano } from '../src/shared/sanitize.js'

const largo = (html) => sanearHtml(html, { perfil: 'rico_largo' })
const rico = (html) => sanearHtml(html, { perfil: 'rico' })

describe('Saneador: etiquetas', () => {
  it('deja las etiquetas permitidas del editor completo', () => {
    const html = '<p>a</p><h2>b</h2><h3>c</h3><p><strong>d</strong> <em>e</em><br>f</p><ul><li>g</li></ul><ol><li>h</li></ol><blockquote>i</blockquote>'
    expect(largo(html)).toBe(html)
  })
  it('convierte b → strong, i → em y div → p', () => {
    expect(largo('<b>x</b><i>y</i><div>z</div>')).toBe('<strong>x</strong><em>y</em><p>z</p>')
  })
  it('quita las demás etiquetas y conserva su texto', () => {
    expect(largo('<span>uno</span> <u>dos</u> <font color="red">tres</font> <h1>cuatro</h1>')).toBe('uno dos tres cuatro')
  })
  it('el perfil «rico» solo admite p, strong, em, a y br', () => {
    expect(rico('<h2>T</h2><p><strong>a</strong><em>b</em><br><a href="/x">c</a></p><ul><li>d</li></ul><img src="/m.webp">'))
      .toBe('T<p><strong>a</strong><em>b</em><br><a href="/x">c</a></p>d')
  })
  it('quita script, style, iframe, svg, math, template, object… con todo su contenido', () => {
    const html = '<script>alert(1)</script><style>p{}</style><iframe src="https://x.com"></iframe><svg><script>alert(2)</script><text>s</text></svg>'
      + '<math><mi>m</mi></math><template><p>t</p></template><object data="x">o</object><noscript>n</noscript><textarea>a</textarea><p>queda</p>'
    expect(largo(html)).toBe('<p>queda</p>')
  })
  it('un <script> sin cerrar se come el resto (y nunca se ejecuta)', () => {
    expect(largo('<p>a</p><script>alert(1)')).toBe('<p>a</p>')
  })
  it('quita comentarios, DOCTYPE y CDATA', () => {
    expect(largo('<!DOCTYPE html><!-- <script>x</script> --><p>a</p><![CDATA[ <b>x</b> ]]>')).toBe('<p>a</p>')
  })
  it('cierra las etiquetas que quedan abiertas y no anida párrafos', () => {
    expect(largo('<p>uno<p>dos<strong>tres')).toBe('<p>uno</p><p>dos<strong>tres</strong></p>')
    expect(largo('<ul><li>a<li>b</ul>')).toBe('<ul><li>a</li><li>b</li></ul>')
  })
  it('ignora cierres sin apertura', () => {
    expect(largo('a</p></strong></li>b')).toBe('ab')
  })
  it('quita las etiquetas vacías que deja el pegado', () => {
    expect(largo('<p></p><p><strong></strong></p><p>x</p><ul><li></li></ul>')).toBe('<p>x</p>')
  })
})

describe('Saneador: atributos', () => {
  it('quita style, class, id, title y cualquier on*', () => {
    expect(largo('<p style="color:red" class="c" id="i" title="t" onclick="alert(1)" onmouseover=alert(1)>x</p>')).toBe('<p>x</p>')
  })
  it('en «a» solo deja href; en «img» solo src y alt', () => {
    expect(largo('<a href="/x" title="t" style="s" download>y</a>')).toBe('<a href="/x">y</a>')
    expect(largo('<img src="/m.webp" alt="Foto" width="10" onerror="alert(1)" srcset="x">')).toBe('<img src="/m.webp" alt="Foto" loading="lazy">')
  })
  it('acepta atributos sin comillas, con comillas simples y en mayúsculas', () => {
    expect(largo("<A HREF='/a'>x</A><a href=/b>y</a>")).toBe('<a href="/a">x</a><a href="/b">y</a>')
  })
})

describe('Saneador: enlaces', () => {
  it('admite https://, mailto:, tel: y rutas propias', () => {
    expect(largo('<a href="https://ejemplo.com">a</a>')).toBe('<a href="https://ejemplo.com" rel="noopener noreferrer" target="_blank">a</a>')
    expect(largo('<a href="mailto:hola@outstandesign.com">b</a>')).toBe('<a href="mailto:hola@outstandesign.com">b</a>')
    expect(largo('<a href="tel:+34 600 000 000">c</a>')).toBe('<a href="tel:+34600000000">c</a>')
    expect(largo('<a href="/contacto">d</a>')).toBe('<a href="/contacto">d</a>')
  })
  it('los enlaces propios (/… o outstandesign.com) no se abren en otra pestaña', () => {
    expect(largo('<a href="https://outstandesign.com/stands">a</a>')).toBe('<a href="https://outstandesign.com/stands">a</a>')
    expect(largo('<a href="https://www.outstandesign.com">a</a>')).toBe('<a href="https://www.outstandesign.com">a</a>')
    expect(esExterno('https://outstandesign.com.evil.com/')).toBe(true)
    expect(esExterno('https://user@evil.com/')).toBe(true)
  })
  it.each([
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'java\tscript:alert(1)',
    'jav&#x61;script:alert(1)', 'jav&#97;script:alert(1)', 'javascript&colon;alert(1)', '&#106;avascript:alert(1)',
    'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', 'http://ejemplo.com', '//evil.com', '/\\evil.com',
    '\\\\evil.com', '/\t/evil.com', '/\n/evil.com', 'https:evil.com', 'https://', 'ftp://x.com', '#ancla', 'relativa.html',
  ])('quita el enlace con href="%s" y conserva su texto', (href) => {
    const html = `<a href="${href.replace(/"/g, '&quot;')}">texto</a>`
    expect(largo(html)).toBe('texto')
  })
  it('no anida enlaces', () => {
    expect(largo('<a href="/a">uno<a href="/b">dos</a></a>')).toBe('<a href="/a">uno</a><a href="/b">dos</a>')
  })
  it('hrefSeguro y srcSeguro', () => {
    expect(hrefSeguro('/x')).toBe('/x')
    expect(hrefSeguro('//x')).toBeNull()
    expect(srcSeguro('/media/a/480.webp')).toBe('/media/a/480.webp')
    expect(srcSeguro('https://media.outstandesign.com/media/a/480.webp')).toBe('https://media.outstandesign.com/media/a/480.webp')
    expect(srcSeguro('https://media.outstandesign.com.evil.com/a.webp')).toBeNull()
    expect(srcSeguro('https://otra-web.com/a.webp')).toBeNull()
    expect(srcSeguro('data:image/png;base64,AAAA')).toBeNull()
  })
})

describe('Saneador: imágenes', () => {
  it('solo rutas propias o el dominio de imágenes; las demás se quitan', () => {
    expect(largo('<img src="https://otra-web.com/a.jpg"><img src="data:image/png;base64,AA"><img src="javascript:alert(1)"><img>')).toBe('')
    expect(largo('<img src="https://media.outstandesign.com/media/x/480.webp" alt="a">')).toBe('<img src="https://media.outstandesign.com/media/x/480.webp" alt="a" loading="lazy">')
  })
  it('siempre llevan alt (por defecto, el que se indique)', () => {
    expect(sanearHtml('<img src="/m.webp">', { altPorDefecto: 'Título del artículo' })).toBe('<img src="/m.webp" alt="Título del artículo" loading="lazy">')
    expect(largo('<img src="/m.webp">')).toBe('<img src="/m.webp" alt="" loading="lazy">')
  })
})

describe('Saneador: texto', () => {
  it('escapa < y > sueltos y conserva las tildes y las entidades conocidas', () => {
    expect(largo('5 < 6 & 7 > 3 · &eacute;l · &laquo;hola&raquo; · &nbsp;·')).toBe('5 &lt; 6 &amp; 7 &gt; 3 · él · «hola» ·  ·')
  })
  it('no deja que un atributo con comillas «escape»', () => {
    // La dirección decodificada lleva espacios y comillas: no es válida y el enlace se quita.
    expect(largo('<a href="/x&quot; onclick=&quot;alert(1)">t</a>')).toBe('t')
    expect(largo('<a href="/x?a=&quot;b&quot;">t</a>')).toBe('<a href="/x?a=&quot;b&quot;">t</a>')
  })
  it('quita caracteres de control y el carácter nulo', () => {
    expect(largo('<p>a\u0000b\u0007c</p>')).toBe('<p>abc</p>')
    expect(largo('<scr\u0000ipt>alert(1)</script>')).not.toContain('<script')
  })
  it('textoPlano quita las etiquetas', () => {
    expect(textoPlano('<p>Hola <strong>mundo</strong></p><p>Adiós &amp; gracias</p>')).toBe('Hola mundo\nAdiós & gracias')
  })
})

describe('Saneador: estabilidad', () => {
  const muestras = [
    '<p>Hola <b>mundo</b></p><div>x</div><a href="https://a.com/?a=1&b=2">e</a>',
    '<ul><li>a<li>b</ul><p>uno<p>dos',
    'texto & <3 > "comillas" &foo; &amp;eacute;',
    '<img src="/m.webp" alt="a &quot;b&quot;"><a href="mailto:x@y.com">m</a>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>z',
  ]
  it.each(muestras)('sanear dos veces da lo mismo que una: %s', (html) => {
    const una = largo(html)
    expect(largo(una)).toBe(una)
  })
  it('una entrada que no es texto devuelve una cadena vacía', () => {
    expect(largo(null)).toBe('')
    expect(largo(undefined)).toBe('')
  })
})
