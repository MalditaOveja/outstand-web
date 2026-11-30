// Editor de página (§3.4). Tres zonas en escritorio: secciones (izquierda),
// formulario de la sección (centro) y vista previa en vivo (derecha): la web
// con lo que hay en el formulario aunque no se haya guardado, en Escritorio,
// Tableta o Móvil y en cada idioma; un clic en una sección la elige.
// Pestaña «Ajustes de la página»: nombre, título, dirección, cabecera,
// visible, listas, SEO y ficha (servicios y trabajos).
// En el móvil: una columna (lista → formulario) y la vista previa con un botón.
//
// Fase 3: todo se guarda solo 1,5 s después de dejar de escribir (ocultar y
// mostrar, al momento), con «Guardando…» → «Guardado» en la cabecera, y se
// puede deshacer y rehacer (Ctrl+Z, Ctrl+Mayús+Z o los botones): los cambios
// de las secciones y de los ajustes, ocultar o mostrar y el orden. Las
// secciones se ordenan arrastrando por el asa (⠿) o con ↑ ↓.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import {
  Cabecera, Cargando, ErrorCarga, Enlace, Insignia, AvisoError, Confirmar, Hecho, Panel,
  useCarga, useAccion, useReferencias,
} from '../componentes/comun.jsx'
import Modal from '../componentes/Modal.jsx'
import EditorSeccion from '../componentes/EditorSeccion.jsx'
import Formulario from '../componentes/Formulario.jsx'
import VistaEnVivo, { useVistaMovil, BotonVerVista, ColumnaVista, anchoSegunPantalla, anchoGuardado } from '../componentes/VistaEnVivo.jsx'
import { useAjustesFinos } from '../componentes/AjustesFinos.jsx'
import { conFinos } from '../../shared/finos.js'
import { useEdicion, BarraEdicion } from '../componentes/Edicion.jsx'
import { useArrastre } from '../componentes/Arrastre.jsx'
import MenuAcciones from '../componentes/MenuAcciones.jsx'
import { Icono } from '../componentes/Iconos.jsx'
import { BotonAyuda } from '../componentes/Ayuda.jsx'
import { AYUDA_VENTANA } from '../manual/indice.js'
import { cambiosArriba } from '../guardado.js'
import { esquemaDe, tiposBiblioteca, GRUPOS_BIBLIOTECA } from '../../shared/schemas/index.js'
import { camposPagina } from '../../shared/modelos.js'
import { primerTexto, moverId, cambiosDe, campoEn, leerEn, fijar, nombreEnLista } from '../formularios.js'
import CambiarImagen from '../componentes/CambiarImagen.jsx'
import { proporcionesDe } from '../../shared/encuadre.js'
import { disenoPorDefecto } from '../../shared/schemas/index.js'
import { leerRuta, rutaDe, rutaVistaPrevia } from '../rutas.js'
import { sitioConPagina, conMedios } from '../vista-en-vivo.js'
import { useDescartable, BotonDescartar, VentanaDescartar, AvisoDescartado } from '../componentes/Descartar.jsx'
import { useTurnoEditor, BandaTurno, InsigniaSoloLectura, NotaSoloLectura } from '../componentes/Turno.jsx'
import { SoloLectura, useSoloLectura } from '../componentes/SoloLectura.jsx'

const TIPOS = { inicio: 'Inicio', servicio: 'Servicio', subservicio: 'Subservicio', pagina: 'Página libre', trabajo: 'Trabajo' }
const CLAVES_AJUSTES = ['internal_name', 'title', 'slug', 'header_style', 'visible', 'show_in_lists', 'seo', 'meta']

/** Nombre y primer texto de una sección para la lista. */
function describirSeccion(s, idioma) {
  if (s.type === 'bloque_global') return { nombre: 'Bloque global', texto: s.bloque?.name ?? '' }
  const e = esquemaDe(s.type)
  return { nombre: e?.nombre ?? s.type, texto: e ? (primerTexto(e.contenido, s.content, idioma) || resumenSinTexto(e, s.content)) : '' }
}

/** Sin texto: cuántos elementos tiene su lista («3 imágenes») o la opción elegida («Subpáginas de una página»). */
function resumenSinTexto(e, content = {}) {
  const campos = Object.entries(e.contenido ?? {})
  for (const [clave, campo] of campos) {
    const v = content?.[clave]
    if (campo.tipo === 'lista' && Array.isArray(v) && v.length) {
      return `${v.length} ${String(campo.etiqueta ?? 'elementos').replace(/\s*\(.*\)$/, '').toLowerCase()}`
    }
  }
  for (const [clave, campo] of campos) {
    if (campo.tipo !== 'seleccion') continue
    const v = content?.[clave] ?? campo.defecto
    const op = (campo.opciones ?? []).find((o) => o[0] === v)
    if (op) return op[1]
  }
  return ''
}

/** Lo que guarda el guardador de una sección (un bloque global solo se oculta o se muestra). */
export const valorSeccion = (s) => (s.type === 'bloque_global'
  ? { hidden: Boolean(s.hidden) }
  : { design: s.design ?? {}, content: s.content ?? {}, hidden: Boolean(s.hidden) })
/** Los ajustes de la página que se editan en su pestaña. */
export const valorAjustes = (p) => Object.fromEntries(CLAVES_AJUSTES.map((k) => [k, p[k]]).filter(([, v]) => v !== undefined))
const claveSeccion = (id) => `seccion:${id}`
const claveAjustes = (id) => `pagina:${id}`

export default function EditorPagina({ params }) {
  const { navegar, idioma, cliente, refrescarEstado } = usePanel()
  const carga = useCarga(`/paginas/${params.id}`)
  // El resto de la web (menú, pie, bloques, otras páginas) para la vista previa.
  const previa = useCarga('/vista-previa')
  const refs = useReferencias()
  const edicion = useEdicion({
    // Elegir otra sección o pasar a Ajustes no es salir de la pantalla.
    mismaPantalla: (href) => {
      const u = new URL(href, window.location.origin)
      const r = leerRuta(u.pathname, u.search)
      return r.pantalla === 'editor' && r.params.id === params.id
    },
  })
  const { guardador, existente } = edicion
  const pagina = carga.datos?.pagina ?? null
  // Turno de edición (decisión 30): esta pestaña lo coge al abrir la página y lo suelta al salir.
  // Sin el turno, la página se mira en solo lectura (banda «Mireia está editando…» con «Editar yo»).
  const { setDatos: ponerDatos } = carga
  const actualizar = useCallback(async () => {
    const d = await cliente.get(`/paginas/${params.id}`)
    ponerDatos(d)
  }, [cliente, params.id, ponerDatos])
  const turno = useTurnoEditor({ tipo: 'pagina', id: params.id, titulo: pagina?.internal_name ?? '', edicion, actualizar })
  const sl = turno.soloLectura
  // «Descartar cambios» (tablero L): se pregunta cuando cambia lo guardado y no queda nada por guardar.
  const guardando = edicion.estado.fase === 'guardando'
  const descartable = useDescartable(params.id, pagina, !guardando)
  const [ventanaDescartar, setVentanaDescartar] = useState(false)
  const [descartado, setDescartado] = useState(false)
  const { setDatos } = carga

  /** El guardador de una sección (se crea la primera vez que se toca). */
  const gSeccion = useCallback((s) => guardador(claveSeccion(s.id), () => ({
    valor: valorSeccion(s),
    version: s.updated_at,
    guardar: async (v, version, base) => {
      const r = await cliente.guardar(`/secciones/${s.id}`, cambiosArriba(base, v), version)
      return { version: r.seccion.updated_at, respuesta: r }
    },
    alGuardar: (r) => setDatos((d) => (d?.pagina
      ? { ...d, pagina: { ...d.pagina, secciones: d.pagina.secciones.map((x) => (x.id === r.seccion.id ? r.seccion : x)) } }
      : d)),
  })), [guardador, cliente, setDatos])

  // Datos nuevos de la API (al recargar): cada guardador decide si los toma.
  useEffect(() => {
    if (!pagina) return
    for (const s of pagina.secciones) existente(claveSeccion(s.id))?.sincronizar({ valor: valorSeccion(s), version: s.updated_at })
    existente(claveAjustes(pagina.id))?.sincronizar({ valor: valorAjustes(pagina), version: pagina.updated_at })
  }, [pagina, existente])

  // La página tal como está en pantalla: lo guardado + lo que aún se está guardando.
  const enPantalla = useMemo(() => {
    if (!pagina) return null
    return {
      ...pagina,
      ...(existente(claveAjustes(pagina.id))?.valor ?? {}),
      secciones: pagina.secciones.map((s) => {
        const g = existente(claveSeccion(s.id))
        return g ? { ...s, ...g.valor } : s
      }),
    }
  }, [pagina, existente, edicion.vuelta]) // eslint-disable-line react-hooks/exhaustive-deps

  // En solo lectura no queda abierta la confirmación de «Descartar».
  useEffect(() => { if (sl) setVentanaDescartar(false) }, [sl])

  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Página" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Página" antes={<Enlace a="/admin/paginas">← Páginas</Enlace>} /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const pestana = params.pestana ?? 'secciones'
  const ir = (cambios) => navegar(rutaDe('editor', { id: pagina.id, pestana, seccion: params.seccion, ...cambios }), { reemplazar: true })

  const rutaWeb = pagina.path?.[idioma] ?? pagina.path?.es ?? '/'
  const conCambios = Boolean(descartable.datos?.disponible)
  const abrirDescartar = async () => {
    await edicion.ya()
    setVentanaDescartar(true)
  }
  /** Después de descartar: la página y la vista previa de nuevo, sin historial, y la barra al día. */
  const alDescartar = () => {
    setVentanaDescartar(false)
    descartable.limpiar()
    edicion.reiniciar()
    carga.recargar()
    previa.recargar()
    refrescarEstado?.()
    setDescartado(true)
    if (params.seccion) ir({ seccion: undefined })
    // El botón ya no está: el foco va al nombre de la página.
    setTimeout(() => document.querySelector('[data-titulo-pantalla]')?.focus(), 0)
  }

  return (
    <SoloLectura activo={sl} frase={turno.textos.frase} intento={turno.textos.intento} alAbrir={turno.textos.alAbrir} foco={turno.foco} edicion={edicion}>
      <header className="op-cabecera op-cabecera--editor">
        <div className="op-cabecera__bloque">
          {/* La dirección va en la línea de las migas: así la cabecera cabe en una fila a 1440 px con «Descartar cambios». */}
          <p className="op-cabecera__migas"><Enlace a="/admin/paginas">Páginas</Enlace> <span aria-hidden="true">›</span> {TIPOS[pagina.kind]} <span aria-hidden="true">·</span> <span className="op-arbol__ruta">{rutaWeb}</span></p>
          <div className="op-cabecera__nombre">
            <h1 className="op-cabecera__titulo" tabIndex={-1} data-titulo-pantalla>{enPantalla.internal_name}</h1>
            {!enPantalla.visible ? <Insignia tono="gris">Oculta</Insignia> : <Insignia tono="verde">Visible</Insignia>}
            {conCambios ? (
              <Insignia tono="ambar" titulo="Esta página tiene cambios que aún no están en la web">
                <span className="op-oculto">Cambios </span>Sin publicar
              </Insignia>
            ) : null}
            {sl ? <InsigniaSoloLectura /> : null}
          </div>
        </div>
        <div className="op-pestanas op-pestanas--pagina" role="tablist" aria-label="Partes de la página">
          {[['secciones', 'Secciones'], ['ajustes', 'Ajustes de la página']].map(([clave, titulo]) => (
            <button key={clave} type="button" role="tab" aria-selected={pestana === clave} className="op-pestanas__boton"
              onClick={() => ir({ pestana: clave })}>{titulo}</button>
          ))}
        </div>
        <div className="op-cabecera__acciones">
          {sl ? null : <BarraEdicion edicion={edicion} />}
          {conCambios && !sl ? <BotonDescartar guardando={guardando} alPulsar={abrirDescartar} /> : null}
          <a className="op-boton" href={rutaVistaPrevia(rutaWeb)} target="_blank" rel="noopener" title="Vista previa a pantalla completa">
            Vista previa<Icono nombre="fuera" tam={16} /><span className="op-oculto"> a pantalla completa (se abre en otra pestaña)</span>
          </a>
          <BotonAyuda apartado={pestana === 'ajustes' ? 'ajustes-de-la-pagina' : 'editor-de-pagina'} nombre={pestana === 'ajustes' ? 'Ajustes de la página' : 'Editor de página'} />
        </div>
      </header>
      <BandaTurno turno={turno} />
      {pestana === 'ajustes'
        ? <AjustesPagina pagina={pagina} edicion={edicion} referencias={refs.referencias} setDatos={setDatos} recargar={carga.recargar} irAjustes={() => ir({ pestana: 'ajustes' })} nota={turno.textos.nota} />
        : <Secciones pagina={enPantalla} seleccion={params.seccion} ir={ir} recargar={carga.recargar} setDatos={setDatos} referencias={refs.referencias}
            previa={previa} edicion={edicion} gSeccion={gSeccion} nota={turno.textos.nota} />}
      {ventanaDescartar ? <VentanaDescartar pagina={enPantalla} alCerrar={() => setVentanaDescartar(false)} alDescartar={alDescartar} /> : null}
      {descartado ? <AvisoDescartado nombre={enPantalla.internal_name} alCerrar={() => setDescartado(false)} /> : null}
    </SoloLectura>
  )
}

function Secciones({ pagina, seleccion, ir, recargar, setDatos, referencias, previa, edicion, gSeccion, nota }) {
  const { cliente, idioma, modulos } = usePanel()
  // Solo lectura (turno de edición): la lista sin asas, ojos, «⋯» ni «Añadir sección».
  const sl = useSoloLectura()
  const accion = useAccion()
  const [biblioteca, setBiblioteca] = useState(null) // { despues_de }
  const [borrar, setBorrar] = useState(null)
  const [copiar, setCopiar] = useState(null)
  const [imagenVista, setImagenVista] = useState(null) // { ruta } de la foto pulsada en la vista previa
  const secciones = pagina.secciones
  const actual = secciones.find((s) => s.id === seleccion) ?? secciones[0] ?? null
  // En el móvil, la vista previa se abre con un botón y ocupa la pantalla.
  const vista = useVistaMovil()
  const tituloFormulario = useRef(null)
  const ids = secciones.map((s) => s.id)

  /** Añadir, duplicar, copiar o borrar: antes se guarda lo pendiente. */
  const hacer = (fn, texto, despues) => accion.ejecutar(async () => {
    await edicion.ya()
    const r = await fn()
    despues?.(r)
    recargar()
    return r
  }, texto)

  const elegir = (id) => ir({ seccion: id })
  /** «3. Texto», para el historial. */
  const nombre = (s) => `«${ids.indexOf(s.id) + 1}. ${describirSeccion(s, idioma).nombre}»`

  /** Pone un orden en la API y en pantalla (sin recargar). */
  const ponerOrden = async (nuevos) => {
    try {
      await cliente.put(`/paginas/${pagina.id}/secciones/orden`, { ids: nuevos })
    } catch (e) {
      recargar()
      throw e
    }
    setDatos((d) => {
      if (!d?.pagina) return d
      const porId = new Map(d.pagina.secciones.map((x) => [x.id, x]))
      return { ...d, pagina: { ...d.pagina, secciones: nuevos.map((id) => porId.get(id)).filter(Boolean) } }
    })
  }
  const ordenar = (nuevos, s) => accion.ejecutar(async () => {
    const antes = ids
    const etiqueta = `Mover ${nombre(s)}`
    await ponerOrden(nuevos)
    edicion.historial.accion({
      clave: `orden:${pagina.id}`,
      etiqueta,
      deshacer: () => ponerOrden(antes),
      rehacer: () => ponerOrden(nuevos),
    })
  }, 'Orden guardado')
  const mover = (s, delta) => ordenar(moverId(ids, s.id, delta), s)
  const arrastre = useArrastre({
    ids,
    desactivado: accion.ocupado || Boolean(sl),
    alSoltar: (nuevos, id) => ordenar(nuevos, secciones.find((x) => x.id === id)),
  })

  /** Ocultar o mostrar: se guarda al momento y se puede deshacer. */
  const alternar = (s) => {
    const g = gSeccion(s)
    const oculta = Boolean(g.valor.hidden)
    edicion.cambiar(claveSeccion(s.id), { ...g.valor, hidden: !oculta }, {
      etiqueta: `${oculta ? 'Mostrar' : 'Ocultar'} ${nombre(s)}`,
      inmediato: true,
      alAplicar: () => elegir(s.id),
    })
  }
  const duplicar = (s) => hacer(() => cliente.post(`/secciones/${s.id}/duplicar`), 'Duplicada', (r) => elegir(r.seccion.id))
  const anadir = (cuerpo) => hacer(() => cliente.post(`/paginas/${pagina.id}/secciones`, cuerpo), 'Añadida', (r) => { setBiblioteca(null); elegir(r.seccion.id) })
  const bloqueado = accion.ocupado
  const g = actual && actual.type !== 'bloque_global' ? gSeccion(actual) : null

  // Ajustes finos (decisiones 18 y 19): van con el ancho de la vista previa
  // (Escritorio y Tableta ajustan el escritorio; Móvil, el móvil).
  const [ancho, setAncho] = useState(() => anchoGuardado(anchoSegunPantalla()))
  const finos = useAjustesFinos({
    seccionId: actual?.id ?? null,
    tipo: g ? actual.type : null,
    design: g?.valor.design ?? {},
    content: g?.valor.content ?? {},
    cambiar: (design, o) => {
      if (!actual || !g) return
      edicion.cambiar(claveSeccion(actual.id), { ...gSeccion(actual).valor, design }, {
        etiqueta: `${o.etiqueta} en ${nombre(actual)}`, agrupar: o.agrupar, alAplicar: () => elegir(actual.id),
      })
    },
    historial: edicion.historial,
    nombre: actual ? nombre(actual) : '',
    ancho,
    setAncho,
    idioma,
  })
  // Al pasar a solo lectura: fuera las ventanas de cambiar y el interruptor de los ajustes finos.
  useEffect(() => {
    if (!sl) return
    setBiblioteca(null); setBorrar(null); setCopiar(null); setImagenVista(null)
    if (finos.activo) finos.setActivo(false)
  }, [sl]) // eslint-disable-line react-hooks/exhaustive-deps

  // Mientras se arrastra un asa, la vista previa enseña el diseño sin guardarlo todavía.
  const paginaVista = finos.temporal && actual
    ? { ...pagina, secciones: pagina.secciones.map((x) => (x.id === actual.id ? { ...x, design: finos.temporal } : x)) }
    : pagina

  return (
    <div className="op-editor">
      <section className="op-editor__lista" aria-labelledby="ed-secciones">
        <div className="op-editor__lista-cabecera">
          <h2 id="ed-secciones" className="op-tarjeta__titulo">Secciones</h2>
          <span className="op-editor__cuenta" aria-label={`${secciones.length} secciones`}>{secciones.length}</span>
        </div>
        <AvisoError error={accion.error} alRecargar={recargar} alReintentar={recargar} />
        <Hecho texto={accion.hecho} />
        {secciones.length && !sl ? <HuecoAnadir alAnadir={() => setBiblioteca({ despues_de: null })} desactivado={bloqueado} primero /> : null}
        <ol className={`op-secciones${sl ? ' op-secciones--lectura' : ''}`} ref={arrastre.contenedor}>
          {secciones.map((s, i) => {
            const d = describirSeccion(s, idioma)
            const elegida = actual?.id === s.id
            const titulo = `${i + 1}. ${d.nombre}`
            const asa = arrastre.asa(s.id, titulo)
            const sinCopia = s.type === 'ficha_trabajo'
            const opciones = [
              { texto: 'Añadir sección debajo', icono: 'mas', alElegir: () => setBiblioteca({ despues_de: s.id }), sinDevolverFoco: true },
              ...(sinCopia ? [] : [
                { texto: 'Duplicar', icono: 'copiar', alElegir: () => duplicar(s) },
                { texto: 'Copiar a otra página…', icono: 'enviar', alElegir: () => setCopiar(s), sinDevolverFoco: true },
              ]),
              ...(i > 0 ? [{ texto: 'Subir', icono: 'arriba', alElegir: () => mover(s, -1), separar: true }] : []),
              ...(i < secciones.length - 1 ? [{ texto: 'Bajar', icono: 'abajo', alElegir: () => mover(s, 1), separar: i === 0 }] : []),
              { texto: 'Borrar…', icono: 'papelera', peligro: true, separar: true, alElegir: () => setBorrar(s), sinDevolverFoco: true },
            ]
            return (
              <li key={s.id} {...arrastre.elemento(s.id)}
                className={`op-secciones__item${elegida ? ' op-secciones__item--elegida' : ''}${s.hidden ? ' op-secciones__item--oculta' : ''}${arrastre.clase(s.id)}`}>
                <div className="op-secciones__fila">
                  {sl ? null : (<button type="button" {...asa} aria-hidden={undefined} className={`${asa.className} op-secciones__asa`} title={undefined}
                    aria-label={`Mover «${titulo}»: arrastra, o usa ↑ ↓`} aria-keyshortcuts="ArrowUp ArrowDown" disabled={bloqueado}
                    onKeyDown={(e) => {
                      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                      e.preventDefault()
                      const delta = e.key === 'ArrowUp' ? -1 : 1
                      if ((delta < 0 && i === 0) || (delta > 0 && i === secciones.length - 1)) return
                      mover(s, delta).then(() => setTimeout(() => document.querySelector(`[data-asa="${s.id}"]`)?.focus(), 0))
                    }}>
                    <svg viewBox="0 0 12 18" width="12" height="18" focusable="false" aria-hidden="true">
                      {[3, 9].map((x) => [3, 9, 15].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
                    </svg>
                  </button>)}
                  <button type="button" className="op-secciones__boton" aria-current={elegida ? 'true' : undefined} onClick={() => elegir(s.id)}>
                    <span className="op-secciones__tipo">
                      <span className="op-secciones__num">{i + 1}<span className="op-oculto">. </span></span>
                      <span className="op-secciones__nombre">{d.nombre}</span>
                      {s.type === 'bloque_global' ? <span className="op-secciones__global">global</span> : null}
                      {conFinos(s.design) ? <span className="op-secciones__finos" title="Tiene ajustes finos"><span className="op-oculto"> · con ajustes finos</span></span> : null}
                      {s.hidden ? <span className="op-oculto"> · oculta</span> : null}
                    </span>
                    <span className="op-secciones__texto">{s.hidden ? 'Oculta · no sale en la web' : (d.texto || 'Sin texto')}</span>
                  </button>
                  {sl ? null : (<span className="op-secciones__acciones">
                    <button type="button" className="op-secciones__icono op-secciones__ojo" disabled={bloqueado} aria-pressed={Boolean(s.hidden)}
                      aria-label={`${s.hidden ? 'Mostrar' : 'Ocultar'} «${titulo}»`} title={s.hidden ? 'Mostrar en la web' : 'Ocultar en la web'} onClick={() => alternar(s)}>
                      <Icono nombre={s.hidden ? 'ojo_no' : 'ojo'} tam={18} />
                    </button>
                    <MenuAcciones className="op-secciones__icono op-secciones__mas" etiqueta={`Más acciones de «${titulo}»`} titulo="Más acciones"
                      desactivado={bloqueado} contenido={<Icono nombre="mas3" tam={18} />} opciones={opciones} />
                  </span>)}
                </div>
                {i < secciones.length - 1 && !sl ? <HuecoAnadir alAnadir={() => setBiblioteca({ despues_de: s.id })} desactivado={bloqueado} /> : null}
              </li>
            )
          })}
        </ol>
        {sl ? null : (
          <button type="button" className="op-boton op-boton--bloque op-secciones__anadir-fin" disabled={bloqueado}
            onClick={() => setBiblioteca({ despues_de: secciones.at(-1)?.id ?? null })}>
            <Icono nombre="mas" tam={18} />Añadir sección{secciones.length ? <span className="op-oculto"> al final</span> : null}
          </button>
        )}
      </section>

      <section className="op-editor__formulario" aria-labelledby="ed-formulario">
        {actual ? (
          <>
            <h2 id="ed-formulario" ref={tituloFormulario} tabIndex={-1} className="op-tarjeta__titulo op-editor__titulo-seccion" data-num={ids.indexOf(actual.id) + 1}>{describirSeccion(actual, idioma).nombre}{sl ? <> <InsigniaSoloLectura /></> : null}</h2>
            {actual.type === 'bloque_global' ? (
              <div className="op-tarjeta">
                <p>Esta sección muestra el bloque global <strong>«{actual.bloque?.name}»</strong>, que se comparte con otras páginas. Se edita en Bloques globales: el cambio se verá en todas.</p>
                <p><Enlace className="op-boton" a={rutaDe('bloque', { id: actual.global_block_id })}>Editar el bloque «{actual.bloque?.name}»</Enlace></p>
                {finos.activo ? <p className="op-aviso op-aviso--ambar">Los ajustes finos de un bloque global se hacen en Bloques globales y valen en todas las páginas: <Enlace a={rutaDe('bloque', { id: actual.global_block_id })}>Editar el bloque</Enlace>.</p> : null}
              </div>
            ) : (
              <EditorSeccion
                key={actual.id}
                esquema={esquemaDe(actual.type)}
                valor={g.valor}
                error={g.estado.error}
                referencias={referencias}
                queEs="esta sección"
                donde={`${pagina.internal_name} › ${ids.indexOf(actual.id) + 1}. ${describirSeccion(actual, idioma).nombre}`}
                alRecargar={() => { edicion.recargar(claveSeccion(actual.id)); recargar() }}
                finos={finos}
                alCambiar={(v, o) => edicion.cambiar(claveSeccion(actual.id), { ...g.valor, ...v }, {
                  etiqueta: o?.etiqueta ? `${o.etiqueta} en ${nombre(actual)}` : `Cambio en ${nombre(actual)}`,
                  ...(o?.paso ? { agrupar: false } : {}),
                  alAplicar: () => elegir(actual.id),
                })}
              />
            )}
          </>
        ) : <p className="op-vacio">{sl ? 'Esta página no tiene secciones.' : 'Esta página no tiene secciones. Añade la primera.'}</p>}
        {sl ? <NotaSoloLectura texto={nota} /> : null}
        <BotonVerVista vista={vista} controla="op-vista-pagina" />
      </section>

      <VistaDeLaPagina pagina={paginaVista} actual={actual} previa={previa} idioma={idioma} vista={vista} referencias={referencias}
        finos={finos} ancho={ancho} setAncho={setAncho}
        alCambiarImagen={g && !sl ? (ruta) => setImagenVista({ ruta, seccion: actual.id }) : undefined}
        alElegir={(id) => {
          elegir(id)
          // En el móvil, después de elegir, se vuelve al formulario de esa sección.
          if (vista.abierta) { vista.cerrar({ devolverFoco: false }); setTimeout(() => tituloFormulario.current?.focus(), 0) }
        }} />

      {imagenVista && g && !sl && imagenVista.seccion === actual?.id ? (
        <ImagenDesdeVista seccion={actual} ruta={imagenVista.ruta} g={g} referencias={referencias} idioma={idioma}
          donde={`${pagina.internal_name} › ${ids.indexOf(actual.id) + 1}. ${describirSeccion(actual, idioma).nombre}`}
          alCambiar={(content, o) => edicion.cambiar(claveSeccion(actual.id), { ...gSeccion(actual).valor, content }, {
            etiqueta: `${o?.etiqueta ?? 'Cambio'} en ${nombre(actual)}`,
            agrupar: false,
            alAplicar: () => elegir(actual.id),
          })}
          alCerrar={() => setImagenVista(null)} />
      ) : null}
      {biblioteca ? <Biblioteca modulos={modulos} pagina={pagina} ocupado={accion.ocupado} error={accion.error} alElegir={(c) => anadir({ ...c, despues_de: biblioteca.despues_de })} alCerrar={() => setBiblioteca(null)} /> : null}
      {borrar ? (
        <Confirmar titulo="Borrar la sección" textoBoton="Borrar" peligro ocupado={accion.ocupado} error={accion.error} alCerrar={() => setBorrar(null)}
          alConfirmar={() => hacer(() => cliente.del(`/secciones/${borrar.id}`), 'Borrada', () => { edicion.olvidar(claveSeccion(borrar.id)); setBorrar(null); ir({ seccion: undefined }) })}>
          <p>Se borrará la sección «{describirSeccion(borrar, idioma).nombre}» de esta página. {borrar.type === 'bloque_global' ? 'El bloque global no se borra: sigue en las demás páginas.' : 'No se puede deshacer.'}</p>
        </Confirmar>
      ) : null}
      {copiar ? <CopiarSeccion seccion={copiar} pagina={pagina} paginas={referencias.paginas} antes={edicion.ya} alCerrar={() => setCopiar(null)} /> : null}
    </div>
  )
}

/**
 * «+ Añadir sección» entre dos secciones: una línea que aparece al pasar el
 * ratón por el hueco. Con el teclado se añade desde «⋯ › Añadir sección
 * debajo» o con «Añadir sección» al final, así que este botón no recibe el foco.
 */
function HuecoAnadir({ alAnadir, desactivado, primero = false }) {
  return (
    <div className={`op-secciones__hueco${primero ? ' op-secciones__hueco--primero' : ''}`} aria-hidden="true">
      <button type="button" tabIndex={-1} className="op-secciones__anadir" disabled={desactivado} onClick={alAnadir}>
        <Icono nombre="mas" tam={16} />Añadir sección
      </button>
    </div>
  )
}

/**
 * Columna derecha del editor: la página como se verá en la web, tal como está
 * en pantalla (también lo que aún se está guardando). En el móvil (panel a una
 * columna) se abre con un botón y ocupa toda la pantalla.
 */
/**
 * «Cambiar imagen» abierta con un clic en una foto de la vista previa: el campo
 * de esa ruta en el contenido de la sección elegida.
 */
function ImagenDesdeVista({ seccion, ruta, g, referencias, idioma, donde, alCambiar, alCerrar }) {
  const esquema = esquemaDe(seccion.type)
  const campo = esquema ? campoEn(esquema.contenido, ruta) : null
  useEffect(() => { if (!campo || campo.tipo !== 'imagen') alCerrar() }, [campo, alCerrar])
  if (!campo || campo.tipo !== 'imagen') return null
  const content = g.valor.content ?? {}
  const design = { ...disenoPorDefecto(seccion.type), ...(g.valor.design ?? {}) }
  const proporciones = campo.encuadre === false ? { recorta: false, nota: 'Los logos se ven siempre enteros: no tienen encuadre.' } : proporcionesDe({ tipo: seccion.type, design, clave: ruta.at(-1) })
  return (
    <CambiarImagen campo={campo} valor={leerEn(content, ruta)} referencias={referencias} idioma={idioma} proporciones={proporciones}
      donde={`${donde} › ${nombreEnLista(campo.etiqueta ?? 'Imagen', content, ruta)}`}
      alCambiar={(nuevo, o) => alCambiar(fijar(g.valor.content ?? {}, ruta, nuevo), o)} alCerrar={alCerrar} />
  )
}

function VistaDeLaPagina({ pagina, actual, previa, alElegir, idioma, vista, referencias, alCambiarImagen, finos, ancho, setAncho }) {
  const sitio = useMemo(
    () => (previa.datos?.sitio ? conMedios(sitioConPagina(previa.datos.sitio, { pagina, seleccion: actual?.id }), referencias?.medios) : null),
    [previa.datos, pagina, actual?.id, referencias?.medios],
  )
  const nombreActual = actual ? describirSeccion(actual, idioma).nombre : ''
  const indice = actual ? pagina.secciones.findIndex((x) => x.id === actual.id) + 1 : 0
  const avisos = (
    <>
      {!pagina.visible ? <p className="op-previa__aviso">Esta página está oculta: no saldrá en la web.</p> : null}
      {actual?.hidden ? <p className="op-previa__aviso">La sección elegida está oculta: aquí se ve para que puedas editarla, pero no saldrá en la web.</p> : null}
    </>
  )

  return (
    <ColumnaVista vista={vista} id="op-vista-pagina">
      {previa.error ? <AvisoError error={previa.error} alReintentar={previa.recargar} />
        : !sitio ? <Cargando texto="Cargando la vista previa…" />
          : (
            <VistaEnVivo
              sitio={sitio}
              paginaId={pagina.id}
              marcas={actual ? [{ seccion: actual.id }] : []}
              etiquetaMarca={actual ? `${indice}. ${nombreActual}` : ''}
              alElegir={alElegir}
              avisos={avisos}
              ancho={ancho}
              alCambiarAncho={setAncho}
              finos={finos}
              alActualizar={previa.recargar}
              actualizando={previa.cargando}
              imagenesDe={actual && actual.type !== 'bloque_global' ? actual.id : undefined}
              alCambiarImagen={alCambiarImagen}
              alCerrar={vista.abierta ? vista.cerrar : undefined}
              botonCerrar={vista.botonCerrar}
            />
          )}
    </ColumnaVista>
  )
}

/** Biblioteca de secciones (§3.5): tarjetas agrupadas y los bloques globales. */
function Biblioteca({ modulos, pagina, alElegir, alCerrar, ocupado, error }) {
  const bloques = useCarga('/bloques')
  const tipos = tiposBiblioteca(modulos).filter((e) => !e.soloEn || e.soloEn.includes(pagina.kind))
  const globales = (bloques.datos?.bloques ?? []).filter((b) => !b.system)
  return (
    <Modal titulo="Añadir sección" alCerrar={alCerrar} ancho="ancho" ayuda={AYUDA_VENTANA.biblioteca}>
      <p className="op-ayuda">La sección nueva entra con textos de ayuda que empiezan por «[PENDIENTE:». La revisión antes de publicar avisará si se quedan sin cambiar.</p>
      <AvisoError error={error} />
      {GRUPOS_BIBLIOTECA.map((g) => {
        const lista = g === 'Bloques globales' ? null : tipos.filter((e) => e.grupo === g)
        if (lista && !lista.length) return null
        return (
          <section key={g} className="op-biblioteca__grupo">
            <h3 className="op-subtitulo">{g}</h3>
            <ul className="op-biblioteca">
              {lista ? lista.map((e) => (
                <li key={e.tipo}>
                  <button type="button" className="op-biblioteca__tarjeta" disabled={ocupado} onClick={() => alElegir({ type: e.tipo })}>
                    <span className="op-biblioteca__nombre">{e.nombre}</span>
                    <span className="op-biblioteca__texto">{e.descripcion}</span>
                  </button>
                </li>
              )) : bloques.cargando ? <li><Cargando /></li> : globales.map((b) => (
                <li key={b.id}>
                  <button type="button" className="op-biblioteca__tarjeta" disabled={ocupado} onClick={() => alElegir({ type: 'bloque_global', global_block_id: b.id })}>
                    <span className="op-biblioteca__nombre">{b.name}</span>
                    <span className="op-biblioteca__texto">Bloque global ({esquemaDe(b.type)?.nombre ?? b.type}). Se comparte: un cambio se ve en todas las páginas.</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </Modal>
  )
}

function CopiarSeccion({ seccion, pagina, paginas, alCerrar, antes }) {
  const { cliente, navegar } = usePanel()
  const [destino, setDestino] = useState('')
  const accion = useAccion()
  return (
    <Confirmar titulo="Copiar la sección a otra página" textoBoton="Copiar" ocupado={accion.ocupado} error={accion.error} alCerrar={alCerrar}
      alConfirmar={() => destino && accion.ejecutar(async () => {
        await antes?.()
        const r = await cliente.post(`/secciones/${seccion.id}/copiar`, { page_id: destino })
        alCerrar()
        navegar(rutaDe('editor', { id: destino, seccion: r.seccion.id }))
        return r
      }, 'Copiada')}>
      <p>Se añadirá una copia al final de la página elegida.</p>
      <div className="op-campo">
        <label className="op-campo__etiqueta" htmlFor="cs-destino">Página</label>
        <select id="cs-destino" className="op-entrada" value={destino} onChange={(e) => setDestino(e.target.value)}>
          <option value="">— Elige una página —</option>
          {paginas.filter((p) => p.id !== pagina.id).map((p) => <option key={p.id} value={p.id}>{p.internal_name} ({p.path?.es})</option>)}
        </select>
      </div>
    </Confirmar>
  )
}

function AjustesPagina({ pagina, edicion, referencias, setDatos, recargar, irAjustes, nota }) {
  const { cliente } = usePanel()
  const sl = useSoloLectura()
  const campos = useMemo(() => camposPagina(pagina.kind), [pagina.kind])
  const omitir = useMemo(() => [
    ...(pagina.kind === 'inicio' ? ['slug'] : []),
    ...(Object.keys(campos.meta.campos).length === 0 ? ['meta'] : []),
  ], [pagina.kind, campos])
  const servicios = referencias.paginas.filter((p) => p.kind === 'servicio')
  const [madre, setMadre] = useState(pagina.parent_id ?? '')
  const accion = useAccion()
  useEffect(() => setMadre(pagina.parent_id ?? ''), [pagina.parent_id])

  // Se guarda solo lo que cambia, con la versión leída (como antes con el botón Guardar).
  const clave = claveAjustes(pagina.id)
  const g = edicion.guardador(clave, () => ({
    valor: valorAjustes(pagina),
    version: pagina.updated_at,
    guardar: async (v, version, base) => {
      const r = await cliente.guardar(`/paginas/${pagina.id}`, cambiosDe(base, v), version)
      return { version: r.pagina.updated_at, respuesta: r }
    },
    alGuardar: (r) => setDatos({ ok: true, pagina: r.pagina }),
  }))
  const error = g.estado.error
  const porCampo = error?.tipo === 'validacion' ? error.porCampo : {}

  const cambiarMadre = () => accion.ejecutar(async () => {
    await g.ya()
    const r = await cliente.guardar(`/paginas/${pagina.id}`, { parent_id: madre }, g.version)
    g.fijarVersion(r.pagina.updated_at)
    setDatos({ ok: true, pagina: r.pagina })
    return r
  })

  return (
    <div className="op-columna-estrecha">
      <Panel titulo="Direcciones" id="aj-urls">
        <dl className="op-datos">
          {['es', 'en', 'ca'].map((i) => <div key={i}><dt>{i.toUpperCase()}</dt><dd><code>{pagina.path?.[i] ?? '—'}</code>{i !== 'es' ? <span className="op-ayuda"> (se publica solo con el idioma encendido)</span> : null}</dd></div>)}
        </dl>
        <p className="op-ayuda">Plantilla: {TIPOS[pagina.kind]}. Si cambias una dirección que ya está en la web, al publicar la antigua llevará a la nueva.</p>
      </Panel>
      {pagina.kind === 'subservicio' ? (
        <Panel titulo="Página madre" id="aj-madre">
          <div className="op-campo">
            <label className="op-campo__etiqueta" htmlFor="aj-madre-sel">Servicio del que cuelga</label>
            <select id="aj-madre-sel" className="op-entrada" value={madre} aria-readonly={sl ? true : undefined} aria-describedby={sl ? sl.idFrase : undefined}
              onChange={(e) => (sl ? sl.avisar() : setMadre(e.target.value))}>
              {servicios.map((s) => <option key={s.id} value={s.id}>{s.internal_name}</option>)}
            </select>
          </div>
          <AvisoError error={accion.error} alRecargar={recargar} />
          {sl ? null : (
            <div className="op-barra-guardar">
              <button type="button" className="op-boton op-boton--principal" disabled={accion.ocupado || madre === pagina.parent_id} onClick={cambiarMadre}>
                Cambiar de servicio
              </button>
              <Hecho texto={accion.hecho} />
            </div>
          )}
        </Panel>
      ) : null}
      <Panel titulo="Ajustes" id="aj-form">
        {error?.tipo === 'conflicto' ? <AvisoError error={error} queEs="esta página" alRecargar={() => { edicion.recargar(clave); recargar() }} /> : null}
        {error?.tipo === 'validacion' ? <AvisoError error={error} /> : null}
        <Formulario campos={campos} valor={g.valor} prefijo="" porCampo={porCampo} omitir={omitir} referencias={referencias}
          contexto={{ donde: `${pagina.internal_name} › Ajustes de la página` }}
          alCambiar={(v, o) => edicion.cambiar(clave, v, {
            etiqueta: o?.etiqueta ? `${o.etiqueta} en los ajustes de la página` : 'Cambio en los ajustes de la página',
            ...(o?.paso ? { agrupar: false } : {}),
            alAplicar: irAjustes,
          })} />
        {sl ? <NotaSoloLectura texto={nota} /> : <p className="op-ayuda">Se guarda solo mientras escribes. Nada llega a la web hasta pulsar Publicar.</p>}
      </Panel>
    </div>
  )
}
