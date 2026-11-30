// Regla 8 (§13.3): TODA escritura de la API deja una línea en audit_log.
// Esta prueba recorre la lista completa de rutas (src/server/admin/router.js):
// si se añade una ruta de escritura sin su caso aquí, la prueba falla.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { api, get, post, cargarDatos, lineasRegistro } from './ayuda/api.js'
import { first } from './ayuda/db.js'
import { RUTAS } from '../src/server/admin/router.js'
import { subir, fotoValida } from './ayuda/medios.js'

beforeEach(async () => {
  await cargarDatos()
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO contact_messages (id, name, email, message) VALUES ('m1', 'Ana', 'ana@x.com', 'Hola')`),
    env.DB.prepare(`INSERT INTO legal_owners (id, full_name, nif, address) VALUES ('t1', 'Titular', '12345678Z', 'Calle 1')`),
    env.DB.prepare(`INSERT INTO third_party_scripts (id, provider, label, category, config) VALUES ('s1', 'ga4', 'Analytics', 'analitica', '{"id":"G-ABC123"}')`),
    env.DB.prepare(`INSERT INTO cookies (id, name, provider, category) VALUES ('c1', '_ga', 'Google', 'analitica')`),
    env.DB.prepare(`INSERT INTO global_blocks (id, key, name, type) VALUES ('blq_libre', 'libre', 'Libre', 'cta')`),
    env.DB.prepare(`INSERT INTO media (id, r2_prefix, width, height, title) VALUES ('mlibre', 'media/mlibre', 10, 10, 'Sin usar')`),
  ])
})

const ver = async (tabla, col, clave) => (await first(`SELECT updated_at FROM ${tabla} WHERE ${col} = ?`, clave)).updated_at
const seccionDe = async (pagina, tipo) => first(`SELECT id, updated_at FROM page_sections WHERE page_id = ? AND type = ? ORDER BY sort_order LIMIT 1`, pagina, tipo)
const idsSecciones = async (pagina) => (await env.DB.prepare(`SELECT id FROM page_sections WHERE page_id = ? ORDER BY sort_order`).bind(pagina).all()).results.map((r) => r.id)

// Un ejemplo correcto de cada ruta de escritura: [ruta real, cuerpo].
const EJEMPLOS = {
  'POST /paginas': async () => ['/paginas', { plantilla: 'pagina', internal_name: 'Nueva' }],
  'PUT /paginas/orden': async () => ['/paginas/orden', { parent_id: 'pag_stands', ids: (await env.DB.prepare(`SELECT id FROM pages WHERE parent_id = 'pag_stands' ORDER BY sort_order DESC`).all()).results.map((r) => r.id) }],
  'PUT /paginas/:id': async () => ['/paginas/pag_nosotros', { updated_at: await ver('pages', 'id', 'pag_nosotros'), visible: false }],
  'DELETE /paginas/:id': async () => ['/paginas/pag_stands_efimera', undefined],
  'POST /paginas/:id/duplicar': async () => ['/paginas/pag_nosotros/duplicar', undefined],
  // Descartar necesita una publicación y un cambio desde entonces.
  'POST /paginas/:id/descartar': async () => {
    await post('/publicar', { confirmar_avisos: true })
    await env.DB.prepare(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'Cambio') WHERE id = 'pag_nosotros_s01'`).run()
    const g = await get('/paginas/pag_nosotros/descartar')
    return ['/paginas/pag_nosotros/descartar', { huella: g.cuerpo.huella }]
  },
  'POST /paginas/:id/secciones': async () => ['/paginas/pag_nosotros/secciones', { type: 'texto' }],
  'PUT /paginas/:id/secciones/orden': async () => ['/paginas/pag_nosotros/secciones/orden', { ids: (await idsSecciones('pag_nosotros')).reverse() }],
  'PUT /secciones/:id': async () => { const s = await seccionDe('pag_nosotros', 'titulo_pagina'); return [`/secciones/${s.id}`, { updated_at: s.updated_at, hidden: true }] },
  'DELETE /secciones/:id': async () => { const s = await seccionDe('pag_nosotros', 'texto_largo'); return [`/secciones/${s.id}`, undefined] },
  'POST /secciones/:id/duplicar': async () => { const s = await seccionDe('pag_nosotros', 'titulo_pagina'); return [`/secciones/${s.id}/duplicar`, undefined] },
  'POST /secciones/:id/copiar': async () => { const s = await seccionDe('pag_nosotros', 'titulo_pagina'); return [`/secciones/${s.id}/copiar`, { page_id: 'pag_contacto' }] },
  'POST /secciones/:id/convertir-en-bloque': async () => { const s = await seccionDe('pag_stands', 'tarjetas'); return [`/secciones/${s.id}/convertir-en-bloque`, { updated_at: s.updated_at, key: 'modalidades', name: 'Modalidades' }] },
  'POST /secciones/:id/desvincular': async () => { const s = await seccionDe('pag_nosotros', 'bloque_global'); return [`/secciones/${s.id}/desvincular`, { updated_at: s.updated_at }] },
  'POST /bloques': async () => ['/bloques', { key: 'nuevo', name: 'Nuevo', type: 'cta' }],
  'PUT /bloques/:id': async () => ['/bloques/blq_cifras', { updated_at: await ver('global_blocks', 'id', 'blq_cifras'), name: 'Cifras de Outstand' }],
  'DELETE /bloques/:id': async () => ['/bloques/blq_libre', undefined],
  'PUT /ajustes/:clave': async () => ['/ajustes/contacto', { updated_at: await ver('site_settings', 'key', 'contacto'), value: { correo: 'hola@outstandesign.com' } }],
  'PUT /marca/colores/:clave': async () => ['/marca/colores/lima', { updated_at: await ver('brand_tokens', 'key', 'lima'), value: '#88EE00' }],
  'PUT /idiomas/:codigo': async () => ['/idiomas/ca', { updated_at: await ver('site_locales', 'code', 'ca'), enabled: true }],
  'POST /legal/titulares': async () => ['/legal/titulares', { full_name: 'Otra', nif: 'X1234567L', address: 'Calle 2' }],
  'PUT /legal/titulares/:id': async () => ['/legal/titulares/t1', { updated_at: await ver('legal_owners', 'id', 't1'), address: 'Calle 3' }],
  'DELETE /legal/titulares/:id': async () => ['/legal/titulares/t1', undefined],
  'PUT /legal/paginas/:clave': async () => ['/legal/paginas/cookies', { updated_at: await ver('legal_pages', 'key', 'cookies'), title: { es: 'Cookies' } }],
  'POST /cookies': async () => ['/cookies', { name: 'os_consent', provider: 'Outstand', category: 'tecnica' }],
  'PUT /cookies/:id': async () => ['/cookies/c1', { updated_at: await ver('cookies', 'id', 'c1'), provider: 'Google LLC' }],
  'DELETE /cookies/:id': async () => ['/cookies/c1', undefined],
  'POST /servicios-externos': async () => ['/servicios-externos', { provider: 'gtm', label: 'Tag Manager', category: 'analitica', config: { id: 'GTM-ABC1234' } }],
  'PUT /servicios-externos/:id': async () => ['/servicios-externos/s1', { updated_at: await ver('third_party_scripts', 'id', 's1'), enabled: true }],
  'DELETE /servicios-externos/:id': async () => ['/servicios-externos/s1', undefined],
  'PUT /mensajes/:id': async () => ['/mensajes/m1', { leido: true }],
  'DELETE /mensajes/:id': async () => ['/mensajes/m1', undefined],
  // La subida va como formulario (multipart/form-data): tercer elemento.
  'POST /media': async () => ['/media', undefined, fotoValida()],
  'PUT /media/:id': async () => ['/media/mlibre', { updated_at: await ver('media', 'id', 'mlibre'), alt: { es: 'Una imagen' } }],
  'DELETE /media/:id': async () => ['/media/mlibre', undefined],
  'POST /publicar': async () => ['/publicar', { confirmar_avisos: true, nota: 'Prueba' }],
  'POST /redirecciones': async () => ['/redirecciones', { desde: '/servicios-antiguos', hacia: '/stands' }],
  'DELETE /redirecciones/:id': async () => {
    await env.DB.prepare(`INSERT INTO redirects (id, from_path, to_path, auto) VALUES ('red_a_mano', '/vieja', '/stands', 0)`).run()
    return ['/redirecciones/red_a_mano', {}]
  },
  // Turno de edición: se apunta quién COGE el turno (al abrir el editor y con
  // «Editar yo»). Las señales que solo renuevan el turno y soltarlo sin que
  // nadie lo pida no cambian el borrador y no se apuntan (decisión 6 del turno;
  // tests/api-turnos.test.js). Aquí, el caso de cada ruta que sí se apunta.
  'PUT /turnos/:tipo/:id': async () => ['/turnos/pagina/pag_nosotros', { token: 'a'.repeat(32) }],
  'POST /turnos/:tipo/:id/pedir': async () => ['/turnos/pagina/pag_nosotros/pedir', { token: 'a'.repeat(32) }],
  'DELETE /turnos/:tipo/:id': async () => {
    // Lo soltó quien lo tenía y alguien lo había pedido: pasa a esa persona.
    const ahora = new Date().toISOString()
    await env.DB.prepare(`INSERT INTO edit_turns (resource, token, holder, since, last_beat, requested_by, requested_token, requested_at)
      VALUES ('pagina:pag_nosotros', ?1, 'dev@outstand.local', ?2, ?2, 'dev@outstand.local', ?3, ?2)`).bind('a'.repeat(32), ahora, 'b'.repeat(32)).run()
    return ['/turnos/pagina/pag_nosotros', { token: 'a'.repeat(32) }]
  },
}

const ESCRITURAS = RUTAS.filter(([m]) => m !== 'GET').map(([m, p]) => `${m} ${p}`)

describe('Registro de actividad en todas las escrituras', () => {
  it('cada ruta de escritura tiene su ejemplo en esta prueba', () => {
    expect(ESCRITURAS.filter((r) => !EJEMPLOS[r])).toEqual([])
  })
  it.each(ESCRITURAS)('%s deja al menos una línea en audit_log', async (clave) => {
    const [ruta, cuerpo, formulario] = await EJEMPLOS[clave]()
    const antes = await lineasRegistro()
    const r = formulario ? await subir(formulario, { ruta }) : await api(clave.split(' ')[0], ruta, { cuerpo })
    expect(r.status, JSON.stringify(r.cuerpo)).toBeLessThan(300)
    expect(await lineasRegistro()).toBeGreaterThan(antes)
  })
})
