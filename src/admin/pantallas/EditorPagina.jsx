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
import { useArrastre, Asa } from '../componentes/Arrastre.jsx'
import { cambiosArriba } from '../guardado.js'
import { esquemaDe, tiposBiblioteca, GRUPOS_BIBLIOTECA } from '../../shared/schemas/index.js'
import { camposPagina } from '../../shared/modelos.js'
import { primerTexto, moverId, cambiosDe, campoEn, leerEn, fijar, nombreEnLista } from '../formularios.js'
import CambiarImagen from '../componentes/CambiarImagen.jsx'
import { proporcionesDe } from '../../shared/encuadre.js'
import { disenoPorDefecto } from '../../shared/schemas/index.js'
import { leerRuta, rutaDe, rutaVistaPrevia } from '../rutas.js'
import { sitioConPagina, conMedios } from '../vista-en-vivo.js'

const TIPOS = { inicio: 'Inicio', servicio: 'Servicio', subservicio: 'Subservicio', pagina: 'Página libre', trabajo: 'Trabajo' }
const CLAVES_AJUSTES = ['internal_name', 'title', 'slug', 'header_style', 'visible', 'show_in_lists', 'seo', 'meta']

/** Nombre y primer texto de una sección para la lista. */
function describirSeccion(s, idioma) {
  if (s.type === 'bloque_global') return { nombre: 'Bloque global', texto: s.bloque?.name ?? '' }
  const e = esquemaDe(s.type)
  return { nombre: e?.nombre ?? s.type, texto: e ? primerTexto(e.contenido, s.content, idioma) : '' }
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
  const { navegar, idioma, cliente } = usePanel()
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

  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Página" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Página" antes={<Enlace a="/admin/paginas">← Páginas</Enlace>} /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const pestana = params.pestana ?? 'secciones'
  const ir = (cambios) => navegar(rutaDe('editor', { id: pagina.id, pestana, seccion: params.seccion, ...cambios }), { reemplazar: true })

  return (
    <>
      <Cabecera
        antes={<Enlace a="/admin/paginas">← Páginas</Enlace>}
        titulo={enPantalla.internal_name}
        descripcion={(
          <>
            <span className="op-arbol__ruta">{pagina.path?.[idioma] ?? pagina.path?.es ?? ''}</span>{' '}
            <Insignia>{TIPOS[pagina.kind]}</Insignia>{' '}
            {!enPantalla.visible ? <Insignia tono="gris">Oculta</Insignia> : <Insignia tono="verde">Visible</Insignia>}
          </>
        )}
        acciones={(
          <>
            <BarraEdicion edicion={edicion} />
            <a className="op-boton" href={rutaVistaPrevia(pagina.path?.[idioma] ?? pagina.path?.es ?? '/')} target="_blank" rel="noopener">
              Vista previa a pantalla completa<span className="op-oculto"> (se abre en otra pestaña)</span>
            </a>
            <button type="button" className="op-boton" disabled title="Llega en la fase 4">Descartar cambios de esta página · fase 4</button>
          </>
        )}
      />
      <div className="op-pestanas op-pestanas--pagina" role="tablist" aria-label="Partes de la página">
        {[['secciones', 'Secciones'], ['ajustes', 'Ajustes de la página']].map(([clave, titulo]) => (
          <button key={clave} type="button" role="tab" aria-selected={pestana === clave} className="op-pestanas__boton"
            onClick={() => ir({ pestana: clave })}>{titulo}</button>
        ))}
      </div>
      {pestana === 'ajustes'
        ? <AjustesPagina pagina={pagina} edicion={edicion} referencias={refs.referencias} setDatos={setDatos} recargar={carga.recargar} irAjustes={() => ir({ pestana: 'ajustes' })} />
        : <Secciones pagina={enPantalla} seleccion={params.seccion} ir={ir} recargar={carga.recargar} setDatos={setDatos} referencias={refs.referencias}
            previa={previa} edicion={edicion} gSeccion={gSeccion} />}
    </>
  )
}

function Secciones({ pagina, seleccion, ir, recargar, setDatos, referencias, previa, edicion, gSeccion }) {
  const { cliente, idioma, modulos } = usePanel()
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
    desactivado: accion.ocupado,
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
  // Mientras se arrastra un asa, la vista previa enseña el diseño sin guardarlo todavía.
  const paginaVista = finos.temporal && actual
    ? { ...pagina, secciones: pagina.secciones.map((x) => (x.id === actual.id ? { ...x, design: finos.temporal } : x)) }
    : pagina

  return (
    <div className="op-editor">
      <section className="op-editor__lista" aria-labelledby="ed-secciones">
        <h2 id="ed-secciones" className="op-tarjeta__titulo">Secciones ({secciones.length})</h2>
        <p className="op-ayuda">Arrastra por el asa <span aria-hidden="true">⠿</span> para cambiar el orden, o usa ↑ ↓.</p>
        <AvisoError error={accion.error} alRecargar={recargar} alReintentar={recargar} />
        <Hecho texto={accion.hecho} />
        <button type="button" className="op-boton op-boton--bloque" disabled={bloqueado} onClick={() => setBiblioteca({ despues_de: null })}>+ Añadir sección al principio</button>
        <ol className="op-secciones" ref={arrastre.contenedor}>
          {secciones.map((s, i) => {
            const d = describirSeccion(s, idioma)
            const elegida = actual?.id === s.id
            return (
              <li key={s.id} {...arrastre.elemento(s.id)}
                className={`op-secciones__item${elegida ? ' op-secciones__item--elegida' : ''}${s.hidden ? ' op-secciones__item--oculta' : ''}${arrastre.clase(s.id)}`}>
                <div className="op-secciones__fila">
                  <Asa {...arrastre.asa(s.id, `${i + 1}. ${d.nombre}`)} />
                  <button type="button" className="op-secciones__boton" aria-current={elegida ? 'true' : undefined} onClick={() => elegir(s.id)}>
                    <span className="op-secciones__tipo">{i + 1}. {d.nombre}{s.hidden ? ' · oculta' : ''}
                      {conFinos(s.design) ? <span className="op-secciones__finos" title="Tiene ajustes finos"><span className="op-oculto"> · con ajustes finos</span></span> : null}
                    </span>
                    <span className="op-secciones__texto">{d.texto || 'Sin texto'}</span>
                  </button>
                </div>
                {elegida ? (
                  <div className="op-secciones__acciones" role="group" aria-label="Acciones de la sección">
                    <button type="button" className="op-boton op-boton--icono" disabled={bloqueado || i === 0} onClick={() => mover(s, -1)} aria-label="Subir la sección">↑</button>
                    <button type="button" className="op-boton op-boton--icono" disabled={bloqueado || i === secciones.length - 1} onClick={() => mover(s, 1)} aria-label="Bajar la sección">↓</button>
                    <button type="button" className="op-boton" disabled={bloqueado} aria-pressed={Boolean(s.hidden)} onClick={() => alternar(s)}>{s.hidden ? 'Mostrar' : 'Ocultar'}</button>
                    <button type="button" className="op-boton" disabled={bloqueado || s.type === 'ficha_trabajo'} onClick={() => duplicar(s)}>Duplicar</button>
                    <button type="button" className="op-boton" disabled={bloqueado || s.type === 'ficha_trabajo'} onClick={() => setCopiar(s)}>Copiar a otra página</button>
                    <button type="button" className="op-boton" disabled={bloqueado} onClick={() => setBiblioteca({ despues_de: s.id })}>+ Añadir debajo</button>
                    <button type="button" className="op-boton" disabled title="Llega en la fase 6">{s.type === 'bloque_global' ? 'Desvincular' : 'Convertir en bloque global'} · fase 6</button>
                    <button type="button" className="op-boton op-boton--peligro-suave" disabled={bloqueado} onClick={() => setBorrar(s)}>Borrar</button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
        {secciones.length ? <button type="button" className="op-boton op-boton--bloque" disabled={bloqueado} onClick={() => setBiblioteca({ despues_de: secciones.at(-1).id })}>+ Añadir sección al final</button> : null}
      </section>

      <section className="op-editor__formulario" aria-labelledby="ed-formulario">
        {actual ? (
          <>
            <h2 id="ed-formulario" ref={tituloFormulario} tabIndex={-1} className="op-tarjeta__titulo">{describirSeccion(actual, idioma).nombre}</h2>
            {actual.type === 'bloque_global' ? (
              <div className="op-tarjeta">
                <p>Esta sección muestra el bloque global <strong>«{actual.bloque?.name}»</strong>, que se comparte con otras páginas. Se edita en Bloques globales: el cambio se verá en todas.</p>
                <p><Enlace className="op-boton" a={rutaDe('bloque', { id: actual.global_block_id })}>Editar el bloque «{actual.bloque?.name}»</Enlace></p>
                {finos.activo ? <p className="op-aviso op-aviso--ambar">Los ajustes finos de un bloque global se hacen en Bloques globales y valen en todas las páginas: <Enlace a={rutaDe('bloque', { id: actual.global_block_id })}>Editar el bloque</Enlace>.</p> : null}
                <p className="op-ayuda">«Desvincular» (convertirlo en una sección propia de esta página) llega en la fase 6.</p>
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
        ) : <p className="op-vacio">Esta página no tiene secciones. Añade la primera.</p>}
        <BotonVerVista vista={vista} controla="op-vista-pagina" />
      </section>

      <VistaDeLaPagina pagina={paginaVista} actual={actual} previa={previa} idioma={idioma} vista={vista} referencias={referencias}
        finos={finos} ancho={ancho} setAncho={setAncho}
        alCambiarImagen={g ? (ruta) => setImagenVista({ ruta, seccion: actual.id }) : undefined}
        alElegir={(id) => {
          elegir(id)
          // En el móvil, después de elegir, se vuelve al formulario de esa sección.
          if (vista.abierta) { vista.cerrar({ devolverFoco: false }); setTimeout(() => tituloFormulario.current?.focus(), 0) }
        }} />

      {imagenVista && g && imagenVista.seccion === actual?.id ? (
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
              nombreSeccion={actual ? `${indice}. ${nombreActual}` : ''}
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
    <Modal titulo="Añadir sección" alCerrar={alCerrar} ancho="ancho">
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

function AjustesPagina({ pagina, edicion, referencias, setDatos, recargar, irAjustes }) {
  const { cliente } = usePanel()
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
        <p className="op-ayuda">Plantilla: {TIPOS[pagina.kind]}. Al cambiar una dirección publicada, la publicación creará sola una redirección 301 (fase 4).</p>
      </Panel>
      {pagina.kind === 'subservicio' ? (
        <Panel titulo="Página madre" id="aj-madre">
          <div className="op-campo">
            <label className="op-campo__etiqueta" htmlFor="aj-madre-sel">Servicio del que cuelga</label>
            <select id="aj-madre-sel" className="op-entrada" value={madre} onChange={(e) => setMadre(e.target.value)}>
              {servicios.map((s) => <option key={s.id} value={s.id}>{s.internal_name}</option>)}
            </select>
          </div>
          <AvisoError error={accion.error} alRecargar={recargar} />
          <div className="op-barra-guardar">
            <button type="button" className="op-boton op-boton--principal" disabled={accion.ocupado || madre === pagina.parent_id} onClick={cambiarMadre}>
              Cambiar de servicio
            </button>
            <Hecho texto={accion.hecho} />
          </div>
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
        <p className="op-ayuda">Se guarda solo mientras escribes. Nada llega a la web hasta pulsar Publicar.</p>
      </Panel>
    </div>
  )
}
