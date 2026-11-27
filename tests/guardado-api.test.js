// Guardado automático contra la API real (especificación §3.0 y §13.3, regla 7):
//  - el guardador del panel (src/admin/guardado.js) con el cliente de verdad
//    (src/admin/api.js) encadena guardados con la versión nueva de cada respuesta;
//  - si otra persona cambia la sección, el guardado se para con un 409 y no
//    sobrescribe nada;
//  - ordenar (secciones o páginas) ya no cambia la versión (migración 0002):
//    no corta el guardado automático de nadie.
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { crearCliente } from '../src/admin/api.js'
import { crearGuardador, cambiosArriba } from '../src/admin/guardado.js'
import { cargarDatos, fetchDelNavegador, put, post, DEV } from './ayuda/api.js'
import { all, first } from './ayuda/db.js'

beforeEach(cargarDatos)

const cliente = () => crearCliente({ fetch: fetchDelNavegador() })
/** Un reloj que no espera: cada temporizador se ejecuta al llamar a correr(). */
function relojManual() {
  const cola = new Map()
  let n = 0
  return {
    poner: (fn) => { n += 1; cola.set(n, fn); return n },
    quitar: (t) => cola.delete(t),
    correr: () => { const fns = [...cola.values()]; cola.clear(); fns.forEach((f) => f()) },
  }
}

async function guardadorDeSeccion(api, id, reloj) {
  const { pagina } = await api.get('/paginas/pag_stands')
  const s = pagina.secciones.find((x) => x.id === id)
  return {
    s,
    g: crearGuardador({
      valor: { design: s.design, content: s.content, hidden: Boolean(s.hidden) },
      version: s.updated_at,
      reloj,
      guardar: async (v, version, base) => {
        const r = await api.guardar(`/secciones/${s.id}`, cambiosArriba(base, v), version)
        return { version: r.seccion.updated_at, respuesta: r }
      },
    }),
  }
}

describe('guardado automático contra la API', () => {
  it('guarda varias veces seguidas con la versión que devuelve cada respuesta', async () => {
    const api = cliente()
    const reloj = relojManual()
    const { s, g } = await guardadorDeSeccion(api, 'pag_stands_s01', reloj)
    for (const titulo of ['Stands 1', 'Stands 2', 'Stands 3']) {
      g.cambiar({ ...g.valor, content: { ...g.valor.content, titulo: { es: titulo } } })
      reloj.correr()
      expect(await g.ya()).toBe('guardado')
    }
    const fila = await first(`SELECT content, updated_at FROM page_sections WHERE id = ?`, s.id)
    expect(JSON.parse(fila.content).titulo.es).toBe('Stands 3')
    expect(g.version).toBe(fila.updated_at)
    expect(g.version).not.toBe(s.updated_at)
  })

  it('solo envía lo que cambia: ocultar manda { hidden } y no vuelve a validar el contenido', async () => {
    const api = cliente()
    const { s, g } = await guardadorDeSeccion(api, 'pag_stands_s03', relojManual())
    g.cambiar({ ...g.valor, hidden: true }, { inmediato: true })
    expect(await g.ya()).toBe('guardado')
    const ultima = await first(`SELECT detail FROM audit_log WHERE entity = 'seccion' AND entity_id = ? ORDER BY id DESC LIMIT 1`, s.id)
    expect(JSON.parse(ultima.detail).campos).toEqual(['hidden'])
    expect((await first(`SELECT hidden FROM page_sections WHERE id = ?`, s.id)).hidden).toBe(1)
  })

  it('si otra persona cambia la sección, se para con un 409 y no sobrescribe lo suyo', async () => {
    const api = cliente()
    const reloj = relojManual()
    const { s, g } = await guardadorDeSeccion(api, 'pag_stands_s01', reloj)
    // Mireia cambia el título desde otro ordenador.
    await env.DB.prepare(`UPDATE page_sections SET content = json_set(content, '$.titulo.es', 'De Mireia'), updated_by = 'mireia@outstand.test' WHERE id = ?`).bind(s.id).run()
    g.cambiar({ ...g.valor, content: { ...g.valor.content, titulo: { es: 'Mío' } } })
    reloj.correr()
    expect(await g.ya()).toBe('conflicto')
    expect(g.estado.error.tipo).toBe('conflicto')
    expect(g.estado.error.actual.updated_by).toBe('mireia@outstand.test')
    // Seguir escribiendo no vuelve a intentarlo.
    g.cambiar({ ...g.valor, content: { ...g.valor.content, titulo: { es: 'Mío otra vez' } } })
    reloj.correr()
    expect(await g.ya()).toBe('conflicto')
    expect(JSON.parse((await first(`SELECT content FROM page_sections WHERE id = ?`, s.id)).content).titulo.es).toBe('De Mireia')
    // Lo escrito sigue en pantalla.
    expect(g.valor.content.titulo.es).toBe('Mío otra vez')
  })

  it('un campo no válido (400) no se guarda y espera al siguiente cambio', async () => {
    const api = cliente()
    const reloj = relojManual()
    const { s, g } = await guardadorDeSeccion(api, 'pag_stands_s01', reloj)
    g.cambiar({ ...g.valor, content: { ...g.valor.content, titulo: { es: 'x'.repeat(2000) } } })
    reloj.correr()
    expect(await g.ya()).toBe('invalido')
    expect(Object.keys(g.estado.error.porCampo)).toContain('content.titulo.es')
    g.cambiar({ ...g.valor, content: { ...g.valor.content, titulo: { es: 'Corto' } } })
    reloj.correr()
    expect(await g.ya()).toBe('guardado')
    expect(JSON.parse((await first(`SELECT content FROM page_sections WHERE id = ?`, s.id)).content).titulo.es).toBe('Corto')
  })
})

describe('ordenar no cambia la versión (migración 0002)', () => {
  it('ordenar secciones no cambia updated_at ni updated_by de ninguna, y sí marca cambios sin publicar', async () => {
    await env.DB.prepare(`UPDATE site_state SET last_change_at = '2000-01-01T00:00:00.000Z'`).run()
    const antes = await all(`SELECT id, updated_at, updated_by FROM page_sections WHERE page_id = 'pag_stands' ORDER BY sort_order`)
    const ids = antes.map((x) => x.id).reverse()
    expect((await put('/paginas/pag_stands/secciones/orden', { ids })).status).toBe(200)
    const despues = await all(`SELECT id, updated_at, updated_by FROM page_sections WHERE page_id = 'pag_stands' ORDER BY sort_order`)
    expect(despues.map((x) => x.id)).toEqual(ids)
    for (const x of despues) expect(x).toEqual(antes.find((a) => a.id === x.id))
    expect((await first(`SELECT last_change_at FROM site_state`)).last_change_at).not.toBe('2000-01-01T00:00:00.000Z')
    const linea = await first(`SELECT actor, detail FROM audit_log WHERE entity = 'pagina' AND entity_id = 'pag_stands' ORDER BY id DESC LIMIT 1`)
    expect(linea.actor).toBe(DEV)
    expect(JSON.parse(linea.detail).campos).toEqual(['orden_secciones'])
  })

  it('después de ordenar, una sección se sigue guardando con la versión que se leyó antes', async () => {
    const api = cliente()
    const reloj = relojManual()
    const { g } = await guardadorDeSeccion(api, 'pag_stands_s03', reloj)
    const { pagina } = await api.get('/paginas/pag_stands')
    await api.put('/paginas/pag_stands/secciones/orden', { ids: pagina.secciones.map((x) => x.id).reverse() })
    g.cambiar({ ...g.valor, design: { ...g.valor.design, fondo: 'lima' } })
    reloj.correr()
    expect(await g.ya()).toBe('guardado')
  })

  it('añadir una sección en medio (renumerando) no cambia la versión de las demás', async () => {
    const antes = await all(`SELECT id, updated_at FROM page_sections WHERE page_id = 'pag_nosotros' ORDER BY sort_order`)
    // Sin huecos en el orden: la API renumera todas.
    await env.DB.prepare(`UPDATE page_sections SET sort_order = rowid WHERE page_id = 'pag_nosotros'`).run()
    const ahora = await all(`SELECT id, updated_at FROM page_sections WHERE page_id = 'pag_nosotros' ORDER BY sort_order`)
    const r = await post('/paginas/pag_nosotros/secciones', { type: 'texto', despues_de: ahora[0].id })
    expect(r.status).toBe(201)
    const despues = await all(`SELECT id, updated_at FROM page_sections WHERE page_id = 'pag_nosotros' AND id <> ?`, r.cuerpo.seccion.id)
    for (const x of despues) expect(x.updated_at).toBe(ahora.find((a) => a.id === x.id).updated_at)
    expect(antes.length).toBe(despues.length)
  })

  it('ordenar páginas no cambia su versión', async () => {
    const antes = await all(`SELECT id, updated_at, updated_by FROM pages WHERE parent_id IS NULL ORDER BY sort_order`)
    const ids = antes.map((x) => x.id).reverse()
    expect((await put('/paginas/orden', { parent_id: null, ids })).status).toBe(200)
    const despues = await all(`SELECT id, updated_at, updated_by FROM pages WHERE parent_id IS NULL`)
    for (const x of despues) expect(x).toEqual(antes.find((a) => a.id === x.id))
  })

  it('ocultar, el contenido o el diseño sí cambian la versión', async () => {
    for (const sql of [
      `UPDATE page_sections SET hidden = 1 WHERE id = 'pag_stands_s03'`,
      `UPDATE page_sections SET content = json_set(content, '$.x', 1) WHERE id = 'pag_stands_s03'`,
      `UPDATE page_sections SET design = json_set(design, '$.fondo', 'lima') WHERE id = 'pag_stands_s03'`,
    ]) {
      await env.DB.prepare(`UPDATE page_sections SET updated_at = '2000-01-01T00:00:00.000Z' WHERE id = 'pag_stands_s03'`).run()
      await env.DB.prepare(sql).run()
      expect((await first(`SELECT updated_at u FROM page_sections WHERE id = 'pag_stands_s03'`)).u).not.toBe('2000-01-01T00:00:00.000Z')
    }
    for (const sql of [`UPDATE pages SET title = json_set(title, '$.es', 'Otro') WHERE id = 'pag_stands'`, `UPDATE pages SET visible = 0 WHERE id = 'pag_stands'`]) {
      await env.DB.prepare(`UPDATE pages SET updated_at = '2000-01-01T00:00:00.000Z' WHERE id = 'pag_stands'`).run()
      await env.DB.prepare(sql).run()
      expect((await first(`SELECT updated_at u FROM pages WHERE id = 'pag_stands'`)).u).not.toBe('2000-01-01T00:00:00.000Z')
    }
  })
})
