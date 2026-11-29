// Revisión antes de publicar (especificación §8.4): cada caso, rojo o ámbar,
// con su enlace al panel. JavaScript puro (src/shared/revision.js).
import { describe, it, expect } from 'vitest'
import { revisar } from '../../src/shared/revision.js'
import { sitioSeed } from '../ayuda/sitio-seed.js'

/** Los datos iniciales sin textos de relleno ni avisos legales: una web «limpia». */
function limpio(cambiar) {
  return sitioSeed((f) => {
    const quitar = (v) => {
      if (typeof v === 'string') return v.replace(/lorem ipsum[^<"]*/gi, 'Texto').replace(/\[PENDIENTE[^\]]*\]/g, 'Texto')
      if (Array.isArray(v)) return v.map(quitar)
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, quitar(x)]))
      return v
    }
    for (const k of ['paginas', 'secciones', 'bloques', 'legal']) f[k] = quitar(f[k])
    f.ajustes = quitar(f.ajustes)
    f.titulares = [{ full_name: 'Silvana Solias Huélamo', nif: '12345678Z', address: 'Calle 1' }]
    cambiar?.(f)
  })
}
const claves = (lista) => lista.map((g) => g.clave)
const grupo = (r, clave) => [...r.rojos, ...r.ambar].find((g) => g.clave === clave)
const seccion = (f, id) => f.secciones.find((s) => s.id === id)

describe('revisar()', () => {
  it('una web limpia no tiene avisos', () => {
    expect(revisar(limpio())).toEqual({ ok: true, rojos: [], ambar: [] })
  })
  it('los datos iniciales: textos de relleno y faltan los titulares', () => {
    const r = revisar(sitioSeed())
    expect(r.ok).toBe(true)
    expect(claves(r.ambar)).toEqual(['relleno', 'legal'])
    expect(grupo(r, 'relleno').total).toBeGreaterThan(20)
    expect(grupo(r, 'relleno').elementos.length).toBe(12) // como mucho 12 lugares por aviso; el total va aparte
  })

  describe('impiden publicar (rojo)', () => {
    it('dos páginas con la misma dirección', () => {
      const r = revisar(limpio((f) => { f.paginas.find((p) => p.id === 'pag_nosotros').path = { es: '/stands' } }))
      expect(r.ok).toBe(false)
      expect(grupo(r, 'direcciones').elementos[0].texto).toMatch(/quieren ser \/stands/)
    })
    it('falta un contenido obligatorio en español (texto, imagen, lista con menos elementos)', () => {
      const r = revisar(limpio((f) => {
        seccion(f, 'pag_stands_s03').content.texto = { es: '<p></p>', en: '<p>Text</p>' }
        seccion(f, 'pag_stands_s02').content.imagenes = []
      }))
      const g = grupo(r, 'obligatorios')
      expect(g.nivel).toBe('rojo')
      expect(g.elementos.map((e) => e.texto)).toEqual(['Stands › 2. Galería · Imágenes', 'Stands › 3. Texto · Párrafos'])
      expect(g.elementos[1].enlace).toBe('/admin/paginas/pag_stands?seccion=pag_stands_s03')
    })
    it('un enlace interno a una página borrada (botón y enlace dentro de un texto)', () => {
      const r = revisar(limpio((f) => {
        seccion(f, 'pag_stands_s03').content.boton = { tipo: 'pagina', page_id: 'pag_borrada', etiqueta: { es: 'Ir' } }
        seccion(f, 'pag_retail_s03').content.texto = { es: '<p>Mira <a href="pagina:otra_borrada">esto</a></p>' }
      }))
      expect(grupo(r, 'enlaces_borrados').total).toBe(2)
    })
  })

  describe('avisos (ámbar)', () => {
    it('textos sin traducir en un idioma encendido (y no en uno apagado)', () => {
      expect(grupo(revisar(limpio()), 'sin_traducir')).toBeUndefined()
      const r = revisar(limpio((f) => { f.idiomas.find((i) => i.code === 'en').enabled = true }))
      const g = grupo(r, 'sin_traducir')
      expect(g.nivel).toBe('ambar')
      expect(g.elementos[0].texto).toMatch(/· EN$/)
    })
    it('fotos sin texto alternativo que no son decorativas', () => {
      const r = revisar(limpio((f) => {
        const s = seccion(f, 'pag_stands_s02')
        const id = s.content.imagenes[0].imagen.media
        f.medios.find((m) => m.id === id).alt = {}
      }))
      const g = grupo(r, 'sin_alt')
      expect(g.total).toBe(1)
      expect(g.elementos[0].enlace).toMatch(/^\/admin\/medios\?imagen=/)
      // Marcada como decorativa en todos los sitios donde sale, ya no avisa.
      const r2 = revisar(limpio((f) => {
        const id = seccion(f, 'pag_stands_s02').content.imagenes[0].imagen.media
        f.medios.find((m) => m.id === id).alt = {}
        const marcar = (v) => {
          if (Array.isArray(v)) v.forEach(marcar)
          else if (v && typeof v === 'object') { if (v.media === id) v.decorativa = true; Object.values(v).forEach(marcar) }
        }
        marcar(f.secciones); marcar(f.bloques); marcar(f.paginas)
      }))
      expect(grupo(r2, 'sin_alt')).toBeUndefined()
    })
    it('páginas sin título o descripción para buscadores', () => {
      const r = revisar(limpio((f) => { f.paginas.find((p) => p.id === 'pag_contacto').seo = {} }))
      expect(grupo(r, 'seo').elementos).toEqual([{ texto: 'Contacto', enlace: '/admin/paginas/pag_contacto/ajustes' }])
    })
    it('páginas sin título principal (h1) o con más de uno', () => {
      const r = revisar(limpio((f) => {
        seccion(f, 'pag_nosotros_s01').hidden = true
        f.secciones.push({ ...seccion(f, 'pag_stands_s01'), id: 'pag_stands_s99', sort_order: 99 })
      }))
      expect(grupo(r, 'h1').elementos.map((e) => e.texto).sort()).toEqual(['Nosotros · sin título principal', 'Stands · 2 títulos principales'])
    })
    it('colores con poco contraste', () => {
      const r = revisar(limpio((f) => { f.tokens.texto = '#9A9A9A' }))
      const g = grupo(r, 'contraste')
      expect(g.total).toBeGreaterThan(0)
      expect(g.elementos[0].enlace).toBe('/admin/marca')
    })
    it('enlaces a páginas ocultas (no saldrán en la web)', () => {
      const r = revisar(limpio((f) => {
        f.paginas.find((p) => p.id === 'pag_nosotros').visible = false
        seccion(f, 'pag_stands_s03').content.boton = { tipo: 'pagina', page_id: 'pag_nosotros', etiqueta: { es: 'Nosotros' } }
      }))
      expect(grupo(r, 'enlaces_ocultos').elementos[0].texto).toMatch(/→ Nosotros$/)
    })
    it('textos de relleno: «[PENDIENTE» y «lorem ipsum», también en los bloques y en los ajustes', () => {
      const r = revisar(limpio((f) => {
        seccion(f, 'pag_stands_s03').content.titulo = { es: '[PENDIENTE: título]' }
        f.bloques.find((b) => b.key === 'pie').content.frase = { es: 'Lorem ipsum' }
        f.ajustes.interfaz = { enviar: { es: 'lorem ipsum' } }
      }))
      const textos = grupo(r, 'relleno').elementos.map((e) => e.texto)
      expect(textos.some((t) => t.startsWith('Stands › 3. Texto'))).toBe(true)
      expect(textos.some((t) => t.startsWith('Bloque «'))).toBe(true)
      expect(textos).toContain('Ajustes › interfaz')
    })
    it('una sección oculta o una página oculta no se revisan (no salen en la web)', () => {
      const r = revisar(limpio((f) => {
        seccion(f, 'pag_stands_s03').content.titulo = { es: 'lorem ipsum' }
        seccion(f, 'pag_stands_s03').hidden = true
        f.paginas.find((p) => p.id === 'pag_nosotros').visible = false
        seccion(f, 'pag_nosotros_s02').content.cuerpo = { es: '<p></p>' }
      }))
      // Solo avisa de que el menú y otras páginas enlazan a la página oculta.
      expect(r.ok).toBe(true)
      expect(claves(r.ambar)).toEqual(['enlaces_ocultos'])
      expect(grupo(r, 'enlaces_ocultos').elementos.every((e) => e.texto.endsWith('→ Nosotros'))).toBe(true)
    })
    it('datos legales incompletos (titulares y correos)', () => {
      const r = revisar(limpio((f) => { f.titulares = []; f.ajustes.contacto = {} }))
      expect(grupo(r, 'legal').elementos.map((e) => e.enlace)).toEqual(['/admin/legal', '/admin/ajustes'])
    })
  })
})
