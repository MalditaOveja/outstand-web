// Pruebas de los datos iniciales (seed/): se cargan en una base de datos de
// pruebas vacía con el esquema real y se comprueba que son coherentes.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { construirSentencias, archivosMedios, resumenDatos } from '../seed/construir.js'
import { medios } from '../seed/datos/ayuda.js'
import { all, first } from './ayuda/db.js'

// Los 19 tipos del catálogo (§5.3) + las secciones que apuntan a un bloque global
// + los tipos de los bloques del sistema.
const TIPOS = [
  'portada_logo', 'titulo_pagina', 'texto', 'imagen_ancha', 'galeria', 'cifras', 'columnas', 'tarjetas',
  'pildoras', 'lista_enlaces', 'texto_imagen', 'cta', 'logos', 'trabajos', 'blog_lista',
  'formulario_contacto', 'texto_largo', 'newsletter', 'ficha_trabajo',
]
const CABECERAS_H1 = ['portada_logo', 'titulo_pagina', 'ficha_trabajo']

async function cargar(opciones) {
  const s = construirSentencias(opciones)
  await env.DB.batch(s.map(({ sql, params }) => env.DB.prepare(sql).bind(...params)))
}

/** Recorre un objeto y devuelve todos los valores de una clave (p. ej. todas las «media»). */
function valores(obj, clave, acc = []) {
  if (Array.isArray(obj)) obj.forEach((v) => valores(v, clave, acc))
  else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k === clave) acc.push(v)
      valores(v, clave, acc)
    }
  }
  return acc
}

describe('Datos iniciales', () => {
  beforeEach(() => cargar({ devAdmin: { email: 'Dev@Outstand.local', name: 'Desarrollo' } }))

  it('se cargan sin errores con el esquema real', async () => {
    const n = resumenDatos()
    expect((await first(`SELECT count(*) n FROM pages`)).n).toBe(n.paginas)
    expect((await first(`SELECT count(*) n FROM page_sections`)).n).toBe(n.secciones)
    expect((await first(`SELECT count(*) n FROM global_blocks`)).n).toBe(n.bloques)
    expect((await first(`SELECT count(*) n FROM media`)).n).toBe(n.imagenes)
  })

  it('volver a cargarlos no duplica ni cambia nada', async () => {
    await env.DB.prepare(`UPDATE pages SET internal_name = 'Cambiado en el panel' WHERE id = 'pag_stands'`).run()
    await cargar({ devAdmin: { email: 'dev@outstand.local' } })
    expect((await first(`SELECT count(*) n FROM pages`)).n).toBe(resumenDatos().paginas)
    expect((await first(`SELECT internal_name FROM pages WHERE id = 'pag_stands'`)).internal_name).toBe('Cambiado en el panel')
  })

  it('añade la identidad de desarrollo como administradora (en minúsculas)', async () => {
    expect(await all(`SELECT email, active FROM admins`)).toEqual([{ email: 'dev@outstand.local', active: 1 }])
  })

  it('sin identidad de desarrollo no crea administradoras', async () => {
    await env.DB.prepare(`DELETE FROM admins`).run().catch(() => {})
    const s = construirSentencias({})
    expect(s.some((x) => x.sql.includes('INTO admins'))).toBe(false)
  })

  it('el árbol de páginas es el previsto', async () => {
    const filas = await all(`SELECT id, kind, json_extract(path, '$.es') AS url FROM pages WHERE parent_id IS NULL ORDER BY sort_order`)
    expect(filas.map((f) => f.url)).toEqual(['/', '/stands', '/retail', '/escenografia', '/trabajos', '/nosotros', '/contacto', '/blog'])
    expect((await first(`SELECT count(*) n FROM pages WHERE parent_id = 'pag_stands'`)).n).toBe(6)
    expect((await first(`SELECT count(*) n FROM pages WHERE parent_id = 'pag_retail'`)).n).toBe(7)
    expect((await first(`SELECT count(*) n FROM pages WHERE kind = 'trabajo'`)).n).toBe(3)
  })

  it('las páginas que el código necesita llevan su marca del sistema', async () => {
    const filas = await all(`SELECT system_key, json_extract(path, '$.es') AS url FROM pages WHERE system_key IS NOT NULL ORDER BY system_key`)
    expect(filas).toEqual([
      { system_key: 'blog', url: '/blog' }, { system_key: 'contacto', url: '/contacto' },
      { system_key: 'inicio', url: '/' }, { system_key: 'trabajos', url: '/trabajos' },
    ])
  })

  it('las URL se calculan en los tres idiomas', async () => {
    const r = await first(`SELECT path FROM pages WHERE id = 'pag_stands_ferias'`)
    expect(JSON.parse(r.path)).toEqual({ es: '/stands/stands-para-ferias', en: '/en/stands/stands-para-ferias', ca: '/ca/stands/stands-para-ferias' })
  })

  it('todas las secciones son de tipos del catálogo', async () => {
    const tipos = await all(`SELECT DISTINCT type FROM page_sections`)
    for (const { type } of tipos) expect([...TIPOS, 'bloque_global']).toContain(type)
    const bloques = await all(`SELECT type FROM global_blocks`)
    for (const { type } of bloques) expect([...TIPOS, 'menu', 'pie']).toContain(type)
  })

  it('cada página tiene exactamente un encabezado principal (h1)', async () => {
    const filas = await all(
      `SELECT p.internal_name, (SELECT count(*) FROM page_sections s WHERE s.page_id = p.id AND s.type IN (${CABECERAS_H1.map(() => '?').join(',')})) AS h1
         FROM pages p`, ...CABECERAS_H1)
    for (const f of filas) expect(f, f.internal_name).toMatchObject({ h1: 1 })
  })

  it('todas las imágenes usadas existen en la biblioteca', async () => {
    const ids = new Set((await all(`SELECT id FROM media`)).map((m) => m.id))
    const contenidos = [
      ...(await all(`SELECT content AS c FROM page_sections UNION ALL SELECT content FROM global_blocks`)),
      ...(await all(`SELECT meta AS c FROM pages UNION ALL SELECT value FROM site_settings`)),
    ].map((f) => JSON.parse(f.c))
    const usadas = contenidos.flatMap((c) => valores(c, 'media'))
    expect(usadas.length).toBeGreaterThan(40)
    for (const id of usadas) expect(ids.has(id), id).toBe(true)
    const marca = JSON.parse((await first(`SELECT value FROM site_settings WHERE key = 'marca'`)).value)
    for (const k of ['logo_claro', 'logo_oscuro', 'logo_pie']) expect(ids.has(marca[k])).toBe(true)
  })

  it('todos los enlaces internos apuntan a páginas que existen', async () => {
    const ids = new Set((await all(`SELECT id FROM pages`)).map((p) => p.id))
    const contenidos = (await all(`SELECT content AS c FROM page_sections UNION ALL SELECT content FROM global_blocks`)).map((f) => JSON.parse(f.c))
    const enlaces = contenidos.flatMap((c) => valores(c, 'page_id'))
    expect(enlaces.length).toBeGreaterThanOrEqual(19)
    for (const id of enlaces) expect(ids.has(id), id).toBe(true)
  })

  it('los elementos de las listas tienen ids únicos dentro de su lista', async () => {
    const contenidos = (await all(`SELECT content AS c FROM page_sections UNION ALL SELECT content FROM global_blocks`)).map((f) => JSON.parse(f.c))
    const listas = []
    const buscar = (o) => {
      if (Array.isArray(o)) { if (o.length && o.every((x) => x && typeof x === 'object' && 'id' in x)) listas.push(o); o.forEach(buscar) }
      else if (o && typeof o === 'object') Object.values(o).forEach(buscar)
    }
    contenidos.forEach(buscar)
    expect(listas.length).toBeGreaterThan(30)
    for (const l of listas) expect(new Set(l.map((x) => x.id)).size).toBe(l.length)
  })

  it('las secciones que apuntan a bloques globales apuntan a bloques que existen', async () => {
    const huerfanas = await all(`SELECT s.id FROM page_sections s LEFT JOIN global_blocks b ON b.id = s.global_block_id
                                 WHERE s.type = 'bloque_global' AND b.id IS NULL`)
    expect(huerfanas).toEqual([])
    expect((await first(`SELECT count(*) n FROM page_sections WHERE global_block_id = 'blq_presupuesto'`)).n).toBeGreaterThanOrEqual(16)
  })

  it('el menú y el pie del sistema quedan rellenos', async () => {
    const menu = JSON.parse((await first(`SELECT content FROM global_blocks WHERE key = 'menu'`)).content)
    expect(menu.elementos.map((e) => e.enlace.etiqueta.es)).toEqual(['STANDS', 'RETAIL', 'ESCENOGRAFÍA', 'TRABAJOS', 'NOSOTROS', 'CONTACTO'])
    const pie = JSON.parse((await first(`SELECT content FROM global_blocks WHERE key = 'pie'`)).content)
    expect(pie.correo).toBe('hola@outstandesign.com')
  })

  it('Inicio, Stands y Retail llevan los textos del modelo', async () => {
    const texto = async (id) => (await all(`SELECT content FROM page_sections WHERE page_id = ?`, id)).map((f) => f.content).join(' ')
    expect(await texto('pag_inicio')).toContain('Somos la empresa de espacios de marca.')
    expect(await texto('pag_stands')).toContain('¡Elige cómo quieres tu stand!')
    expect(await texto('pag_stands')).toContain('Desarrollamos y producimos.')
    expect(await texto('pag_retail')).toContain('¿Por qué invertir en el diseño de espacios retail?')
    for (const id of ['pag_inicio', 'pag_stands', 'pag_retail']) expect(await texto(id)).not.toMatch(/lorem ipsum/i)
  })

  it('las páginas sin maqueta llevan «lorem ipsum» (y así lo avisará la revisión)', async () => {
    const r = await first(`SELECT content FROM page_sections WHERE page_id = 'pag_nosotros' AND type = 'texto_largo'`)
    expect(r.content).toMatch(/lorem ipsum/i)
  })

  it('las páginas legales tienen texto de relleno con sus marcadores', async () => {
    const filas = await all(`SELECT key, body_html FROM legal_pages`)
    expect(filas).toHaveLength(4)
    for (const f of filas) expect(JSON.parse(f.body_html).es).toContain('{{titulares}}')
    expect(filas.find((f) => f.key === 'cookies').body_html).toContain('{{tabla_cookies}}')
    expect((await first(`SELECT count(*) n FROM legal_owners`)).n).toBe(0) // los titulares se meten en el panel
  })

  it('los módulos empiezan como se decidió: blog y trabajos sí, newsletter no', async () => {
    const m = JSON.parse((await first(`SELECT value FROM site_settings WHERE key = 'modulos'`)).value)
    expect(m).toEqual({ blog: true, trabajos: true, newsletter: false })
    expect(await all(`SELECT code FROM site_locales WHERE enabled = 1`)).toEqual([{ code: 'es' }])
  })

  it('ningún ajuste contiene algo con pinta de secreto', async () => {
    const todo = (await all(`SELECT value FROM site_settings`)).map((f) => f.value).join(' ')
    expect(todo).not.toMatch(/re_[A-Za-z0-9]{10,}|0x4AAA|api[_-]?key|secret|hooks\/deploy/i)
  })

  it('las imágenes tienen sus variantes WebP con claves media/<id>/<ancho>.webp', async () => {
    for (const m of medios) {
      expect(m.variants.length).toBeGreaterThanOrEqual(2)
      for (const v of m.variants) {
        expect(v.key).toBe(`media/${m.id}/${v.w}.webp`)
        expect(v.w).toBeLessThanOrEqual(m.width)
      }
    }
    expect(archivosMedios()).toHaveLength(medios.reduce((t, m) => t + m.variants.length, 0))
  })
})
