// Los textos con formato en la web y en la vista previa (fase 3, parte 4): los
// enlaces guardados por id («pagina:<id>») salen con la dirección de la página
// en ese idioma (y sin enlace si la página está oculta o borrada), y las fotos
// de la biblioteca dentro de un texto largo salen con srcset, sizes, width,
// height y el texto alternativo de la biblioteca.
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import Sitio from '../../src/site/Sitio.jsx'
import { sitioSeed } from '../ayuda/sitio-seed.js'
import { atributosImagenTexto, SIZES_TEXTO } from '../../src/shared/images.js'
import { medios } from '../../seed/datos/ayuda.js'

const NATURA = '79cb00e80f65a00d0e636941d97783d0'
const natura = medios.find((m) => m.id === NATURA)

/** El sitio de los datos iniciales con un texto cambiado. */
function sitioCon({ texto, cuerpo, ocultar = [] }) {
  return sitioSeed((f) => {
    const s3 = f.secciones.find((s) => s.id === 'pag_stands_s03')
    if (texto) s3.content = { ...s3.content, texto: { es: texto } }
    const nos = f.secciones.find((s) => s.id === 'pag_nosotros_s02')
    if (cuerpo) nos.content = { cuerpo: { es: cuerpo } }
    for (const id of ocultar) f.paginas.find((p) => p.id === id).visible = 0
  })
}
const doc = (html) => new DOMParser().parseFromString(html, 'text/html')

describe('enlaces a páginas dentro de un texto', () => {
  const texto = '<p>Ver <a href="pagina:pag_retail">retail</a>, <a href="pagina:pag_retail#precios">precios</a>, <a href="pagina:pag_retail_popup">pop-up</a>, <a href="pagina:no_existe">borrada</a> y <a href="https://ejemplo.com">fuera</a>.</p>'

  it('en la web: la dirección de la página; sin enlace si está oculta o borrada (queda el texto)', () => {
    const d = doc(renderToString(<Sitio sitio={sitioCon({ texto, ocultar: ['pag_retail_popup'] })} ruta="/stands" />))
    const p = d.querySelector('[data-seccion="pag_stands_s03"] .os-rico p')
    expect(p.textContent).toBe('Ver retail, precios, pop-up, borrada y fuera.')
    expect([...p.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target')])).toEqual([
      ['retail', '/retail', null],
      ['precios', '/retail#precios', null],
      ['fuera', 'https://ejemplo.com', '_blank'],
    ])
    expect(d.body.innerHTML).not.toContain('pagina:')
  })

  it('si la página cambia de dirección, el enlace la sigue (se guarda por id)', () => {
    const s = sitioCon({ texto })
    s.paginas.pag_retail.path = { ...s.paginas.pag_retail.path, es: '/tiendas' }
    const d = doc(renderToString(<Sitio sitio={s} ruta="/stands" />))
    expect(d.querySelector('[data-seccion="pag_stands_s03"] a').getAttribute('href')).toBe('/tiendas')
  })

  it('en la vista previa del panel lleva a la vista previa de esa página', () => {
    const d = doc(renderToString(<Sitio sitio={sitioCon({ texto })} ruta="/stands" modo="vista_previa" rutaA={(r) => `/admin/vista-previa/es${r === '/' ? '' : r}`} />))
    expect(d.querySelector('[data-seccion="pag_stands_s03"] a').getAttribute('href')).toBe('/admin/vista-previa/es/retail')
  })
})

describe('fotos dentro de un texto largo', () => {
  it('salen con srcset, sizes, width, height y el texto alternativo de la biblioteca', () => {
    const cuerpo = `<p>Antes</p><p><img src="/media/${NATURA}/960.webp" alt="el que se guardó" loading="lazy"></p>`
    const d = doc(renderToString(<Sitio sitio={sitioCon({ cuerpo })} ruta="/nosotros" />))
    const img = d.querySelector('[data-seccion="pag_nosotros_s02"] .os-rico img')
    expect(img.getAttribute('srcset')).toBe(natura.variants.map((v) => `/${v.key} ${v.w}w`).join(', '))
    expect(img.getAttribute('sizes')).toBe(SIZES_TEXTO)
    expect(img.getAttribute('width')).toBe(String(natura.width))
    expect(img.getAttribute('height')).toBe(String(natura.height))
    expect(img.getAttribute('alt')).toBe(natura.alt.es)
    expect(img.getAttribute('loading')).toBe('lazy')
  })

  it('en producción, desde el dominio de imágenes', () => {
    const cuerpo = `<p><img src="/media/${NATURA}/960.webp" alt="x"></p>`
    const d = doc(renderToString(<Sitio sitio={sitioCon({ cuerpo })} ruta="/nosotros" baseMedios="https://media.outstandesign.com" />))
    const img = d.querySelector('[data-seccion="pag_nosotros_s02"] .os-rico img')
    expect(img.getAttribute('src')).toMatch(/^https:\/\/media\.outstandesign\.com\/media\//)
    expect(img.getAttribute('srcset')).toMatch(/^https:\/\/media\.outstandesign\.com\/media\//)
  })

  it('sin texto alternativo en la biblioteca, el que se guardó; una imagen que no es de la biblioteca, tal cual', () => {
    const sinAlt = { ...natura, alt: {} }
    expect(atributosImagenTexto(`/media/${NATURA}/960.webp`, 'guardado', { [NATURA]: sinAlt })).toMatchObject({ alt: 'guardado' })
    expect(atributosImagenTexto('/media/otra/960.webp', 'x', {})).toBeNull()
    expect(atributosImagenTexto('/logo.svg', 'x', { [NATURA]: natura })).toBeNull()
  })
})
