// Editor de texto con botones (fase 3, parte 4) para los campos «rico» y
// «rico_largo» (§5.1). Sustituye a la caja de HTML.
//
// - «rico»: Negrita, Cursiva y Enlace. «rico_largo»: además, Título H2 y H3,
//   listas con viñetas y numeradas, Cita, Salto de línea e Imagen. En Legal,
//   el botón «Marcador» inserta {{titulares}}, {{correo}}, {{tabla_cookies}} y
//   {{fecha_actualizacion}} como fichas que no se pueden romper al escribir.
// - Las órdenes cambian el DOM directamente (editor/dom.js, sin execCommand) y
//   lo que se guarda sale siempre del saneador (editor/html.js → desdeEditor):
//   el mismo HTML de §5.1 que la API vuelve a sanear.
// - Escribir cambia la vista previa al momento y cada pausa es un paso de
//   deshacer (el historial de la pantalla, 1,5 s); cada botón es un paso. El
//   deshacer propio de la caja no se usa: Ctrl+Z va siempre al del editor. En
//   las pantallas con Guardar (Legal), la caja tiene su propio historial.
// - Pegar desde Word, Google Docs o una web se limpia al momento con el saneador.
// - Accesible: barra con role="toolbar" y flechas, botones de 44 px con nombre
//   y aria-pressed, ventana del enlace con las reglas del anexo B.2 y todo con el teclado.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { AYUDA_VENTANA } from '../manual/indice.js'
import Modal from './Modal.jsx'
import CambiarImagen, { altDe } from './CambiarImagen.jsx'
import { TECLA } from './Edicion.jsx'
import * as dom from '../editor/dom.js'
import {
  aEditor, desdeEditor, limpiarPegado, htmlFicha, MARCADORES, hrefDe, datosDeHref, describirHref, TIPOS_ENLACE_TEXTO,
} from '../editor/html.js'
import { crearHistorial } from '../historial.js'
import { urlArchivo, varianteSrc } from '../../shared/images.js'

// Formatos que la caja no admite: el navegador no los aplica (menú contextual, teclado del móvil…).
const NO_ADMITIDOS = new Set([
  'formatUnderline', 'formatStrikeThrough', 'formatSuperscript', 'formatSubscript', 'formatJustifyFull', 'formatJustifyCenter',
  'formatJustifyRight', 'formatJustifyLeft', 'formatIndent', 'formatOutdent', 'formatRemove', 'formatSetBlockTextDirection',
  'formatSetInlineTextDirection', 'formatBackColor', 'formatFontColor', 'formatFontName', 'insertHorizontalRule',
])

const ICONOS = {
  negrita: <span className="op-et__letra op-et__letra--b" aria-hidden="true">B</span>,
  cursiva: <span className="op-et__letra op-et__letra--i" aria-hidden="true">I</span>,
  enlace: <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></svg>,
  h2: <span className="op-et__letra" aria-hidden="true">H2</span>,
  h3: <span className="op-et__letra" aria-hidden="true">H3</span>,
  ul: <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1.3" /><circle cx="4.5" cy="12" r="1.3" /><circle cx="4.5" cy="18" r="1.3" /></svg>,
  ol: <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 4.5h1.5V9M3.5 9h3M3.5 13.2a1.4 1.4 0 0 1 2.7.4c0 .9-2.7 2.1-2.7 3.4h2.9" /></svg>,
  cita: <span className="op-et__letra op-et__letra--cita" aria-hidden="true">“</span>,
  salto: <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M19 5v6a3 3 0 0 1-3 3H6" /><path d="m9 10-4 4 4 4" /></svg>,
  imagen: <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="m4 18 5.5-5.5 4 4 2.5-2.5 4 4" /></svg>,
  marcador: <span className="op-et__letra" aria-hidden="true">{'{ }'}</span>,
}

/** Botones de cada perfil, en orden (los grupos se separan con una raya). */
function botonesDe(perfil, marcadores) {
  const b = [
    { clave: 'negrita', nombre: 'Negrita', atajo: 'B', pulsado: (e) => e.negrita, grupo: 1 },
    { clave: 'cursiva', nombre: 'Cursiva', atajo: 'I', pulsado: (e) => e.cursiva, grupo: 1 },
    { clave: 'enlace', nombre: 'Enlace', atajo: 'K', pulsado: (e) => Boolean(e.enlace), grupo: 1 },
  ]
  if (perfil === 'rico_largo') {
    b.push(
      { clave: 'h2', nombre: 'Título (H2)', pulsado: (e) => e.bloque === 'h2', grupo: 2 },
      { clave: 'h3', nombre: 'Subtítulo (H3)', pulsado: (e) => e.bloque === 'h3', grupo: 2 },
      { clave: 'ul', nombre: 'Lista con viñetas', pulsado: (e) => e.lista === 'ul', grupo: 3 },
      { clave: 'ol', nombre: 'Lista numerada', pulsado: (e) => e.lista === 'ol', grupo: 3 },
      { clave: 'cita', nombre: 'Cita', pulsado: (e) => e.bloque === 'blockquote', grupo: 3 },
      { clave: 'salto', nombre: 'Salto de línea', atajoTexto: 'Mayús+Intro', grupo: 4 },
      { clave: 'imagen', nombre: 'Imagen', grupo: 4 },
    )
  }
  if (marcadores) b.push({ clave: 'marcador', nombre: 'Insertar marcador', menu: true, grupo: 5 })
  return b
}

/**
 * @param {object} p
 * @param {string} p.id                       id de la caja editable
 * @param {string} p.idEtiqueta               id del texto que la nombra
 * @param {string} p.nombre                   nombre del campo («Párrafos»), para la barra
 * @param {string} p.valor                    HTML guardado en este idioma
 * @param {(html: string, o?: { etiqueta: string, paso: boolean }) => void} p.alCambiar
 * @param {'rico'|'rico_largo'} p.perfil
 * @param {boolean} [p.marcadores]            botón «Marcador» (Legal)
 * @param {boolean} [p.historialPropio]       sin historial de pantalla (Legal): la caja lleva el suyo
 * @param {object} [p.referencias]            { paginas, medios, anadirMedio, recargarMedios }
 * @param {string} [p.idioma]
 * @param {string} [p.donde]                  «Stands › 3. Texto» (título de la ventana de la imagen)
 * @param {string} [p.describe]               aria-describedby (ayuda y errores)
 * @param {boolean} [p.invalido]
 * @param {string} [p.marcador]               texto de ayuda si está vacío
 */
export default function EditorTexto({
  id, idEtiqueta, nombre, valor, alCambiar, perfil = 'rico', marcadores = false, historialPropio = false,
  referencias = {}, idioma = 'es', donde, describe, invalido, marcador, soloLectura = null,
}) {
  const caja = useRef(null)
  const envoltorio = useRef(null)
  const ultimo = useRef(null) // último HTML emitido o puesto en la caja
  const seleccion = useRef(null) // { ini, fin } de la última selección dentro de la caja
  const arrastreInterno = useRef(false)
  const [estado, setEstado] = useState(() => dom.estado(null, null))
  const [vacio, setVacio] = useState(!String(valor ?? '').replace(/<[^>]*>/g, '').trim())
  const [ventana, setVentana] = useState(null) // { tipo: 'enlace' | 'imagen', … }
  const [aviso, setAviso] = useState(null)
  const elegida = useRef(undefined) // la foto elegida en «Cambiar imagen» (se inserta al cerrar)
  const alCambiarRef = useRef(alCambiar)
  alCambiarRef.current = alCambiar
  const idAviso = useId()

  // Historial propio (pantallas con Guardar): cada pausa al escribir es un paso.
  const propio = useMemo(() => (historialPropio ? crearHistorial() : null), [historialPropio])

  /** Pone en la caja un HTML (al abrir, al deshacer o al cambiar de fuera). */
  const pintar = useCallback((html) => {
    if (!caja.current) return
    const raiz = caja.current
    const enfocada = raiz.ownerDocument.activeElement === raiz
    raiz.innerHTML = aEditor(html, { marcadores })
    ultimo.current = html ?? ''
    setVacio(!raiz.textContent.trim() && !raiz.querySelector('img, [data-marcador]'))
    // Si se está escribiendo (p. ej. al deshacer), el cursor se queda más o menos donde estaba.
    if (enfocada && seleccion.current) {
      const sel = raiz.ownerDocument.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(dom.rangoDe(raiz, seleccion.current))
    }
  }, [marcadores])

  // Al abrir y cuando el valor cambia desde fuera (deshacer, recargar, otro idioma…).
  useEffect(() => {
    const v = valor ?? ''
    if (v !== ultimo.current) pintar(v)
  }, [valor, pintar])

  /** Lee la caja, sanea y avisa si ha cambiado. */
  const emitir = useCallback((o) => {
    if (!caja.current) return
    const html = desdeEditor(caja.current, { perfil, marcadores })
    setVacio(!caja.current.textContent.trim() && !caja.current.querySelector('img, [data-marcador]'))
    if (html === ultimo.current) return
    const antes = ultimo.current
    ultimo.current = html
    if (propio) {
      propio.valor({
        clave: 'texto', antes, despues: html, etiqueta: o?.etiqueta ?? 'Escribir', agrupar: !o?.paso,
        aplicar: (v) => { pintar(v); alCambiarRef.current(v) },
      })
    }
    alCambiarRef.current(html, o)
  }, [perfil, marcadores, propio, pintar])

  // ── Selección ────────────────────────────────────────────────────
  const rangoActual = () => {
    const raiz = caja.current
    const sel = raiz?.ownerDocument.getSelection()
    if (sel?.rangeCount && raiz.contains(sel.getRangeAt(0).startContainer)) return sel.getRangeAt(0)
    if (seleccion.current) return dom.rangoDe(raiz, seleccion.current)
    // Sin selección: al final del texto.
    const r = raiz.ownerDocument.createRange()
    r.selectNodeContents(raiz.lastElementChild ?? raiz)
    r.collapse(false)
    return r
  }
  const ponerSeleccion = (r) => {
    const sel = caja.current?.ownerDocument.getSelection()
    if (!sel || !r) return
    sel.removeAllRanges()
    sel.addRange(r)
    seleccion.current = dom.posiciones(caja.current, r)
    setEstado(dom.estado(caja.current, r))
  }

  useEffect(() => {
    const doc = caja.current?.ownerDocument
    if (!doc) return undefined
    const alCambiarSeleccion = () => {
      const sel = doc.getSelection()
      if (!sel?.rangeCount || !caja.current) return
      const r = sel.getRangeAt(0)
      if (!caja.current.contains(r.startContainer)) return
      seleccion.current = dom.posiciones(caja.current, r)
      setEstado(dom.estado(caja.current, r))
    }
    doc.addEventListener('selectionchange', alCambiarSeleccion)
    return () => doc.removeEventListener('selectionchange', alCambiarSeleccion)
  }, [])

  // ── Órdenes ──────────────────────────────────────────────────────
  /** Ejecuta una orden sobre la selección y la apunta como un paso. */
  const aplicar = (fn, etiqueta) => {
    const raiz = caja.current
    if (!raiz) return
    const r = fn(raiz, rangoActual())
    raiz.focus({ preventScroll: true })
    if (r) ponerSeleccion(r)
    emitir({ etiqueta, paso: true })
  }

  const ordenes = {
    negrita: () => aplicar((raiz, r) => dom.alternarEnLinea(raiz, r, 'strong'), 'Negrita'),
    cursiva: () => aplicar((raiz, r) => dom.alternarEnLinea(raiz, r, 'em'), 'Cursiva'),
    h2: () => aplicar((raiz, r) => dom.ponerBloque(raiz, r, 'h2'), 'Título'),
    h3: () => aplicar((raiz, r) => dom.ponerBloque(raiz, r, 'h3'), 'Subtítulo'),
    cita: () => aplicar((raiz, r) => dom.ponerBloque(raiz, r, 'blockquote'), 'Cita'),
    ul: () => aplicar((raiz, r) => dom.alternarLista(raiz, r, 'ul'), 'Lista con viñetas'),
    ol: () => aplicar((raiz, r) => dom.alternarLista(raiz, r, 'ol'), 'Lista numerada'),
    salto: () => aplicar((raiz, r) => dom.insertar(raiz, r, raiz.ownerDocument.createElement('br')), 'Salto de línea'),
    enlace: () => abrirEnlace(),
    imagen: () => {
      seleccion.current = dom.posiciones(caja.current, rangoActual())
      elegida.current = undefined
      setVentana({ tipo: 'imagen', elegida: undefined })
    },
  }

  const insertarMarcador = (clave) => {
    const plantilla = caja.current.ownerDocument.createElement('template')
    plantilla.innerHTML = htmlFicha(clave)
    const ficha = plantilla.content.firstChild
    volverACaja()
    aplicar((raiz, r) => dom.insertar(raiz, r, ficha), `Marcador «${MARCADORES.find((m) => m.clave === clave)?.etiqueta}»`)
  }

  // ── Enlace ───────────────────────────────────────────────────────
  function abrirEnlace() {
    const raiz = caja.current
    const r = rangoActual()
    seleccion.current = dom.posiciones(raiz, r)
    const e = dom.estado(raiz, r)
    const a = e.enlace
    const conTexto = !r.collapsed || Boolean(a)
    setVentana({
      tipo: 'enlace',
      existente: a ? { href: a.getAttribute('href'), texto: a.textContent } : null,
      pideTexto: !conTexto,
      datos: a ? datosDeHref(a.getAttribute('href')) : { tipo: 'pagina', page_id: '', ancla: '', url: '' },
    })
  }

  /** Tras cerrar una ventana: el foco vuelve a la caja y la selección, a donde estaba. */
  const volverACaja = () => {
    const raiz = caja.current
    if (!raiz) return null
    raiz.focus({ preventScroll: true })
    if (seleccion.current) ponerSeleccion(dom.rangoDe(raiz, seleccion.current))
    return raiz
  }

  /** El enlace en el que está el cursor (tras volver de la ventana). */
  const enlaceEnSeleccion = () => dom.estado(caja.current, dom.rangoDe(caja.current, seleccion.current ?? { ini: 0, fin: 0 })).enlace

  const guardarEnlace = ({ href, texto }) => {
    const existente = ventana?.existente
    setVentana(null)
    // Se espera a que la ventana se cierre (devuelve el foco) para volver a la caja.
    setTimeout(() => {
      if (!volverACaja()) return
      if (existente) {
        const a = enlaceEnSeleccion()
        if (a) { aplicar((rz) => dom.cambiarEnlace(rz, a, href, texto), 'Cambiar enlace'); return }
      }
      aplicar((rz, r) => dom.ponerEnlace(rz, r, href, texto), 'Enlace')
    }, 0)
  }

  const quitarEnlace = () => {
    setVentana(null)
    setTimeout(() => {
      if (!volverACaja()) return
      const a = enlaceEnSeleccion()
      if (a) aplicar((rz) => dom.quitarEnlace(rz, a), 'Quitar enlace')
    }, 0)
  }

  // ── Imagen ───────────────────────────────────────────────────────
  const insertarImagen = (idMedio) => {
    const medio = (referencias.medios ?? []).find((m) => m.id === idMedio)
    const v = medio ? varianteSrc(medio) : null
    const src = v ? urlArchivo(v.key, '') : null
    setVentana(null)
    if (!src) return
    const alt = altDe(medio, idioma)
    setTimeout(() => {
      const raiz = volverACaja()
      if (!raiz) return
      const img = raiz.ownerDocument.createElement('img')
      img.setAttribute('src', src)
      img.setAttribute('alt', alt)
      aplicar((rz, r) => dom.insertar(rz, r, img), 'Imagen')
      if (!alt) setAviso('La foto no tiene texto alternativo: escríbelo en Medios (la web lo tomará de allí).')
    }, 0)
  }

  // ── Teclado, pegar y soltar ──────────────────────────────────────
  const deshacerPropio = (sentido) => {
    if (!propio) return
    if (sentido === 'deshacer') propio.deshacer()
    else propio.rehacer()
  }

  const alPulsar = (e) => {
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey
    if (!mod) return
    const k = e.key.toLowerCase()
    if (k === 'b' && !e.shiftKey) { e.preventDefault(); ordenes.negrita(); return }
    if (k === 'i' && !e.shiftKey) { e.preventDefault(); ordenes.cursiva(); return }
    if (k === 'k' && !e.shiftKey) { e.preventDefault(); abrirEnlace(); return }
    if (k === 'u') { e.preventDefault(); return } // subrayado: no se admite
    const sentido = k === 'z' ? (e.shiftKey ? 'rehacer' : 'deshacer') : k === 'y' && !e.shiftKey ? 'rehacer' : null
    if (sentido) {
      // Nunca el deshacer propio del navegador: el del editor (o el de la caja, en Legal).
      e.preventDefault()
      emitir() // lo último escrito entra antes de deshacer
      if (propio) { e.stopPropagation(); deshacerPropio(sentido) }
    }
  }

  const alAntesDeEscribir = (e) => {
    const t = e.inputType
    if (NO_ADMITIDOS.has(t)) { e.preventDefault(); return }
    if (t === 'formatBold') { e.preventDefault(); ordenes.negrita(); return }
    if (t === 'formatItalic') { e.preventDefault(); ordenes.cursiva(); return }
    if (t === 'historyUndo' || t === 'historyRedo') {
      e.preventDefault()
      if (propio) deshacerPropio(t === 'historyUndo' ? 'deshacer' : 'rehacer')
      return
    }
    // Títulos, listas o citas en un campo «rico» (no los tiene): no.
    if (perfil === 'rico' && (t === 'insertOrderedList' || t === 'insertUnorderedList' || t === 'formatBlock')) e.preventDefault()
  }

  // «beforeinput» del navegador (el onBeforeInput de React no trae inputType).
  const antesRef = useRef(alAntesDeEscribir)
  antesRef.current = alAntesDeEscribir
  useEffect(() => {
    const c = caja.current
    if (!c) return undefined
    const f = (e) => antesRef.current(e)
    c.addEventListener('beforeinput', f)
    return () => c.removeEventListener('beforeinput', f)
  }, [])

  const pegar = (datos, r) => {
    const raiz = caja.current
    const { html, imagenesQuitadas } = limpiarPegado(datos, { perfil, marcadores, documento: raiz.ownerDocument })
    const plantilla = raiz.ownerDocument.createElement('template')
    plantilla.innerHTML = html
    const fin = dom.insertarFragmento(raiz, r, plantilla.content)
    ponerSeleccion(fin)
    emitir({ etiqueta: 'Pegar', paso: true })
    setAviso(imagenesQuitadas
      ? `Se ${imagenesQuitadas === 1 ? 'ha quitado una imagen' : `han quitado ${imagenesQuitadas} imágenes`} de lo pegado. ${perfil === 'rico_largo' ? 'Súbela con el botón Imagen.' : 'Este texto no admite imágenes.'}`
      : null)
  }

  const alPegar = (e) => {
    const cd = e.clipboardData
    if (!cd) return
    e.preventDefault()
    pegar({ html: cd.getData('text/html'), texto: cd.getData('text/plain') }, rangoActual())
  }

  const alSoltar = (e) => {
    if (arrastreInterno.current) { arrastreInterno.current = false; return } // mover texto dentro de la caja: lo hace el navegador
    const dt = e.dataTransfer
    if (!dt) return
    e.preventDefault()
    if (dt.files?.length) {
      setAviso(perfil === 'rico_largo' ? 'Para poner una foto en el texto, usa el botón Imagen.' : 'Este texto no admite imágenes.')
      return
    }
    const doc = caja.current.ownerDocument
    const r = doc.caretRangeFromPoint?.(e.clientX, e.clientY) ?? rangoActual()
    pegar({ html: dt.getData('text/html'), texto: dt.getData('text/plain') }, r)
  }

  // Al salir del editor, la caja vuelve a dibujarse con lo guardado (quita los restos del navegador).
  const alSalir = (e) => {
    if (envoltorio.current?.contains(e.relatedTarget)) return
    emitir()
    if (caja.current && ultimo.current !== null && !ventana) {
      const p = seleccion.current
      pintar(ultimo.current)
      seleccion.current = p
    }
  }

  const botones = botonesDe(perfil, marcadores)
  const idCaja = id
  return (
    <div className={`op-et${invalido ? ' op-et--invalido' : ''}`} ref={envoltorio} onBlur={alSalir}>
      {/* Solo lectura (turno de edición): sin botones; la caja se lee y se recorre, pero no cambia. */}
      {soloLectura ? null : (
        <BarraHerramientas botones={botones} estado={estado} controla={idCaja} nombre={nombre}
          alPulsar={(clave) => ordenes[clave]?.()} alMarcador={insertarMarcador} />
      )}
      <div
        ref={caja}
        id={idCaja}
        className={`op-et__caja op-et__caja--${perfil === 'rico_largo' ? 'largo' : 'corto'}${vacio ? ' op-et__caja--vacia' : ''}`}
        contentEditable={!soloLectura}
        suppressContentEditableWarning
        tabIndex={soloLectura ? 0 : undefined}
        role="textbox"
        aria-multiline="true"
        aria-readonly={soloLectura ? true : undefined}
        aria-labelledby={idEtiqueta}
        aria-describedby={[describe, aviso ? idAviso : null, soloLectura?.idFrase].filter(Boolean).join(' ') || undefined}
        aria-invalid={invalido || undefined}
        data-placeholder={marcador || 'Escribe aquí…'}
        spellCheck
        onInput={() => emitir()}
        onKeyDown={alPulsar}
        onPaste={alPegar}
        onDragStart={() => { arrastreInterno.current = true }}
        onDragEnd={() => { arrastreInterno.current = false }}
        onDrop={alSoltar}
        onFocus={() => {
          if (caja.current && !caja.current.firstChild) pintar('')
          // Intro crea párrafos (<p>) y no <div> (solo cambia cómo escribe el navegador; lo guardado pasa igual por el saneador).
          try { caja.current?.ownerDocument.execCommand?.('defaultParagraphSeparator', false, 'p') } catch { /* sin soporte */ }
        }}
      />
      {aviso ? (
        <p className="op-et__aviso" id={idAviso} role="status">
          {aviso} <button type="button" className="op-boton op-boton--mini" onClick={() => setAviso(null)}>Entendido</button>
        </p>
      ) : null}
      {ventana?.tipo === 'enlace' ? (
        <VentanaEnlace inicial={ventana} paginas={referencias.paginas ?? []} alCerrar={() => setVentana(null)}
          alGuardar={guardarEnlace} alQuitar={quitarEnlace} />
      ) : null}
      {ventana?.tipo === 'imagen' ? (
        <CambiarImagen
          campo={{ tipo: 'medio', obligatorio: true }}
          valor={ventana.elegida}
          alCambiar={(v) => { elegida.current = v; setVentana((w) => (w ? { ...w, elegida: v } : w)) }}
          alCerrar={() => { const v = elegida.current; elegida.current = undefined; if (v) insertarImagen(v); else setVentana(null) }}
          donde={[donde, nombre].filter(Boolean).join(' › ')}
          proporciones={{ recorta: false, nota: 'Dentro del texto, la foto se ve entera, a todo el ancho de la columna de lectura.' }}
          referencias={referencias}
          idioma={idioma}
        />
      ) : null}
    </div>
  )
}

/** Barra de herramientas: role="toolbar", un solo botón en el orden del Tab y las flechas para moverse. */
function BarraHerramientas({ botones, estado, controla, nombre, alPulsar, alMarcador }) {
  const [activo, setActivo] = useState(0)
  const [menu, setMenu] = useState(false)
  const barra = useRef(null)
  const lista = () => [...(barra.current?.querySelectorAll(':scope > .op-et__grupo > button, :scope > .op-et__grupo > .op-et__menu > button') ?? [])]

  const mover = (e) => {
    const bs = lista()
    const i = bs.indexOf(e.target)
    if (i === -1) return
    let n = null
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % bs.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + bs.length) % bs.length
    else if (e.key === 'Home') n = 0
    else if (e.key === 'End') n = bs.length - 1
    if (n === null) return
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.getAttribute('aria-haspopup')) return
    e.preventDefault()
    setActivo(n)
    bs[n].focus()
  }

  let indice = -1
  const grupos = []
  for (const b of botones) {
    if (!grupos.length || grupos.at(-1).grupo !== b.grupo) grupos.push({ grupo: b.grupo, botones: [] })
    grupos.at(-1).botones.push(b)
  }
  return (
    <div className="op-et__barra" role="toolbar" aria-label={`Formato de «${nombre}»`} aria-controls={controla} ref={barra} onKeyDown={mover}>
      {grupos.map((g) => (
        <div key={g.grupo} className="op-et__grupo">
          {g.botones.map((b) => {
            indice += 1
            const i = indice
            const atajo = b.atajo ? `${TECLA}+${b.atajo}` : b.atajoTexto
            const comun = {
              type: 'button',
              className: 'op-boton op-boton--icono op-et__boton',
              tabIndex: i === activo ? 0 : -1,
              onFocus: () => setActivo(i),
              // El clic no se lleva el foco de la caja (así no se pierde la selección).
              onMouseDown: (e) => e.preventDefault(),
              title: atajo ? `${b.nombre} (${atajo})` : b.nombre,
            }
            if (b.menu) {
              return (
                <MenuMarcadores key={b.clave} comun={comun} abierto={menu} setAbierto={setMenu} alElegir={alMarcador} icono={ICONOS.marcador} nombre={b.nombre} />
              )
            }
            return (
              <button key={b.clave} {...comun} aria-label={b.nombre}
                aria-pressed={b.pulsado ? Boolean(b.pulsado(estado)) : undefined}
                aria-keyshortcuts={b.atajo ? `Control+${b.atajo} Meta+${b.atajo}` : undefined}
                onClick={() => alPulsar(b.clave)}>
                {ICONOS[b.clave]}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** Botón «Marcador» con su menú (role="menu"): flechas, Intro y Esc. */
function MenuMarcadores({ comun, abierto, setAbierto, alElegir, icono, nombre }) {
  const id = useId()
  const boton = useRef(null)
  const menu = useRef(null)
  useEffect(() => {
    if (abierto) menu.current?.querySelector('[role="menuitem"]')?.focus()
  }, [abierto])
  const cerrar = (volver = true) => { setAbierto(false); if (volver) boton.current?.focus() }
  const teclaMenu = (e) => {
    const items = [...(menu.current?.querySelectorAll('[role="menuitem"]') ?? [])]
    const i = items.indexOf(e.target)
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); items[(i + 1) % items.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); items[(i - 1 + items.length) % items.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); e.stopPropagation(); items[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); e.stopPropagation(); items.at(-1)?.focus() }
    else if (e.key === 'Tab') cerrar(false)
    else if (['ArrowLeft', 'ArrowRight'].includes(e.key)) e.stopPropagation()
  }
  return (
    <div className="op-et__menu">
      <button {...comun} ref={boton} className={`${comun.className} op-et__boton--ancho`} aria-label={nombre} aria-haspopup="menu" aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto(!abierto)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true) } }}>
        {icono}<span className="op-et__texto-boton">Marcador</span>
      </button>
      {abierto ? (
        <ul className="op-et__lista-menu" role="menu" id={id} aria-label="Marcadores" ref={menu} onKeyDown={teclaMenu}
          onBlur={(e) => { if (!e.currentTarget.parentNode.contains(e.relatedTarget)) setAbierto(false) }}>
          {MARCADORES.map((m) => (
            <li key={m.clave} role="none">
              <button type="button" role="menuitem" tabIndex={-1} className="op-et__opcion" onMouseDown={(e) => e.preventDefault()}
                onClick={() => { cerrar(false); alElegir(m.clave) }}>
                <span className="op-ficha op-ficha--muestra">{m.etiqueta}</span>
                <span className="op-et__opcion-ayuda">{m.ayuda}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/** Ventana del enlace (anexo B.2): a una página de la web, una dirección https://, un correo o un teléfono. */
function VentanaEnlace({ inicial, paginas, alCerrar, alGuardar, alQuitar }) {
  const id = useId()
  const [datos, setDatos] = useState(inicial.datos)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState(null)
  const fijar = (k, v) => { setDatos((d) => ({ ...d, [k]: v })); setError(null) }
  const guardar = (e) => {
    e?.preventDefault()
    const r = hrefDe(datos)
    if (r.error) { setError(r); return }
    if (inicial.pideTexto && !texto.trim() && datos.tipo !== 'pagina') { setError({ campo: 'texto', error: 'Escribe el texto que se verá enlazado.' }); return }
    const pagina = paginas.find((p) => p.id === datos.page_id)
    const textoFinal = inicial.pideTexto ? (texto.trim() || pagina?.title?.es || pagina?.internal_name || '') : undefined
    alGuardar({ href: r.href, texto: textoFinal })
  }
  const err = (campo) => (error?.campo === campo ? error.error : null)
  const conError = (campo) => (err(campo) ? { 'aria-invalid': true, 'aria-describedby': `${id}-err-${campo}` } : {})
  const ErrorCampo = ({ campo }) => (err(campo) ? <p className="op-error-campo" id={`${id}-err-${campo}`} role="alert">{err(campo)}</p> : null)
  const tipoTexto = datos.tipo === 'url' ? 'Dirección' : datos.tipo === 'correo' ? 'Correo' : 'Teléfono'

  return (
    <Modal titulo={inicial.existente ? 'Editar el enlace' : 'Poner un enlace'} alCerrar={alCerrar} ayuda={AYUDA_VENTANA.enlace}
      subtitulo={inicial.existente ? `Ahora lleva a: ${describirHref(inicial.existente.href, paginas)}` : undefined}
      pie={(
        <>
          {inicial.existente ? <button type="button" className="op-boton op-boton--peligro-suave" onClick={alQuitar}>Quitar el enlace</button> : null}
          <span className="op-modal__hueco" />
          <button type="button" className="op-boton" onClick={alCerrar}>Cancelar</button>
          <button type="submit" form={`${id}-f`} className="op-boton op-boton--principal">{inicial.existente ? 'Guardar el enlace' : 'Poner el enlace'}</button>
        </>
      )}>
      <form id={`${id}-f`} className="op-et__ventana" onSubmit={guardar} noValidate>
        <fieldset className="op-grupo op-grupo--compacto">
          <legend className="op-campo__etiqueta">¿A dónde lleva?</legend>
          <div className="op-et__tipos">
            {TIPOS_ENLACE_TEXTO.map(([v, etq], i) => (
              <label key={v} className="op-casilla op-et__tipo">
                <input type="radio" name={`${id}-tipo`} value={v} checked={datos.tipo === v} onChange={() => fijar('tipo', v)} data-autofoco={i === 0 ? true : undefined} />
                <span>{etq}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {datos.tipo === 'pagina' ? (
          <>
            <div className="op-campo">
              <label className="op-campo__etiqueta" htmlFor={`${id}-pag`}>Página</label>
              <select id={`${id}-pag`} className="op-entrada" value={datos.page_id ?? ''} onChange={(e) => fijar('page_id', e.target.value)} {...conError('page_id')}>
                <option value="">— Elige una página —</option>
                {datos.page_id && !paginas.some((p) => p.id === datos.page_id) ? <option value={datos.page_id}>(página borrada)</option> : null}
                {paginas.map((p) => <option key={p.id} value={p.id}>{p.internal_name}{p.path?.es ? ` (${p.path.es})` : ''}</option>)}
              </select>
              <ErrorCampo campo="page_id" />
              <p className="op-ayuda">Se guarda la página, no su dirección: si la página cambia de dirección, el enlace sigue funcionando.</p>
            </div>
            <div className="op-campo">
              <label className="op-campo__etiqueta" htmlFor={`${id}-ancla`}>Ancla (opcional)</label>
              <input id={`${id}-ancla`} className="op-entrada" type="text" value={datos.ancla ?? ''} placeholder="precios" spellCheck={false}
                onChange={(e) => fijar('ancla', e.target.value.toLowerCase())} {...conError('ancla')} />
              <ErrorCampo campo="ancla" />
            </div>
          </>
        ) : (
          <div className="op-campo">
            <label className="op-campo__etiqueta" htmlFor={`${id}-url`}>{tipoTexto}</label>
            <input id={`${id}-url`} className="op-entrada" type={datos.tipo === 'correo' ? 'email' : datos.tipo === 'telefono' ? 'tel' : 'url'}
              value={datos.url ?? ''} spellCheck={false} autoCapitalize="off"
              placeholder={datos.tipo === 'url' ? 'https://…' : datos.tipo === 'correo' ? 'hola@outstandesign.com' : '+34 600 000 000'}
              onChange={(e) => fijar('url', e.target.value)} {...conError('url')} />
            <ErrorCampo campo="url" />
            {datos.tipo === 'url' ? <p className="op-ayuda">Los enlaces a otras webs se abren en otra pestaña.</p> : null}
          </div>
        )}
        {inicial.pideTexto ? (
          <div className="op-campo">
            <label className="op-campo__etiqueta" htmlFor={`${id}-texto`}>Texto del enlace</label>
            <input id={`${id}-texto`} className="op-entrada" type="text" maxLength={200} value={texto}
              placeholder={datos.tipo === 'pagina' ? 'Si se deja vacío, el título de la página' : ''}
              onChange={(e) => { setTexto(e.target.value); setError(null) }} {...conError('texto')} />
            <ErrorCampo campo="texto" />
          </div>
        ) : null}
        {error && !['page_id', 'ancla', 'url', 'texto'].includes(error.campo) ? <p className="op-error-campo" role="alert">{error.error}</p> : null}
      </form>
    </Modal>
  )
}
