// Turno de edición, parte B (lo que se ve; decisión 30; tableros T1 a T4), en
// un navegador simulado (happy-dom) con los datos de seed/ y dos «pestañas»
// (dos raíces de React) que hablan con un servidor de mentira que lleva el
// turno como el de verdad (src/server/admin/turnos.js): señal, «Editar yo»,
// soltar y la exigencia del turno al guardar.
//  - dos personas: la segunda ve la banda y el solo lectura, y no cambia nada
//    (ni escribiendo, ni con atajos, pegar o arrastrar), con un solo aviso;
//  - «Editar yo»: la confirmación (B.2, foco en Cancelar), el turno cambia,
//    se guarda lo pendiente de la otra y a ella le sale el aviso;
//  - otra pestaña de la misma persona («Editar aquí»), el turno libre y un bloque global;
//  - los textos, el contraste y los 44 px.
// Las esperas van por tiempo (Date.now); los tiempos del turno son cortos (tiemposTurno).
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { act, useCallback, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ContextoPanel } from '../../src/admin/contexto.js'
import { ErrorPanel } from '../../src/admin/api.js'
import { leerRuta, rutaDe } from '../../src/admin/rutas.js'
import EditorPagina from '../../src/admin/pantallas/EditorPagina.jsx'
import { EditorBloque } from '../../src/admin/pantallas/Bloques.jsx'
import { construirSitio } from '../../src/shared/sitio.js'
import { textosTurno, textoLibre, textoPerdido, horaDe } from '../../src/admin/turno.js'
import { esIntento, PAUSA_AVISO_MS } from '../../src/admin/componentes/SoloLectura.jsx'
import { contraste } from '../../src/shared/theme.js'
import { filasSeed } from '../ayuda/sitio-seed.js'
import { BLQ } from '../../seed/datos/ids.js'
import { APARTADOS, hayApartado } from '../../src/admin/manual/indice.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const cssPanel = readFileSync('src/admin/admin.css', 'utf8')
const STANDS = 'pag_stands'
const MIREIA = { email: 'mireia@outstand.test', nombre: 'Mireia' }
const SILVANA = { email: 'silvana@outstand.test', nombre: 'Silvana' }
const TIEMPOS = { senal: 120, actualizar: 250, pedir: 80, guardar: 3000 }

/**
 * El «servidor»: el borrador en memoria y el turno de cada página o bloque,
 * como la API (pasa a quien lo pidió al soltarlo, o a los `esperaCeder` ms).
 */
function crearMundo({ esperaCeder = 15_000 } = {}) {
  const filas = filasSeed()
  let n = 0
  const nueva = () => `2026-11-30T10:00:${String(n++).padStart(2, '0')}.${String(n).padStart(3, '0')}Z`
  for (const x of [...filas.paginas, ...filas.secciones, ...filas.bloques]) x.updated_at = nueva()
  const turnos = new Map()
  const iso = (ms) => new Date(ms).toISOString()
  const leer = (rec) => { const t = turnos.get(rec); return t && Date.now() - t.beat < 60_000 ? t : null }
  const estado = (rec, q) => {
    const t = leer(rec)
    const tuyo = Boolean(t) && t.token === q.token
    return {
      recurso: rec, tuyo, libre: !t, de: t ? { email: t.email, nombre: t.nombre } : null, desde: t?.since ?? null,
      misma_persona: Boolean(t) && t.email === q.email,
      pedido: tuyo && t.req ? { email: t.req.email, nombre: t.req.nombre, desde: iso(t.req.at), misma_persona: t.req.email === q.email } : null,
      esperando: Boolean(t) && !tuyo && t.req?.token === q.token,
    }
  }
  const coger = (rec, q) => turnos.set(rec, { token: q.token, email: q.email, nombre: q.nombre, since: iso(Date.now()), beat: Date.now(), req: null })
  const pasar = (rec) => { const t = turnos.get(rec); coger(rec, t.req) }
  const exigir = (rec, q) => {
    const t = leer(rec)
    if (t && t.token !== q.token) {
      throw new ErrorPanel({ tipo: 'sin_turno', status: 409, mensaje: `${t.nombre} está editando «Stands». Para cambiarla, ábrela y pulsa «Editar yo».`, turno: { recurso: rec, de: { email: t.email, nombre: t.nombre }, desde: t.since, misma_persona: t.email === q.email } })
    }
  }
  const recursoDe = (ruta) => { const m = ruta.match(/^\/turnos\/(pagina|bloque)\/([a-z0-9_]+)/); return m ? `${m[1]}:${m[2]}` : null }
  const seccionesDe = (id) => filas.secciones.filter((s) => s.page_id === id).sort((a, b) => a.sort_order - b.sort_order)
  const bloques = () => new Map(filas.bloques.map((b) => [b.id, b]))
  const seccion = (s) => {
    const b = s.global_block_id ? bloques().get(s.global_block_id) : null
    return structuredClone({ ...s, ...(b ? { bloque: { key: b.key, name: b.name, type: b.type, system: b.system } } : {}) })
  }
  const pagina = (id) => structuredClone({ ...filas.paginas.find((x) => x.id === id), secciones: seccionesDe(id).map(seccion) })
  const bloque = (id) => {
    const b = filas.bloques.find((x) => x.id === id)
    const usado = [...new Set(filas.secciones.filter((s) => s.global_block_id === id).map((s) => s.page_id))]
      .map((pid) => { const p = filas.paginas.find((x) => x.id === pid); return { page_id: p.id, internal_name: p.internal_name } })
    return structuredClone({ ...b, usado_en: usado })
  }
  const conflicto = (fila, version) => {
    if (fila.updated_at !== version) throw new ErrorPanel({ tipo: 'conflicto', status: 409, mensaje: 'Otra persona ha cambiado esto.', actual: { updated_at: fila.updated_at, updated_by: null } })
  }

  /** Una pestaña: su identidad y su número; su cliente lleva la cuenta de lo que pide. */
  function pestana(quien, token) {
    const q = { ...quien, token }
    let falloGuardar = null
    let congelada = false
    const nunca = () => new Promise(() => {})
    const get = vi.fn(async (ruta) => {
      if (ruta === '/vista-previa') return { ok: true, sitio: construirSitio(structuredClone(filas)) }
      if (ruta === '/paginas') return { ok: true, paginas: structuredClone(filas.paginas) }
      if (ruta === '/media') return { ok: true, medios: filas.medios }
      let m = ruta.match(/^\/paginas\/([a-z0-9_]+)$/)
      if (m) return { ok: true, pagina: pagina(m[1]) }
      m = ruta.match(/^\/paginas\/([a-z0-9_]+)\/descartar$/)
      if (m) return { ok: true, disponible: false, motivo: 'nunca_publicada', mensaje: 'Esta página no está en la web.', perdidas: null, publicacion: null, huella: 'x' }
      m = ruta.match(/^\/bloques\/([a-z0-9_]+)$/)
      if (m) return { ok: true, bloque: bloque(m[1]) }
      throw new Error(`Ruta sin preparar: ${ruta}`)
    })
    const guardar = vi.fn(async (ruta, cambios, version) => {
      if (falloGuardar) throw falloGuardar
      let m = ruta.match(/^\/secciones\/([a-z0-9_]+)$/)
      if (m) {
        const s = filas.secciones.find((x) => x.id === m[1])
        exigir(`pagina:${s.page_id}`, q)
        conflicto(s, version)
        Object.assign(s, structuredClone(cambios), { updated_at: nueva() })
        return { ok: true, seccion: seccion(s) }
      }
      m = ruta.match(/^\/paginas\/([a-z0-9_]+)$/)
      if (m) {
        const p = filas.paginas.find((x) => x.id === m[1])
        exigir(`pagina:${p.id}`, q)
        conflicto(p, version)
        Object.assign(p, structuredClone(cambios), { updated_at: nueva() })
        return { ok: true, pagina: pagina(p.id) }
      }
      m = ruta.match(/^\/bloques\/([a-z0-9_]+)$/)
      if (m) {
        const b = filas.bloques.find((x) => x.id === m[1])
        exigir(`bloque:${b.id}`, q)
        conflicto(b, version)
        Object.assign(b, structuredClone(cambios), { updated_at: nueva() })
        return { ok: true, bloque: bloque(b.id) }
      }
      throw new Error(`Guardado sin preparar: ${ruta}`)
    })
    const put = vi.fn(async (ruta) => {
      if (congelada) return nunca()
      const rec = recursoDe(ruta)
      if (!rec) throw new Error(`PUT sin preparar: ${ruta}`)
      const t = leer(rec)
      if (t && t.token === q.token) t.beat = Date.now()
      else if (!t) coger(rec, q)
      return { ok: true, turno: estado(rec, q) }
    })
    const post = vi.fn(async (ruta) => {
      if (congelada) return nunca()
      const rec = recursoDe(ruta)
      if (!rec || !ruta.endsWith('/pedir')) throw new Error(`POST sin preparar: ${ruta}`)
      const t = leer(rec)
      if (!t) coger(rec, q)
      else if (t.token !== q.token) {
        if (t.req?.token === q.token) { if (Date.now() - t.req.at >= esperaCeder) pasar(rec) } else t.req = { ...q, at: Date.now() }
      }
      return { ok: true, turno: estado(rec, q) }
    })
    const soltar = async (ruta) => {
      if (congelada) return nunca()
      const rec = recursoDe(ruta)
      if (!rec) throw new Error(`DELETE sin preparar: ${ruta}`)
      const t = turnos.get(rec)
      if (t && t.token === q.token) { if (t.req) pasar(rec); else turnos.delete(rec) } else if (t?.req?.token === q.token) t.req = null
      return { ok: true, turno: estado(rec, q) }
    }
    const del = vi.fn(soltar)
    return { get, guardar, put, post, del, alSalir: vi.fn((m, ruta) => soltar(ruta)), fallar: (e) => { falloGuardar = e }, congelar: () => { congelada = true } }
  }
  return { filas, turnos, pestana }
}

function Arnes({ inicial, cliente, yo, espera }) {
  const [ruta, setRuta] = useState(() => {
    const u = new URL(inicial, 'http://localhost')
    return leerRuta(u.pathname, u.search)
  })
  const salida = useRef(null)
  const navegar = useCallback((href) => {
    if (salida.current && !salida.current(href)) return
    const u = new URL(href, 'http://localhost')
    setRuta(leerRuta(u.pathname, u.search))
  }, [])
  const registrarSalida = useCallback((fn) => { salida.current = fn }, [])
  const contexto = useMemo(() => ({
    cliente, idioma: 'es', navegar, ruta, registrarSalida, modulos: { blog: true, trabajos: true, newsletter: false },
    nombres: {}, yo: { email: yo.email, entorno: 'local' }, idiomas: [], setIdioma: () => {},
    esperaGuardado: espera, refrescarEstado: () => {}, estado: { publicado: null }, tiemposTurno: TIEMPOS,
  }), [cliente, navegar, ruta, espera, registrarSalida, yo.email])
  return (
    <ContextoPanel.Provider value={contexto}>
      <div className="op-panel"><main className="op-contenido">
        {ruta.pantalla === 'editor' ? <EditorPagina key={ruta.params.id} params={ruta.params} /> : null}
        {ruta.pantalla === 'bloque' ? <EditorBloque key={ruta.params.id} params={ruta.params} /> : null}
      </main></div>
    </ContextoPanel.Provider>
  )
}

let raices
let errores
let consola
beforeEach(() => {
  document.body.innerHTML = ''
  window.localStorage.clear()
  raices = []
  errores = []
  consola = vi.spyOn(console, 'error').mockImplementation((...a) => errores.push(a.map(String).join(' ')))
})
afterEach(async () => {
  for (const r of raices) await act(async () => r.raiz.unmount())
  raices = []
  consola.mockRestore()
})

const dormir = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
/** Espera por TIEMPO (Date.now), no por vueltas. */
async function esperar(condicion, texto = 'la condición', limiteMs = 8000) {
  const fin = Date.now() + limiteMs
  while (Date.now() < fin) {
    if (condicion()) return
    await dormir(15)
  }
  if (condicion()) return
  throw new Error(`No se cumplió ${texto}`)
}

/** Abre una pestaña (una raíz de React) con su identidad. */
async function abrir(mundo, quien, { token, ruta = rutaDe('editor', { id: STANDS, seccion: 'pag_stands_s01' }), espera = 40 } = {}) {
  const caja = document.createElement('div')
  document.body.append(caja)
  const cliente = mundo.pestana(quien, token ?? `${quien.nombre}-${raices.length}`.padEnd(32, '0'))
  const t = { caja, cliente }
  await act(async () => {
    t.raiz = createRoot(caja)
    t.raiz.render(<Arnes inicial={ruta} cliente={cliente} yo={quien} espera={espera} />)
  })
  raices.push(t)
  await esperar(() => caja.querySelector('.op-previa .os-site'), 'que se vea la vista previa')
  return t
}
async function cerrar(t) {
  await act(async () => t.raiz.unmount())
  raices = raices.filter((x) => x !== t)
  t.caja.remove()
}

const $ = (t, sel) => t.caja.querySelector(sel)
const $$ = (t, sel) => [...t.caja.querySelectorAll(sel)]
const banda = (t) => $(t, '.op-turno:not(.op-turno--ok)')
const boton = (dentro, texto) => [...dentro.querySelectorAll('button')].find((b) => b.textContent.trim() === texto)
const campoConValor = (t, valor) => $$(t, '.op-editor__formulario textarea, .op-editor__formulario input[type="text"]').find((c) => c.value === valor)
const estadoGuardado = (t) => $(t, '.op-guardado')?.textContent ?? ''
const soloLectura = (t) => Boolean($(t, '[data-solo-lectura="true"]'))
const anuncio = (t) => $(t, '[data-solo-lectura-anuncio]')?.textContent ?? ''
const ventana = () => document.querySelector('[role="dialog"]')

async function escribir(campo, valor) {
  const proto = campo.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(campo, valor)
    campo.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}
async function clic(el) {
  await act(async () => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })) })
}
/** Lanza un evento y dice si algo lo ha parado (preventDefault). */
async function lanzar(el, evento) {
  await act(async () => { el.dispatchEvent(evento) })
  return evento.defaultPrevented
}
const tecla = (key, o = {}) => new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...o })
async function teclear(key, o = {}) {
  await act(async () => { (document.activeElement ?? document.body).dispatchEvent(tecla(key, o)) })
}
const escrituras = (t) => t.cliente.guardar.mock.calls.length

/** Mireia edita «Stands»; Silvana la abre después y la ve en solo lectura. */
async function dosPersonas(mundo = crearMundo(), o = {}) {
  const mireia = await abrir(mundo, MIREIA, o.mireia)
  await esperar(() => mundo.turnos.get(`pagina:${STANDS}`)?.email === MIREIA.email, 'que Mireia coja el turno')
  const silvana = await abrir(mundo, o.segunda ?? SILVANA, o.silvana)
  await esperar(() => banda(silvana), 'la banda en la segunda pestaña')
  return { mundo, mireia, silvana }
}

describe('textos del turno (T1 a T4)', () => {
  const desde = '2030-03-04T10:42:00.000Z'
  const turno = { de: { nombre: 'Mireia' }, desde, misma_persona: false }
  const h = horaDe(desde)
  it('la banda, la nota, la confirmación y los avisos de una página', () => {
    const x = textosTurno({ tipo: 'pagina', titulo: 'Stands', turno })
    expect(x.frase).toBe(`Mireia está editando «Stands» desde las ${h}. Puedes mirarla, pero no cambiar nada mientras tanto.`)
    expect(x.banda.corto).toBe('Puedes mirarla, pero no cambiar nada.')
    expect(x.boton).toBe('Editar yo')
    expect(x.alAbrir).toBe(`Solo lectura. Mireia está editando «Stands» desde las ${h}.`)
    expect(x.intento).toBe('Solo lectura: Mireia está editando «Stands».')
    expect(x.nota).toBe('Puedes cambiar de pestaña, de sección y de idioma para mirar. Para editar, «Editar yo» arriba.')
    expect(x.confirmar.titulo).toBe('¿Editar «Stands» tú?')
    expect(x.confirmar.subtitulo).toBe(`Mireia la está editando desde las ${h}.`)
    expect(x.confirmar.puntos).toEqual([
      'Lo que Mireia tenga a medias se guarda antes: no se pierde nada.',
      'Su pantalla pasa a solo lectura y le avisamos de que ahora editas tú.',
      'Ella puede pedir el turno igual, con «Editar yo».',
    ])
    expect(x.esperando.fuerte).toBe('Guardando lo que Mireia tenía a medias…')
    expect(x.esperando.resto).toBe('Enseguida podrás editar.')
    expect(x.ganado).toBe('Ahora editas tú «Stands».')
    expect(textoLibre({ tipo: 'pagina', titulo: 'Stands', antes: turno })).toBe('Mireia ha cerrado «Stands». Ahora editas tú.')
    expect(textoPerdido({ tipo: 'pagina', titulo: 'Stands', quien: 'Silvana' })).toBe('Silvana ha tomado el turno. Lo tuyo ya está guardado.')
    expect(textoPerdido({ tipo: 'pagina', titulo: 'Stands', quien: 'Silvana', guardado: false })).toBe('Silvana ha tomado el turno. Lo último que cambiaste no se ha podido guardar.')
  })
  it('otra pestaña de la misma persona: «Editar aquí»', () => {
    const x = textosTurno({ tipo: 'pagina', titulo: 'Stands', turno: { ...turno, misma_persona: true } })
    expect(x.frase).toBe(`Ya estás editando «Stands» en otra pestaña, desde las ${h}. Aquí solo puedes mirarla.`)
    expect(x.boton).toBe('Editar aquí')
    expect(x.ganado).toBe('Ahora editas «Stands» en esta pestaña.')
    expect(textoLibre({ tipo: 'pagina', titulo: 'Stands', antes: { misma_persona: true } })).toBe('Has cerrado «Stands» en la otra pestaña. Ahora editas aquí.')
    expect(textoPerdido({ tipo: 'pagina', titulo: 'Stands', mismaPersona: true })).toBe('Has pasado a editar «Stands» en otra pestaña. Lo de aquí ya está guardado.')
  })
  it('un bloque global: «el bloque «Presupuesto»», mirarlo, lo está editando', () => {
    const x = textosTurno({ tipo: 'bloque', titulo: 'Presupuesto', turno })
    expect(x.frase).toBe(`Mireia está editando el bloque «Presupuesto» desde las ${h}. Puedes mirarlo, pero no cambiar nada mientras tanto.`)
    expect(x.nota).toBe('Puedes cambiar de pestaña y de idioma para mirar. Para editar, «Editar yo» arriba.')
    expect(x.confirmar.titulo).toBe('¿Editar el bloque «Presupuesto» tú?')
    expect(x.confirmar.subtitulo).toBe(`Mireia lo está editando desde las ${h}.`)
    expect(textoLibre({ tipo: 'bloque', titulo: 'Presupuesto', antes: turno })).toBe('Mireia ha cerrado el bloque «Presupuesto». Ahora editas tú.')
  })
  it('qué pulsaciones cuentan como intento de cambiar algo', () => {
    const campo = document.createElement('input')
    const casilla = Object.assign(document.createElement('input'), { type: 'checkbox' })
    const lista = document.createElement('select')
    const fuera = document.createElement('button')
    const ev = (target, key, o = {}) => ({ target, key, ...o })
    expect(esIntento(ev(campo, 'a'))).toBe(true)
    expect(esIntento(ev(campo, 'Backspace'))).toBe(true)
    expect(esIntento(ev(campo, 'Enter'))).toBe(false)
    expect(esIntento(ev(campo, 'b', { ctrlKey: true }))).toBe(true)
    expect(esIntento(ev(campo, 'c', { ctrlKey: true }))).toBe(false)
    expect(esIntento(ev(campo, 'a', { metaKey: true }))).toBe(false)
    expect(esIntento(ev(campo, 'Tab'))).toBe(false)
    expect(esIntento(ev(campo, 'ArrowLeft'))).toBe(false)
    expect(esIntento(ev(fuera, 'z', { ctrlKey: true }))).toBe(true)
    expect(esIntento(ev(fuera, 'y', { metaKey: true }))).toBe(true)
    expect(esIntento(ev(fuera, 'Enter'))).toBe(false)
    expect(esIntento(ev(fuera, 'a'))).toBe(false)
    expect(esIntento(ev(casilla, ' '))).toBe(false)
    expect(esIntento(ev(lista, 'ArrowDown'))).toBe(false)
  })
})

describe('dos personas: la segunda en solo lectura (T1)', () => {
  it('la banda ámbar con «Editar yo» en negro, la insignia, y lo que se quita', async () => {
    const { mundo, mireia, silvana } = await dosPersonas()
    const h = horaDe(mundo.turnos.get(`pagina:${STANDS}`).since)
    const b = banda(silvana)
    expect(b.textContent).toContain(`Mireia está editando «Stands» desde las ${h}.`)
    expect(b.textContent).toContain('Puedes mirarla, pero no cambiar nada mientras tanto.')
    expect(b.getAttribute('role')).toBe('region')
    expect(b.querySelector('.op-turno__inicial').textContent).toBe('M')
    const editarYo = boton(b, 'Editar yo')
    expect(editarYo.className).toContain('op-boton--principal')
    expect(editarYo.getAttribute('aria-haspopup')).toBe('dialog')
    // La insignia «Solo lectura» en la cabecera y en el formulario.
    expect($(silvana, '.op-cabecera .op-insignia--gris').textContent).toBe('Solo lectura')
    expect($(silvana, '.op-editor__titulo-seccion .op-insignia--gris').textContent).toBe('Solo lectura')
    // La lista sin asas, ojos, «⋯» ni «Añadir sección».
    expect($$(silvana, '.op-secciones__item').length).toBeGreaterThan(5)
    expect($$(silvana, '.op-secciones__asa, .op-secciones__ojo, .op-secciones__mas, .op-secciones__anadir, .op-secciones__anadir-fin')).toEqual([])
    // Sin deshacer, «Descartar cambios», el interruptor «Ajustes finos» ni «Cambiar imagen».
    expect($(silvana, 'button[aria-label^="Deshacer"]')).toBe(null)
    expect($(silvana, '.op-descartar')).toBe(null)
    expect($(silvana, '.op-previa__finos')).toBe(null)
    expect($$(silvana, 'button').some((x) => /Cambiar imagen|Elegir imagen/.test(x.textContent))).toBe(false)
    expect($(silvana, '.op-previa__imagen, [aria-label^="Cambiar "]')).toBe(null)
    // La nota del formulario.
    expect($(silvana, '.op-solo-lectura__nota').textContent).toBe('Puedes cambiar de pestaña, de sección y de idioma para mirar. Para editar, «Editar yo» arriba.')
    // Mireia (con el turno) no ve nada de esto.
    expect(banda(mireia)).toBe(null)
    expect(soloLectura(mireia)).toBe(false)
    expect($(mireia, 'button[aria-label^="Deshacer"]')).not.toBe(null)
    expect($$(mireia, '.op-secciones__asa').length).toBeGreaterThan(5)
    expect(errores).toEqual([])
  })

  it('los campos son de solo lectura, se recorren con Tab y llevan la frase de la banda como descripción', async () => {
    const { silvana } = await dosPersonas()
    const frase = textosTurno({ tipo: 'pagina', titulo: 'Stands', turno: { de: { nombre: 'Mireia' }, desde: new Date().toISOString() } }).frase
    const titulo = campoConValor(silvana, 'Stands')
    expect(titulo.readOnly).toBe(true)
    expect(titulo.getAttribute('aria-readonly')).toBe('true')
    expect(titulo.tabIndex).not.toBe(-1)
    expect(titulo.hasAttribute('disabled')).toBe(false)
    const ids = titulo.getAttribute('aria-describedby').split(' ')
    const descripcion = ids.map((id) => document.getElementById(id)?.textContent).join(' ')
    expect(descripcion).toContain(frase.replace(/\d\d:\d\d/, horaDe(new Date().toISOString())).slice(0, 30))
    expect(descripcion).toMatch(/Mireia está editando «Stands» desde las \d\d:\d\d\. Puedes mirarla, pero no cambiar nada mientras tanto\./)
    // Diseño: los desplegables no se apagan (siguen en el Tab), pero dicen que son de solo lectura.
    await clic(boton($(silvana, '.op-pestanas--seccion'), 'Diseño'))
    const desplegables = $$(silvana, '.op-editor__formulario select')
    expect(desplegables.length).toBeGreaterThan(0)
    for (const s of desplegables) {
      expect(s.disabled).toBe(false)
      expect(s.getAttribute('aria-readonly')).toBe('true')
    }
    // El editor de texto, sin botones y de solo lectura.
    await clic($$(silvana, '.op-secciones__boton')[2]) // 3. Texto
    await clic(boton($(silvana, '.op-pestanas--seccion'), 'Contenido'))
    await esperar(() => $(silvana, '.op-et__caja'), 'el editor de texto')
    const caja = $(silvana, '.op-et__caja')
    expect($(silvana, '.op-et__barra')).toBe(null)
    expect(caja.getAttribute('contenteditable')).toBe('false')
    expect(caja.getAttribute('aria-readonly')).toBe('true')
    expect(caja.tabIndex).toBe(0)
    expect(caja.getAttribute('aria-describedby')).toMatch(/\S/)
  })

  it('nada se puede cambiar: ni escribiendo, ni con atajos, pegar o arrastrar; un solo aviso; ningún guardado', async () => {
    const { silvana, mundo } = await dosPersonas()
    const antes = structuredClone(mundo.filas.secciones.find((s) => s.id === 'pag_stands_s01').content)
    const titulo = campoConValor(silvana, 'Stands')
    titulo.focus()
    // Escribir (también si el navegador lo cambiara): no cambia ni se guarda.
    expect(await lanzar(titulo, tecla('x'))).toBe(true)
    expect(await lanzar(titulo, tecla('Backspace'))).toBe(true)
    await escribir(titulo, 'Stands de Silvana')
    expect(campoConValor(silvana, 'Stands')).toBeTruthy()
    // Atajos, pegar, cortar, soltar y arrastrar.
    expect(await lanzar(titulo, tecla('z', { ctrlKey: true }))).toBe(true)
    expect(await lanzar(titulo, tecla('z', { ctrlKey: true, shiftKey: true }))).toBe(true)
    expect(await lanzar(titulo, tecla('y', { ctrlKey: true }))).toBe(true)
    expect(await lanzar(titulo, tecla('v', { metaKey: true }))).toBe(true)
    expect(await lanzar(titulo, new window.Event('paste', { bubbles: true, cancelable: true }))).toBe(true)
    expect(await lanzar(titulo, new window.Event('cut', { bubbles: true, cancelable: true }))).toBe(true)
    expect(await lanzar(titulo, new window.Event('drop', { bubbles: true, cancelable: true }))).toBe(true)
    expect(await lanzar($(silvana, '.op-secciones__item'), new window.Event('dragstart', { bubbles: true, cancelable: true }))).toBe(true)
    // Copiar y Tab siguen.
    expect(await lanzar(titulo, tecla('c', { ctrlKey: true }))).toBe(false)
    expect(await lanzar(titulo, tecla('Tab'))).toBe(false)
    // Un solo aviso al lector de pantalla (aunque haya muchos intentos seguidos).
    await esperar(() => anuncio(silvana) === 'Solo lectura: Mireia está editando «Stands».', 'el aviso')
    const region = $(silvana, '[data-solo-lectura-anuncio]')
    let cambios = 0
    const vigia = new window.MutationObserver((l) => { cambios += l.length })
    vigia.observe(region, { childList: true, characterData: true, subtree: true })
    for (let i = 0; i < 5; i++) await lanzar(titulo, tecla('q'))
    await dormir(200)
    vigia.disconnect()
    expect(cambios).toBe(0)
    expect(PAUSA_AVISO_MS).toBe(10_000)
    // Ni un guardado (ningún 409 en la consola) y la sección sigue igual.
    await dormir(400)
    expect(escrituras(silvana)).toBe(0)
    expect(mundo.filas.secciones.find((s) => s.id === 'pag_stands_s01').content).toEqual(antes)
    expect(errores).toEqual([])
  })

  it('se puede mirar: elegir sección, cambiar de pestaña y de dispositivo', async () => {
    const { silvana } = await dosPersonas()
    const filas = $$(silvana, '.op-secciones__boton')
    await clic(filas[3])
    expect(filas[3].getAttribute('aria-current')).toBe('true')
    await clic(boton($(silvana, '.op-pestanas--seccion'), 'Diseño'))
    expect(boton($(silvana, '.op-pestanas--seccion'), 'Diseño').getAttribute('aria-selected')).toBe('true')
    await clic(boton($(silvana, '.op-pestanas--pagina'), 'Ajustes de la página'))
    await esperar(() => $(silvana, '.op-columna-estrecha .op-formulario input[type="text"]'), 'los Ajustes de la página')
    const nombre = $(silvana, '.op-columna-estrecha .op-formulario input[type="text"]')
    expect(nombre.readOnly).toBe(true)
    expect($(silvana, '.op-solo-lectura__nota')).not.toBe(null)
    await clic(boton($(silvana, '.op-pestanas--pagina'), 'Secciones'))
    const movil = $$(silvana, '.op-previa button').find((x) => /Móvil/.test(x.textContent) || /Móvil/.test(x.getAttribute('aria-label') ?? ''))
    await clic(movil)
    expect(movil.getAttribute('aria-pressed')).toBe('true')
    expect(escrituras(silvana)).toBe(0)
  })

  it('mientras mira, ve lo que Mireia guarda (se pone al día solo, sin moverse de sección)', async () => {
    const { mireia, silvana } = await dosPersonas()
    await clic($$(silvana, '.op-secciones__boton')[0])
    await escribir(campoConValor(mireia, 'Stands'), 'Stands nuevo')
    await esperar(() => estadoGuardado(mireia).includes('Guardado'), '«Guardado» en la pestaña de Mireia')
    await esperar(() => campoConValor(silvana, 'Stands nuevo'), 'el título nuevo en la pestaña de Silvana')
    expect($$(silvana, '.op-secciones__boton')[0].getAttribute('aria-current')).toBe('true')
  })
})

describe('«Editar yo» (T3.1 a T3.3)', () => {
  it('la confirmación con las reglas B.2: foco en Cancelar, Tab dentro, Escape cierra y devuelve el foco', async () => {
    const { silvana, mundo } = await dosPersonas()
    const editarYo = boton(banda(silvana), 'Editar yo')
    editarYo.focus()
    await clic(editarYo)
    await esperar(() => ventana(), 'la confirmación')
    const v = ventana()
    expect(v.getAttribute('aria-modal')).toBe('true')
    expect(v.querySelector('h2').textContent).toBe('¿Editar «Stands» tú?')
    expect(document.getElementById(v.getAttribute('aria-describedby')).textContent).toMatch(/^Mireia la está editando desde las \d\d:\d\d\.$/)
    expect([...v.querySelectorAll('.op-turno__puntos li')].map((x) => x.textContent)).toEqual(textosTurno({ tipo: 'pagina', titulo: 'Stands', turno: { de: { nombre: 'Mireia' } } }).confirmar.puntos)
    expect(document.activeElement.textContent).toBe('Cancelar')
    const confirmar = boton(v, 'Editar yo')
    expect(confirmar.className).toContain('op-boton--principal')
    expect(confirmar.className).not.toContain('peligro')
    for (let i = 0; i < 6; i++) {
      await teclear('Tab')
      expect(v.contains(document.activeElement)).toBe(true)
    }
    await teclear('Tab', { shiftKey: true })
    expect(v.contains(document.activeElement)).toBe(true)
    await teclear('Escape')
    expect(ventana()).toBe(null)
    expect(document.activeElement).toBe(editarYo)
    // Cancelar no pide nada.
    expect(silvana.cliente.post.mock.calls.length).toBe(0)
    expect(mundo.turnos.get(`pagina:${STANDS}`).email).toBe(MIREIA.email)
  })

  it('el turno pasa: se guarda lo que Mireia tenía a medias, a ella le sale el aviso y su pantalla pasa a solo lectura', async () => {
    // Mireia escribe con la pausa de guardado larga: lo suyo está «a medias» cuando Silvana lo pide.
    const { mundo, mireia, silvana } = await dosPersonas(crearMundo(), { mireia: { espera: 60_000 } })
    await escribir(campoConValor(mireia, 'Stands'), 'Stands a medias')
    expect(escrituras(mireia)).toBe(0)
    await clic(boton(banda(silvana), 'Editar yo'))
    await clic(boton(ventana(), 'Editar yo'))
    // Mientras se guarda lo de Mireia (T3.2).
    await esperar(() => banda(silvana)?.textContent.includes('Guardando lo que Mireia tenía a medias…'), '«Guardando lo que Mireia tenía a medias…»')
    expect(banda(silvana).textContent).toContain('Enseguida podrás editar.')
    expect(banda(silvana).getAttribute('role')).toBe('status')
    expect($(silvana, '.op-turno__boton--espera').getAttribute('aria-disabled')).toBe('true')
    expect($(silvana, '.op-turno__boton--espera').getAttribute('aria-describedby')).toBeTruthy()
    // El turno cambia.
    await esperar(() => mundo.turnos.get(`pagina:${STANDS}`).email === SILVANA.email, 'que el turno pase a Silvana')
    expect(mireia.cliente.guardar.mock.calls.at(-1)[1]).toMatchObject({ content: { titulo: { es: 'Stands a medias' } } })
    expect(mundo.filas.secciones.find((s) => s.id === 'pag_stands_s01').content.titulo.es).toBe('Stands a medias')
    // A Mireia: el aviso (role="alert") y su pantalla en solo lectura.
    await esperar(() => $(mireia, '.op-turno-aviso[role="alert"]'), 'el aviso a Mireia')
    const aviso = $(mireia, '.op-turno-aviso[role="alert"]')
    expect(aviso.querySelector('p').textContent).toBe('Silvana ha tomado el turno. Lo tuyo ya está guardado.')
    await esperar(() => soloLectura(mireia) && banda(mireia), 'el solo lectura de Mireia')
    expect(banda(mireia).textContent).toContain('Silvana está editando «Stands» desde las')
    expect($(mireia, 'button[aria-label^="Deshacer"]')).toBe(null)
    // A Silvana: «Ahora editas tú «Stands».», sin banda, con lo de Mireia y pudiendo guardar.
    await esperar(() => $(silvana, '.op-turno-aviso[role="status"]'), '«Ahora editas tú»')
    expect($(silvana, '.op-turno-aviso[role="status"]').textContent).toBe('Ahora editas tú «Stands».')
    expect(banda(silvana)).toBe(null)
    expect(soloLectura(silvana)).toBe(false)
    await esperar(() => campoConValor(silvana, 'Stands a medias'), 'lo de Mireia en la pantalla de Silvana')
    await escribir(campoConValor(silvana, 'Stands a medias'), 'Stands de Silvana')
    await esperar(() => estadoGuardado(silvana).includes('Guardado'), '«Guardado» en la pestaña de Silvana')
    expect(mundo.filas.secciones.find((s) => s.id === 'pag_stands_s01').content.titulo.es).toBe('Stands de Silvana')
    // «Entendido» cierra el aviso y lleva el foco a la banda.
    await clic(boton(aviso, 'Entendido'))
    await dormir(20)
    expect($(mireia, '.op-turno-aviso')).toBe(null)
    expect(document.activeElement).toBe(banda(mireia))
    // Mireia ya no intenta guardar (y no hay 409 en la consola).
    const deMireia = escrituras(mireia)
    await dormir(400)
    expect(escrituras(mireia)).toBe(deMireia)
    expect(errores).toEqual([])
  })

  it('si lo de Mireia no se puede guardar, el aviso lo dice', async () => {
    const { mundo, mireia, silvana } = await dosPersonas(crearMundo(), { mireia: { espera: 60_000 } })
    await escribir(campoConValor(mireia, 'Stands'), 'Stands sin conexión')
    mireia.cliente.fallar(new ErrorPanel({ tipo: 'red', mensaje: 'Sin conexión' }))
    await clic(boton(banda(silvana), 'Editar yo'))
    await clic(boton(ventana(), 'Editar yo'))
    await esperar(() => mundo.turnos.get(`pagina:${STANDS}`).email === SILVANA.email, 'que el turno pase a Silvana')
    await esperar(() => $(mireia, '.op-turno-aviso[role="alert"]'), 'el aviso a Mireia')
    expect($(mireia, '.op-turno-aviso p').textContent).toBe('Silvana ha tomado el turno. Lo último que cambiaste no se ha podido guardar.')
  })

  it('si el ordenador de Mireia no contesta, el turno pasa igual (a los 15 s en la API)', async () => {
    const mundo = crearMundo({ esperaCeder: 500 })
    const { mireia, silvana } = await dosPersonas(mundo)
    // La pestaña de Mireia deja de contestar (sin cerrar: como un ordenador dormido o sin red).
    mireia.cliente.congelar()
    await clic(boton(banda(silvana), 'Editar yo'))
    await clic(boton(ventana(), 'Editar yo'))
    await esperar(() => !soloLectura(silvana), 'que Silvana pueda editar')
    expect(mundo.turnos.get(`pagina:${STANDS}`).email).toBe(SILVANA.email)
  })
})

describe('otros casos (T3.4)', () => {
  it('otra pestaña de la misma persona: «Editar aquí», sin confirmación', async () => {
    const { mundo, mireia, silvana: otra } = await dosPersonas(crearMundo(), { segunda: MIREIA })
    const b = banda(otra)
    expect(b.textContent).toMatch(/Ya estás editando «Stands» en otra pestaña, desde las \d\d:\d\d\. Aquí solo puedes mirarla\./)
    const aqui = boton(b, 'Editar aquí')
    expect(aqui.hasAttribute('aria-haspopup')).toBe(false)
    await clic(aqui)
    expect(ventana()).toBe(null)
    await esperar(() => !soloLectura(otra), 'que la otra pestaña pueda editar')
    expect(mundo.turnos.get(`pagina:${STANDS}`).token).toMatch(/^Mireia-1/)
    await esperar(() => $(otra, '.op-turno-aviso[role="status"]'), 'el aviso')
    expect($(otra, '.op-turno-aviso').textContent).toBe('Ahora editas «Stands» en esta pestaña.')
    await esperar(() => $(mireia, '.op-turno-aviso[role="alert"]'), 'el aviso en la primera pestaña')
    expect($(mireia, '.op-turno-aviso p').textContent).toBe('Has pasado a editar «Stands» en otra pestaña. Lo de aquí ya está guardado.')
    expect(boton(banda(mireia), 'Editar aquí')).toBeTruthy()
  })

  it('el turno queda libre: lo coge sola quien mira, en verde y role="status"', async () => {
    const { mundo, mireia, silvana } = await dosPersonas()
    await cerrar(mireia)
    await esperar(() => !soloLectura(silvana), 'que Silvana coja el turno')
    expect(mundo.turnos.get(`pagina:${STANDS}`).email).toBe(SILVANA.email)
    const verde = $(silvana, '.op-turno--ok')
    expect(verde.getAttribute('role')).toBe('status')
    expect(verde.textContent).toBe('Mireia ha cerrado «Stands». Ahora editas tú.')
    expect(banda(silvana)).toBe(null)
    expect($(silvana, 'button[aria-label^="Deshacer"]')).not.toBe(null)
    expect($$(silvana, '.op-secciones__asa').length).toBeGreaterThan(5)
    await escribir(campoConValor(silvana, 'Stands'), 'Stands libre')
    await esperar(() => estadoGuardado(silvana).includes('Guardado'), '«Guardado»')
    expect(errores).toEqual([])
  })

  it('bloque global: la banda, el solo lectura y «Editar yo»', async () => {
    const mundo = crearMundo()
    const ruta = rutaDe('bloque', { id: BLQ.presupuesto })
    const mireia = await abrir(mundo, MIREIA, { ruta, espera: 60_000 })
    await esperar(() => mundo.turnos.get(`bloque:${BLQ.presupuesto}`)?.email === MIREIA.email, 'que Mireia coja el turno del bloque')
    const silvana = await abrir(mundo, SILVANA, { ruta })
    await esperar(() => banda(silvana), 'la banda del bloque')
    expect(banda(silvana).textContent).toMatch(/Mireia está editando el bloque «Presupuesto» desde las \d\d:\d\d\. Puedes mirarlo, pero no cambiar nada mientras tanto\./)
    expect($(silvana, '.op-cabecera .op-insignia--gris').textContent).toBe('Solo lectura')
    expect($(silvana, 'button[aria-label^="Deshacer"]')).toBe(null)
    expect($(silvana, '.op-previa__finos')).toBe(null)
    expect($(silvana, '#bl-nombre').readOnly).toBe(true)
    expect($(silvana, '.op-solo-lectura__nota').textContent).toBe('Puedes cambiar de pestaña y de idioma para mirar. Para editar, «Editar yo» arriba.')
    await escribir($(silvana, '#bl-nombre'), 'Otro nombre')
    await dormir(200)
    expect(escrituras(silvana)).toBe(0)
    // «Editar yo»: lo pendiente de Mireia se guarda y a ella le sale el aviso.
    await escribir($(mireia, '#bl-nombre'), 'Presupuesto nuevo')
    await clic(boton(banda(silvana), 'Editar yo'))
    expect(ventana().querySelector('h2').textContent).toBe('¿Editar el bloque «Presupuesto» tú?')
    await clic(boton(ventana(), 'Editar yo'))
    await esperar(() => mundo.turnos.get(`bloque:${BLQ.presupuesto}`).email === SILVANA.email, 'que el turno del bloque pase')
    expect(mundo.filas.bloques.find((b) => b.id === BLQ.presupuesto).name).toBe('Presupuesto nuevo')
    await esperar(() => $(mireia, '.op-turno-aviso[role="alert"]'), 'el aviso a Mireia')
    expect($(mireia, '.op-turno-aviso p').textContent).toBe('Silvana ha tomado el turno. Lo tuyo ya está guardado.')
    await esperar(() => !soloLectura(silvana) && $(silvana, '#bl-nombre').value === 'Presupuesto nuevo', 'el bloque al día en la pestaña de Silvana')
    expect($(silvana, '.op-turno-aviso[role="status"]').textContent).toBe('Ahora editas tú el bloque «Presupuesto».')
    expect(errores).toEqual([])
  })
})

describe('contraste (≥ 4,5:1) y tamaño (44 px) de lo nuevo', () => {
  const aHex = (c) => {
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(String(c).trim())
    if (m) return m[4] !== undefined && parseFloat(m[4]) === 0 ? null : `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
    return /^#[0-9a-f]{6}$/i.test(String(c).trim()) ? String(c).trim().toUpperCase() : null
  }
  const fondoDe = (el) => {
    for (let x = el; x && x.nodeType === 1; x = x.parentElement) {
      const c = aHex(getComputedStyle(x).backgroundColor)
      if (c) return c
    }
    return '#FFFFFF'
  }
  const BANDA = (x) => `<div class="op-turno">${x}</div>`
  const CASOS = [
    ['banda: quién edita', BANDA('<p class="op-turno__texto"><strong data-o>Mireia está editando «Stands» desde las 10:42.</strong></p>')],
    ['banda: el resto', BANDA('<p class="op-turno__texto" data-o>Puedes mirarla, pero no cambiar nada mientras tanto.</p>')],
    ['banda: inicial', BANDA('<span class="op-turno__inicial" data-o>M</span>')],
    ['Editar yo (negro)', BANDA('<button data-o class="op-boton op-boton--principal op-turno__boton">Editar yo</button>'), true],
    ['esperando', BANDA('<span data-o aria-disabled="true" class="op-boton op-turno__boton op-turno__boton--espera">Editar yo</span>'), true],
    ['verde: ha cerrado', '<div class="op-turno op-turno--ok"><p class="op-turno__texto"><strong data-o>Mireia ha cerrado «Stands». Ahora editas tú.</strong></p></div>'],
    ['aviso: ha tomado el turno', '<div class="op-turno-aviso"><p data-o>Silvana ha tomado el turno. Lo tuyo ya está guardado.</p></div>'],
    ['aviso: Entendido', '<div class="op-turno-aviso"><button data-o class="op-boton op-turno-aviso__boton">Entendido</button></div>', true],
    ['insignia Solo lectura', '<header class="op-cabecera"><span data-o class="op-insignia op-insignia--gris">Solo lectura</span></header>'],
    ['nota del formulario', '<p class="op-solo-lectura__nota"><span data-o>Puedes cambiar de pestaña, de sección y de idioma para mirar.</span></p>'],
    ['confirmación: puntos', '<div class="op-modal"><div class="op-modal__cuerpo"><ul class="op-turno__puntos"><li data-o>Lo que Mireia tenga a medias se guarda antes.</li></ul></div></div>'],
    ['confirmación: Editar yo', '<div class="op-modal"><div class="op-modal__pie"><button data-o class="op-boton op-boton--principal op-turno__boton">Editar yo</button></div></div>', true],
  ]
  it.each(CASOS)('%s', (_, html, control) => {
    if (!document.getElementById('css-panel')) {
      const s = document.createElement('style')
      s.id = 'css-panel'
      s.textContent = cssPanel
      document.head.append(s)
    }
    const caja = document.createElement('div')
    caja.className = 'op-panel'
    caja.innerHTML = `<div class="op-tarjeta">${html}</div>`
    document.body.append(caja)
    try {
      const o = caja.querySelector('[data-o]')
      const e = getComputedStyle(o)
      const texto = aHex(e.color)
      expect(texto, e.color).not.toBe(null)
      expect(contraste(texto, fondoDe(o)), `${texto} sobre ${fondoDe(o)}`).toBeGreaterThanOrEqual(4.5)
      // Sin transparencia: con opacidad, el contraste real baja.
      for (let x = o; x && x !== caja; x = x.parentElement) expect(['', '1']).toContain(getComputedStyle(x).opacity)
      if (control) expect(parseFloat(e.minHeight), `min-height ${e.minHeight}`).toBeGreaterThanOrEqual(44)
    } finally {
      caja.remove()
    }
  })

  it('en el móvil (dentro del @media del final): «Editar yo» a lo ancho, la frase corta y la confirmación a pantalla entera', () => {
    const movil = cssPanel.slice(cssPanel.lastIndexOf('@media (max-width: 900px)'))
    expect(movil).toMatch(/\.op-turno__boton \{ flex: 1 0 100%;/)
    expect(movil).toMatch(/\.op-turno__largo \{ display: none; \}/)
    const pequeno = cssPanel.slice(cssPanel.lastIndexOf('@media (max-width: 600px)'))
    expect(pequeno).toMatch(/\.op-modal--turno \{ max-width: none; min-height: 100%;/)
  })
})

describe('manual (decisiones 23 y 26): Dos personas a la vez, Editor de página y Bloques globales', () => {
  /** Todo el texto de un apartado (también sus partes y notas), sin marcas. */
  const todo = (a) => JSON.stringify(a).replace(/\*\*/g, '')
  const TECNICISMOS = /\b(API|JSON|token|409|turno de edici[oó]n|pesta[nñ]a del navegador|señal|latido|heartbeat|keepalive|D1|fase\s+\d)\b/i
  it('Dos personas a la vez explica la banda, el solo lectura, «Editar yo», «Editar aquí», el aviso y el turno libre', () => {
    const t = todo(APARTADOS['dos-personas-a-la-vez'])
    for (const x of ['Mireia está editando «Stands» desde las 10:42', 'Solo lectura', 'Editar yo', 'Editar aquí', 'Guardando lo que Mireia tenía a medias…',
      'Ahora editas tú «Stands»', 'Silvana ha tomado el turno. Lo tuyo ya está guardado.', 'Mireia ha cerrado «Stands». Ahora editas tú.',
      'Lo último que cambiaste no se ha podido guardar.', 'Recargar', '15 segundos', 'lector de pantalla']) expect(t).toContain(x)
  })
  it('Editor de página tiene la parte «Si otra persona la está editando» (#solo-lectura) y la insignia', () => {
    const a = APARTADOS['editor-de-pagina']
    expect(hayApartado('editor-de-pagina#solo-lectura')).toBe(true)
    expect(a.partes.find((p) => p.id === 'solo-lectura').titulo).toBe('Si otra persona la está editando')
    expect(todo(a)).toContain('Solo lectura')
    expect(todo(a)).toContain('Editar yo')
  })
  it('Bloques globales y Menú y pie lo dicen y enlazan a Dos personas a la vez', () => {
    for (const clave of ['bloques-globales', 'menu-y-pie']) {
      const t = todo(APARTADOS[clave])
      expect(t).toContain('Solo lectura')
      expect(t).toContain('[[dos-personas-a-la-vez]]')
    }
  })
  it('sin tecnicismos ni jerga en lo nuevo', () => {
    for (const clave of ['dos-personas-a-la-vez', 'editor-de-pagina', 'bloques-globales', 'menu-y-pie']) {
      const t = todo(APARTADOS[clave])
      expect(t, `${clave}: «${t.match(TECNICISMOS)?.[0]}»`).not.toMatch(TECNICISMOS)
    }
    // Ni en las pantallas: los textos del turno.
    const x = textosTurno({ tipo: 'pagina', titulo: 'Stands', turno: { de: { nombre: 'Mireia' }, desde: '2030-03-04T10:42:00.000Z' } })
    expect(JSON.stringify(x)).not.toMatch(TECNICISMOS)
  })
})
