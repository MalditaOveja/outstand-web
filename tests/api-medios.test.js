// API del panel: biblioteca de imágenes (§3.10, §7.3, §13.2 y §13.6).
// Subir (firma real, 4 MB por archivo, medidas, sin metadatos, SVG saneado y
// claves de R2 generadas por la API), dónde se usa cada imagen, cambiar su
// ficha y borrar solo si no se usa (también sus archivos de R2).
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { get, put, del, post, cargarDatos, DEV } from './ayuda/api.js'
import { first, all, run } from './ayuda/db.js'
import { subir, fotoValida, formulario, archivo, bytesDe } from './ayuda/medios.js'
import { guardaSinUsos } from '../src/server/admin/usos.js'

beforeEach(cargarDatos)

const NATURA = '79cb00e80f65a00d0e636941d97783d0' // stand-natura-sens: en la galería de Stands y en su ficha
const RE_ID = /^[0-9a-f]{32}$/

const clavesR2 = async (prefijo = 'media/') => (await env.MEDIA.list({ prefix: prefijo })).objects.map((o) => o.key).sort()
const cuantasEnR2 = async () => (await clavesR2()).length
const filasMedia = async () => (await first(`SELECT count(*) AS n FROM media`)).n
const errorDe = (r, campo) => r.cuerpo?.errores?.find((e) => e.campo === campo)?.mensaje ?? ''

/** Sube una foto válida y devuelve su ficha. */
async function subirFoto(extra) {
  const r = await subir(fotoValida(extra))
  expect(r.status, JSON.stringify(r.cuerpo)).toBe(201)
  return r.cuerpo.medio
}

const SVG_LIMPIO = '<?xml version="1.0"?><!-- Illustrator --><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 80"><style>.a{fill:#ff6b42}</style><path class="a" d="M0 0h300v80H0z"/></svg>'

describe('Subir: una foto correcta', () => {
  it('guarda sus tamaños en R2 con claves que genera la API y crea la ficha', async () => {
    const antes = await cuantasEnR2()
    const m = await subirFoto({ alt: { es: 'Stand de prueba con madera' } })
    expect(m.id).toMatch(RE_ID)
    expect(m).toMatchObject({ kind: 'image', width: 600, height: 400, title: 'Stand de prueba', dominant_color: '#8c7a62', alt: { es: 'Stand de prueba con madera' }, usos: 0 })
    expect(m.variants.map((v) => [v.w, v.key])).toEqual([[480, `media/${m.id}/480.webp`], [600, `media/${m.id}/600.webp`]])
    expect(m.bytes).toBe(m.variants.reduce((t, v) => t + v.bytes, 0))
    expect(await cuantasEnR2()).toBe(antes + 2)
    const o = await env.MEDIA.get(`media/${m.id}/480.webp`)
    expect(o.httpMetadata.contentType).toBe('image/webp')
    expect(new Uint8Array(await o.arrayBuffer())).toEqual(bytesDe('webp480'))
    expect(await first(`SELECT r2_prefix, kind FROM media WHERE id = ?`, m.id)).toEqual({ r2_prefix: `media/${m.id}`, kind: 'image' })
    expect(await first(`SELECT actor, action, entity FROM audit_log WHERE entity_id = ?`, m.id)).toEqual({ actor: DEV, action: 'crear', entity: 'medio' })
    // Sale la primera en la biblioteca y marca cambios sin publicar.
    const lista = await get('/media')
    expect(lista.cuerpo.medios[0].id).toBe(m.id)
  })
  it('el nombre de los archivos que llegan no se usa nunca para la clave de R2', async () => {
    const f = formulario({ title: 'x', width: 600, height: 400 }, {
      w480: archivo(bytesDe('webp480'), '../../admin.html', 'text/html'),
      w600: archivo(bytesDe('webp600'), 'media/otra/600.webp'),
    })
    const r = await subir(f)
    expect(r.status).toBe(201)
    const id = r.cuerpo.medio.id
    expect(await clavesR2()).toContain(`media/${id}/480.webp`)
    expect((await clavesR2()).every((k) => /^media\/[0-9a-f]{32}\/[a-z0-9-]+\.(webp|jpg|png|svg)$/.test(k))).toBe(true)
    expect(await clavesR2('media/otra/')).toEqual([])
  })
  it('acepta JPEG y PNG (cuando el navegador no sabe crear WebP) con su extensión real', async () => {
    const j = await subir(formulario({ title: 'jpeg', width: 480, height: 320 }, { w480: archivo(bytesDe('jpeg480'), 'a.webp', 'image/webp') }))
    expect(j.status).toBe(201)
    expect(j.cuerpo.medio.variants[0].key).toBe(`media/${j.cuerpo.medio.id}/480.jpg`)
    expect((await env.MEDIA.get(j.cuerpo.medio.variants[0].key)).httpMetadata.contentType).toBe('image/jpeg')
    const p = await subir(formulario({ title: 'png', width: 600, height: 400 }, { w480: archivo(bytesDe('png480')), w600: archivo(bytesDe('png600')) }))
    expect(p.status).toBe(201)
    expect(p.cuerpo.medio.variants.map((v) => v.key.split('/').pop())).toEqual(['480.png', '600.png'])
  })
  it('una foto pequeña se guarda solo en su tamaño (nunca se agranda)', async () => {
    const r = await subir(formulario({ title: 'p', width: 480, height: 320 }, { w480: archivo(bytesDe('webp480alfa')) }))
    expect(r.status).toBe(201)
    expect(r.cuerpo.medio.variants.map((v) => v.w)).toEqual([480])
  })
})

describe('Subir: lo que se rechaza (y no deja nada en R2 ni en la base de datos)', () => {
  let antes
  beforeEach(async () => { antes = { r2: await cuantasEnR2(), filas: await filasMedia() } })
  const nadaGuardado = async () => {
    expect(await cuantasEnR2()).toBe(antes.r2)
    expect(await filasMedia()).toBe(antes.filas)
  }

  it('un archivo que no es una imagen, aunque se llame .webp y diga image/webp', async () => {
    const texto = new TextEncoder().encode('Esto no es una imagen, es un texto cualquiera.')
    const r = await subir(formulario({ title: 'x', width: 480, height: 320 }, { w480: archivo(texto, 'foto.webp', 'image/webp') }))
    expect(r.status).toBe(400)
    expect(errorDe(r, 'w480')).toMatch(/No es una imagen WebP, JPEG ni PNG/)
    await nadaGuardado()
  })
  it('un PDF o un HTML disfrazados de imagen', async () => {
    for (const contenido of ['%PDF-1.7\n%âãÏÓ\n1 0 obj', '<!doctype html><script>alert(1)</script>']) {
      const r = await subir(formulario({ title: 'x', width: 480, height: 320 }, { w480: archivo(new TextEncoder().encode(contenido.padEnd(64, ' '))) }))
      expect(r.status).toBe(400)
      expect(errorDe(r, 'w480')).toMatch(/No es una imagen/)
    }
    await nadaGuardado()
  })
  it('un archivo de más de 4 MB (aunque empiece como un WebP)', async () => {
    const grande = new Uint8Array(4 * 1024 * 1024 + 1)
    grande.set(bytesDe('webp480').subarray(0, 64))
    const r = await subir(formulario({ title: 'x', width: 480, height: 320 }, { w480: archivo(grande) }))
    expect(r.status).toBe(400)
    expect(errorDe(r, 'w480')).toBe('Pesa más de 4 MB.')
    await nadaGuardado()
  })
  it('una petición entera demasiado grande: 413 antes de leerla', async () => {
    const r = await subir(fotoValida(), { cabeceras: { 'Content-Length': String(17 * 1024 * 1024) } })
    expect(r.status).toBe(413)
    await nadaGuardado()
  })
  it('medidas que no coinciden con las declaradas', async () => {
    const r = await subir(formulario({ title: 'x', width: 600, height: 400 }, { w480: archivo(bytesDe('webp480')), w600: archivo(bytesDe('webp480')) }))
    expect(r.status).toBe(400)
    expect(errorDe(r, 'w600')).toMatch(/Mide 480 × 320 px y debería medir 600 × 400 px/)
    await nadaGuardado()
  })
  it('faltan o sobran tamaños', async () => {
    const falta = await subir(formulario({ title: 'x', width: 600, height: 400 }, { w480: archivo(bytesDe('webp480')) }))
    expect(falta.status).toBe(400)
    expect(errorDe(falta, 'w600')).toMatch(/Falta el tamaño de 600 px/)
    const sobra = await subir(formulario({ title: 'x', width: 480, height: 320 }, { w480: archivo(bytesDe('webp480')), w960: archivo(bytesDe('webp480')) }))
    expect(sobra.status).toBe(400)
    expect(errorDe(sobra, 'w960')).toMatch(/Sobra el tamaño de 960 px/)
    await nadaGuardado()
  })
  it('con datos de la cámara o de ubicación (EXIF)', async () => {
    const r = await subir(formulario({ title: 'x', width: 480, height: 320 }, { w480: archivo(bytesDe('jpeg480exif'), 'a.jpg', 'image/jpeg') }))
    expect(r.status).toBe(400)
    expect(errorDe(r, 'w480')).toMatch(/datos de la cámara o de ubicación \(EXIF\)/)
    await nadaGuardado()
  })
  it('datos que no valen: sin datos, JSON roto, campos desconocidos, color o texto alternativo malos', async () => {
    const w480 = () => archivo(bytesDe('webp480'))
    const casos = [
      [formulario(undefined, { w480: w480() }), 'datos'],
      [formulario('{ roto', { w480: w480() }), 'datos'],
      [formulario({ title: 'x', width: 480, height: 320, script: 1 }, { w480: w480() }), 'script'],
      [formulario({ title: 'x', width: 480, height: 320, dominant_color: 'red' }, { w480: w480() }), 'dominant_color'],
      [formulario({ title: 'x', width: 480, height: 320, alt: { es: 'a'.repeat(301) } }, { w480: w480() }), 'alt.es'],
      [formulario({ title: 'x', width: 480, height: 320, alt: { fr: 'Bonjour' } }, { w480: w480() }), 'alt.fr'],
      [formulario({ title: 'x', width: 0, height: 320 }, { w480: w480() }), 'width'],
      [formulario({ title: 'x', width: 480, height: 320 }, { w480: w480(), otro: archivo(bytesDe('webp480')) }), 'otro'],
      [formulario({ title: 'x', width: 480, height: 320 }, { w480: 'no soy un archivo' }), 'w480'],
      [formulario({ title: 'x', width: 480, height: 320 }), 'archivos'],
    ]
    for (const [f, campo] of casos) {
      const r = await subir(f)
      expect(r.status, campo).toBe(400)
      expect(r.cuerpo.errores.map((e) => e.campo), campo).toContain(campo)
    }
    await nadaGuardado()
  })
  it('un cuerpo JSON en lugar de un formulario', async () => {
    const r = await post('/media', { title: 'x' })
    expect(r.status).toBe(400)
    await nadaGuardado()
  })
})

describe('Subir: SVG (solo logos), saneado otra vez en la API', () => {
  const subirSvg = (texto, datos = { title: 'Logo' }) => subir(formulario(datos, { svg: archivo(new TextEncoder().encode(texto), 'logo.svg', 'image/svg+xml') }))

  it('un SVG limpio se guarda saneado, con sus medidas del viewBox', async () => {
    const r = await subirSvg(SVG_LIMPIO)
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(201)
    const m = r.cuerpo.medio
    expect(m).toMatchObject({ kind: 'svg', width: 300, height: 80 })
    expect(m.variants).toEqual([{ w: 300, key: `media/${m.id}/logo.svg`, bytes: expect.any(Number) }])
    const o = await env.MEDIA.get(`media/${m.id}/logo.svg`)
    expect(o.httpMetadata.contentType).toBe('image/svg+xml')
    const guardado = await o.text()
    expect(guardado).not.toMatch(/<\?xml|<!--|Illustrator/)
    expect(guardado).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 300 80"><style>/)
  })
  it('un SVG con <script> se rechaza y no se guarda nada', async () => {
    const antes = await cuantasEnR2()
    const r = await subirSvg('<svg xmlns="http://www.w3.org/2000/svg"><script>fetch("/api/admin/yo")</script><rect width="1" height="1"/></svg>')
    expect(r.status).toBe(400)
    expect(errorDe(r, 'svg')).toMatch(/código no permitido \(scripts\)/)
    expect(await cuantasEnR2()).toBe(antes)
  })
  it('también con atributos on…, foreignObject, referencias externas o entidades', async () => {
    const malos = [
      ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', /acciones/],
      ['<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><p>hola</p></foreignObject></svg>', /foreignObject/],
      ['<svg xmlns="http://www.w3.org/2000/svg"><use href="https://otra.web/logo.svg#a"/></svg>', /referencias externas/],
      ['<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill:url(https://otra.web/x)"/></svg>', /referencias externas/],
      ['<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>', /elementos «a»/],
      ['<!DOCTYPE svg [<!ENTITY a "b">]><svg xmlns="http://www.w3.org/2000/svg"/>', /entidades/],
    ]
    for (const [svg, motivo] of malos) {
      const r = await subirSvg(svg)
      expect(r.status, svg).toBe(400)
      expect(errorDe(r, 'svg'), svg).toMatch(motivo)
    }
  })
  it('un texto que no es un SVG, o un SVG junto a otros tamaños', async () => {
    expect((await subirSvg('hola, no soy un logo')).status).toBe(400)
    const mezcla = await subir(formulario({ title: 'x' }, { svg: archivo(new TextEncoder().encode(SVG_LIMPIO)), w480: archivo(bytesDe('webp480')) }))
    expect(mezcla.status).toBe(400)
    expect(errorDe(mezcla, 'svg')).toMatch(/se sube solo/)
  })
})

describe('Subir: permisos (§13.3)', () => {
  it('sin la cabecera X-Outstand-Panel o desde otra web: 403', async () => {
    expect((await subir(fotoValida(), { cabeceras: { 'X-Outstand-Panel': null } })).status).toBe(403)
    expect((await subir(fotoValida(), { cabeceras: { Origin: 'https://otra-web.example' } })).status).toBe(403)
    expect(await filasMedia()).toBe(15)
  })
  it('un formulario multipart solo vale para subir imágenes: en cualquier otra ruta, 403', async () => {
    expect((await subir(fotoValida(), { ruta: '/paginas' })).status).toBe(403)
    expect((await subir(fotoValida(), { ruta: `/media/${NATURA}`, metodo: 'PUT' })).status).toBe(403)
    expect((await subir(fotoValida(), { ruta: '/media/', metodo: 'DELETE' })).status).toBe(403)
  })
  it('sin sesión de Access: 401; con una administradora desactivada: 403', async () => {
    const fuera = { ENVIRONMENT: 'pruebas', ACCESS_TEAM_DOMAIN: 'outstand.cloudflareaccess.com', ACCESS_AUD: 'a'.repeat(64) }
    expect((await subir(fotoValida(), { entorno: fuera })).status).toBe(401)
    await run(`INSERT INTO admins (email, name) VALUES ('silvana@outstand.local', 'Silvana')`)
    await run(`UPDATE admins SET active = 0 WHERE email = ?`, DEV)
    expect((await subir(fotoValida())).status).toBe(403)
    expect(await filasMedia()).toBe(15)
  })
})

describe('Dónde se usa una imagen (§7.3)', () => {
  it('una foto del modelo: en la galería de Stands y en la ficha de Stands', async () => {
    const r = await get(`/media/${NATURA}`)
    expect(r.status).toBe(200)
    expect(r.cuerpo.usos).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'seccion', pagina: 'Stands', seccion: 'Galería', numero: 2, oculta: false }),
      expect.objectContaining({ tipo: 'pagina', pagina: 'Stands', campo: 'ficha' }),
    ]))
    expect(r.cuerpo.medio.usos).toBe(r.cuerpo.usos.length)
    const lista = await get('/media')
    expect(lista.cuerpo.medios.find((m) => m.id === NATURA).usos).toBe(r.cuerpo.usos.length)
  })
  it('una foto recién subida no se usa en ningún sitio', async () => {
    const m = await subirFoto()
    expect((await get(`/media/${m.id}`)).cuerpo.usos).toEqual([])
  })
  it('cuenta los logos de Marca, los bloques globales, las secciones ocultas, el blog y la web publicada', async () => {
    const m = await subirFoto()
    // Logo de la pestaña Marca
    const marca = (await get('/ajustes')).cuerpo.ajustes.marca
    expect((await put('/ajustes/marca', { value: { ...marca.value, favicon: m.id }, updated_at: marca.updated_at })).status).toBe(200)
    // Una sección oculta en un bloque global… y en una página
    await run(`UPDATE global_blocks SET content = json_set(content, '$.imagen', json(?)) WHERE id = 'blq_presupuesto'`, JSON.stringify({ media: m.id, x: 50, y: 50, zoom: 1 }))
    const s = await first(`SELECT id FROM page_sections WHERE page_id = 'pag_nosotros' ORDER BY sort_order LIMIT 1`)
    await run(`UPDATE page_sections SET hidden = 1, content = ? WHERE id = ?`, JSON.stringify({ cuerpo: { es: `<p><img src="/media/${m.id}/960.webp" alt=""></p>` } }), s.id)
    // Un artículo del blog con la imagen dentro del texto
    await run(`INSERT INTO blog_posts (id, title, body_html) VALUES ('art1', '{"es":"Tendencias"}', ?)`, JSON.stringify({ es: `<p><img src="/media/${m.id}/480.webp"></p>` }))
    // La web publicada (la instantánea actual)
    await run(`INSERT INTO site_snapshots (id, is_current) VALUES (1, 1)`)
    await run(`INSERT INTO snapshot_parts (snapshot_id, part_key, data) VALUES (1, 'media', ?)`, JSON.stringify({ [m.id]: { id: m.id } }))

    const usos = (await get(`/media/${m.id}`)).cuerpo.usos
    expect(usos).toEqual(expect.arrayContaining([
      { tipo: 'ajuste', clave: 'marca' },
      expect.objectContaining({ tipo: 'bloque', bloque_id: 'blq_presupuesto' }),
      expect.objectContaining({ tipo: 'seccion', pagina_id: 'pag_nosotros', seccion_id: s.id, oculta: true }),
      { tipo: 'articulo', articulo_id: 'art1', articulo: 'Tendencias' },
      { tipo: 'publicado' },
    ]))
    expect(usos).toHaveLength(5)
  })
  it('una imagen que no existe: 404', async () => {
    expect((await get('/media/0123456789abcdef0123456789abcdef')).status).toBe(404)
  })
})

describe('Borrar: solo si no se usa', () => {
  // Los datos iniciales solo crean las fichas: aquí se ponen sus archivos en R2.
  beforeEach(async () => {
    for (const w of [480, 960, 1402]) await env.MEDIA.put(`media/${NATURA}/${w}.webp`, bytesDe('webp480'))
  })

  it('una imagen en uso no se borra (409, con la lista) y sus archivos siguen en R2', async () => {
    const antes = await clavesR2(`media/${NATURA}/`)
    expect(antes).toHaveLength(3)
    const r = await del(`/media/${NATURA}`)
    expect(r.status).toBe(409)
    expect(r.cuerpo.error).toMatch(/No se puede borrar: se usa en \d+ sitios/)
    expect(r.cuerpo.usos.length).toBeGreaterThan(0)
    expect(await first(`SELECT id FROM media WHERE id = ?`, NATURA)).not.toBeNull()
    expect(await clavesR2(`media/${NATURA}/`)).toEqual(antes)
  })
  it('una imagen sin usar se borra con TODOS sus archivos de R2 y queda en el registro', async () => {
    const m = await subirFoto()
    await env.MEDIA.put(`media/${m.id}/sobrante.webp`, bytesDe('webp480')) // uno que no está en la ficha
    expect(await clavesR2(`media/${m.id}/`)).toHaveLength(3)
    const r = await del(`/media/${m.id}`)
    expect(r.status).toBe(200)
    expect(r.cuerpo).toMatchObject({ borrado: m.id, archivos: 3 })
    expect(await first(`SELECT id FROM media WHERE id = ?`, m.id)).toBeNull()
    expect(await clavesR2(`media/${m.id}/`)).toEqual([])
    expect(await first(`SELECT action FROM audit_log WHERE entity = 'medio' AND entity_id = ? AND action = 'borrar'`, m.id)).toEqual({ action: 'borrar' })
    // Las demás imágenes siguen ahí.
    expect(await clavesR2(`media/${NATURA}/`)).toHaveLength(3)
  })
  it('después de quitarla del sitio donde estaba, ya se puede borrar', async () => {
    const m = await subirFoto()
    const marca = (await get('/ajustes')).cuerpo.ajustes.marca
    const r1 = await put('/ajustes/marca', { value: { ...marca.value, favicon: m.id }, updated_at: marca.updated_at })
    expect((await del(`/media/${m.id}`)).status).toBe(409)
    const { favicon, ...sinFavicon } = r1.cuerpo.value
    expect(favicon).toBe(m.id)
    expect((await put('/ajustes/marca', { value: sinFavicon, updated_at: r1.cuerpo.updated_at })).status).toBe(200)
    expect((await del(`/media/${m.id}`)).status).toBe(200)
  })
  it('si alguien la pone en una sección justo al borrarla, el lote entero se deshace (guarda en la base de datos)', async () => {
    const m = await subirFoto()
    await run(`UPDATE page_sections SET content = ? WHERE id = (SELECT id FROM page_sections LIMIT 1)`, JSON.stringify({ imagen: { media: m.id } }))
    await expect(env.DB.batch([guardaSinUsos(env.DB, m.id), env.DB.prepare(`DELETE FROM media WHERE id = ?`).bind(m.id)])).rejects.toThrow()
    expect(await first(`SELECT id FROM media WHERE id = ?`, m.id)).not.toBeNull()
  })
  it('una imagen que no existe: 404', async () => {
    expect((await del('/media/0123456789abcdef0123456789abcdef')).status).toBe(404)
  })
})

describe('Cambiar la ficha: nombre y texto alternativo por idioma', () => {
  it('guarda el texto alternativo en ES, EN y CA y el nombre, con su versión', async () => {
    const m = await subirFoto()
    const r = await put(`/media/${m.id}`, { title: 'Stand Natura', alt: { es: 'Stand con plantas', en: 'Stand with plants', ca: 'Estand amb plantes' }, updated_at: m.updated_at })
    expect(r.status).toBe(200)
    expect(r.cuerpo.medio).toMatchObject({ title: 'Stand Natura', alt: { es: 'Stand con plantas', en: 'Stand with plants', ca: 'Estand amb plantes' } })
    expect(r.cuerpo.medio.updated_at).not.toBe(m.updated_at)
    expect(await first(`SELECT action FROM audit_log WHERE entity = 'medio' AND entity_id = ? AND action = 'editar'`, m.id)).toEqual({ action: 'editar' })
  })
  it('con una versión antigua: 409 (otra persona la ha cambiado)', async () => {
    const m = await subirFoto()
    expect((await put(`/media/${m.id}`, { alt: { es: 'Uno' }, updated_at: m.updated_at })).status).toBe(200)
    const r = await put(`/media/${m.id}`, { alt: { es: 'Dos' }, updated_at: m.updated_at })
    expect(r.status).toBe(409)
    expect((await first(`SELECT alt FROM media WHERE id = ?`, m.id)).alt).toBe('{"es":"Uno"}')
  })
  it('lo que no vale: 400', async () => {
    const m = await subirFoto()
    const malos = [
      [{ alt: { fr: 'Bonjour' } }, 'alt.fr'],
      [{ alt: { es: 'x'.repeat(301) } }, 'alt.es'],
      [{ alt: 'texto' }, 'alt'],
      [{ title: '   ' }, 'title'],
      [{ width: 10 }, 'width'],
      [{ r2_prefix: 'media/otra' }, 'r2_prefix'],
    ]
    for (const [cuerpo, campo] of malos) {
      const r = await put(`/media/${m.id}`, { ...cuerpo, updated_at: m.updated_at })
      expect(r.status, campo).toBe(400)
      expect(r.cuerpo.errores.map((e) => e.campo), campo).toContain(campo)
    }
    expect((await put(`/media/${m.id}`, { alt: { es: 'x' } })).status).toBe(400) // sin versión
  })
})
