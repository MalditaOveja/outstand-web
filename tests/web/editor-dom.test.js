// Órdenes del editor de texto con botones (fase 3, parte 4) sobre el DOM de la
// caja editable (src/admin/editor/dom.js), en un navegador simulado: negrita y
// cursiva (también sin selección), títulos, cita, listas, enlaces, insertar
// (salto de línea, fichas, imágenes) y pegar bloques. Ninguna orden cambia el
// texto (salvo las que insertan) y la selección se queda donde estaba.
import { describe, it, expect, beforeEach } from 'vitest'
import * as dom from '../../src/admin/editor/dom.js'

let raiz
const caja = (html) => {
  document.body.innerHTML = '<div id="caja" contenteditable="true"></div>'
  raiz = document.getElementById('caja')
  raiz.innerHTML = html
  return raiz
}
beforeEach(() => caja('<p></p>'))

/** El texto de la caja tal como cuentan las posiciones (\n entre bloques, ￼ por fichas, imágenes y saltos). */
function textoPos(r = raiz) {
  let s = ''
  for (const u of dom._internos.unidades(r)) {
    while (s.length < u.ini) s += '\n'
    s += u.atomo ? '￼' : u.nodo.nodeValue
  }
  return s
}
/** Rango que elige `aguja` (la primera vez que sale, o la n-ésima). */
function elegir(aguja, n = 0) {
  const t = textoPos()
  let i = -1
  for (let k = 0; k <= n; k++) i = t.indexOf(aguja, i + 1)
  if (i === -1) throw new Error(`No está «${aguja}» en «${t}»`)
  return dom.rangoDe(raiz, { ini: i, fin: i + aguja.length })
}
/** Cursor justo después de `aguja`. */
function cursorTras(aguja) {
  const i = textoPos().indexOf(aguja) + aguja.length
  return dom.rangoDe(raiz, { ini: i, fin: i })
}
const html = () => raiz.innerHTML

describe('posiciones y selección', () => {
  it('el final de un párrafo y el principio del siguiente son posiciones distintas', () => {
    caja('<p>abc</p><p>def</p>')
    expect(textoPos()).toBe('abc\ndef')
    const fin = dom.rangoDe(raiz, { ini: 3, fin: 3 })
    const inicio = dom.rangoDe(raiz, { ini: 4, fin: 4 })
    expect(fin.startContainer.nodeValue).toBe('abc')
    expect(fin.startOffset).toBe(3)
    expect(inicio.startContainer.nodeValue).toBe('def')
    expect(inicio.startOffset).toBe(0)
  })

  it('una posición en un párrafo vacío (<p><br></p>) sigue en ese párrafo', () => {
    caja('<p>abc</p><p><br></p>')
    const p2 = raiz.children[1]
    expect(dom.posicionDe(raiz, p2, 0)).toBe(4)
    expect(dom.posicionDe(raiz, raiz.children[0], 1)).toBe(3)
  })

  it('posiciones → rango → posiciones da lo mismo, también con formato y fichas', () => {
    caja('<p>ho<strong>la <em>mu</em></strong>ndo <span data-marcador="correo" contenteditable="false">Correo</span>.</p><ul><li>uno</li><li>dos</li></ul>')
    for (const p of [{ ini: 0, fin: 4 }, { ini: 2, fin: 7 }, { ini: 9, fin: 11 }, { ini: 13, fin: 16 }, { ini: 5, fin: 5 }]) {
      expect(dom.posiciones(raiz, dom.rangoDe(raiz, p))).toEqual(p)
    }
    expect(textoPos()).toBe('hola mundo ￼.\nuno\ndos')
  })
})

describe('negrita y cursiva', () => {
  it('pone y quita la negrita de un trozo de una palabra, y la selección sigue en el mismo texto', () => {
    caja('<p>abcdef</p>')
    let r = dom.alternarEnLinea(raiz, elegir('cd'), 'strong')
    expect(html()).toBe('<p>ab<strong>cd</strong>ef</p>')
    expect(r.toString()).toBe('cd')
    expect(dom.estado(raiz, r).negrita).toBe(true)
    r = dom.alternarEnLinea(raiz, r, 'strong')
    expect(html()).toBe('<p>abcdef</p>')
  })

  it('al quitarla, el texto queda igual (sin <strong> vacíos) y se puede volver a poner', () => {
    caja('<p>abcdef</p>')
    let r = dom.alternarEnLinea(raiz, elegir('cd'), 'strong')
    r = dom.alternarEnLinea(raiz, r, 'strong')
    expect(raiz.textContent).toBe('abcdef')
    expect(raiz.querySelector('strong')).toBeNull()
    expect(r.toString()).toBe('cd')
  })

  it('envuelve el elemento entero si queda dentro: «hola <em>mundo</em>» → <strong>hola <em>mundo</em></strong>', () => {
    caja('<p>hola <em>mundo</em></p>')
    dom.alternarEnLinea(raiz, elegir('hola mundo'), 'strong')
    expect(html()).toBe('<p><strong>hola <em>mundo</em></strong></p>')
  })

  it('quitar la negrita del medio parte el <strong> en dos', () => {
    caja('<p><strong>abcdef</strong></p>')
    const r = dom.alternarEnLinea(raiz, elegir('cd'), 'strong')
    expect(html()).toBe('<p><strong>ab</strong>cd<strong>ef</strong></p>')
    expect(r.toString()).toBe('cd')
  })

  it('<b> e <i> (de lo pegado o del navegador) cuentan como negrita y cursiva', () => {
    caja('<p><b>abc</b> <i>def</i></p>')
    expect(dom.estado(raiz, elegir('abc')).negrita).toBe(true)
    expect(dom.estado(raiz, elegir('def')).cursiva).toBe(true)
    dom.alternarEnLinea(raiz, elegir('abc'), 'strong')
    dom.alternarEnLinea(raiz, elegir('def'), 'em')
    expect(html()).toBe('<p>abc def</p>')
  })

  it('en dos párrafos, cada uno lleva su negrita (sin juntar bloques)', () => {
    caja('<p>uno dos</p><p>tres cuatro</p>')
    const t = textoPos()
    const r = dom.rangoDe(raiz, { ini: t.indexOf('dos'), fin: t.indexOf('tres') + 4 })
    dom.alternarEnLinea(raiz, r, 'strong')
    expect(html()).toBe('<p>uno <strong>dos</strong></p><p><strong>tres</strong> cuatro</p>')
  })

  it('si una parte ya era negrita, la pone en todo (no la quita)', () => {
    caja('<p>ab<strong>cd</strong>ef</p>')
    dom.alternarEnLinea(raiz, elegir('abcdef'), 'strong')
    expect(raiz.querySelectorAll('strong').length).toBeGreaterThan(0)
    expect([...raiz.querySelector('p').childNodes].every((n) => n.nodeName === 'STRONG')).toBe(true)
    expect(raiz.textContent).toBe('abcdef')
  })

  it('sin selección: lo siguiente que se escriba sale en negrita (y la marca invisible no se guarda)', () => {
    caja('<p>hola</p>')
    const r = dom.alternarEnLinea(raiz, cursorTras('hola'), 'strong')
    r.insertNode(document.createTextNode(' mundo'))
    expect(raiz.querySelector('strong').textContent).toBe(`${dom.ZWSP} mundo`)
    expect(raiz.textContent.replace(dom.ZWSP, '')).toBe('hola mundo')
  })

  it('sin selección dentro de una negrita: lo siguiente sale sin negrita', () => {
    caja('<p><strong>hola</strong></p>')
    const r = dom.alternarEnLinea(raiz, cursorTras('hola'), 'strong')
    expect(r.startContainer.parentNode.nodeName).toBe('P')
  })
})

describe('títulos y cita', () => {
  it('Título (H2) convierte el párrafo y, otra vez, lo vuelve a párrafo', () => {
    caja('<p>Hola</p><p>Mundo</p>')
    let r = dom.ponerBloque(raiz, cursorTras('Ho'), 'h2')
    expect(html()).toBe('<h2>Hola</h2><p>Mundo</p>')
    expect(dom.estado(raiz, r).bloque).toBe('h2')
    r = dom.ponerBloque(raiz, r, 'h2')
    expect(html()).toBe('<p>Hola</p><p>Mundo</p>')
    expect(dom.posiciones(raiz, r)).toEqual({ ini: 2, fin: 2 })
  })

  it('con dos párrafos elegidos, los dos pasan a H3; la cita igual', () => {
    caja('<p>Uno</p><p>Dos</p><p>Tres</p>')
    const t = textoPos()
    dom.ponerBloque(raiz, dom.rangoDe(raiz, { ini: 1, fin: t.indexOf('Dos') + 1 }), 'h3')
    expect(html()).toBe('<h3>Uno</h3><h3>Dos</h3><p>Tres</p>')
    dom.ponerBloque(raiz, elegir('Tres'), 'blockquote')
    expect(html()).toBe('<h3>Uno</h3><h3>Dos</h3><blockquote>Tres</blockquote>')
    dom.ponerBloque(raiz, elegir('Tres'), 'blockquote')
    expect(html()).toBe('<h3>Uno</h3><h3>Dos</h3><p>Tres</p>')
  })

  it('un elemento de lista convertido en título sale de la lista (que se parte en dos)', () => {
    caja('<ul><li>a</li><li>b</li><li>c</li></ul>')
    dom.ponerBloque(raiz, elegir('b'), 'h2')
    expect(html()).toBe('<ul><li>a</li></ul><h2>b</h2><ul><li>c</li></ul>')
  })

  it('una cita pegada con párrafos dentro se deshace en párrafos', () => {
    caja('<blockquote><p>a</p><p>b</p></blockquote>')
    dom.ponerBloque(raiz, elegir('a'), 'blockquote')
    expect(html()).toBe('<p>a</p><p>b</p>')
  })

  it('el texto suelto en la caja (sin párrafo) y los <div> del navegador pasan a párrafos', () => {
    caja('hola <strong>mundo</strong><div>dos</div>')
    dom.ponerBloque(raiz, elegir('dos'), 'h2')
    expect(html()).toBe('<p>hola <strong>mundo</strong></p><h2>dos</h2>')
  })
})

describe('listas', () => {
  it('dos párrafos → una lista con viñetas; otra vez → párrafos', () => {
    caja('<p>uno</p><p>dos</p>')
    const r = dom.alternarLista(raiz, dom.rangoDe(raiz, { ini: 0, fin: 7 }), 'ul')
    expect(html()).toBe('<ul><li>uno</li><li>dos</li></ul>')
    expect(dom.estado(raiz, r).lista).toBe('ul')
    dom.alternarLista(raiz, dom.rangoDe(raiz, { ini: 0, fin: 7 }), 'ul')
    expect(html()).toBe('<p>uno</p><p>dos</p>')
  })

  it('de viñetas a numerada y al revés', () => {
    caja('<ul><li>uno</li><li>dos</li></ul>')
    dom.alternarLista(raiz, dom.rangoDe(raiz, { ini: 0, fin: 7 }), 'ol')
    expect(html()).toBe('<ol><li>uno</li><li>dos</li></ol>')
  })

  it('un párrafo justo debajo de una lista se une a ella', () => {
    caja('<ul><li>uno</li></ul><p>dos</p>')
    dom.alternarLista(raiz, elegir('dos'), 'ul')
    expect(html()).toBe('<ul><li>uno</li><li>dos</li></ul>')
  })

  it('quitar la lista a un elemento del medio la parte en dos', () => {
    caja('<ol><li>a</li><li>b</li><li>c</li></ol>')
    dom.alternarLista(raiz, elegir('b'), 'ol')
    expect(html()).toBe('<ol><li>a</li></ol><p>b</p><ol><li>c</li></ol>')
  })

  it('un título pasa a elemento de lista con su texto', () => {
    caja('<h2>Título</h2>')
    dom.alternarLista(raiz, elegir('Tít'), 'ul')
    expect(html()).toBe('<ul><li>Título</li></ul>')
  })
})

describe('enlaces', () => {
  it('pone un enlace en la selección; con formato dentro, es un solo enlace', () => {
    caja('<p>ver <strong>stands</strong> ya</p>')
    const r = dom.ponerEnlace(raiz, elegir('ver stands'), 'pagina:pag_stands')
    expect(html()).toBe('<p><a href="pagina:pag_stands">ver <strong>stands</strong></a> ya</p>')
    expect(dom.estado(raiz, r).enlace?.getAttribute('href')).toBe('pagina:pag_stands')
  })

  it('un enlace nuevo sobre otro lo sustituye (no se anidan)', () => {
    caja('<p><a href="https://a.com">abc</a>def</p>')
    dom.ponerEnlace(raiz, elegir('bcde'), 'mailto:hola@outstandesign.com')
    expect(raiz.querySelectorAll('a a').length).toBe(0)
    expect(html()).toBe('<p><a href="https://a.com">a</a><a href="mailto:hola@outstandesign.com">bcde</a>f</p>')
  })

  it('sin selección inserta el texto enlazado y deja el cursor detrás', () => {
    caja('<p>Escríbenos: </p>')
    const r = dom.ponerEnlace(raiz, cursorTras('Escríbenos: '), 'mailto:hola@outstandesign.com', 'hola@outstandesign.com')
    expect(html()).toBe('<p>Escríbenos: <a href="mailto:hola@outstandesign.com">hola@outstandesign.com</a></p>')
    expect(dom.posiciones(raiz, r)).toEqual({ ini: 34, fin: 34 })
  })

  it('cambiar y quitar un enlace', () => {
    caja('<p>ver <a href="pagina:pag_stands">stands</a></p>')
    const a = raiz.querySelector('a')
    dom.cambiarEnlace(raiz, a, 'pagina:pag_retail#precios')
    expect(a.getAttribute('href')).toBe('pagina:pag_retail#precios')
    const r = dom.quitarEnlace(raiz, a)
    expect(html()).toBe('<p>ver stands</p>')
    expect(r.toString()).toBe('stands')
  })
})

describe('insertar', () => {
  it('un salto de línea al final de un bloque lleva otro detrás para que se vea', () => {
    caja('<p>uno</p>')
    dom.insertar(raiz, cursorTras('uno'), document.createElement('br'))
    expect(html()).toBe('<p>uno<br><br></p>')
    caja('<p>unodos</p>')
    dom.insertar(raiz, cursorTras('uno'), document.createElement('br'))
    expect(html()).toBe('<p>uno<br>dos</p>')
  })

  it('una ficha cuenta como un carácter y el cursor queda detrás', () => {
    caja('<p>A: .</p>')
    const ficha = document.createElement('span')
    ficha.setAttribute('data-marcador', 'titulares')
    ficha.setAttribute('contenteditable', 'false')
    ficha.textContent = 'Titulares'
    const r = dom.insertar(raiz, cursorTras('A: '), ficha)
    expect(html()).toBe('<p>A: <span data-marcador="titulares" contenteditable="false">Titulares</span>.</p>')
    expect(dom.posiciones(raiz, r)).toEqual({ ini: 4, fin: 4 })
    // Nada se inserta dentro de una ficha.
    const dentro = document.createRange()
    dentro.setStart(ficha.firstChild, 3)
    dom.insertar(raiz, dentro, document.createTextNode('X'))
    expect(ficha.textContent).toBe('Titulares')
  })

  it('una imagen no entra en un enlace y sustituye a lo elegido', () => {
    caja('<p><a href="https://a.com">ab</a>cd</p>')
    const img = document.createElement('img')
    img.setAttribute('src', '/media/abc/960.webp')
    dom.insertar(raiz, cursorTras('a'), img)
    expect(raiz.querySelector('a img')).toBeNull()
    caja('<p>abcd</p>')
    dom.insertar(raiz, elegir('bc'), img)
    expect(html()).toBe('<p>a<img src="/media/abc/960.webp">d</p>')
  })

  it('lo pegado con bloques parte el párrafo en dos y va en medio', () => {
    caja('<p>abcdef</p>')
    const t = document.createElement('template')
    t.innerHTML = '<p>X</p><ul><li>Y</li></ul>'
    const r = dom.insertarFragmento(raiz, cursorTras('abc'), t.content)
    expect(html()).toBe('<p>abc</p><p>X</p><ul><li>Y</li></ul><p>def</p>')
    expect(r.startContainer.textContent).toBe('Y')
  })

  it('lo pegado sin bloques entra en la línea', () => {
    caja('<p>abcdef</p>')
    const t = document.createElement('template')
    t.innerHTML = '<strong>X</strong>'
    dom.insertarFragmento(raiz, cursorTras('abc'), t.content)
    expect(html()).toBe('<p>abc<strong>X</strong>def</p>')
  })
})

describe('estado de los botones', () => {
  it('negrita, cursiva, enlace, bloque y lista donde está el cursor', () => {
    caja('<h3><strong>a<em>b</em></strong></h3><ol><li><a href="https://x.com">c</a></li></ol><blockquote>d</blockquote>')
    expect(dom.estado(raiz, elegir('b'))).toMatchObject({ negrita: true, cursiva: true, enlace: null, bloque: 'h3', lista: null })
    expect(dom.estado(raiz, elegir('ab'))).toMatchObject({ negrita: true, cursiva: false })
    const c = dom.estado(raiz, elegir('c'))
    expect(c.enlace?.getAttribute('href')).toBe('https://x.com')
    expect(c.lista).toBe('ol')
    expect(dom.estado(raiz, elegir('d')).bloque).toBe('blockquote')
  })
})

describe('ordenar la caja', () => {
  it('vacía → un párrafo vacío para escribir; quita el espacio entre bloques', () => {
    caja('')
    dom.ordenarRaiz(raiz)
    expect(html()).toBe('<p><br></p>')
    caja('<p>a</p>\n  <ul>\n<li>b</li>\n</ul>')
    dom.ordenarRaiz(raiz)
    expect(html()).toBe('<p>a</p><ul><li>b</li></ul>')
  })
})
