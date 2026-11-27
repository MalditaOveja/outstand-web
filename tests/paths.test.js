// Pruebas de src/shared/paths.js: cálculo de URL por idioma.
import { describe, it, expect } from 'vitest'
import { calcularRuta, calcularRutas, crearSlug, slugValido, prefijo, rutaLegal, rutaArticulo, RESERVADAS } from '../src/shared/paths.js'

describe('paths.js', () => {
  it('Inicio vive en /, /en y /ca', () => {
    expect(calcularRuta({ kind: 'inicio', slug: {} })).toEqual({ es: '/', en: '/en', ca: '/ca' })
  })
  it('una página de primer nivel', () => {
    expect(calcularRuta({ kind: 'servicio', slug: { es: 'stands', ca: 'estands' } }))
      .toEqual({ es: '/stands', en: '/en/stands', ca: '/ca/estands' })
  })
  it('una hija cuelga de su madre, con el español como respaldo en cada nivel', () => {
    const madre = { id: 'm', kind: 'servicio', slug: { es: 'stands', ca: 'estands' } }
    const hija = { id: 'h', kind: 'subservicio', parent_id: 'm', slug: { es: 'stands-para-ferias', en: 'trade-show-stands' } }
    expect(calcularRutas([hija, madre]).get('h')).toEqual({
      es: '/stands/stands-para-ferias',
      en: '/en/stands/trade-show-stands',
      ca: '/ca/estands/stands-para-ferias',
    })
  })
  it('un texto vacío en inglés usa el español', () => {
    expect(calcularRuta({ kind: 'pagina', slug: { es: 'nosotros', en: '' } }).en).toBe('/en/nosotros')
  })
  it('sin dirección en español da error', () => {
    expect(() => calcularRuta({ kind: 'pagina', slug: { en: 'about' } })).toThrow(/español/)
  })
  it('detecta ciclos y madres que faltan', () => {
    expect(() => calcularRutas([{ id: 'a', parent_id: 'b', slug: { es: 'a' } }, { id: 'b', parent_id: 'a', slug: { es: 'b' } }])).toThrow(/ciclo/)
    expect(() => calcularRutas([{ id: 'a', parent_id: 'zz', slug: { es: 'a' } }])).toThrow(/madre/)
  })
  it('propone direcciones a partir de un título', () => {
    expect(crearSlug('Diseño de stands para ferias')).toBe('diseno-de-stands-para-ferias')
    expect(crearSlug('  ¡Escenografía & Eventos!  ')).toBe('escenografia-eventos')
    expect(crearSlug('Façana — Barça')).toBe('facana-barca')
    expect(crearSlug('a'.repeat(100))).toHaveLength(80)
  })
  it('valida direcciones igual que la base de datos', () => {
    expect(slugValido('stands-para-ferias')).toBe(true)
    for (const mal of ['Stands', 'mis stands', '-a', 'a-', 'a--b', '', 'diseño', 'a'.repeat(81), null]) {
      expect(slugValido(mal)).toBe(false)
    }
  })
  it('prefijos, legales y artículos', () => {
    expect(prefijo('es')).toBe('')
    expect(prefijo('ca')).toBe('/ca')
    expect(() => prefijo('fr')).toThrow()
    expect(rutaLegal({ es: 'privacidad', en: 'privacy' }, 'en')).toBe('/en/legal/privacy')
    expect(rutaLegal({ es: 'privacidad' }, 'ca')).toBe('/ca/legal/privacidad')
    expect(rutaArticulo({ es: '/blog', en: '/en/blog' }, { es: 'mi-articulo' }, 'en')).toBe('/en/blog/mi-articulo')
  })
  it('la lista de direcciones reservadas coincide con la de la base de datos', async () => {
    const { env } = await import('cloudflare:test')
    const sql = env.TEST_MIGRATIONS.flatMap((m) => m.queries).find((q) => q.includes('pages_hierarchy_insert'))
    const enSql = sql.match(/IN \(('admin'[^)]*)\)/)[1].replace(/\s/g, '').split(',').map((s) => s.replaceAll("'", ''))
    expect([...enSql].sort()).toEqual([...RESERVADAS].sort())
  })
})
