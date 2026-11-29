// Redirecciones 301 automáticas (§7.3, paso 4) y la instantánea (§7.2, §7.3,
// §13.8), sin base de datos: src/shared/redirecciones.js y src/shared/snapshot.js.
import { describe, it, expect } from 'vitest'
import { calcularRedirecciones, mismasRedirecciones } from '../../src/shared/redirecciones.js'
import { quitarIdiomas, sitioPublicable, partesInstantanea, serializarPartes, sitioDeInstantanea, direcciones, MAX_BYTES_PARTE } from '../../src/shared/snapshot.js'
import { sitioSeed } from '../ayuda/sitio-seed.js'

const d = (path, madre = null) => ({ path, madre })
const sinFechas = (l) => l.map(({ created_at: _c, ...r }) => r)

describe('calcularRedirecciones', () => {
  const antes = { inicio: d({ es: '/' }), stands: d({ es: '/stands' }), ferias: d({ es: '/stands/ferias' }, 'stands') }

  it('sin cambios, nada', () => {
    expect(calcularRedirecciones({ antes, despues: antes, inicio: 'inicio' })).toEqual([])
  })
  it('dirección cambiada: de la antigua a la nueva', () => {
    const despues = { ...antes, ferias: d({ es: '/stands/ferias-y-congresos' }, 'stands') }
    expect(sinFechas(calcularRedirecciones({ antes, despues, inicio: 'inicio' }))).toEqual([{ from_path: '/stands/ferias', to_path: '/stands/ferias-y-congresos', auto: true, status: 301 }])
  })
  it('página que desaparece: a su madre; si no tiene, a Inicio', () => {
    const despues = { inicio: antes.inicio, stands: antes.stands }
    expect(sinFechas(calcularRedirecciones({ antes, despues, inicio: 'inicio' }))).toEqual([{ from_path: '/stands/ferias', to_path: '/stands', auto: true, status: 301 }])
    const sinStands = { inicio: antes.inicio }
    expect(sinFechas(calcularRedirecciones({ antes, despues: sinStands, inicio: 'inicio', madresBorrador: { ferias: 'stands', stands: null } })).map((r) => [r.from_path, r.to_path]))
      .toEqual([['/stands', '/'], ['/stands/ferias', '/']])
  })
  it('si la madre también está oculta, se sube hasta una publicada (con las madres del borrador)', () => {
    const a = { ...antes, ferias: d({ es: '/stands/ferias' }, 'stands'), uno: d({ es: '/stands/ferias/uno' }, 'ferias') }
    const despues = { inicio: antes.inicio, stands: antes.stands }
    const r = calcularRedirecciones({ antes: a, despues, inicio: 'inicio', madresBorrador: { uno: 'ferias', ferias: 'stands' } })
    expect(r.map((x) => [x.from_path, x.to_path])).toEqual([['/stands/ferias', '/stands'], ['/stands/ferias/uno', '/stands']])
  })
  it('idioma apagado: cada dirección en inglés lleva a la misma página en español', () => {
    const a = { inicio: d({ es: '/', en: '/en' }), stands: d({ es: '/stands', en: '/en/stands' }) }
    const despues = { inicio: d({ es: '/' }), stands: d({ es: '/stands' }) }
    const r = calcularRedirecciones({ antes: a, despues, activos: ['es'], inicio: 'inicio' })
    expect(r.map((x) => [x.from_path, x.to_path])).toEqual([['/en', '/'], ['/en/stands', '/stands']])
  })
  it('cadenas acortadas (A→B→C pasa a A→C) y sin bucles', () => {
    const existentes = [{ from_path: '/a', to_path: '/stands/ferias', auto: 1 }]
    const despues = { ...antes, ferias: d({ es: '/stands/nuevas' }, 'stands') }
    const r = calcularRedirecciones({ antes, despues, existentes, inicio: 'inicio' })
    expect(r.map((x) => [x.from_path, x.to_path])).toEqual([['/a', '/stands/nuevas'], ['/stands/ferias', '/stands/nuevas']])
    // Un bucle (dos a mano que se apuntan) se quita.
    const bucle = calcularRedirecciones({ antes: {}, despues: {}, existentes: [{ from_path: '/x', to_path: '/y', auto: 0 }, { from_path: '/y', to_path: '/x', auto: 0 }] })
    expect(bucle).toEqual([])
  })
  it('una dirección que vuelve a ser una página real deja de redirigirse; las de a mano se conservan', () => {
    const existentes = [{ from_path: '/stands/ferias', to_path: '/stands', auto: 1 }, { from_path: '/web-antigua', to_path: '/stands', auto: 0, created_at: '2026-11-01T00:00:00.000Z' }]
    const r = calcularRedirecciones({ antes, despues: antes, existentes, inicio: 'inicio' })
    expect(r).toEqual([{ from_path: '/web-antigua', to_path: '/stands', auto: false, status: 301, created_at: '2026-11-01T00:00:00.000Z' }])
  })
  it('mismasRedirecciones compara sin importar el orden', () => {
    const a = [{ from_path: '/a', to_path: '/b', auto: true }, { from_path: '/c', to_path: '/d', auto: false }]
    expect(mismasRedirecciones(a, [...a].reverse())).toBe(true)
    expect(mismasRedirecciones(a, [a[0]])).toBe(false)
  })
})

describe('la instantánea', () => {
  it('quitarIdiomas quita los textos, las direcciones y el SEO de los idiomas apagados', () => {
    const v = { titulo: { es: 'Hola', en: 'Hello', ca: 'Hola' }, path: { es: '/a', en: '/en/a' }, seo: { es: { title: 'T' }, en: { title: 'E' }, noindex: false }, lista: [{ es: 'x', en: 'y' }] }
    expect(quitarIdiomas(v, ['es'])).toEqual({ titulo: { es: 'Hola' }, path: { es: '/a' }, seo: { es: { title: 'T' }, noindex: false }, lista: [{ es: 'x' }] })
    expect(quitarIdiomas(v, ['es', 'en']).titulo).toEqual({ es: 'Hola', en: 'Hello' })
  })
  it('sitioPublicable: sin páginas ocultas (ni sus hijas), sin secciones ocultas, sin servicios apagados, sin fotos sin usar ni nombres internos', () => {
    const s = sitioSeed((f) => {
      f.paginas.find((p) => p.id === 'pag_stands').visible = false
      f.secciones.find((x) => x.id === 'pag_retail_s03').hidden = true
      f.medios.push({ id: 'sinusar', width: 10, height: 10, variants: [], alt: {} })
    })
    const p = sitioPublicable(s, { servicios: [{ provider: 'ga4', category: 'analitica', config: { id: 'G-SI' }, enabled: true }, { provider: 'gtm', category: 'analitica', config: { id: 'GTM-NO' }, enabled: false }] })
    expect(Object.keys(p.paginas).filter((id) => id.startsWith('pag_stands'))).toEqual([])
    expect(p.paginas.pag_retail.secciones.map((x) => x.id)).not.toContain('pag_retail_s03')
    expect(p.servicios).toEqual([{ provider: 'ga4', category: 'analitica', config: { id: 'G-SI' } }])
    expect(p.medios.sinusar).toBeUndefined()
    expect(JSON.stringify(p)).not.toContain('internal_name')
    expect(p.idiomas.map((i) => i.code)).toEqual(['es'])
  })
  it('partes y vuelta: sitioDeInstantanea(partes) es el mismo sitio', () => {
    const p = sitioPublicable(sitioSeed())
    const partes = Object.fromEntries(serializarPartes(partesInstantanea(p, [{ from_path: '/a', to_path: '/b' }])).map(([k, t]) => [k, JSON.parse(t)]))
    const vuelta = sitioDeInstantanea(partes)
    expect(vuelta.redirecciones).toEqual([{ from: '/a', to: '/b', status: 301 }])
    for (const k of ['idiomas', 'tokens', 'ajustes', 'bloques', 'medios', 'legal', 'titulares', 'cookies', 'articulos']) expect(vuelta[k], k).toEqual(p[k])
    expect(Object.keys(vuelta.paginas).sort()).toEqual(Object.keys(p.paginas).sort())
    expect(direcciones(vuelta).pag_stands.path).toEqual({ es: '/stands' })
  })
  it('ninguna parte puede pasar de 1,9 MB', () => {
    expect(() => serializarPartes({ grande: 'x'.repeat(MAX_BYTES_PARTE + 10) })).toThrow(/1,9 MB/)
  })
})
