// Editor de página (§3.4). Tres zonas en escritorio: secciones (izquierda),
// formulario de la sección (centro) y vista previa en vivo (derecha): la web
// con lo que hay en el formulario aunque no se haya guardado, en Escritorio,
// Tableta o Móvil y en cada idioma; un clic en una sección la elige.
// Pestaña «Ajustes de la página»: nombre, título, dirección, cabecera,
// visible, listas, SEO y ficha (servicios y trabajos).
// En el móvil: una columna (lista → formulario) y la vista previa con un botón.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePanel } from '../contexto.js'
import {
  Cabecera, Cargando, ErrorCarga, Enlace, Insignia, AvisoError, Confirmar, Hecho, Panel,
  useCarga, useAccion, useReferencias,
} from '../componentes/comun.jsx'
import Modal from '../componentes/Modal.jsx'
import EditorSeccion from '../componentes/EditorSeccion.jsx'
import VistaEnVivo, { useVistaMovil, BotonVerVista, ColumnaVista, anchoSegunPantalla } from '../componentes/VistaEnVivo.jsx'
import FormularioGuardable from '../componentes/FormularioGuardable.jsx'
import { esquemaDe, tiposBiblioteca, GRUPOS_BIBLIOTECA } from '../../shared/schemas/index.js'
import { camposPagina } from '../../shared/modelos.js'
import { primerTexto, moverId } from '../formularios.js'
import { rutaDe, rutaVistaPrevia } from '../rutas.js'
import { sitioConPagina } from '../vista-en-vivo.js'

const TIPOS = { inicio: 'Inicio', servicio: 'Servicio', subservicio: 'Subservicio', pagina: 'Página libre', trabajo: 'Trabajo' }
const CLAVES_AJUSTES = ['internal_name', 'title', 'slug', 'header_style', 'visible', 'show_in_lists', 'seo', 'meta']

/** Nombre y primer texto de una sección para la lista. */
function describirSeccion(s, idioma) {
  if (s.type === 'bloque_global') return { nombre: 'Bloque global', texto: s.bloque?.name ?? '' }
  const e = esquemaDe(s.type)
  return { nombre: e?.nombre ?? s.type, texto: e ? primerTexto(e.contenido, s.content, idioma) : '' }
}

export default function EditorPagina({ params }) {
  const { navegar, registrarSalida, idioma } = usePanel()
  const carga = useCarga(`/paginas/${params.id}`)
  // El resto de la web (menú, pie, bloques, otras páginas) para la vista previa.
  const previa = useCarga('/vista-previa')
  const refs = useReferencias()
  const [sucio, setSucio] = useState(false)

  // Aviso al salir con cambios sin guardar (otra pantalla, otra sección o cerrar la pestaña).
  useEffect(() => {
    registrarSalida(() => !sucio || window.confirm('Tienes cambios sin guardar. ¿Salir sin guardarlos?'))
    const antes = (e) => { if (sucio) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', antes)
    return () => { registrarSalida(null); window.removeEventListener('beforeunload', antes) }
  }, [sucio, registrarSalida])

  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Página" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Página" antes={<Enlace a="/admin/paginas">← Páginas</Enlace>} /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const pagina = carga.datos.pagina
  const pestana = params.pestana ?? 'secciones'
  const ir = (cambios) => navegar(rutaDe('editor', { id: pagina.id, pestana, seccion: params.seccion, ...cambios }), { reemplazar: true })

  return (
    <>
      <Cabecera
        antes={<Enlace a="/admin/paginas">← Páginas</Enlace>}
        titulo={pagina.internal_name}
        descripcion={(
          <>
            <span className="op-arbol__ruta">{pagina.path?.[idioma] ?? pagina.path?.es ?? ''}</span>{' '}
            <Insignia>{TIPOS[pagina.kind]}</Insignia>{' '}
            {!pagina.visible ? <Insignia tono="gris">Oculta</Insignia> : <Insignia tono="verde">Visible</Insignia>}
          </>
        )}
        acciones={(
          <>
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
        ? <AjustesPagina pagina={pagina} referencias={refs.referencias} alGuardar={(r) => carga.setDatos({ ok: true, pagina: r.pagina })} alRecargar={carga.recargar} />
        : <Secciones pagina={pagina} seleccion={params.seccion} ir={ir} recargar={carga.recargar} setDatos={carga.setDatos} referencias={refs.referencias} sucio={sucio} setSucio={setSucio} previa={previa} />}
    </>
  )
}

function Secciones({ pagina, seleccion, ir, recargar, setDatos, referencias, sucio, setSucio, previa }) {
  const { cliente, idioma, modulos } = usePanel()
  const accion = useAccion()
  const [biblioteca, setBiblioteca] = useState(null) // { despues_de }
  const [borrar, setBorrar] = useState(null)
  const [copiar, setCopiar] = useState(null)
  const secciones = pagina.secciones
  const actual = secciones.find((s) => s.id === seleccion) ?? secciones[0] ?? null
  const alCambiarEstado = useCallback((v) => setSucio(v), [setSucio])
  // Lo que hay ahora en el formulario de la sección (aunque no se haya guardado).
  const [borrador, setBorrador] = useState(null)
  // En el móvil, la vista previa se abre con un botón y ocupa la pantalla.
  const vista = useVistaMovil()
  const tituloFormulario = useRef(null)

  const hacer = (fn, texto, despues) => accion.ejecutar(async () => {
    const r = await fn()
    despues?.(r)
    recargar()
    return r
  }, texto)

  const elegir = (id) => ir({ seccion: id })
  const ids = secciones.map((s) => s.id)
  const mover = (s, delta) => hacer(() => cliente.put(`/paginas/${pagina.id}/secciones/orden`, { ids: moverId(ids, s.id, delta) }), 'Orden guardado')
  const alternar = (s) => hacer(() => cliente.guardar(`/secciones/${s.id}`, { hidden: !s.hidden }, s.updated_at), s.hidden ? 'Visible' : 'Oculta')
  const duplicar = (s) => hacer(() => cliente.post(`/secciones/${s.id}/duplicar`), 'Duplicada', (r) => elegir(r.seccion.id))
  const anadir = (cuerpo) => hacer(() => cliente.post(`/paginas/${pagina.id}/secciones`, cuerpo), 'Añadida', (r) => { setBiblioteca(null); elegir(r.seccion.id) })
  const bloqueado = accion.ocupado || sucio

  return (
    <div className="op-editor">
      <section className="op-editor__lista" aria-labelledby="ed-secciones">
        <h2 id="ed-secciones" className="op-tarjeta__titulo">Secciones ({secciones.length})</h2>
        {sucio ? <p className="op-ayuda">Guarda o descarta los cambios de la sección antes de reordenar, ocultar o añadir.</p> : null}
        <AvisoError error={accion.error} alRecargar={recargar} alReintentar={recargar} />
        <Hecho texto={accion.hecho} />
        <button type="button" className="op-boton op-boton--bloque" disabled={bloqueado} onClick={() => setBiblioteca({ despues_de: null })}>+ Añadir sección al principio</button>
        <ol className="op-secciones">
          {secciones.map((s, i) => {
            const d = describirSeccion(s, idioma)
            const elegida = actual?.id === s.id
            return (
              <li key={s.id} className={`op-secciones__item${elegida ? ' op-secciones__item--elegida' : ''}${s.hidden ? ' op-secciones__item--oculta' : ''}`}>
                <button type="button" className="op-secciones__boton" aria-current={elegida ? 'true' : undefined} onClick={() => elegir(s.id)}>
                  <span className="op-secciones__tipo">{i + 1}. {d.nombre}{s.hidden ? ' · oculta' : ''}</span>
                  <span className="op-secciones__texto">{d.texto || 'Sin texto'}</span>
                </button>
                {elegida ? (
                  <div className="op-secciones__acciones" role="group" aria-label="Acciones de la sección">
                    <button type="button" className="op-boton op-boton--icono" disabled={bloqueado || i === 0} onClick={() => mover(s, -1)} aria-label="Subir la sección">↑</button>
                    <button type="button" className="op-boton op-boton--icono" disabled={bloqueado || i === secciones.length - 1} onClick={() => mover(s, 1)} aria-label="Bajar la sección">↓</button>
                    <button type="button" className="op-boton" disabled={bloqueado} aria-pressed={s.hidden} onClick={() => alternar(s)}>{s.hidden ? 'Mostrar' : 'Ocultar'}</button>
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
                <p className="op-ayuda">«Desvincular» (convertirlo en una sección propia de esta página) llega en la fase 6.</p>
              </div>
            ) : (
              <EditorSeccion
                esquema={esquemaDe(actual.type)}
                datos={actual}
                rutaGuardar={`/secciones/${actual.id}`}
                referencias={referencias}
                alCambiarEstado={alCambiarEstado}
                alCambiarBorrador={setBorrador}
                alRecargar={recargar}
                alGuardar={(r) => setDatos((d) => ({ ...d, pagina: { ...d.pagina, secciones: d.pagina.secciones.map((x) => (x.id === r.seccion.id ? r.seccion : x)) } }))}
              />
            )}
          </>
        ) : <p className="op-vacio">Esta página no tiene secciones. Añade la primera.</p>}
        <BotonVerVista vista={vista} controla="op-vista-pagina" />
      </section>

      <VistaDeLaPagina pagina={pagina} actual={actual} borrador={borrador} previa={previa} idioma={idioma} vista={vista}
        alElegir={(id) => {
          elegir(id)
          // En el móvil, después de elegir, se vuelve al formulario de esa sección.
          if (vista.abierta) { vista.cerrar({ devolverFoco: false }); setTimeout(() => tituloFormulario.current?.focus(), 0) }
        }} />

      {biblioteca ? <Biblioteca modulos={modulos} pagina={pagina} ocupado={accion.ocupado} error={accion.error} alElegir={(c) => anadir({ ...c, despues_de: biblioteca.despues_de })} alCerrar={() => setBiblioteca(null)} /> : null}
      {borrar ? (
        <Confirmar titulo="Borrar la sección" textoBoton="Borrar" peligro ocupado={accion.ocupado} error={accion.error} alCerrar={() => setBorrar(null)}
          alConfirmar={() => hacer(() => cliente.del(`/secciones/${borrar.id}`), 'Borrada', () => { setBorrar(null); ir({ seccion: undefined }) })}>
          <p>Se borrará la sección «{describirSeccion(borrar, idioma).nombre}» de esta página. {borrar.type === 'bloque_global' ? 'El bloque global no se borra: sigue en las demás páginas.' : 'No se puede deshacer.'}</p>
        </Confirmar>
      ) : null}
      {copiar ? <CopiarSeccion seccion={copiar} pagina={pagina} paginas={referencias.paginas} alCerrar={() => setCopiar(null)} /> : null}
    </div>
  )
}

/**
 * Columna derecha del editor: la página como se verá en la web, con la sección
 * del formulario tal como está en pantalla. En el móvil (panel a una columna)
 * se abre con un botón y ocupa toda la pantalla.
 */
function VistaDeLaPagina({ pagina, actual, borrador, previa, alElegir, idioma, vista }) {
  const sitio = useMemo(
    () => (previa.datos?.sitio ? sitioConPagina(previa.datos.sitio, { pagina, seleccion: actual?.id, borrador }) : null),
    [previa.datos, pagina, actual?.id, borrador],
  )
  const anchoInicial = useMemo(anchoSegunPantalla, [])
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
              anchoInicial={anchoInicial}
              alActualizar={previa.recargar}
              actualizando={previa.cargando}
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

function CopiarSeccion({ seccion, pagina, paginas, alCerrar }) {
  const { cliente, navegar } = usePanel()
  const [destino, setDestino] = useState('')
  const accion = useAccion()
  return (
    <Confirmar titulo="Copiar la sección a otra página" textoBoton="Copiar" ocupado={accion.ocupado} error={accion.error} alCerrar={alCerrar}
      alConfirmar={() => destino && accion.ejecutar(async () => {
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

function AjustesPagina({ pagina, referencias, alGuardar, alRecargar }) {
  const { cliente } = usePanel()
  const campos = useMemo(() => camposPagina(pagina.kind), [pagina.kind])
  const valor = useMemo(() => Object.fromEntries(CLAVES_AJUSTES.map((k) => [k, pagina[k]]).filter(([, v]) => v !== undefined)), [pagina])
  const omitir = useMemo(() => [
    ...(pagina.kind === 'inicio' ? ['slug'] : []),
    ...(Object.keys(campos.meta.campos).length === 0 ? ['meta'] : []),
  ], [pagina.kind, campos])
  const servicios = referencias.paginas.filter((p) => p.kind === 'servicio')
  const [madre, setMadre] = useState(pagina.parent_id ?? '')
  const accion = useAccion()
  useEffect(() => setMadre(pagina.parent_id ?? ''), [pagina.parent_id])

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
          <AvisoError error={accion.error} alRecargar={alRecargar} />
          <div className="op-barra-guardar">
            <button type="button" className="op-boton op-boton--principal" disabled={accion.ocupado || madre === pagina.parent_id}
              onClick={() => accion.ejecutar(async () => { const r = await cliente.guardar(`/paginas/${pagina.id}`, { parent_id: madre }, pagina.updated_at); alGuardar(r); return r })}>
              Cambiar de servicio
            </button>
            <Hecho texto={accion.hecho} />
          </div>
        </Panel>
      ) : null}
      <Panel titulo="Ajustes" id="aj-form">
        <FormularioGuardable campos={campos} valor={valor} version={pagina.updated_at} ruta={`/paginas/${pagina.id}`} modo="parcial"
          omitir={omitir} referencias={referencias} alGuardar={alGuardar} alRecargar={alRecargar} />
      </Panel>
    </div>
  )
}
