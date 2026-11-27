// Pruebas del esquema de la base de datos (migrations/0001_esquema.sql).
// Comprueban las garantías del §7.4 de la especificación: cada prueba intenta
// guardar algo correcto (tiene que entrar) o incorrecto (tiene que rechazarse).
import { env } from 'cloudflare:test'
import { describe, it, expect } from 'vitest'
import { run, first, all, falla, pagina, envejecerEstado, estadoCambiado } from './ayuda/db.js'

const MAL = /constraint failed|ABORT/i

describe('1 · Administradoras', () => {
  it('acepta un correo válido en minúsculas', async () => {
    await run(`INSERT INTO admins (email, name) VALUES ('silvana@outstandesign.com', 'Silvana')`)
    expect((await first(`SELECT active FROM admins`)).active).toBe(1)
  })
  it('rechaza correos con mayúsculas', () => falla(`INSERT INTO admins (email) VALUES ('Silvana@outstandesign.com')`))
  it('rechaza correos sin formato', () => falla(`INSERT INTO admins (email) VALUES ('silvana')`))
  it('no deja borrar a la última administradora activa', async () => {
    await run(`INSERT INTO admins (email) VALUES ('a@outstand.es')`)
    await falla(`DELETE FROM admins`, [], /última administradora/)
  })
  it('no deja desactivar a la última administradora activa', async () => {
    await run(`INSERT INTO admins (email) VALUES ('a@outstand.es')`)
    await falla(`UPDATE admins SET active = 0`, [], /última administradora/)
  })
  it('con dos administradoras, sí se puede quitar una', async () => {
    await run(`INSERT INTO admins (email) VALUES ('a@outstand.es'), ('b@outstand.es')`)
    await run(`DELETE FROM admins WHERE email = 'a@outstand.es'`)
    expect((await first(`SELECT count(*) n FROM admins`)).n).toBe(1)
  })
  it('renueva updated_at solo al modificar', async () => {
    await run(`INSERT INTO admins (email, updated_at) VALUES ('a@outstand.es', '2000-01-01T00:00:00.000Z')`)
    await run(`UPDATE admins SET name = 'Ana' WHERE email = 'a@outstand.es'`)
    expect((await first(`SELECT updated_at FROM admins`)).updated_at).not.toBe('2000-01-01T00:00:00.000Z')
  })
})

describe('2 · Estado e idiomas', () => {
  it('site_state tiene una sola fila', async () => {
    expect((await first(`SELECT count(*) n FROM site_state`)).n).toBe(1)
    await falla(`INSERT INTO site_state (id) VALUES (2)`)
  })
  it('vienen ES activo y por defecto, EN y CA apagados', async () => {
    const filas = await all(`SELECT code, enabled, is_default FROM site_locales ORDER BY sort_order`)
    expect(filas).toEqual([
      { code: 'es', enabled: 1, is_default: 1 },
      { code: 'en', enabled: 0, is_default: 0 },
      { code: 'ca', enabled: 0, is_default: 0 },
    ])
  })
  it('solo admite ES, EN y CA', () => falla(`INSERT INTO site_locales (code, name, html_lang) VALUES ('fr', 'Français', 'fr')`))
  it('no admite dos idiomas por defecto', async () => {
    await run(`UPDATE site_locales SET enabled = 1 WHERE code = 'en'`)
    await falla(`UPDATE site_locales SET is_default = 1 WHERE code = 'en'`)
  })
  it('el idioma por defecto no se puede apagar', () => falla(`UPDATE site_locales SET enabled = 0 WHERE code = 'es'`))
  it('encender un idioma marca «cambios sin publicar»', async () => {
    await envejecerEstado()
    await run(`UPDATE site_locales SET enabled = 1 WHERE code = 'ca'`)
    expect(await estadoCambiado()).toBe(true)
  })
})

describe('3 · Ajustes y colores', () => {
  it('guarda ajustes en JSON de tipo objeto', async () => {
    await run(`INSERT INTO site_settings (key, value) VALUES ('general', '{"nombre":"Outstand"}')`)
    expect(JSON.parse((await first(`SELECT value FROM site_settings`)).value).nombre).toBe('Outstand')
  })
  it('rechaza un ajuste que es una lista', () => falla(`INSERT INTO site_settings (key, value) VALUES ('general', '[1,2]')`))
  it('rechaza JSON roto', () => falla(`INSERT INTO site_settings (key, value) VALUES ('general', '{nombre:')`))
  it('rechaza claves con mayúsculas o guiones', async () => {
    await falla(`INSERT INTO site_settings (key) VALUES ('General')`)
    await falla(`INSERT INTO site_settings (key) VALUES ('seo-global')`)
  })
  it('vienen los 10 colores de marca con su ruta DTCG', async () => {
    const filas = await all(`SELECT key, value, dtcg_path FROM brand_tokens ORDER BY sort_order`)
    expect(filas).toHaveLength(10)
    expect(filas.find((f) => f.key === 'lima')).toEqual({ key: 'lima', value: '#99FF00', dtcg_path: 'colors.primary.500' })
  })
  it('acepta un color hexadecimal válido', async () => {
    await run(`UPDATE brand_tokens SET value = '#88EE00' WHERE key = 'lima'`)
    expect((await first(`SELECT value FROM brand_tokens WHERE key = 'lima'`)).value).toBe('#88EE00')
  })
  it('rechaza nombres de color, códigos cortos o letras no hexadecimales', async () => {
    await falla(`UPDATE brand_tokens SET value = 'red' WHERE key = 'lima'`)
    await falla(`UPDATE brand_tokens SET value = '#12345' WHERE key = 'lima'`)
    await falla(`UPDATE brand_tokens SET value = '#GGGGGG' WHERE key = 'lima'`)
  })
  it('cambiar un color marca «cambios sin publicar»', async () => {
    await envejecerEstado()
    await run(`UPDATE brand_tokens SET value = '#88EE00' WHERE key = 'lima'`)
    expect(await estadoCambiado()).toBe(true)
  })
})

describe('4 · Imágenes', () => {
  const ok = `INSERT INTO media (r2_prefix, width, height) VALUES (?, 100, 100)`
  it('acepta una imagen con prefijo media/…', async () => {
    await run(ok, 'media/abc123')
    expect((await first(`SELECT kind, variants, alt FROM media`))).toEqual({ kind: 'image', variants: '[]', alt: '{}' })
  })
  it('rechaza prefijos fuera de media/', () => falla(ok, ['fotos/abc']))
  it('rechaza «..» en el prefijo', () => falla(ok, ['media/../secreto']))
  it('rechaza mayúsculas o espacios en el prefijo', async () => {
    await falla(ok, ['media/ABC'])
    await falla(ok, ['media/a b'])
  })
  it('rechaza tamaños de cero', () => falla(`INSERT INTO media (r2_prefix, width, height) VALUES ('media/a', 0, 10)`))
  it('el color dominante va en hexadecimal en minúsculas', async () => {
    await run(`INSERT INTO media (r2_prefix, width, height, dominant_color) VALUES ('media/a', 1, 1, '#a1b2c3')`)
    await falla(`INSERT INTO media (r2_prefix, width, height, dominant_color) VALUES ('media/b', 1, 1, '#A1B2C3')`)
  })
  it('las variantes son una lista', () => falla(`INSERT INTO media (r2_prefix, width, height, variants) VALUES ('media/a', 1, 1, '{}')`))
})

describe('5 · Páginas: jerarquía', () => {
  it('admite una página de inicio', async () => {
    await pagina({ kind: 'inicio', system_key: 'inicio' })
    expect((await first(`SELECT path FROM pages`)).path).toBe('{"es":"/"}')
  })
  it('no admite una segunda página de inicio', async () => {
    await pagina({ kind: 'inicio' })
    await expect(pagina({ kind: 'inicio', path: { es: '/otra' } })).rejects.toThrow(MAL)
  })
  it('un servicio no puede tener madre', async () => {
    const madre = await pagina({ kind: 'servicio' })
    await expect(pagina({ kind: 'servicio', parent: madre })).rejects.toThrow(/no puede tener página madre/)
  })
  it('una página libre no puede tener madre', async () => {
    const madre = await pagina({ kind: 'servicio' })
    await expect(pagina({ kind: 'pagina', parent: madre })).rejects.toThrow(/no puede tener página madre/)
  })
  it('un subservicio sin madre se rechaza', async () => {
    await expect(pagina({ kind: 'subservicio' })).rejects.toThrow(/debe colgar de un servicio/)
  })
  it('un subservicio bajo una página libre se rechaza', async () => {
    const madre = await pagina({ kind: 'pagina' })
    await expect(pagina({ kind: 'subservicio', parent: madre })).rejects.toThrow(/debe colgar de un servicio/)
  })
  it('un subservicio bajo un servicio se acepta', async () => {
    const madre = await pagina({ kind: 'servicio', slug: { es: 'stands' } })
    await pagina({ kind: 'subservicio', parent: madre, slug: { es: 'ferias' }, path: { es: '/stands/ferias' } })
    expect((await first(`SELECT count(*) n FROM pages`)).n).toBe(2)
  })
  it('un trabajo bajo la página Trabajos se acepta', async () => {
    const t = await pagina({ kind: 'pagina', slug: { es: 'trabajos' }, system_key: 'trabajos' })
    await pagina({ kind: 'trabajo', parent: t, slug: { es: 'lumina' }, path: { es: '/trabajos/lumina' } })
    expect((await first(`SELECT count(*) n FROM pages WHERE kind = 'trabajo'`)).n).toBe(1)
  })
  it('un trabajo bajo otra página se rechaza', async () => {
    const otra = await pagina({ kind: 'pagina', slug: { es: 'nosotros' } })
    await expect(pagina({ kind: 'trabajo', parent: otra })).rejects.toThrow(/página de Trabajos/)
  })
  it('una página no puede ser madre de sí misma', async () => {
    const s = await pagina({ kind: 'servicio' })
    await falla(`UPDATE pages SET parent_id = id WHERE id = ?`, [s], /madre|constraint failed/)
  })
  it('no se borra una madre que tiene hijas', async () => {
    const madre = await pagina({ kind: 'servicio', slug: { es: 'stands' } })
    await pagina({ kind: 'subservicio', parent: madre, slug: { es: 'ferias' }, path: { es: '/stands/ferias' } })
    await falla(`DELETE FROM pages WHERE id = ?`, [madre], /FOREIGN KEY/)
  })
  it('al mover un subservicio, la madre nueva también debe ser un servicio', async () => {
    const s = await pagina({ kind: 'servicio', slug: { es: 'stands' } })
    const libre = await pagina({ kind: 'pagina', slug: { es: 'nosotros' } })
    const sub = await pagina({ kind: 'subservicio', parent: s, slug: { es: 'ferias' }, path: { es: '/stands/ferias' } })
    await falla(`UPDATE pages SET parent_id = ? WHERE id = ?`, [libre, sub], /debe colgar de un servicio/)
  })
  it('las marcas del sistema son de una lista cerrada y no se repiten', async () => {
    await expect(pagina({ system_key: 'precios' })).rejects.toThrow(MAL)
    await pagina({ system_key: 'contacto', slug: { es: 'contacto' } })
    await expect(pagina({ system_key: 'contacto', slug: { es: 'contacto-2' } })).rejects.toThrow(MAL)
  })
  it('la plantilla y la cabecera son de listas cerradas', async () => {
    await expect(pagina({ kind: 'landing' })).rejects.toThrow(MAL)
    await falla(`INSERT INTO pages (kind, internal_name, slug, header_style) VALUES ('pagina', 'x', '{"es":"x"}', 'gris')`)
  })
})

describe('6 · Páginas: direcciones', () => {
  const conSlug = (s) => pagina({ slug: { es: s }, path: { es: '/' + s.replaceAll(' ', '_') } })
  it('acepta minúsculas, números y guiones', async () => {
    await conSlug('stands-para-ferias-2026')
  })
  it('rechaza mayúsculas', () => expect(conSlug('Stands')).rejects.toThrow(MAL))
  it('rechaza espacios', () => expect(conSlug('mis stands')).rejects.toThrow(MAL))
  it('rechaza tildes y eñes', async () => {
    await expect(conSlug('diseño')).rejects.toThrow(MAL)
    await expect(conSlug('escenografía')).rejects.toThrow(MAL)
  })
  it('rechaza guion al principio, al final o doble', async () => {
    await expect(conSlug('-stands')).rejects.toThrow(MAL)
    await expect(conSlug('stands-')).rejects.toThrow(MAL)
    await expect(conSlug('stands--ferias')).rejects.toThrow(MAL)
  })
  it('rechaza una dirección vacía o de más de 80 caracteres', async () => {
    await expect(pagina({ slug: { es: '' }, path: { es: '/x' } })).rejects.toThrow(MAL)
    await expect(conSlug('a'.repeat(81))).rejects.toThrow(MAL)
  })
  it('una página que no es Inicio necesita dirección en español', async () => {
    await expect(pagina({ slug: { en: 'about' }, path: { es: '/x' } })).rejects.toThrow(MAL)
  })
  it('rechaza direcciones reservadas en el primer nivel', async () => {
    for (const r of ['admin', 'api', 'media', 'en', 'sitemap']) {
      await expect(conSlug(r)).rejects.toThrow(/reservada/)
    }
  })
  it('una dirección reservada sí vale dentro de un servicio', async () => {
    const s = await pagina({ kind: 'servicio', slug: { es: 'stands' } })
    await pagina({ kind: 'subservicio', parent: s, slug: { es: 'media' }, path: { es: '/stands/media' } })
  })
  it('comprueba también las direcciones en inglés y catalán', async () => {
    await expect(pagina({ slug: { es: 'nosotros', en: 'About Us' }, path: { es: '/nosotros' } })).rejects.toThrow(MAL)
    await expect(pagina({ slug: { es: 'nosotros', ca: 'nosaltres-' }, path: { es: '/nosotros' } })).rejects.toThrow(MAL)
  })
  it('la URL empieza por una sola barra y no tiene espacios', async () => {
    await expect(pagina({ slug: { es: 'a' }, path: { es: 'a' } })).rejects.toThrow(MAL)
    await expect(pagina({ slug: { es: 'a' }, path: { es: '//a' } })).rejects.toThrow(MAL)
    await expect(pagina({ slug: { es: 'a' }, path: { es: '/a b' } })).rejects.toThrow(MAL)
    await expect(pagina({ slug: { es: 'a' }, path: { es: '/a', en: 'en/a' } })).rejects.toThrow(MAL)
  })
  it('no se repite una URL en el mismo idioma', async () => {
    await pagina({ slug: { es: 'a' }, path: { es: '/a' } })
    await expect(pagina({ slug: { es: 'b' }, path: { es: '/a' } })).rejects.toThrow(/UNIQUE/)
  })
  it('la misma URL en idiomas distintos no choca', async () => {
    await pagina({ slug: { es: 'a' }, path: { es: '/a', en: '/en/a' } })
    await pagina({ slug: { es: 'b' }, path: { es: '/b', ca: '/en/a' } })
  })
})

describe('7 · Páginas: datos JSON', () => {
  const base = `INSERT INTO pages (kind, internal_name, slug, path, title, seo, meta) VALUES ('pagina', 'x', '{"es":"x"}', '{"es":"/x"}', ?, ?, ?)`
  it('acepta título, SEO y ficha como objetos', () => run(base, '{"es":"Hola"}', '{"es":{"title":"t"}}', '{"cliente":"Natura"}'))
  it('rechaza un título que es una lista', () => falla(base, ['["Hola"]', '{}', '{}']))
  it('rechaza SEO con JSON roto', () => falla(base, ['{}', '{"es":', '{}']))
  it('rechaza una ficha que es un texto', () => falla(base, ['{}', '{}', '"Natura"']))
  it('rechaza un nombre interno vacío', () => falla(`INSERT INTO pages (kind, internal_name, slug) VALUES ('pagina', '', '{"es":"x"}')`))
})

describe('8 · Bloques globales y secciones', () => {
  it('vienen los bloques del sistema Menú y Pie', async () => {
    const filas = await all(`SELECT key, system FROM global_blocks ORDER BY key`)
    expect(filas).toEqual([{ key: 'menu', system: 1 }, { key: 'pie', system: 1 }])
  })
  it('no se borra un bloque del sistema', () => falla(`DELETE FROM global_blocks WHERE key = 'pie'`, [], /del sistema/))
  it('un bloque normal sin usar sí se borra', async () => {
    await run(`INSERT INTO global_blocks (key, name, type) VALUES ('cifras', 'Cifras', 'cifras')`)
    await run(`DELETE FROM global_blocks WHERE key = 'cifras'`)
  })
  it('no se borra un bloque que se usa en una página', async () => {
    await run(`INSERT INTO global_blocks (id, key, name, type) VALUES ('b1', 'cifras', 'Cifras', 'cifras')`)
    const p = await pagina()
    await run(`INSERT INTO page_sections (page_id, type, global_block_id) VALUES (?, 'bloque_global', 'b1')`, p)
    await falla(`DELETE FROM global_blocks WHERE id = 'b1'`, [], /FOREIGN KEY/)
  })
  it('una sección «bloque_global» debe apuntar a un bloque', async () => {
    const p = await pagina()
    await falla(`INSERT INTO page_sections (page_id, type) VALUES (?, 'bloque_global')`, [p])
  })
  it('una sección normal no puede apuntar a un bloque', async () => {
    await run(`INSERT INTO global_blocks (id, key, name, type) VALUES ('b1', 'cifras', 'Cifras', 'cifras')`)
    const p = await pagina()
    await falla(`INSERT INTO page_sections (page_id, type, global_block_id) VALUES (?, 'texto', 'b1')`, [p])
  })
  it('el tipo de sección es en minúsculas y guiones bajos', async () => {
    const p = await pagina()
    await falla(`INSERT INTO page_sections (page_id, type) VALUES (?, 'Texto')`, [p])
    await falla(`INSERT INTO page_sections (page_id, type) VALUES (?, 'texto-imagen')`, [p])
  })
  it('una sección debe pertenecer a una página que exista', () =>
    falla(`INSERT INTO page_sections (page_id, type) VALUES ('no-existe', 'texto')`, [], /FOREIGN KEY/))
  it('el contenido y el diseño son objetos JSON', async () => {
    const p = await pagina()
    await falla(`INSERT INTO page_sections (page_id, type, content) VALUES (?, 'texto', '[]')`, [p])
    await falla(`INSERT INTO page_sections (page_id, type, design) VALUES (?, 'texto', 'fondo')`, [p])
  })
  it('al borrar una página se borran sus secciones', async () => {
    const p = await pagina()
    await run(`INSERT INTO page_sections (page_id, type) VALUES (?, 'texto'), (?, 'galeria')`, p, p)
    await run(`DELETE FROM pages WHERE id = ?`, p)
    expect((await first(`SELECT count(*) n FROM page_sections`)).n).toBe(0)
  })
})

describe('9 · Blog', () => {
  const ins = `INSERT INTO blog_posts (slug, cover, published) VALUES (?, ?, ?)`
  const portada = '{"media":"m1","x":50,"y":50,"zoom":1}'
  it('un borrador puede no tener portada', () => run(ins, '{"es":"borrador"}', null, 0))
  it('publicado sin portada se rechaza', () => falla(ins, ['{"es":"a"}', null, 1]))
  it('publicado sin dirección en español se rechaza', () => falla(ins, ['{"en":"a"}', portada, 1]))
  it('al publicarlo al crearlo recibe fecha de publicación', async () => {
    await run(ins, '{"es":"a"}', portada, 1)
    expect((await first(`SELECT published_at FROM blog_posts`)).published_at).toMatch(/^\d{4}-\d\d-\d\dT/)
  })
  it('al publicarlo después recibe fecha de publicación', async () => {
    await run(ins, '{"es":"a"}', portada, 0)
    expect((await first(`SELECT published_at FROM blog_posts`)).published_at).toBeNull()
    await run(`UPDATE blog_posts SET published = 1`)
    expect((await first(`SELECT published_at FROM blog_posts`)).published_at).not.toBeNull()
  })
  it('volver a publicar no cambia la fecha original', async () => {
    await run(`INSERT INTO blog_posts (slug, cover, published, published_at) VALUES ('{"es":"a"}', ?, 1, '2026-01-01T00:00:00.000Z')`, portada)
    await run(`UPDATE blog_posts SET published = 0`)
    await run(`UPDATE blog_posts SET published = 1`)
    expect((await first(`SELECT published_at FROM blog_posts`)).published_at).toBe('2026-01-01T00:00:00.000Z')
  })
  it('no se repite la dirección de un artículo', async () => {
    await run(ins, '{"es":"a"}', null, 0)
    await falla(ins, ['{"es":"a"}', null, 0], /UNIQUE/)
  })
  it('las direcciones de artículos siguen las mismas reglas', () => falla(ins, ['{"es":"Mi Artículo"}', null, 0]))
  it('los idiomas del artículo son una lista', () => falla(`INSERT INTO blog_posts (locales) VALUES ('{"es":true}')`))
})

describe('10 · Redirecciones', () => {
  const ins = `INSERT INTO redirects (from_path, to_path, status) VALUES (?, ?, ?)`
  it('acepta una 301 entre dos rutas', () => run(ins, '/stands-viejo', '/stands', 301))
  it('no se puede redirigir la portada', () => falla(ins, ['/', '/stands', 301]))
  it('no se puede redirigir una ruta a sí misma', () => falla(ins, ['/a', '/a', 301]))
  it('solo 301 o 302', () => falla(ins, ['/a', '/b', 307]))
  it('las rutas empiezan por una sola barra', async () => {
    await falla(ins, ['a', '/b', 301])
    await falla(ins, ['/a', 'https://otra-web.com', 301])
    await falla(ins, ['/a', '//otra-web.com', 301])
  })
  it('un mismo origen no se repite', async () => {
    await run(ins, '/a', '/b', 301)
    await falla(ins, ['/a', '/c', 301], /UNIQUE/)
  })
})

describe('11 · Legal', () => {
  const titular = `INSERT INTO legal_owners (full_name, nif, address) VALUES ('Nombre Apellido', ?, 'Calle Falsa 1, Barcelona')`
  it('vienen las 4 páginas legales', async () => {
    const filas = await all(`SELECT key FROM legal_pages ORDER BY key`)
    expect(filas.map((f) => f.key)).toEqual(['accesibilidad', 'aviso_legal', 'cookies', 'privacidad'])
  })
  it('no admite otras páginas legales', () => falla(`INSERT INTO legal_pages (key) VALUES ('condiciones')`))
  it('acepta NIF y NIE con su formato', async () => {
    await run(titular, '12345678Z')
    await run(titular, 'X1234567L')
  })
  it('rechaza NIF en minúsculas, cortos o con otros caracteres', async () => {
    await falla(titular, ['12345678z'])
    await falla(titular, ['1234567Z'])
    await falla(titular, ['12.345.678-Z'])
  })
  it('cambiar el texto de una página legal renueva su fecha', async () => {
    await run(`UPDATE legal_pages SET content_updated_at = '2000-01-01'`)
    await run(`UPDATE legal_pages SET body_html = '{"es":"<p>Nuevo</p>"}' WHERE key = 'aviso_legal'`)
    expect((await first(`SELECT content_updated_at d FROM legal_pages WHERE key = 'aviso_legal'`)).d).not.toBe('2000-01-01')
    expect((await first(`SELECT content_updated_at d FROM legal_pages WHERE key = 'cookies'`)).d).toBe('2000-01-01')
  })
  it('cambiar los titulares renueva solo las páginas con {{titulares}}', async () => {
    await run(`UPDATE legal_pages SET body_html = '{"es":"<p>{{titulares}}</p>"}' WHERE key = 'aviso_legal'`)
    await run(`UPDATE legal_pages SET content_updated_at = '2000-01-01'`)
    await run(titular, '12345678Z')
    expect((await first(`SELECT content_updated_at d FROM legal_pages WHERE key = 'aviso_legal'`)).d).not.toBe('2000-01-01')
    expect((await first(`SELECT content_updated_at d FROM legal_pages WHERE key = 'privacidad'`)).d).toBe('2000-01-01')
  })
  it('cambiar la tabla de cookies renueva las páginas con {{tabla_cookies}}', async () => {
    await run(`UPDATE legal_pages SET body_html = '{"es":"{{tabla_cookies}}"}' WHERE key = 'cookies'`)
    await run(`UPDATE legal_pages SET content_updated_at = '2000-01-01'`)
    await run(`INSERT INTO cookies (name, provider, category) VALUES ('cf_clearance', 'Cloudflare', 'tecnica')`)
    expect((await first(`SELECT content_updated_at d FROM legal_pages WHERE key = 'cookies'`)).d).not.toBe('2000-01-01')
    expect((await first(`SELECT content_updated_at d FROM legal_pages WHERE key = 'aviso_legal'`)).d).toBe('2000-01-01')
  })
})

describe('12 · Servicios de terceros y cookies', () => {
  const ins = `INSERT INTO third_party_scripts (id, provider, label, category, config) VALUES (?, ?, 'x', ?, ?)`
  it('acepta Tag Manager con su formato', () => run(ins, 's1', 'gtm', 'analitica', '{"id":"GTM-ABC1234"}'))
  it('rechaza código en lugar del identificador de Tag Manager', () =>
    falla(ins, ['s1', 'gtm', 'analitica', '{"id":"GTM-<script>alert(1)</script>"}']))
  it('acepta Analytics con su formato y rechaza minúsculas', async () => {
    await run(ins, 's1', 'ga4', 'analitica', '{"id":"G-AB12CD34EF"}')
    await falla(ins, ['s2', 'ga4', 'analitica', '{"id":"g-ab12cd34ef"}'])
  })
  it('el píxel de Meta es un número escrito como texto', async () => {
    await run(ins, 's1', 'meta_pixel', 'publicidad', '{"id":"1234567890123456"}')
    await falla(ins, ['s2', 'meta_pixel', 'publicidad', '{"id":1234567890123456}'])
    await falla(ins, ['s3', 'meta_pixel', 'publicidad', '{"id":"12345"}'])
  })
  it('no admite otros proveedores ni categorías', async () => {
    await falla(ins, ['s1', 'hotjar', 'analitica', '{"id":"1"}'])
    await falla(ins, ['s1', 'gtm', 'tecnica', '{"id":"GTM-ABC1234"}'])
  })
  it('una cookie tiene categoría de la lista cerrada', () =>
    falla(`INSERT INTO cookies (name, provider, category) VALUES ('x', 'y', 'marketing')`))
  it('al borrar un servicio se borran sus cookies', async () => {
    await run(ins, 's1', 'ga4', 'analitica', '{"id":"G-AB12CD34EF"}')
    await run(`INSERT INTO cookies (name, provider, party, category, script_id) VALUES ('_ga', 'Google', 'tercero', 'analitica', 's1')`)
    await run(`DELETE FROM third_party_scripts WHERE id = 's1'`)
    expect((await first(`SELECT count(*) n FROM cookies`)).n).toBe(0)
  })
})

describe('13 · Formulario y newsletter', () => {
  const msg = `INSERT INTO contact_messages (name, email, message, locale) VALUES (?, ?, ?, ?)`
  it('acepta un mensaje correcto', () => run(msg, 'Ana', 'ana@ejemplo.com', 'Hola', 'es'))
  it('rechaza un correo sin formato', () => falla(msg, ['Ana', 'ana', 'Hola', 'es']))
  it('rechaza un mensaje vacío o de más de 5000 caracteres', async () => {
    await falla(msg, ['Ana', 'ana@ejemplo.com', '', 'es'])
    await falla(msg, ['Ana', 'ana@ejemplo.com', 'a'.repeat(5001), 'es'])
  })
  it('rechaza idiomas que no son ES, EN o CA', () => falla(msg, ['Ana', 'ana@ejemplo.com', 'Hola', 'fr']))
  it('un mensaje nuevo no marca «cambios sin publicar»', async () => {
    await envejecerEstado()
    await run(msg, 'Ana', 'ana@ejemplo.com', 'Hola', 'es')
    expect(await estadoCambiado()).toBe(false)
  })
  const sub = `INSERT INTO newsletter_subscribers (email, unsubscribe_token_hash, consent_text, status) VALUES (?, 'h', ?, ?)`
  it('acepta una suscripción pendiente', () => run(sub, 'ana@ejemplo.com', 'Acepto', 'pendiente'))
  it('no repite un correo aunque cambien mayúsculas o espacios', async () => {
    await run(sub, 'ana@ejemplo.com', 'Acepto', 'pendiente')
    await falla(sub, ['  ANA@ejemplo.com ', 'Acepto', 'pendiente'], /UNIQUE/)
  })
  it('estado de la lista cerrada y texto de consentimiento obligatorio', async () => {
    await falla(sub, ['a@ejemplo.com', 'Acepto', 'activo'])
    await falla(sub, ['b@ejemplo.com', '', 'pendiente'])
  })
})

describe('14 · Instantáneas, publicaciones y registros', () => {
  it('solo una instantánea es la actual', async () => {
    await run(`INSERT INTO site_snapshots (is_current) VALUES (1)`)
    await falla(`INSERT INTO site_snapshots (is_current) VALUES (1)`, [], /UNIQUE/)
  })
  it('ninguna parte con JSON roto', async () => {
    await run(`INSERT INTO site_snapshots (id) VALUES (1)`)
    await falla(`INSERT INTO snapshot_parts (snapshot_id, part_key, data) VALUES (1, 'settings', '{roto')`)
  })
  it('ninguna parte de más de 1,9 MB', async () => {
    await run(`INSERT INTO site_snapshots (id) VALUES (1)`)
    const grande = JSON.stringify({ x: 'a'.repeat(1_900_001) })
    await falla(`INSERT INTO snapshot_parts (snapshot_id, part_key, data) VALUES (1, 'page:x', ?)`, [grande])
  })
  it('al borrar una instantánea se borran sus partes', async () => {
    await run(`INSERT INTO site_snapshots (id) VALUES (1)`)
    await run(`INSERT INTO snapshot_parts (snapshot_id, part_key, data) VALUES (1, 'settings', '{}'), (1, 'tokens', '{}')`)
    await run(`DELETE FROM site_snapshots WHERE id = 1`)
    expect((await first(`SELECT count(*) n FROM snapshot_parts`)).n).toBe(0)
  })
  it('el registro de publicaciones conserva la línea si se borra la instantánea', async () => {
    await run(`INSERT INTO site_snapshots (id) VALUES (1)`)
    await run(`INSERT INTO deploy_log (requested_by, snapshot_id) VALUES ('a@outstand.es', 1)`)
    await run(`DELETE FROM site_snapshots WHERE id = 1`)
    expect((await first(`SELECT snapshot_id FROM deploy_log`)).snapshot_id).toBeNull()
  })
  it('las acciones del registro de actividad son de una lista cerrada', async () => {
    await run(`INSERT INTO audit_log (actor, action, entity) VALUES ('a@outstand.es', 'editar', 'pages')`)
    await falla(`INSERT INTO audit_log (actor, action, entity) VALUES ('a@outstand.es', 'hackear', 'pages')`)
  })
  it('el detalle del registro es un objeto JSON', () =>
    falla(`INSERT INTO audit_log (actor, action, entity, detail) VALUES ('a', 'editar', 'pages', '[]')`))
  it('una nota de publicación tiene como mucho 200 caracteres', () =>
    falla(`INSERT INTO site_snapshots (note) VALUES (?)`, ['a'.repeat(201)]))
})

describe('15 · Cambios sin publicar y control de versiones', () => {
  it('crear una página marca «cambios sin publicar»', async () => {
    await envejecerEstado()
    await pagina()
    expect(await estadoCambiado()).toBe(true)
  })
  it('editar una sección marca «cambios sin publicar»', async () => {
    const p = await pagina()
    await run(`INSERT INTO page_sections (id, page_id, type) VALUES ('s1', ?, 'texto')`, p)
    await envejecerEstado()
    await run(`UPDATE page_sections SET hidden = 1 WHERE id = 's1'`)
    expect(await estadoCambiado()).toBe(true)
  })
  it('borrar un bloque marca «cambios sin publicar»', async () => {
    await run(`INSERT INTO global_blocks (key, name, type) VALUES ('cifras', 'Cifras', 'cifras')`)
    await envejecerEstado()
    await run(`DELETE FROM global_blocks WHERE key = 'cifras'`)
    expect(await estadoCambiado()).toBe(true)
  })
  it('cambiar un ajuste, una redirección o una cookie marca «cambios sin publicar»', async () => {
    for (const sql of [
      `INSERT INTO site_settings (key) VALUES ('seo')`,
      `INSERT INTO redirects (from_path, to_path) VALUES ('/a', '/b')`,
      `INSERT INTO cookies (name, provider, category) VALUES ('x', 'y', 'tecnica')`,
    ]) {
      await envejecerEstado()
      await run(sql)
      expect(await estadoCambiado()).toBe(true)
    }
  })
  it('updated_at se renueva solo al modificar una página', async () => {
    const p = await pagina()
    await run(`UPDATE pages SET updated_at = '2000-01-01T00:00:00.000Z' WHERE id = ?`, p)
    await run(`UPDATE pages SET internal_name = 'Otra' WHERE id = ?`, p)
    expect((await first(`SELECT updated_at u FROM pages WHERE id = ?`, p)).u).not.toBe('2000-01-01T00:00:00.000Z')
  })
  it('si la API pone updated_at, se respeta (para comparar versiones)', async () => {
    const p = await pagina()
    await run(`UPDATE pages SET internal_name = 'Otra', updated_at = '2026-11-27T10:00:00.000Z' WHERE id = ?`, p)
    expect((await first(`SELECT updated_at u FROM pages WHERE id = ?`, p)).u).toBe('2026-11-27T10:00:00.000Z')
  })
  it('las claves foráneas están activas', async () => {
    const r = await first(`PRAGMA foreign_keys`)
    expect(r.foreign_keys).toBe(1)
  })
})

describe('16 · La migración se puede repetir', () => {
  it('aplicar el esquema otra vez no da errores ni borra datos', async () => {
    await run(`INSERT INTO admins (email) VALUES ('a@outstand.es')`)
    await run(`UPDATE brand_tokens SET value = '#88EE00' WHERE key = 'lima'`)
    for (const m of env.TEST_MIGRATIONS) {
      for (const q of m.queries) await env.DB.prepare(q).run()
    }
    expect((await first(`SELECT count(*) n FROM admins`)).n).toBe(1)
    expect((await first(`SELECT value FROM brand_tokens WHERE key = 'lima'`)).value).toBe('#88EE00')
    expect((await first(`SELECT count(*) n FROM site_locales`)).n).toBe(3)
    expect((await first(`SELECT count(*) n FROM global_blocks`)).n).toBe(2)
  })
})
