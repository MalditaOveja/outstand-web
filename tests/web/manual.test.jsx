// Manual dentro del panel (decisión 23; fase 3, parte 6).
//  - cada pantalla del menú, el editor, el bloque, la vista previa y las ventanas
//    grandes tienen su apartado, y su «?» lleva a él;
//  - todos los enlaces del manual llevan a un apartado (y a una parte) que existe;
//  - cada apartado de pantalla tiene para qué sirve (dos frases), pasos, opciones y
//    qué llega a la web; «Tipos de sección» sale de los esquemas;
//  - sin tecnicismos ni jerga de fases (en el manual y en las pantallas);
//  - el buscador no distingue tildes ni mayúsculas y resalta lo encontrado;
//  - el panel lateral: foco dentro, Tab sin salir, Esc cierra y el foco vuelve al «?»;
//  - la pantalla «Manual»: índice, apartado, buscador y apartado que no existe;
//  - contraste AA y 44 px de los controles nuevos.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { readFileSync, readdirSync } from 'node:fs'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { MENU, leerRuta, rutaDe } from '../../src/admin/rutas.js'
import {
  APARTADOS, LISTA, AYUDA_PANTALLA, AYUDA_VENTANA, GRUPOS_MANUAL, hayApartado, ayudaDe, rutaManual, trozosDe, buscarEnManual, plano,
} from '../../src/admin/manual/indice.js'
import { normalizar, palabrasDe, resaltar, trocearMarcas, textoPlano, recortar } from '../../src/admin/manual/texto.js'
import { TIPOS_CATALOGO } from '../../src/shared/schemas/index.js'
import { contraste } from '../../src/shared/theme.js'
import { Cabecera } from '../../src/admin/componentes/comun.jsx'
import { PanelAyuda, Articulo, BotonAyuda } from '../../src/admin/componentes/Ayuda.jsx'
import Modal from '../../src/admin/componentes/Modal.jsx'
import Manual from '../../src/admin/pantallas/Manual.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const cssPanel = readFileSync('src/admin/admin.css', 'utf8')

// ── Dibujar con el contexto del panel ───────────────────────────────
let montados = []
function dibujar(jsx, valor = {}) {
  const caja = document.createElement('div')
  caja.className = 'op-panel'
  document.body.append(caja)
  const raiz = createRoot(caja)
  const contexto = { ruta: { pantalla: 'inicio', params: {} }, abrirAyuda: vi.fn(), navegar: vi.fn(), ...valor }
  act(() => raiz.render(<ContextoPanel.Provider value={contexto}>{jsx}</ContextoPanel.Provider>))
  const m = { caja, raiz, contexto, quitar: () => { act(() => raiz.unmount()); caja.remove() } }
  montados.push(m)
  return m
}
afterEach(() => { for (const m of montados) { try { m.quitar() } catch { /* ya quitado */ } } montados = [] })
const tecla = (key, opciones = {}) => act(() => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opciones })) })
const escribir = (input, valor) => act(() => {
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  set.call(input, valor)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})

const PANTALLAS_MENU = MENU.flatMap((g) => g.pantallas).filter((p) => p.clave !== 'manual')

// Todos los textos de un apartado, con sus marcas (para comprobar enlaces).
function textosConMarcas(a) {
  const l = [a.para]
  const de = (b) => {
    l.push(b.para ?? '', b.titulo ?? '', ...(b.pasos ?? []))
    for (const g of b.opciones ?? []) for (const [n, t] of g.items) l.push(n, t)
    for (const [k, t] of b.atajos ?? []) l.push(k, t)
    for (const n of [...(b.notas ?? []), ...(b.noDisponible ?? [])]) l.push(n.titulo, n.texto)
    if (b.publicar) l.push(...b.publicar.llega, ...b.publicar.noLlega)
  }
  de(a)
  for (const p of a.partes ?? []) de(p)
  return l.filter(Boolean)
}

describe('cada pantalla tiene su apartado', () => {
  it.each(PANTALLAS_MENU.map((p) => [p.titulo, p.clave]))('%s', (_, clave) => {
    expect(AYUDA_PANTALLA[clave], `falta el apartado de «${clave}» en AYUDA_PANTALLA`).toBeTruthy()
    expect(hayApartado(AYUDA_PANTALLA[clave])).toBe(true)
  })
  it.each([['editor de página', 'editor'], ['bloque global', 'bloque'], ['vista previa a pantalla completa', 'vista_previa']])('%s', (_, clave) => {
    expect(hayApartado(AYUDA_PANTALLA[clave])).toBe(true)
  })
  it('la pestaña «Ajustes de la página» abre su propio apartado', () => {
    expect(ayudaDe(leerRuta('/admin/paginas/pag_stands/ajustes'))).toBe('ajustes-de-la-pagina')
    expect(ayudaDe(leerRuta('/admin/paginas/pag_stands'))).toBe('editor-de-pagina')
    expect(ayudaDe(leerRuta('/admin/no-existe'))).toBe(null)
  })
  it.each(Object.entries(AYUDA_VENTANA))('ventana grande «%s» → %s', (_, destino) => {
    expect(hayApartado(destino)).toBe(true)
  })
  it('las cuatro ventanas grandes llevan su «?» en el código', () => {
    const leer = (r) => readFileSync(r, 'utf8')
    expect(leer('src/admin/componentes/CambiarImagen.jsx')).toContain('ayuda={AYUDA_VENTANA.cambiar_imagen}')
    expect(leer('src/admin/componentes/EditorTexto.jsx')).toContain('ayuda={AYUDA_VENTANA.enlace}')
    expect(leer('src/admin/pantallas/EditorPagina.jsx')).toContain('ayuda={AYUDA_VENTANA.biblioteca}')
    expect(leer('src/admin/componentes/NuevaPagina.jsx')).toContain('AYUDA_VENTANA.nueva_pagina')
  })
})

describe('contenido del manual', () => {
  it('31 apartados, con claves únicas y en los grupos del índice', () => {
    expect(LISTA.length).toBe(31)
    expect(new Set(LISTA.map((a) => a.clave)).size).toBe(LISTA.length)
    for (const a of LISTA) expect(GRUPOS_MANUAL, a.clave).toContain(a.grupo)
    expect([...new Set(LISTA.map((a) => a.grupo))]).toEqual(GRUPOS_MANUAL)
  })
  it('todos los enlaces y «Relacionado» llevan a un apartado (y a una parte) que existe', () => {
    for (const a of LISTA) {
      for (const t of textosConMarcas(a)) {
        for (const p of trocearMarcas(t).filter((x) => x.t === 'enlace')) {
          const destino = p.parte ? `${p.a}#${p.parte}` : p.a
          expect(hayApartado(destino), `${a.clave}: enlace a «${destino}»`).toBe(true)
        }
      }
      for (const r of a.relacionado ?? []) expect(hayApartado(r), `${a.clave}: relacionado «${r}»`).toBe(true)
      const ids = (a.partes ?? []).map((p) => p.id)
      expect(new Set(ids).size, a.clave).toBe(ids.length)
    }
  })
  const DE_PANTALLA = [...new Set([...Object.values(AYUDA_PANTALLA), 'ajustes-de-la-pagina', ...Object.values(AYUDA_VENTANA).map((d) => d.split('#')[0])])]
  it.each(DE_PANTALLA)('«%s»: para qué sirve (2 frases), pasos, opciones y qué llega a la web', (clave) => {
    const a = APARTADOS[clave]
    const frases = plano(a.para).split(/(?<=[.!?])\s+/).filter(Boolean)
    expect(frases.length, a.para).toBeLessThanOrEqual(2)
    expect(a.pasos?.length).toBeGreaterThan(0)
    expect(a.opciones?.flatMap((g) => g.items).length).toBeGreaterThan(0)
    expect(a.publicar?.llega.length).toBeGreaterThan(0)
    expect(a.publicar?.noLlega.length).toBeGreaterThan(0)
  })
  it('las partes de las ventanas grandes (Nueva página, Poner un enlace) tienen pasos y opciones', () => {
    for (const destino of ['paginas#nueva-pagina', 'editor-de-texto#enlace']) {
      const [c, id] = destino.split('#')
      const parte = APARTADOS[c].partes.find((p) => p.id === id)
      expect(parte.pasos.length).toBeGreaterThan(0)
      expect(parte.opciones[0].items.length).toBeGreaterThan(0)
    }
  })
  it('«Tipos de sección» sale de los esquemas: están los 19 tipos', () => {
    const texto = trozosDe(APARTADOS['tipos-de-seccion']).map((t) => t.texto).join('\n')
    for (const e of TIPOS_CATALOGO) expect(texto, e.nombre).toContain(`${e.nombre}:`)
  })
  it('«Atajos de teclado» recoge los atajos de cada apartado', () => {
    const conAtajos = LISTA.filter((a) => a.atajos?.length).map((a) => a.clave)
    expect(APARTADOS['atajos-de-teclado'].partes.map((p) => p.id)).toEqual(conAtajos)
    expect(conAtajos).toContain('editor-de-pagina')
  })
  it('el glosario explica aire, ajuste fino, bloque global, borrador y heredar', () => {
    const terminos = APARTADOS.glosario.opciones[0].items.map(([t]) => t)
    for (const t of ['Aire', 'Ajuste fino', 'Bloque global', 'Borrador', 'Heredar']) expect(terminos).toContain(t)
  })
})

// Palabras que no deben salir ni en el manual ni en las pantallas.
const TECNICISMOS = /\b(API|JSON|slug|HTML|CSS|URL|D1|R2|SQL|JavaScript|Cloudflare|Access|token|build|deploy|backend|frontend|endpoint|DTCG|CSV|h1)\b/i
const FASES = /\bfase\s+\d|§\s*\d|llega en la fase/i

describe('sin tecnicismos ni jerga de fases', () => {
  it.each(LISTA.map((a) => [a.clave]))('manual: «%s»', (clave) => {
    const a = APARTADOS[clave]
    for (const t of [a.titulo, ...trozosDe(a).map((x) => x.texto)]) {
      expect(t, `${clave}: «${t.match(TECNICISMOS)?.[0]}»`).not.toMatch(TECNICISMOS)
      expect(t).not.toMatch(FASES)
    }
  })
  // Texto que ve la persona: cadenas y texto de JSX, sin comentarios.
  const visible = (codigo) => codigo
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
  const archivos = ['src/admin/pantallas', 'src/admin/componentes'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.jsx')).map((f) => `${d}/${f}`))
  it.each(archivos)('pantallas: %s no habla de fases', (archivo) => {
    const codigo = visible(readFileSync(archivo, 'utf8'))
    const cadenas = [...codigo.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`|>([^<>{}]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4])
    for (const c of cadenas) expect(c, archivo).not.toMatch(FASES)
  })
  it('el aviso de lo que aún no existe dice «Todavía no está disponible»', () => {
    const { caja } = dibujar(<HuecoDePrueba />)
    expect(caja.textContent).toContain('Todavía no está disponible')
    expect(caja.textContent).not.toMatch(/fase/i)
  })
})
import { Hueco } from '../../src/admin/componentes/comun.jsx'
function HuecoDePrueba() { return <Hueco fase={4} titulo="Revisión antes de publicar" /> }

describe('buscador', () => {
  it('sin tildes ni mayúsculas', () => {
    expect(normalizar('AJÚSTES Finos · Diseño')).toBe('ajustes finos · diseno')
    expect(palabrasDe('  Aíre, AIRE  a ')).toEqual(['aire'])
    expect(palabrasDe('Ocultar SECCIONES')).toEqual(['ocult', 'seccion'])
    expect(resaltar('Oculta la sección', palabrasDe('ocultar'))).toEqual([{ v: 'Oculta', marca: true }, { v: ' la sección', marca: false }])
    const a = buscarEnManual('AIRE').map((r) => r.clave)
    expect(a).toEqual(buscarEnManual('aíre').map((r) => r.clave))
    expect(a[0]).toBe('ajustes-finos')
    expect(a).toContain('glosario')
  })
  it('todas las palabras tienen que estar; el título pesa más', () => {
    expect(buscarEnManual('ocultar seccion').map((r) => r.clave)).toContain('editor-de-pagina')
    expect(buscarEnManual('zzzz')).toEqual([])
    expect(buscarEnManual('a')).toEqual([])
    expect(buscarEnManual('medios')[0].clave).toBe('medios')
  })
  it('el resultado de una parte lleva a esa parte', () => {
    const r = buscarEnManual('ancla opcional').find((x) => x.clave === 'editor-de-texto')
    expect(r.parte).toBe('enlace')
  })
  it('resalta lo encontrado en el texto original, con sus tildes', () => {
    expect(resaltar('El Diseño de la sección', palabrasDe('diseno seccion'))).toEqual([
      { v: 'El ', marca: false }, { v: 'Diseño', marca: true }, { v: ' de la ', marca: false }, { v: 'sección', marca: true },
    ])
    expect(recortar('a '.repeat(200) + 'aire al final', ['aire']).startsWith('… ')).toBe(true)
  })
  it('marcas del texto', () => {
    expect(trocearMarcas('Pulsa **Guardar** o {Ctrl+Z}; ver [[medios]] y [[paginas#nueva-pagina|Nueva página]].')).toEqual([
      { t: 'texto', v: 'Pulsa ' }, { t: 'negrita', v: 'Guardar' }, { t: 'texto', v: ' o ' }, { t: 'teclas', v: ['Ctrl', 'Z'] },
      { t: 'texto', v: '; ver ' }, { t: 'enlace', a: 'medios' }, { t: 'texto', v: ' y ' },
      { t: 'enlace', a: 'paginas', parte: 'nueva-pagina', v: 'Nueva página' }, { t: 'texto', v: '.' },
    ])
    expect(textoPlano('[[medios]] {Ctrl+Z}', () => 'Medios')).toBe('Medios Ctrl+Z')
  })
})

describe('direcciones del manual', () => {
  it('/admin/manual y /admin/manual/<apartado>', () => {
    expect(leerRuta('/admin/manual')).toEqual({ pantalla: 'manual', params: {} })
    expect(leerRuta('/admin/manual/editor-de-pagina', '?buscar=aire')).toEqual({ pantalla: 'manual', params: { apartado: 'editor-de-pagina', buscar: 'aire' } })
    expect(leerRuta('/admin/manual/a/b').pantalla).toBe('no_encontrada')
    expect(leerRuta('/admin/manual/No_Vale').pantalla).toBe('no_encontrada')
    expect(rutaDe('manual', { apartado: 'medios' })).toBe('/admin/manual/medios')
    expect(rutaManual('paginas#nueva-pagina')).toBe('/admin/manual/paginas#nueva-pagina')
    expect(rutaManual('medios', { buscar: 'texto alternativo' })).toBe('/admin/manual/medios?buscar=texto%20alternativo')
  })
  it('el menú lateral acaba con el grupo «Ayuda» y la pantalla «Manual»', () => {
    expect(MENU.at(-1)).toEqual({ grupo: 'Ayuda', pantallas: [{ clave: 'manual', titulo: 'Manual', ruta: 'manual' }] })
  })
})

describe('botón «?»', () => {
  it.each(PANTALLAS_MENU.map((p) => [p.titulo, p.clave]))('cabecera de %s', (titulo, clave) => {
    const { caja, contexto } = dibujar(<Cabecera titulo={titulo} />, { ruta: { pantalla: clave, params: {} } })
    const b = caja.querySelector('.op-ayuda-boton')
    expect(b, clave).not.toBe(null)
    expect(b.getAttribute('aria-label')).toBe(`Ayuda: ${titulo}`)
    expect(b.dataset.ayuda).toBe(AYUDA_PANTALLA[clave])
    act(() => b.click())
    expect(contexto.abrirAyuda).toHaveBeenCalledWith(AYUDA_PANTALLA[clave], b)
  })
  it('sin apartado (pantalla que no existe), no hay «?»', () => {
    const { caja } = dibujar(<Cabecera titulo="No encontrada" />, { ruta: { pantalla: 'no_encontrada', params: {} } })
    expect(caja.querySelector('.op-ayuda-boton')).toBe(null)
  })
  it('en una ventana grande abre el apartado en otra pestaña', () => {
    const { caja } = dibujar(<Modal titulo="Cambiar imagen" ayuda={AYUDA_VENTANA.cambiar_imagen} alCerrar={() => {}}><p>…</p></Modal>)
    const a = caja.querySelector('a.op-ayuda-boton')
    expect(a.getAttribute('href')).toBe('/admin/manual/cambiar-imagen')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('aria-label')).toBe('Ayuda: Cambiar imagen (se abre en otra pestaña)')
    const b = dibujar(<BotonAyuda apartado={AYUDA_VENTANA.nueva_pagina} enPestana />).caja.querySelector('a')
    expect(b.getAttribute('href')).toBe('/admin/manual/paginas#nueva-pagina')
  })
})

describe('cada apartado se dibuja y sus enlaces llevan a su sitio', () => {
  it.each(LISTA.map((a) => [a.clave]))('%s', (clave) => {
    const alEnlace = vi.fn()
    const { caja } = dibujar(<Articulo apartado={APARTADOS[clave]} alEnlace={alEnlace} />)
    for (const a of caja.querySelectorAll('a[data-destino]')) {
      expect(hayApartado(a.dataset.destino), a.dataset.destino).toBe(true)
      expect(a.getAttribute('href')).toBe(rutaManual(a.dataset.destino))
    }
    for (const p of APARTADOS[clave].partes ?? []) expect(caja.querySelector(`[id="${p.id}"]`), p.id).not.toBe(null)
    if (APARTADOS[clave].noDisponible) expect(caja.textContent).toContain('todavía no está disponible')
  })
})

describe('panel lateral', () => {
  function abrir(destino = 'editor-de-pagina') {
    const abridor = document.createElement('button')
    abridor.textContent = '?'
    document.body.append(abridor)
    abridor.focus()
    const alCerrar = vi.fn()
    const m = dibujar(<PanelAyuda destino={destino} alCerrar={alCerrar} />)
    return { ...m, abridor, alCerrar }
  }
  it('es una ventana con su título, y el foco entra en ella', () => {
    const { caja } = abrir()
    const dialogo = caja.querySelector('[role="dialog"]')
    expect(dialogo.getAttribute('aria-modal')).toBe('true')
    const titulo = document.getElementById(dialogo.getAttribute('aria-labelledby'))
    expect(titulo.textContent).toBe('Editor de página')
    expect(document.activeElement).toBe(titulo)
    expect(caja.querySelector('a[target="_blank"]').getAttribute('href')).toBe('/admin/manual/editor-de-pagina')
  })
  it('Tab no sale; Esc cierra y el foco vuelve al «?»', () => {
    const { caja, abridor, alCerrar, quitar } = abrir()
    const enfocables = [...caja.querySelectorAll('a[href], button:not([disabled]), input')]
    enfocables.at(-1).focus()
    tecla('Tab')
    expect(document.activeElement).toBe(enfocables[0])
    tecla('Tab', { shiftKey: true })
    expect(document.activeElement).toBe(enfocables.at(-1))
    tecla('Escape')
    expect(alCerrar).toHaveBeenCalled()
    quitar()
    expect(document.activeElement).toBe(abridor)
    abridor.remove()
  })
  it('un enlace abre otro apartado dentro del panel', () => {
    const { caja } = abrir()
    const enlace = [...caja.querySelectorAll('a[data-destino]')].find((a) => a.dataset.destino === 'ajustes-finos')
    act(() => enlace.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })))
    expect(caja.querySelector('.op-ayuda-panel__titulo').textContent).toBe('Ajustes finos')
  })
  it('buscador: resultados, ↓ baja a ellos e Intro abre el apartado con lo encontrado en lima', () => {
    const { caja } = abrir()
    const campo = caja.querySelector('input[type="search"]')
    escribir(campo, 'AIRE')
    expect(caja.querySelector('.op-manual__cuenta').textContent).toMatch(/\d+ apartados/)
    expect(caja.querySelector('.op-manual__res mark').textContent.toLowerCase()).toBe('aire')
    campo.focus()
    tecla('ArrowDown')
    expect(document.activeElement.classList.contains('op-manual__res')).toBe(true)
    act(() => document.activeElement.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })))
    expect(caja.querySelector('.op-ayuda-panel__titulo').textContent).toBe('Ajustes finos')
    expect(caja.querySelectorAll('.op-manual__cuerpo mark').length).toBeGreaterThan(0)
  })
  it('Esc en el buscador con texto lo borra (no cierra)', () => {
    const { caja, alCerrar } = abrir()
    const campo = caja.querySelector('input[type="search"]')
    escribir(campo, 'medios')
    campo.focus()
    tecla('Escape')
    expect(alCerrar).not.toHaveBeenCalled()
  })
})

describe('pantalla «Manual»', () => {
  it('índice con el apartado actual y el apartado entero', () => {
    const { caja } = dibujar(<Manual params={{ apartado: 'editor-de-pagina' }} />, { ruta: { pantalla: 'manual', params: { apartado: 'editor-de-pagina' } } })
    expect(caja.querySelectorAll('.op-manual-indice__lista a').length).toBe(31)
    expect(caja.querySelector('.op-manual-indice__lista a[aria-current="page"]').textContent).toBe('Editor de página')
    expect(caja.querySelector('#ap-titulo').textContent).toBe('Editor de página')
    expect(caja.textContent).toContain('Qué llega a la web al publicar')
    expect(caja.querySelector('.op-ayuda-boton')).toBe(null) // el manual no lleva «?»
  })
  it('el buscador cambia el apartado por los resultados, y elegir uno navega', () => {
    const { caja, contexto } = dibujar(<Manual params={{ apartado: 'inicio' }} />, { ruta: { pantalla: 'manual', params: {} } })
    escribir(caja.querySelector('input[type="search"]'), 'texto alternativo')
    const primero = caja.querySelector('.op-manual__res')
    act(() => primero.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })))
    expect(contexto.navegar).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/manual\/[a-z-]+\?buscar=texto%20alternativo/))
  })
  it('con ?buscar, lo encontrado se ve en lima', () => {
    const { caja } = dibujar(<Manual params={{ apartado: 'medios', buscar: 'texto alternativo' }} />)
    expect(caja.querySelectorAll('.op-manual-articulo mark').length).toBeGreaterThan(2)
  })
  it('un apartado que no existe lo dice y enseña todos', () => {
    const { caja } = dibujar(<Manual params={{ apartado: 'no-existe' }} />)
    expect(caja.querySelector('[role="alert"]').textContent).toContain('Este apartado no existe')
    expect(caja.querySelectorAll('.op-manual-articulo .op-manual__opcion dt a[data-destino]').length).toBe(31)
  })
  it('«/» lleva al buscador', () => {
    const { caja } = dibujar(<Manual params={{}} />)
    document.body.focus()
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })) })
    expect(document.activeElement).toBe(caja.querySelector('input[type="search"]'))
  })
})

describe('contraste y tamaño de los controles nuevos', () => {
  const aHex = (c) => {
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(String(c).trim())
    if (m) return m[4] !== undefined && parseFloat(m[4]) === 0 ? null : `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
    return /^#[0-9a-f]{6}$/i.test(String(c).trim()) ? String(c).trim().toUpperCase() : null
  }
  const fondoDe = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = aHex(getComputedStyle(n).backgroundColor)
      if (c) return c
    }
    return '#FFFFFF'
  }
  const CASOS = [
    ['«?» abierto', '<header class="op-cabecera"><button data-o class="op-ayuda-boton" aria-expanded="true">?</button></header>'],
    ['«?» de una ventana', '<div class="op-modal__cabecera"><a data-o class="op-ayuda-boton op-ayuda-boton--fuera" href="#">?</a></div>'],
    ['etiqueta del panel', '<aside class="op-ayuda-panel"><p data-o class="op-ayuda-panel__eti">Manual · Contenido</p></aside>'],
    ['título del panel', '<aside class="op-ayuda-panel"><h2 data-o class="op-ayuda-panel__titulo">Editor de página</h2></aside>'],
    ['«Esc cierra»', '<aside class="op-ayuda-panel"><span data-o class="op-ayuda-panel__nota">Esc cierra</span></aside>'],
    ['abrir el manual completo', '<div class="op-ayuda-panel__pie"><a data-o class="op-boton op-boton--principal" href="#">Abrir el manual completo</a></div>'],
    ['número de un paso', '<div class="op-manual"><ol class="op-manual__pasos"><li data-o>Uno</li></ol></div>'],
    ['subtítulo', '<div class="op-manual"><h4 data-o class="op-manual__sub">Cabecera</h4></div>'],
    ['tecla', '<div class="op-manual"><kbd data-o>Ctrl</kbd></div>'],
    ['«Llega»', '<div class="op-manual__pub op-manual__pub--si"><h4 data-o class="op-manual__pub-t">Llega</h4></div>'],
    ['«No llega»', '<div class="op-manual__pub op-manual__pub--no"><h4 data-o class="op-manual__pub-t">No llega</h4></div>'],
    ['todavía no está disponible', '<div class="op-manual__nodisp"><p data-o>Todavía no está disponible</p></div>'],
    ['relacionado', '<ul class="op-manual__rel"><li><a data-o href="#">Medios</a></li></ul>'],
    ['lo encontrado', '<p><mark data-o class="op-manual__marca">aire</mark></p>'],
    ['número de resultados', '<p data-o class="op-manual__cuenta">5 apartados</p>'],
    ['grupo del resultado', '<a class="op-manual__res" href="#"><span data-o class="op-manual__res-g">Contenido</span></a>'],
    ['extracto del resultado', '<a class="op-manual__res" href="#"><span data-o class="op-manual__res-x">… el aire …</span></a>'],
    ['grupo del índice', '<nav class="op-manual-indice"><p data-o class="op-manual-indice__titulo">Contenido</p></nav>'],
    ['apartado del índice', '<nav class="op-manual-indice"><a data-o href="#">Medios</a></nav>'],
    ['apartado actual del índice', '<nav class="op-manual-indice"><a data-o href="#" aria-current="page">Editor de página</a></nav>'],
    ['migas del apartado', '<article class="op-manual"><p data-o class="op-manual__migas">Contenido</p></article>'],
    ['«En este apartado»', '<nav class="op-manual-partes"><a data-o href="#">Cómo se usa</a></nav>'],
    ['«Todavía no está disponible» de una pantalla', '<div class="op-hueco"><p data-o class="op-hueco__fase">Todavía no está disponible</p></div>'],
  ]
  it.each(CASOS)('%s: texto ≥ 4,5:1', (_, html) => {
    if (!document.getElementById('css-panel')) {
      const s = document.createElement('style')
      s.id = 'css-panel'
      s.textContent = cssPanel
      document.head.append(s)
    }
    const caja = document.createElement('div')
    caja.className = 'op-panel'
    caja.innerHTML = `<div class="op-tarjeta">${html}</div>`
    document.body.append(caja)
    try {
      const objetivo = caja.querySelector('[data-o]')
      const estilo = getComputedStyle(objetivo)
      const texto = aHex(estilo.color)
      expect(texto, estilo.color).not.toBe(null)
      expect(contraste(texto, fondoDe(objetivo)), `${texto} sobre ${fondoDe(objetivo)}`).toBeGreaterThanOrEqual(4.5)
      // El número del paso (lima sobre negro), en su ::before.
      if (objetivo.tagName === 'LI') expect(contraste('#99FF00', '#15170B')).toBeGreaterThanOrEqual(4.5)
    } finally {
      caja.remove()
    }
  })
  it('zonas de 44 px: «?», cerrar, borrar la búsqueda, índice y relacionados', () => {
    expect(cssPanel).toMatch(/\.op-ayuda-boton \{\s*display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px;/)
    expect(cssPanel).toMatch(/\.op-ayuda-boton--fuera \{[^}]*min-width: 44px;/)
    expect(cssPanel).toMatch(/\.op-manual__borrar \{[^}]*width: 44px; height: 44px;/)
    expect(cssPanel).toMatch(/\.op-manual-indice a:where\(:not\(\.os-site, \.os-site \*\)\), \.op-manual-partes a:where\(:not\(\.os-site, \.os-site \*\)\) \{[^}]*min-height: 44px;/)
    expect(cssPanel).toMatch(/\.op-manual__rel a:where\(:not\(\.os-site, \.os-site \*\)\) \{[^}]*min-height: 44px;/)
    expect(cssPanel).toMatch(/\.op-manual__campo \{[^}]*min-height: 44px;/)
  })
})
