// Piezas sin navegador de «Cambiar imagen» (fase 3, parte 3): el campo de una
// ruta del catálogo, «Imagen 1 de 3», las imágenes recién subidas en la vista
// previa, el uso de cada imagen fuera de las secciones y la dirección
// /admin/medios?imagen=<id> de «Editar en Medios».
import { describe, it, expect } from 'vitest'
import { campoEn, nombreEnLista, describir } from '../../src/admin/formularios.js'
import { conMedios } from '../../src/admin/vista-en-vivo.js'
import { leerRuta, rutaDe } from '../../src/admin/rutas.js'
import { usoDeImagen } from '../../src/admin/componentes/Formulario.jsx'
import { esquemaDe } from '../../src/shared/schemas/index.js'
import { camposPagina, AJUSTES } from '../../src/shared/modelos.js'
import { validarSeccion, validarCampos } from '../../src/shared/validate.js'

describe('El campo de una ruta del contenido', () => {
  it('dentro de una lista, de un grupo o en la raíz', () => {
    expect(campoEn(esquemaDe('galeria').contenido, ['imagenes', 0, 'imagen'])).toMatchObject({ tipo: 'imagen', obligatorio: true })
    expect(campoEn(esquemaDe('pildoras').contenido, ['pildoras', 3, 'imagen'])).toMatchObject({ tipo: 'imagen', decorativa: 'siempre' })
    expect(campoEn(esquemaDe('portada_logo').contenido, ['logo'])).toMatchObject({ tipo: 'imagen', encuadre: false })
    expect(campoEn(camposPagina('trabajo'), ['meta', 'portada'])).toMatchObject({ tipo: 'imagen' })
    expect(campoEn(esquemaDe('galeria').contenido, ['imagenes', 'imagen'])).toBeNull()
    expect(campoEn(esquemaDe('galeria').contenido, ['nada'])).toBeNull()
  })
  it('«Imagen 1 de 3» dentro de una lista; la etiqueta tal cual fuera de ella', () => {
    const v = { imagenes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }
    expect(nombreEnLista('Imagen', v, ['imagenes', 0, 'imagen'])).toBe('Imagen 1 de 3')
    expect(nombreEnLista('Imagen', v, ['imagenes', 2, 'imagen'])).toBe('Imagen 3 de 3')
    expect(nombreEnLista('Logo', {}, ['logo'])).toBe('Logo')
  })
  it('los nodos de imagen llevan su campo (encuadre, decorativa…)', () => {
    const [lista] = describir(esquemaDe('pildoras').contenido, { pildoras: [{ id: 'a' }, { id: 'b' }] }, { prefijo: 'content' }).filter((n) => n.clase === 'lista')
    const imagen = lista.elementos[0].hijos.find((h) => h.clave === 'imagen')
    expect(imagen.campo).toMatchObject({ tipo: 'imagen', decorativa: 'siempre' })
  })
  it('el uso de una imagen fuera de las secciones (para la proporción): SEO, portada y ficha', () => {
    expect(usoDeImagen(['seo', 'imagen'])).toBe('seo')
    expect(usoDeImagen(['meta', 'portada'])).toBe('portada')
    expect(usoDeImagen(['meta', 'imagen'])).toBe('ficha')
    expect(usoDeImagen(['imagen'])).toBeUndefined()
  })
  it('las opciones del panel (encuadre, decorativa, alt) no cambian lo que se guarda', () => {
    const r = validarSeccion('pildoras', { content: { pildoras: [{ id: 'a', imagen: { media: 'abc', x: 10, y: 20, zoom: 1.5, decorativa: true } }, { id: 'b' }] } })
    expect(r.ok).toBe(true)
    expect(r.valor.content.pildoras[0].imagen).toEqual({ media: 'abc', x: 10, y: 20, zoom: 1.5, decorativa: true })
    expect(r.referencias.rutasMedios).toEqual([{ id: 'abc', ruta: 'content.pildoras[0].imagen.media' }])
    const m = validarCampos(AJUSTES.marca, { logo_claro: 'abc', favicon: 'def' }, { ruta: 'value' })
    expect(m.referencias.rutasMedios).toEqual([{ id: 'abc', ruta: 'value.logo_claro' }, { id: 'def', ruta: 'value.favicon' }])
  })
})

describe('La vista previa conoce las imágenes recién subidas', () => {
  const sitio = { paginas: {}, medios: { a: { id: 'a', kind: 'image', width: 10, height: 10, variants: [], alt: {}, title: 'a', dominant_color: null } } }
  it('añade las que faltan y actualiza el texto alternativo; si no cambia nada, el mismo objeto', () => {
    const nueva = { id: 'b', kind: 'image', width: 600, height: 400, variants: [{ w: 480, key: 'media/b/480.webp' }], alt: { es: 'Nueva' }, title: 'b', dominant_color: '#112233', usos: 0 }
    const s = conMedios(sitio, [nueva])
    expect(s).not.toBe(sitio)
    expect(s.medios.b).toEqual({ id: 'b', kind: 'image', width: 600, height: 400, variants: nueva.variants, alt: { es: 'Nueva' }, title: 'b', dominant_color: '#112233' })
    expect(s.medios.a).toBe(sitio.medios.a)
    expect(conMedios(s, [nueva])).toBe(s)
    expect(conMedios(sitio, [])).toBe(sitio)
    expect(conMedios(null, [nueva])).toBeNull()
  })
})

describe('«Editar en Medios» abre la ficha de esa imagen', () => {
  it('/admin/medios?imagen=<id>', () => {
    expect(leerRuta('/admin/medios', '?imagen=79cb00e80f65a00d0e636941d97783d0')).toEqual({ pantalla: 'medios', params: { imagen: '79cb00e80f65a00d0e636941d97783d0' } })
    expect(leerRuta('/admin/medios', '?imagen=../x')).toEqual({ pantalla: 'medios', params: {} })
    expect(leerRuta('/admin/medios', '')).toEqual({ pantalla: 'medios', params: {} })
    expect(rutaDe('medios', { imagen: 'abc' })).toBe('/admin/medios?imagen=abc')
    expect(rutaDe('medios')).toBe('/admin/medios')
  })
})
