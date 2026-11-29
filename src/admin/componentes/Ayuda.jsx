// Manual dentro del panel (decisión 23; fase 3, parte 6).
// - BotonAyuda: el «?» de la cabecera de cada pantalla (abre el panel lateral)
//   y de las ventanas grandes (abre el manual en otra pestaña).
// - PanelAyuda: el panel lateral, con las reglas de las ventanas del anexo 02 (B.2):
//   el foco entra y no sale con Tab, Esc o ✕ lo cierran y el foco vuelve al «?».
// - Articulo, Marcas, Buscador y Resultados: piezas que comparte con la pantalla «Manual».
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import { vigilanteFondo, cierraConTecla, siguienteFoco } from '../modal.js'
import { APARTADOS, hayApartado, leerDestino, rutaManual, buscarEnManual } from '../manual/indice.js'
import { trocearMarcas, resaltar, palabrasDe, idDe } from '../manual/texto.js'
import { Icono } from './Iconos.jsx'

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Botón «?».
 * @param {{ apartado: string, nombre?: string, enPestana?: boolean }} p
 *   apartado: clave del manual («editor-de-pagina», «paginas#nueva-pagina»…)
 *   nombre: el de la pantalla o la ventana, para el lector de pantalla («Ayuda: Editor de página»)
 *   enPestana: en las ventanas grandes, abre el manual en otra pestaña
 */
export function BotonAyuda({ apartado, nombre, enPestana = false }) {
  const { abrirAyuda } = usePanel()
  if (!apartado || !hayApartado(apartado)) return null
  const titulo = nombre ?? APARTADOS[leerDestino(apartado).clave].titulo
  if (enPestana) {
    return (
      <a className="op-ayuda-boton op-ayuda-boton--fuera" href={rutaManual(apartado)} target="_blank" rel="noopener"
        aria-label={`Ayuda: ${titulo} (se abre en otra pestaña)`} title="Ayuda (en otra pestaña)" data-ayuda={apartado}>
        <span aria-hidden="true">?</span><Icono nombre="fuera" tam={13} />
      </a>
    )
  }
  return (
    <button type="button" className="op-ayuda-boton" aria-label={`Ayuda: ${titulo}`} aria-haspopup="dialog" title="Ayuda"
      data-ayuda={apartado} onClick={(e) => abrirAyuda?.(apartado, e.currentTarget)}>?</button>
  )
}

// ── Texto con marcas ────────────────────────────────────────────────

/** Texto con lo encontrado en lima. */
function Resaltado({ texto, palabras }) {
  if (!palabras?.length) return texto
  return resaltar(texto, palabras).map((t, i) => (t.marca ? <mark key={i} className="op-manual__marca">{t.v}</mark> : <Fragment key={i}>{t.v}</Fragment>))
}

/**
 * Un texto del manual con sus marcas (**negrita**, [[enlace]], {teclas}).
 * @param {{ texto: string, palabras?: string[], alEnlace: (destino: string, e: MouseEvent) => void }} p
 */
export function Marcas({ texto, palabras, alEnlace }) {
  return trocearMarcas(texto).map((p, i) => {
    if (p.t === 'negrita') return <strong key={i}><Resaltado texto={p.v} palabras={palabras} /></strong>
    if (p.t === 'teclas') {
      return (
        <span key={i} className="op-manual__teclas">
          {p.v.map((k, j) => <Fragment key={j}>{j ? <span aria-hidden="true"> + </span> : null}<kbd>{k}</kbd></Fragment>)}
        </span>
      )
    }
    if (p.t === 'enlace') {
      const destino = p.parte ? `${p.a}#${p.parte}` : p.a
      const texto = p.v ?? APARTADOS[p.a]?.titulo ?? p.a
      return (
        <a key={i} href={rutaManual(destino)} data-destino={destino}
          onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); alEnlace(destino, e) }}>
          <Resaltado texto={texto} palabras={palabras} />
        </a>
      )
    }
    return <Fragment key={i}><Resaltado texto={p.v} palabras={palabras} /></Fragment>
  })
}

// ── Un apartado ─────────────────────────────────────────────────────

const H = ({ nivel, children, ...resto }) => {
  const Etiqueta = `h${Math.min(6, nivel)}`
  return <Etiqueta {...resto}>{children}</Etiqueta>
}

/** Las partes de un apartado, en orden (para «En este apartado»). */
export function indiceDe(a) {
  const l = []
  if (a.pasos?.length) l.push({ id: 'como-se-usa', titulo: 'Cómo se usa' })
  if (a.opciones?.length) l.push({ id: 'opciones', titulo: 'Qué hace cada opción' })
  for (const p of a.partes ?? []) l.push({ id: p.id, titulo: p.titulo })
  for (const n of a.notas ?? []) l.push({ id: idDe(n.titulo), titulo: n.titulo })
  if (a.atajos?.length) l.push({ id: 'atajos', titulo: 'Atajos de teclado' })
  if (a.publicar) l.push({ id: 'al-publicar', titulo: 'Qué llega a la web al publicar' })
  return l
}

function Bloque({ b, nivel, p, prefijo, dentro = false }) {
  const id = (x) => `${prefijo}${x}`
  return (
    <>
      {dentro && b.para ? <p className="op-manual__parrafo"><Marcas texto={b.para} {...p} /></p> : null}
      {b.pasos?.length ? (
        <section className="op-manual__seccion" aria-labelledby={id(`t-como-${b.id ?? 'a'}`)} id={dentro ? undefined : id('como-se-usa')}>
          <H nivel={nivel} className="op-manual__h" id={id(`t-como-${b.id ?? 'a'}`)}>Cómo se usa</H>
          <ol className="op-manual__pasos">{b.pasos.map((x, i) => <li key={i}><span><Marcas texto={x} {...p} /></span></li>)}</ol>
        </section>
      ) : null}
      {b.opciones?.length ? (
        <section className="op-manual__seccion" aria-labelledby={id(`t-op-${b.id ?? 'a'}`)} id={dentro ? undefined : id('opciones')}>
          <H nivel={nivel} className="op-manual__h" id={id(`t-op-${b.id ?? 'a'}`)}>{dentro && !b.pasos?.length ? 'Qué hay' : 'Qué hace cada opción'}</H>
          {b.opciones.map((g, i) => (
            <Fragment key={i}>
              {g.titulo ? <H nivel={nivel + 1} className="op-manual__sub">{g.titulo}</H> : null}
              <dl className="op-manual__dl">
                {g.items.map(([n, t], j) => (
                  <div key={j} className="op-manual__opcion">
                    <dt><Marcas texto={n} {...p} /></dt>
                    <dd><Marcas texto={t} {...p} /></dd>
                  </div>
                ))}
              </dl>
            </Fragment>
          ))}
        </section>
      ) : null}
      {b.atajos?.length && dentro ? <Atajos lista={b.atajos} nivel={nivel} p={p} /> : null}
    </>
  )
}

function Atajos({ lista, nivel, p, id, conTitulo = true }) {
  return (
    <section className="op-manual__seccion" id={id}>
      {conTitulo ? <H nivel={nivel} className="op-manual__h">Atajos de teclado</H> : null}
      <table className="op-manual__atajos">
        <thead><tr><th scope="col">Teclas</th><th scope="col">Qué hacen</th></tr></thead>
        <tbody>{lista.map(([k, t], i) => <tr key={i}><td><Marcas texto={k} {...p} /></td><td><Marcas texto={t} {...p} /></td></tr>)}</tbody>
      </table>
    </section>
  )
}

/**
 * Un apartado entero (sin su título, que lo pone quien lo enseña).
 * @param {{ apartado: object, nivel?: number, palabras?: string[], alEnlace: Function, prefijo?: string }} p
 *   prefijo: para los id de las partes cuando hay dos apartados en la misma página (el panel lateral)
 */
export function Articulo({ apartado: a, nivel = 3, palabras, alEnlace, prefijo = '' }) {
  const p = { palabras, alEnlace }
  return (
    <div className="op-manual__cuerpo">
      <p className="op-manual__lead"><Marcas texto={a.para} {...p} /></p>
      <Bloque b={a} nivel={nivel} p={p} prefijo={prefijo} />
      {(a.partes ?? []).map((parte) => (
        <section key={parte.id} id={`${prefijo}${parte.id}`} className="op-manual__parte" aria-labelledby={`${prefijo}t-${parte.id}`} tabIndex={-1}>
          <H nivel={nivel} className="op-manual__h op-manual__h--parte" id={`${prefijo}t-${parte.id}`}><Marcas texto={parte.titulo} {...p} /></H>
          <Bloque b={parte} nivel={nivel + 1} p={p} prefijo={prefijo} dentro />
          {parte.ver ? <p className="op-manual__ver"><Marcas texto={`Ver [[${parte.ver}]].`} {...p} /></p> : null}
        </section>
      ))}
      {(a.notas ?? []).map((n) => (
        <section key={n.titulo} id={`${prefijo}${idDe(n.titulo)}`} className="op-manual__seccion" aria-labelledby={`${prefijo}t-${idDe(n.titulo)}`}>
          <H nivel={nivel} className="op-manual__h" id={`${prefijo}t-${idDe(n.titulo)}`}><Marcas texto={n.titulo} {...p} /></H>
          <p className="op-manual__parrafo"><Marcas texto={n.texto} {...p} /></p>
        </section>
      ))}
      {a.atajos?.length ? <Atajos lista={a.atajos} nivel={nivel} p={p} id={`${prefijo}atajos`} /> : null}
      {a.publicar ? (
        <section className="op-manual__seccion" id={`${prefijo}al-publicar`} aria-labelledby={`${prefijo}t-al-publicar`}>
          <H nivel={nivel} className="op-manual__h" id={`${prefijo}t-al-publicar`}>Qué llega a la web al publicar</H>
          <div className="op-manual__publicar">
            <div className="op-manual__pub op-manual__pub--si">
              <H nivel={nivel + 1} className="op-manual__pub-t"><Icono nombre="ok" tam={18} />Llega</H>
              <ul>{a.publicar.llega.map((x, i) => <li key={i}><Marcas texto={x} {...p} /></li>)}</ul>
            </div>
            <div className="op-manual__pub op-manual__pub--no">
              <H nivel={nivel + 1} className="op-manual__pub-t"><Icono nombre="cerrar" tam={18} />No llega</H>
              <ul>{a.publicar.noLlega.map((x, i) => <li key={i}><Marcas texto={x} {...p} /></li>)}</ul>
            </div>
          </div>
        </section>
      ) : null}
      {(a.noDisponible ?? []).map((n) => (
        <div key={n.titulo} className="op-manual__nodisp" role="note">
          <Icono nombre="reloj" tam={22} />
          <p><strong><Marcas texto={n.titulo} {...p} />: todavía no está disponible</strong><span><Marcas texto={n.texto} {...p} /></span></p>
        </div>
      ))}
      {a.relacionado?.length ? (
        <section className="op-manual__seccion" aria-labelledby={`${prefijo}t-rel`}>
          <H nivel={nivel} className="op-manual__h" id={`${prefijo}t-rel`}>Relacionado</H>
          <ul className="op-manual__rel">{a.relacionado.map((c) => <li key={c}><Marcas texto={`[[${c}]]`} {...p} /></li>)}</ul>
        </section>
      ) : null}
    </div>
  )
}

// ── Buscador ────────────────────────────────────────────────────────

/** Campo «Buscar en el manual». */
export function Buscador({ valor, alCambiar, alBajar, campoRef, grande = false, atajo = false, id: idDado }) {
  const id = useId()
  const idCampo = idDado ?? `${id}-q`
  return (
    <div className={`op-manual__buscar${grande ? ' op-manual__buscar--grande' : ''}`} role="search">
      <label className="op-oculto" htmlFor={idCampo}>Buscar en el manual</label>
      <Icono nombre="lupa" tam={18} />
      <input ref={campoRef} id={idCampo} type="search" className="op-entrada op-manual__campo" value={valor} autoComplete="off" spellCheck={false}
        placeholder={grande ? 'Buscar: «aire», «ocultar una sección», «idioma»…' : 'Buscar en el manual'}
        aria-keyshortcuts={atajo ? '/' : undefined}
        onChange={(e) => alCambiar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && alBajar) { e.preventDefault(); alBajar() }
          if (e.key === 'Escape' && valor) { e.preventDefault(); e.stopPropagation(); alCambiar('') }
        }} />
      {valor ? (
        <button type="button" className="op-manual__borrar" aria-label="Borrar la búsqueda" onClick={() => { alCambiar(''); campoRef?.current?.focus() }}>
          <Icono nombre="cerrar" tam={16} />
        </button>
      ) : atajo ? <kbd className="op-manual__atajo" aria-hidden="true">/</kbd> : null}
    </div>
  )
}

/**
 * Resultados de una búsqueda.
 * @param {{ consulta: string, alElegir: (destino: string, consulta: string) => void, listaRef?: object }} p
 */
export function Resultados({ consulta, alElegir, listaRef }) {
  const resultados = useMemo(() => buscarEnManual(consulta), [consulta])
  const palabras = useMemo(() => palabrasDe(consulta), [consulta])
  const n = resultados.length
  const mover = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const enlaces = [...(listaRef?.current?.querySelectorAll('a') ?? [])]
    const i = enlaces.indexOf(document.activeElement)
    const j = e.key === 'ArrowDown' ? Math.min(enlaces.length - 1, i + 1) : i - 1
    e.preventDefault()
    if (j < 0) document.querySelector('.op-manual__campo')?.focus()
    else enlaces[j]?.focus()
  }
  return (
    <div className="op-manual__resultados">
      <p className="op-manual__cuenta" role="status">
        {palabras.length === 0 ? 'Escribe al menos dos letras.' : n === 0 ? `No hay nada con «${consulta.trim()}». Prueba con otra palabra.` : n === 1 ? '1 apartado' : `${n} apartados`}
      </p>
      {n ? (
        <ul ref={listaRef} className="op-manual__lista-res" onKeyDown={mover}>
          {resultados.map((r) => {
            const destino = r.parte ? `${r.clave}#${r.parte}` : r.clave
            return (
              <li key={r.clave}>
                <a href={rutaManual(destino, { buscar: consulta.trim() })} className="op-manual__res"
                  onClick={(e) => { if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); alElegir(destino, consulta.trim()) }}>
                  <span className="op-manual__res-g">{r.grupo}</span>
                  <span className="op-manual__res-t"><Resaltado texto={r.titulo} palabras={palabras} /></span>
                  {r.extracto ? <span className="op-manual__res-x"><Resaltado texto={r.extracto} palabras={palabras} /></span> : null}
                </a>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

/** Lleva la vista a una parte de un apartado (#parte) dentro de un contenedor. */
export function irAParte(raiz, id) {
  if (!raiz || !id) return false
  const el = raiz.querySelector(`[id="${CSS.escape(id)}"]`)
  if (!el) return false
  el.scrollIntoView?.({ block: 'start' })
  return true
}

// ── Panel lateral ───────────────────────────────────────────────────

/**
 * El panel lateral del «?».
 * @param {{ destino: string, alCerrar: () => void }} p
 */
export function PanelAyuda({ destino: inicial, alCerrar }) {
  const id = useId()
  const caja = useRef(null)
  const cuerpo = useRef(null)
  const titulo = useRef(null)
  const campo = useRef(null)
  const lista = useRef(null)
  const vigilante = useRef(vigilanteFondo())
  const cerrar = useRef(alCerrar)
  cerrar.current = alCerrar
  const [destino, setDestino] = useState(inicial)
  const [consulta, setConsulta] = useState('')
  const [resaltar, setResaltar] = useState([])
  const { clave, parte } = leerDestino(destino)
  const apartado = APARTADOS[clave]

  // Foco dentro, Tab sin salir y Esc cierra; al cerrar, el foco vuelve al «?».
  useEffect(() => {
    const anterior = document.activeElement
    titulo.current?.focus()
    const alTeclear = (e) => {
      if (cierraConTecla(e.key)) {
        // Esc en el buscador con texto borra la búsqueda (lo hace el propio campo).
        if (e.target?.matches?.('input[type="search"]') && e.target.value) return
        e.preventDefault(); e.stopPropagation(); cerrar.current?.(); return
      }
      if (e.key !== 'Tab' || !caja.current) return
      const enfocables = [...caja.current.querySelectorAll(ENFOCABLES)]
      const i = siguienteFoco(enfocables.indexOf(document.activeElement), enfocables.length, e.shiftKey)
      if (i >= 0) { e.preventDefault(); enfocables[i].focus() }
    }
    document.addEventListener('keydown', alTeclear, true)
    document.body.classList.add('op-con-ayuda')
    return () => {
      document.removeEventListener('keydown', alTeclear, true)
      document.body.classList.remove('op-con-ayuda')
      if (anterior && typeof anterior.focus === 'function' && document.contains(anterior)) anterior.focus()
    }
  }, [])

  // Al cambiar de apartado: arriba del todo (o a su parte) y el foco en el título.
  const primera = useRef(true)
  useEffect(() => {
    if (consulta) return
    const c = cuerpo.current
    if (c) c.scrollTop = 0
    if (parte) irAParte(c, `ay-${parte}`)
    if (primera.current) { primera.current = false; return }
    titulo.current?.focus()
  }, [destino]) // eslint-disable-line react-hooks/exhaustive-deps

  const abrir = (d, palabras = []) => { setConsulta(''); setResaltar(palabras); setDestino(d) }

  return (
    <div className="op-ayuda-fondo"
      onMouseDown={(e) => vigilante.current.abajo(e.target === e.currentTarget)}
      onMouseUp={(e) => { if (vigilante.current.arriba(e.target === e.currentTarget)) alCerrar() }}>
      <aside ref={caja} className="op-ayuda-panel" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
        <div className="op-ayuda-panel__cabecera">
          <div className="op-ayuda-panel__titulos">
            <p className="op-ayuda-panel__eti"><Icono nombre="manual" tam={14} />{consulta ? 'Manual' : `Manual · ${apartado?.grupo ?? ''}`}</p>
            <h2 ref={titulo} id={`${id}-t`} className="op-ayuda-panel__titulo" tabIndex={-1}>{consulta ? 'Buscar' : (apartado?.titulo ?? 'Manual')}</h2>
          </div>
          <button type="button" className="op-boton op-boton--icono op-ayuda-panel__cerrar" aria-label="Cerrar la ayuda (Esc)" onClick={alCerrar}>
            <Icono nombre="cerrar" tam={20} />
          </button>
        </div>
        <div className="op-ayuda-panel__buscar">
          <Buscador valor={consulta} campoRef={campo} alCambiar={setConsulta}
            alBajar={() => lista.current?.querySelector('a')?.focus()} />
        </div>
        <div ref={cuerpo} className="op-ayuda-panel__cuerpo op-manual">
          {consulta ? (
            <Resultados consulta={consulta} listaRef={lista} alElegir={(d, q) => abrir(d, palabrasDe(q))} />
          ) : apartado ? (
            <>
              {resaltar.length ? (
                <p className="op-manual__resaltando">
                  <span>Resaltado: <mark className="op-manual__marca">{resaltar.join(' ')}</mark></span>
                  <button type="button" className="op-boton op-boton--pequeno" onClick={() => setResaltar([])}>Quitar</button>
                </p>
              ) : null}
              <Articulo apartado={apartado} nivel={3} palabras={resaltar} prefijo="ay-" alEnlace={(d) => abrir(d)} />
            </>
          ) : <p>Este apartado no existe.</p>}
        </div>
        <div className="op-ayuda-panel__pie">
          <a className="op-boton op-boton--principal" href={rutaManual(consulta ? '' : destino)} target="_blank" rel="noopener">
            Abrir el manual completo<Icono nombre="fuera" tam={16} /><span className="op-oculto"> (se abre en otra pestaña)</span>
          </a>
          <span className="op-ayuda-panel__nota" aria-hidden="true"><kbd>Esc</kbd> cierra</span>
        </div>
      </aside>
    </div>
  )
}
