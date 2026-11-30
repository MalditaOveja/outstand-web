// Bloques globales (§3.6) y Menú y pie (§3.7).
// Al editar un bloque: el mismo formulario que una sección y la vista previa en
// vivo, con el bloque en una página donde se usa (o en una página de ejemplo).
// Fase 3: se guarda solo 1,5 s después de dejar de escribir (también el
// nombre), y se puede deshacer y rehacer (Ctrl+Z, Ctrl+Mayús+Z o los botones).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePanel } from '../contexto.js'
import {
  Cabecera, Cargando, ErrorCarga, Enlace, Insignia, Hueco, Panel, Confirmar, AvisoError, Hecho, Vacio,
  useCarga, useAccion, useReferencias,
} from '../componentes/comun.jsx'
import EditorSeccion from '../componentes/EditorSeccion.jsx'
import VistaEnVivo, { useVistaMovil, BotonVerVista, ColumnaVista, anchoSegunPantalla, anchoGuardado } from '../componentes/VistaEnVivo.jsx'
import { useAjustesFinos } from '../componentes/AjustesFinos.jsx'
import { useEdicion, BarraEdicion } from '../componentes/Edicion.jsx'
import { cambiosArriba } from '../guardado.js'
import { sitioConBloque, conPaginaDeEjemplo, paginasParaBloque, marcasDeBloque, conMedios } from '../vista-en-vivo.js'
import { esquemaDe } from '../../shared/schemas/index.js'
import { leerRuta, rutaDe } from '../rutas.js'
import { useTurnoEditor, BandaTurno, InsigniaSoloLectura, NotaSoloLectura } from '../componentes/Turno.jsx'
import { SoloLectura, useSoloLectura, camposSoloLectura } from '../componentes/SoloLectura.jsx'

function UsadoEn({ usos }) {
  if (!usos?.length) return <span className="op-ayuda">No se usa en ninguna página.</span>
  return (
    <span>
      Usado en:{' '}
      {usos.map((u, i) => (
        <span key={u.page_id}>{i ? ', ' : ''}<Enlace a={rutaDe('editor', { id: u.page_id })}>{u.internal_name}</Enlace></span>
      ))}
    </span>
  )
}

export function Bloques() {
  const { cliente } = usePanel()
  const carga = useCarga('/bloques')
  const [borrar, setBorrar] = useState(null)
  const accion = useAccion()
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Bloques globales" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Bloques globales" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const bloques = carga.datos.bloques
  return (
    <>
      <Cabecera titulo="Bloques globales" descripcion="Bloques que se editan una vez y se repiten en varias páginas. Un cambio aquí se ve en todas las páginas que los usan." />
      <Hecho texto={accion.hecho} />
      <ul className="op-tarjetas">
        {bloques.map((b) => (
          <li key={b.id} className="op-tarjeta">
            <div className="op-tarjeta__cabecera">
              <h2 className="op-tarjeta__titulo"><Enlace a={rutaDe('bloque', { id: b.id })}>{b.name}</Enlace></h2>
              <span>
                <Insignia>{esquemaDe(b.type)?.nombre ?? b.type}</Insignia>{' '}
                {b.system ? <Insignia tono="gris" titulo="No se puede borrar">Del sistema</Insignia> : null}
              </span>
            </div>
            <p><UsadoEn usos={b.usado_en} /></p>
            <div className="op-barra-guardar">
              <Enlace className="op-boton" a={rutaDe('bloque', { id: b.id })}>Editar</Enlace>
              {!b.system ? (
                <button type="button" className="op-boton op-boton--peligro-suave" disabled={b.usado_en.length > 0}
                  title={b.usado_en.length ? 'Quítalo antes de las páginas que lo usan' : undefined} onClick={() => setBorrar(b)}>Borrar</button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <Hueco fase={6} titulo="Crear bloques">
        <p>Un bloque nuevo se crea desde una sección con «Convertir en bloque global», y «Desvincular» convierte un bloque de una página en una sección propia.</p>
      </Hueco>
      {borrar ? (
        <Confirmar titulo={`Borrar el bloque «${borrar.name}»`} textoBoton="Borrar" peligro ocupado={accion.ocupado} error={accion.error} alCerrar={() => setBorrar(null)}
          alConfirmar={() => accion.ejecutar(async () => { const r = await cliente.del(`/bloques/${borrar.id}`); setBorrar(null); carga.recargar(); return r }, 'Borrado')}>
          <p>No se usa en ninguna página. No se puede deshacer.</p>
        </Confirmar>
      ) : null}
    </>
  )
}

/** Lo que guarda el guardador de un bloque (el nombre, solo si no es del sistema). */
export const valorBloque = (b) => ({ design: b.design ?? {}, content: b.content ?? {}, ...(b.system ? {} : { name: b.name }) })

export function EditorBloque({ params }) {
  const { cliente } = usePanel()
  const carga = useCarga(`/bloques/${params.id}`)
  const previa = useCarga('/vista-previa')
  const refs = useReferencias()
  const vista = useVistaMovil()
  const edicion = useEdicion({
    mismaPantalla: (href) => {
      const u = new URL(href, window.location.origin)
      const r = leerRuta(u.pathname, u.search)
      return r.pantalla === 'bloque' && r.params.id === params.id
    },
  })
  const bloque = carga.datos?.bloque
  const { setDatos } = carga
  // Turno de edición (decisión 30): esta pestaña lo coge al abrir el bloque y lo suelta al salir.
  // Sin el turno, el bloque se mira en solo lectura (banda «Mireia está editando el bloque…»).
  const actualizar = useCallback(async () => {
    const d = await cliente.get(`/bloques/${params.id}`)
    setDatos(d)
  }, [cliente, params.id, setDatos])
  const turno = useTurnoEditor({ tipo: 'bloque', id: params.id, titulo: bloque?.name ?? '', edicion, actualizar })
  const sl = turno.soloLectura
  const clave = `bloque:${params.id}`
  const crear = useCallback(() => ({
    valor: valorBloque(bloque),
    version: bloque.updated_at,
    guardar: async (v, version, base) => {
      const r = await cliente.guardar(`/bloques/${bloque.id}`, cambiosArriba(base, v), version)
      return { version: r.bloque.updated_at, respuesta: r }
    },
    alGuardar: (r) => setDatos({ ok: true, bloque: r.bloque }),
  }), [bloque, cliente, setDatos])
  const g = bloque ? edicion.guardador(clave, crear) : null

  // Ajustes finos del bloque: valen en todas las páginas donde se usa.
  const [ancho, setAncho] = useState(() => anchoGuardado(anchoSegunPantalla()))
  const finos = useAjustesFinos({
    seccionId: bloque?.id ?? null,
    tipo: bloque?.type ?? null,
    design: g?.valor.design ?? {},
    content: g?.valor.content ?? {},
    cambiar: (design, o) => {
      if (!g) return
      edicion.cambiar(clave, { ...g.valor, design }, { etiqueta: `${o.etiqueta} en el bloque «${bloque.name}»`, agrupar: o.agrupar })
    },
    historial: edicion.historial,
    nombre: bloque ? `el bloque «${bloque.name}»` : '',
    ancho,
    setAncho,
  })

  // En solo lectura, sin el interruptor de los ajustes finos.
  useEffect(() => { if (sl && finos.activo) finos.setActivo(false) }, [sl]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (bloque) edicion.existente(clave)?.sincronizar({ valor: valorBloque(bloque), version: bloque.updated_at })
  }, [bloque, clave, edicion.existente]) // eslint-disable-line react-hooks/exhaustive-deps

  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Bloque global" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Bloque global" antes={<Enlace a="/admin/bloques">← Bloques globales</Enlace>} /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const esquema = esquemaDe(bloque.type)
  const atras = bloque.system ? <Enlace a="/admin/menu-y-pie">← Menú y pie</Enlace> : <Enlace a="/admin/bloques">← Bloques globales</Enlace>
  const valor = g.valor
  const error = g.estado.error
  const porCampo = error?.tipo === 'validacion' ? error.porCampo : {}
  const cambiar = (nuevo, etiqueta, o) => edicion.cambiar(clave, nuevo, { etiqueta, ...(o?.paso ? { agrupar: false } : {}) })
  const recargar = () => { edicion.recargar(clave); carga.recargar() }

  return (
    <SoloLectura activo={sl} frase={turno.textos.frase} intento={turno.textos.intento} alAbrir={turno.textos.alAbrir} foco={turno.foco} edicion={edicion}>
      <Cabecera antes={atras} titulo={valor.name?.trim() || bloque.name}
        descripcion={<><Insignia>{esquema?.nombre ?? bloque.type}</Insignia>{sl ? <> <InsigniaSoloLectura /></> : null} <UsadoEn usos={bloque.usado_en} /></>}
        acciones={sl ? null : <BarraEdicion edicion={edicion} />} ayuda={bloque.system ? 'menu-y-pie' : 'bloques-globales'} />
      <BandaTurno turno={turno} />
      <div className="op-editor op-editor--bloque">
        <section className="op-editor__formulario" aria-label="Formulario del bloque">
          {esquema ? (
            <EditorSeccion
              esquema={esquema}
              valor={valor}
              error={error}
              referencias={refs.referencias}
              queEs="este bloque"
              alRecargar={recargar}
              donde={`Bloque «${bloque.name}»`}
              finos={finos}
              alCambiar={(v, o) => cambiar({ ...valor, ...v }, o?.etiqueta ? `${o.etiqueta} en el bloque «${bloque.name}»` : `Cambio en el bloque «${bloque.name}»`, o)}
              antes={(
                <>
                  {!bloque.system ? (
                    <NombreBloque valor={valor.name ?? ''} error={porCampo.name} alCambiar={(name) => cambiar({ ...valor, name }, 'Nombre del bloque')} />
                  ) : null}
                  {bloque.type === 'pie' ? <p className="op-ayuda">Los enlaces legales y «Configurar cookies» (cuando el banner esté activo) se añaden solos al pie.</p> : null}
                  {bloque.type === 'menu' ? <p className="op-ayuda">Si la etiqueta de un elemento está vacía, se usa el título de la página.</p> : null}
                </>
              )}
            />
          ) : <AvisoError error={{ tipo: 'servidor', message: `Tipo de bloque desconocido: ${bloque.type}` }} />}
          {sl ? <NotaSoloLectura texto={turno.textos.nota} /> : null}
          <BotonVerVista vista={vista} controla="op-vista-bloque" />
        </section>
        <ColumnaVista vista={vista} id="op-vista-bloque">
          <VistaDelBloque bloque={bloque} borrador={{ id: bloque.id, design: finos.temporal ?? valor.design, content: valor.content }} previa={previa} vista={vista} medios={refs.referencias.medios}
            finos={finos} ancho={ancho} setAncho={setAncho} />
        </ColumnaVista>
      </div>
    </SoloLectura>
  )
}

/** El nombre de un bloque que no es del sistema (de solo lectura sin el turno). */
function NombreBloque({ valor, error, alCambiar }) {
  const sl = useSoloLectura()
  return (
    <div className="op-campo">
      <label className="op-campo__etiqueta" htmlFor="bl-nombre">Nombre del bloque (solo se ve en el panel)</label>
      <input id="bl-nombre" className="op-entrada" type="text" maxLength={80} value={valor}
        aria-invalid={error ? 'true' : undefined} {...camposSoloLectura(sl, error ? 'bl-nombre-error' : undefined)}
        onChange={(e) => alCambiar(e.target.value)} />
      {error ? <p className="op-error-campo" id="bl-nombre-error" role="alert">{error}</p> : null}
    </div>
  )
}

/** Vista previa de un bloque: en una página donde se usa o en una página de ejemplo. */
function VistaDelBloque({ bloque, borrador, previa, vista, medios, finos, ancho, setAncho }) {
  const base = previa.datos?.sitio ?? null
  const sitio = useMemo(
    () => (base ? conMedios(conPaginaDeEjemplo(sitioConBloque(base, bloque, borrador), bloque.id), medios) : null),
    [base, bloque, borrador, medios],
  )
  const opciones = useMemo(() => paginasParaBloque(bloque, base), [bloque, base])
  const [verEn, setVerEn] = useState('')
  const elegida = opciones.some((o) => o.id === verEn) ? verEn : opciones[0]?.id
  if (previa.error) return <AvisoError error={previa.error} alReintentar={previa.recargar} />
  if (!sitio || !elegida) return <Cargando texto="Cargando la vista previa…" />
  const marcas = marcasDeBloque(bloque, sitio.paginas[elegida])
  const etiqueta = bloque.type === 'menu' ? 'Menú' : bloque.type === 'pie' ? 'Pie' : bloque.name

  return (
    <VistaEnVivo
      sitio={sitio}
      paginaId={elegida}
      marcas={marcas}
      etiquetaMarca={etiqueta}
      ancho={ancho}
      alCambiarAncho={setAncho}
      finos={finos}
      alActualizar={previa.recargar}
      actualizando={previa.cargando}
      alCerrar={vista.abierta ? vista.cerrar : undefined}
      botonCerrar={vista.botonCerrar}
      extra={(
        <label className="op-previa__ver-en">
          <span>Ver en</span>
          <select className="op-entrada" value={elegida} onChange={(e) => setVerEn(e.target.value)}>
            {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
        </label>
      )}
      avisos={!bloque.system && !bloque.usado_en?.length
        ? <p className="op-previa__aviso">Este bloque no se usa en ninguna página: aquí se ve en una página de ejemplo.</p>
        : null}
    />
  )
}

export function MenuPie() {
  const carga = useCarga('/bloques')
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Menú y pie" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Menú y pie" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const menu = carga.datos.bloques.find((b) => b.key === 'menu')
  const pie = carga.datos.bloques.find((b) => b.key === 'pie')
  return (
    <>
      <Cabecera titulo="Menú y pie" descripcion="Los dos bloques del sistema: el menú principal de la cabecera y el pie de todas las páginas." />
      <div className="op-rejilla op-rejilla--2">
        <Panel titulo="Menú principal" id="mp-menu">
          {menu ? (
            <>
              <p>{(menu.content.elementos ?? []).length} elementos.</p>
              <p className="op-ayuda">Cada elemento es una página de la web o un enlace externo, con su etiqueta por idioma.</p>
              <Enlace className="op-boton op-boton--principal" a={rutaDe('bloque', { id: menu.id })}>Editar el menú</Enlace>
            </>
          ) : <Vacio>No se encuentra el bloque del menú.</Vacio>}
        </Panel>
        <Panel titulo="Pie de página" id="mp-pie">
          {pie ? (
            <>
              <p>Logo, frase, correo, {(pie.content.redes ?? []).length} redes sociales y {(pie.content.enlaces ?? []).length} enlaces.</p>
              <p className="op-ayuda">Los enlaces legales se añaden solos.</p>
              <Enlace className="op-boton op-boton--principal" a={rutaDe('bloque', { id: pie.id })}>Editar el pie</Enlace>
            </>
          ) : <Vacio>No se encuentra el bloque del pie.</Vacio>}
        </Panel>
      </div>
    </>
  )
}
