// Ajustes finos (decisiones 18 y 19) en la web y en el panel:
//  - la web y la vista previa dibujan los ajustes con clases y variables propias
//    de cada elemento (px a 1440 escalados con cqi, y a 390), y solo la vista
//    previa del panel lleva la marca data-os-fino;
//  - las reglas de site.css garantizan los topes (ancho ≤ 100 % de la columna,
//    mover dentro del hueco libre) y van por dispositivo;
//  - contraste AA del texto de todos los controles nuevos del panel.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import Sitio from '../../src/site/Sitio.jsx'
import { contraste } from '../../src/shared/theme.js'
import { sitioSeed } from '../ayuda/sitio-seed.js'

const cssWeb = readFileSync('src/site/site.css', 'utf8')
const cssPanel = readFileSync('src/admin/admin.css', 'utf8')

/** El sitio de los datos iniciales con unos ajustes finos en una sección de Stands. */
function conFinos(tipo, finos, cambiar) {
  return sitioSeed((f) => {
    const s = f.secciones.find((x) => x.page_id === 'pag_stands' && x.type === tipo)
    s.design = { ...s.design, finos: typeof finos === 'function' ? finos(s) : finos }
    cambiar?.(s)
  })
}
const dibujar = (sitio, modo = 'publico') => {
  const caja = document.createElement('div')
  caja.innerHTML = renderToString(<Sitio sitio={sitio} ruta="/stands" modo={modo} />)
  return caja
}

describe('La web dibuja los ajustes finos', () => {
  it('título de página: aire, ancho y mover con sus variables; el móvil hereda la mitad del aire', () => {
    const web = dibujar(conFinos('titulo_pagina', { escritorio: { seccion: { aire_arriba: 96 }, titulo: { aire_abajo: 24, ancho: 960, mover_x: 40 } } }))
    const sec = web.querySelector('.os-sec--titulo-pagina')
    expect(sec.className).toContain('os-fe-pt')
    expect(sec.className).toContain('os-fm-pt')
    expect(sec.style.getPropertyValue('--fe-t')).toBe('96')
    expect(sec.style.getPropertyValue('--fm-t')).toBe('48')
    const h1 = sec.querySelector('h1')
    expect(h1.className.split(' ')).toEqual(['os-titular__h1', 'os-fe-mb', 'os-fe-w', 'os-fe-cen', 'os-fm-mb'])
    expect(h1.style.getPropertyValue('--fe-w')).toBe('960')
    expect(h1.style.getPropertyValue('--fe-x')).toBe('40')
    expect(h1.style.getPropertyValue('--fm-w')).toBe('') // el ancho no se hereda
  })
  it('la web pública no lleva data-os-fino; la vista previa del panel sí, en cada elemento ajustable', () => {
    const sitio = conFinos('titulo_pagina', { escritorio: { titulo: { aire_abajo: 24 } } })
    expect(dibujar(sitio).querySelector('[data-os-fino]')).toBe(null)
    const previa = dibujar(sitio, 'vista_previa')
    const sec = previa.querySelector('.os-sec--titulo-pagina')
    expect(sec.getAttribute('data-os-fino')).toBe('seccion')
    expect([...sec.querySelectorAll('[data-os-fino]')].map((e) => e.getAttribute('data-os-fino'))).toEqual(['titulo', 'subtitulo'])
  })
  it('la vista previa marca también los elementos de las listas, por su id', () => {
    const previa = dibujar(conFinos('tarjetas', {}), 'vista_previa')
    const marcas = [...previa.querySelectorAll('.os-sec--tarjetas [data-os-fino]')].map((e) => e.getAttribute('data-os-fino'))
    expect(marcas).toContain('tarjetas')
    expect(marcas.some((m) => /^tarjetas\.[a-z0-9]+\.titulo$/.test(m))).toBe(true)
    expect(marcas.some((m) => /^tarjetas\.[a-z0-9]+\.texto$/.test(m))).toBe(true)
  })
  it('galería: aire en la lista, proporción en cada foto; un ajuste no válido no se dibuja', () => {
    const web = dibujar(conFinos('galeria', { escritorio: { imagenes: { proporcion: '1:1', aire_abajo: 40 } }, movil: { imagenes: { alto: 99999 } } }))
    const lista = web.querySelector('.os-galeria__lista')
    expect(lista.className).toContain('os-fe-mb')
    expect(lista.className).not.toContain('os-fe-r')
    const fotos = [...web.querySelectorAll('.os-galeria__lista img, .os-galeria__lista .os-img-vacia')]
    expect(fotos.length).toBeGreaterThan(0)
    for (const f of fotos) {
      expect(f.className).toContain('os-fe-r')
      expect(f.style.getPropertyValue('--fe-r')).toBe('1 / 1')
      expect(f.className).toContain('os-fm-r') // la proporción se hereda; el alto de 99999 px se ignora
      expect(f.className).not.toContain('os-fm-h')
    }
  })
  it('el encuadre de la foto (object-position, zoom) se conserva junto a los ajustes', () => {
    const web = dibujar(conFinos('galeria', { escritorio: { imagenes: { alto: 500 } } }, (s) => {
      s.content.imagenes[0].imagen = { ...s.content.imagenes[0].imagen, x: 79, y: 25, zoom: 1.4 }
    }))
    const img = web.querySelector('.os-galeria__lista img')
    expect(img.style.objectPosition).toBe('79% 25%')
    expect(img.style.getPropertyValue('--fe-h')).toBe('500')
  })
})

describe('Las reglas de site.css garantizan los topes', () => {
  const bloque = (cond) => {
    const i = cssWeb.lastIndexOf(`@container os-site (${cond})`)
    expect(i, cond).toBeGreaterThan(-1)
    return cssWeb.slice(i, cssWeb.indexOf('\n}\n', i))
  }
  it('escritorio y tableta: px a 1440 escalados con cqi (nunca más grandes que en 1440)', () => {
    const e = bloque('min-width: 640px')
    expect(e).toContain('.os-site .os-fe-mt { margin-top: calc(var(--fe-t) * min(1px, 100cqi / 1440)) !important; }')
    expect(e).toContain('.os-site .os-fe-pt { padding-top: calc(var(--fe-t) * min(1px, 100cqi / 1440)) !important; }')
  })
  it('móvil: px a 390, en el mismo punto de corte que el resto de la web', () => {
    const m = bloque('max-width: 639.98px')
    expect(m).toContain('min(1px, 100cqi / 390)')
    expect(cssWeb.match(/@container os-site \(max-width: 639\.98px\)/g).length).toBeGreaterThan(1)
  })
  it('el ancho nunca pasa del 100 % de su columna y mover usa solo el hueco libre', () => {
    for (const p of ['fe', 'fm']) {
      expect(cssWeb).toContain(`--${p}-ww: min(calc(var(--${p}-w) * min(1px, 100cqi / ${p === 'fe' ? 1440 : 390})), 100%);`)
      expect(cssWeb).toMatch(new RegExp(`\\.os-${p}-w \\{[^}]*max-width: 100% !important;`))
      expect(cssWeb).toContain(`.os-site .os-${p}-w.os-${p}-cen { margin-left: clamp(0px, calc((100% - var(--${p}-ww)) / 2`)
      expect(cssWeb).toContain(`calc(100% - var(--${p}-ww))) !important; }`)
    }
    // Nada de posiciones libres: ni position: absolute ni transform en los ajustes.
    const finos = cssWeb.slice(cssWeb.indexOf('Ajustes finos (shared/finos.js'))
    expect(finos).not.toMatch(/position:\s*absolute|transform:|translate/)
  })
})

describe('Contraste AA del texto de los controles nuevos del panel', () => {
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
    ['interruptor apagado', '<button data-o class="op-previa__finos" role="switch" aria-checked="false"><span class="op-previa__interruptor"></span>Ajustes finos</button>'],
    ['interruptor encendido', '<button data-o class="op-previa__finos" role="switch" aria-checked="true"><span class="op-previa__interruptor"></span>Ajustes finos</button>'],
    ['elemento', '<button data-o class="op-finos__elemento" aria-pressed="false">Título</button>'],
    ['elemento elegido', '<button data-o class="op-finos__elemento" aria-pressed="true">Título</button>'],
    ['dispositivo (escritorio)', '<div class="op-finos__caja"><span data-o class="op-finos__dispositivo">Escritorio</span></div>'],
    ['dispositivo (móvil)', '<div class="op-finos__caja"><span data-o class="op-finos__dispositivo op-finos__dispositivo--movil">Móvil</span></div>'],
    ['título de la caja', '<div class="op-finos__caja"><span data-o class="op-finos__titulo">Caja de «Título»</span></div>'],
    ['nombre del elemento en la caja', '<div class="op-finos__elem"><span data-o class="op-finos__elem-nombre">Título</span></div>'],
    ['etiqueta de una cifra', '<div class="op-finos__banda"><label data-o class="op-finos__etiqueta">Aire abajo</label></div>'],
    ['«hereda»', '<div class="op-finos__banda"><span data-o class="op-finos__estado">· hereda</span></div>'],
    ['«tope»', '<div class="op-finos__banda"><span data-o class="op-finos__estado op-finos__estado--tope">tope</span></div>'],
    ['− y +', '<div class="op-finos__stepper"><button data-o class="op-finos__paso">+</button></div>'],
    ['− y + apagado en el tope', '<div class="op-finos__cifra op-finos__cifra--tope"><div class="op-finos__stepper"><button data-o class="op-finos__paso" disabled>+</button></div></div>'],
    ['cifra propia', '<div class="op-finos__cifra op-finos__cifra--propio"><div class="op-finos__stepper"><input data-o class="op-finos__numero" value="24"></div></div>'],
    ['cifra en el tope', '<div class="op-finos__cifra op-finos__cifra--tope"><div class="op-finos__stepper"><input data-o class="op-finos__numero" value="1296"></div></div>'],
    ['✕ volver a automático', '<div class="op-finos__lab"><button data-o class="op-finos__quitar">✕</button></div>'],
    ['proporción', '<div class="op-finos__proporciones"><button data-o class="op-finos__proporcion" aria-pressed="false">4:3</button></div>'],
    ['proporción elegida', '<div class="op-finos__proporciones"><button data-o class="op-finos__proporcion" aria-pressed="true">4:3</button></div>'],
    ['motivo del tope', '<div class="op-finos__caja"><p data-o class="op-finos__tope">Tope: es el ancho de su columna.</p></div>'],
    ['pista', '<div class="op-finos"><p data-o class="op-finos__pista">En la vista previa: arrastra las asas</p></div>'],
    ['tecla', '<div class="op-finos__pista"><kbd data-o>Mayús</kbd></div>'],
    ['restablecer', '<div class="op-finos__pie"><button data-o class="op-boton op-finos__restablecer">Restablecer<span class="op-finos__restablecer-que">«Título» en escritorio</span></button></div>'],
    ['lo que se restablece', '<div class="op-finos__pie"><span data-o class="op-finos__restablecer-que">«Título» en escritorio</span></div>'],
    ['nota de la caja', '<div class="op-finos__caja"><p data-o class="op-finos__nota">Hasta que lo toques aquí, el móvil usa la mitad del aire del escritorio.</p></div>'],
    ['pestaña de la sección', '<div class="op-pestanas op-pestanas--seccion"><button data-o class="op-pestanas__boton" aria-selected="false">Diseño</button></div>'],
    ['pestaña elegida', '<div class="op-pestanas op-pestanas--seccion"><button data-o class="op-pestanas__boton" aria-selected="true">Ajustes finos</button></div>'],
    ['número de la sección', '<div class="op-secciones__tipo"><span data-o class="op-secciones__num">3</span></div>'],
    ['primer texto', '<div class="op-secciones__fila"><span data-o class="op-secciones__texto">Transformando ideas…</span></div>'],
    ['«global»', '<div class="op-secciones__tipo"><span data-o class="op-secciones__global">global</span></div>'],
    ['número de secciones', '<div class="op-editor__lista-cabecera"><span data-o class="op-editor__cuenta">10</span></div>'],
    ['«+ Añadir sección» entre dos', '<div class="op-secciones__hueco"><button data-o class="op-secciones__anadir">Añadir sección</button></div>'],
    ['«Añadir sección» al final', '<div class="op-editor__lista"><button data-o class="op-boton op-secciones__anadir-fin">Añadir sección</button></div>'],
    ['opción del menú «⋯»', '<div class="op-menu-acciones"><button data-o class="op-menu-acciones__opcion">Duplicar</button></div>'],
    ['Borrar en el menú', '<div class="op-menu-acciones"><button data-o class="op-menu-acciones__opcion op-menu-acciones__opcion--peligro">Borrar…</button></div>'],
    ['tamaño de la vista previa', '<div class="op-previa__grupo"><button data-o class="op-previa__opcion" aria-pressed="false">Tableta</button></div>'],
    ['tamaño elegido', '<div class="op-previa__grupo"><button data-o class="op-previa__opcion" aria-pressed="true">Escritorio</button></div>'],
    ['zoom', '<div class="op-previa__barra"><span data-o class="op-previa__zoom">43 %</span></div>'],
    ['sección elegida (interruptor apagado)', '<div class="op-previa__marca"><span data-o class="op-previa__marca-etiqueta">1. Título de página</span></div>'],
    ['idioma de edición', '<span class="op-barra__idiomas"><button data-o class="op-barra__idio" aria-pressed="false">EN</button></span>'],
    ['idioma elegido', '<span class="op-barra__idiomas"><button data-o class="op-barra__idio" aria-pressed="true">ES</button></span>'],
    ['nombre de un icono del menú', '<nav class="op-menu"><span data-o class="op-menu__tip">Medios</span></nav>'],
    ['plegar el menú', '<nav class="op-menu"><button data-o class="op-boton op-menu__plegar">Plegar el menú</button></nav>'],
    ['migas', '<header class="op-cabecera op-cabecera--editor"><p data-o class="op-cabecera__migas">Páginas › Servicio</p></header>'],
    ['ayuda', '<header class="op-cabecera"><button data-o class="op-ayuda-boton">?</button></header>'],
    ['nombre de la selección', '<span data-o class="op-finos-capa__nombre">Título</span>'],
    ['nombre al pasar el ratón', '<span data-o class="op-finos-capa__encima-nombre">Subtítulo</span>'],
    ['cifra al arrastrar', '<span data-o class="op-finos-capa__cifra">Aire abajo: 24 px</span>'],
    ['px del aire', '<div class="op-finos-capa__aire"><span data-o>48 px</span></div>'],
    ['px del aire, fuera de una zona fina', '<div class="op-finos-capa__aire"><span data-o class="op-finos-capa__aire-fuera">24 px</span></div>'],
    ['tope', '<span data-o class="op-finos-capa__mensaje">Tope: no queda aire arriba.</span>'],
    ['aviso de tope', '<p data-o class="op-previa__aviso-finos op-previa__aviso-finos--tope">Tope</p>'],
    ['aviso', '<p data-o class="op-previa__aviso-finos">Título: Aire abajo: 24 px</p>'],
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
      // El elemento con el texto lleva data-o (el resto es el contexto de su fondo).
      const objetivo = caja.querySelector('[data-o]')
      const texto = aHex(getComputedStyle(objetivo).color)
      expect(texto, getComputedStyle(objetivo).color).not.toBe(null)
      expect(contraste(texto, fondoDe(objetivo)), `${texto} sobre ${fondoDe(objetivo)}`).toBeGreaterThanOrEqual(4.5)
    } finally {
      caja.remove()
    }
  })
  it('las asas son de 44 × 44 px', () => {
    expect(cssPanel).toMatch(/\.op-finos-capa__asa \{[^}]*width: 44px; height: 44px;/)
    // − y + de la pestaña, la ✕ (zona de 44 px) y las opciones de los menús.
    expect(cssPanel).toMatch(/\.op-finos__paso \{\s*width: 44px; height: 44px;/)
    expect(cssPanel).toMatch(/\.op-finos__quitar::before \{ content: ''; position: absolute; inset: -11px; \}/)
    expect(cssPanel).toMatch(/\.op-menu-acciones__opcion \{[^}]*min-height: 44px;/)
    expect(cssPanel).toMatch(/\.op-secciones__icono \{[^}]*width: 44px; height: 44px;/)
  })
})
