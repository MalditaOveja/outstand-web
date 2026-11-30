// Turno de edición de principio a fin: el cliente del panel (src/admin/api.js
// y src/admin/turno.js) contra la API de verdad, con dos personas (la segunda
// identidad de desarrollo, como en el recorrido con dos navegadores).
import { env } from 'cloudflare:test'
import { describe, it, expect, beforeEach } from 'vitest'
import { cargarDatos, fetchDelNavegador } from './ayuda/api.js'
import { crearCliente } from '../src/admin/api.js'
import { crearTurno } from '../src/admin/turno.js'

const OTRA = 'otra@outstand.local'
const SECCION = 'pag_stands_s03'
const ENTORNO = { DEV_ADMIN_2_EMAIL: OTRA }
const A = '1'.repeat(32)
const B = '2'.repeat(32)
const relojQuieto = { poner: () => 1, quitar: () => {} }

/** El navegador de cada persona: su cliente y el turno de «Stands». */
function navegador(token, { segunda = false } = {}) {
  const base = fetchDelNavegador({ entorno: ENTORNO })
  const f = segunda ? (url, o = {}) => base(url, { ...o, headers: { ...o.headers, Cookie: 'os_identidad_local=2' } }) : base
  const cliente = crearCliente({ fetch: f, turno: token })
  const turno = crearTurno({ cliente, tipo: 'pagina', id: 'pag_stands', token, reloj: relojQuieto, ventana: null })
  return { cliente, turno }
}

async function guardarTitulo(cliente, texto) {
  const { pagina } = await cliente.get('/paginas/pag_stands')
  const s = pagina.secciones.find((x) => x.id === SECCION)
  return cliente.guardar(`/secciones/${SECCION}`, { content: { ...s.content, titulo: { ...s.content.titulo, es: texto } } }, s.updated_at)
}
const tituloEnD1 = async () => JSON.parse((await env.DB.prepare(`SELECT content FROM page_sections WHERE id = ?`).bind(SECCION).first()).content).titulo.es

beforeEach(async () => {
  await cargarDatos()
  await env.DB.prepare(`INSERT INTO admins (email, name) VALUES (?, 'Segunda persona')`).bind(OTRA).run()
})

describe('dos personas con «Stands» abierta', () => {
  it('la primera edita; la segunda no puede guardar nada y el error dice quién edita', async () => {
    const yo = navegador(A)
    const otra = navegador(B, { segunda: true })
    expect((await yo.turno.senal()).tuyo).toBe(true)
    expect(await otra.turno.senal()).toMatchObject({ tuyo: false, de: { nombre: 'Desarrollo' } })

    await guardarTitulo(yo.cliente, 'Lo escribo yo')
    expect(await tituloEnD1()).toBe('Lo escribo yo')

    const e = await guardarTitulo(otra.cliente, 'Lo intento yo').catch((x) => x)
    expect(e.tipo).toBe('sin_turno')
    expect(e.message).toBe('Desarrollo está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».')
    expect(await tituloEnD1()).toBe('Lo escribo yo')
  })

  it('«Editar yo»: se pide, la primera suelta el turno y pasa a la segunda; desde entonces solo guarda la segunda', async () => {
    const yo = navegador(A)
    const otra = navegador(B, { segunda: true })
    await yo.turno.senal()
    expect(await otra.turno.pedir()).toMatchObject({ tuyo: false, esperando: true })
    // La primera lo ve en su siguiente señal, guarda lo pendiente y lo suelta.
    expect((await yo.turno.senal()).pedido).toMatchObject({ nombre: 'Segunda persona' })
    await guardarTitulo(yo.cliente, 'Lo último de la primera')
    await yo.turno.terminar()
    expect(await otra.turno.pedir()).toMatchObject({ tuyo: true })
    expect(await tituloEnD1()).toBe('Lo último de la primera')

    await guardarTitulo(otra.cliente, 'Ahora edita la segunda')
    expect(await tituloEnD1()).toBe('Ahora edita la segunda')
    expect((await guardarTitulo(yo.cliente, 'Ya no').catch((x) => x)).tipo).toBe('sin_turno')

    const registro = await env.DB.prepare(`SELECT actor, detail FROM audit_log WHERE entity = 'turno' ORDER BY id`).all()
    expect(registro.results.map((r) => [r.actor, JSON.parse(r.detail)])).toEqual([
      ['dev@outstand.local', { tomado: true }],
      [OTRA, { tomado: true, quitado_a: 'dev@outstand.local', cedido: true }],
    ])
  })

  it('al cerrar el editor queda libre y lo coge quien estaba mirando', async () => {
    const yo = navegador(A)
    const otra = navegador(B, { segunda: true })
    await yo.turno.senal()
    await otra.turno.senal()
    await yo.turno.terminar()
    expect((await otra.turno.senal()).tuyo).toBe(true)
    await guardarTitulo(otra.cliente, 'Ya puedo')
    expect(await tituloEnD1()).toBe('Ya puedo')
  })

  it('«Descartar cambios» también exige el turno', async () => {
    const yo = navegador(A)
    const otra = navegador(B, { segunda: true })
    await yo.turno.senal()
    const e = await otra.cliente.post('/paginas/pag_stands/descartar', { huella: 'x' }).catch((x) => x)
    expect(e.tipo).toBe('sin_turno')
  })
})
