// Bloques globales (§3.6) y Menú y pie (§3.7).
import { useCallback, useEffect, useState } from 'react'
import { usePanel } from '../contexto.js'
import {
  Cabecera, Cargando, ErrorCarga, Enlace, Insignia, Hueco, Panel, Confirmar, AvisoError, Hecho, Vacio,
  useCarga, useAccion, useReferencias,
} from '../componentes/comun.jsx'
import EditorSeccion from '../componentes/EditorSeccion.jsx'
import { esquemaDe } from '../../shared/schemas/index.js'
import { rutaDe } from '../rutas.js'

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

export function EditorBloque({ params }) {
  const { registrarSalida } = usePanel()
  const carga = useCarga(`/bloques/${params.id}`)
  const refs = useReferencias()
  const [sucio, setSucio] = useState(false)
  const [nombre, setNombre] = useState('')
  const alCambiarEstado = useCallback((v) => setSucio(v), [])
  const bloque = carga.datos?.bloque
  useEffect(() => { if (bloque) setNombre(bloque.name) }, [bloque])
  const nombreSucio = Boolean(bloque) && nombre.trim() !== bloque.name

  useEffect(() => {
    const hay = sucio || nombreSucio
    registrarSalida(() => !hay || window.confirm('Tienes cambios sin guardar. ¿Salir sin guardarlos?'))
    return () => registrarSalida(null)
  }, [sucio, nombreSucio, registrarSalida])

  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Bloque global" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Bloque global" antes={<Enlace a="/admin/bloques">← Bloques globales</Enlace>} /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const esquema = esquemaDe(bloque.type)
  const atras = bloque.system ? <Enlace a="/admin/menu-y-pie">← Menú y pie</Enlace> : <Enlace a="/admin/bloques">← Bloques globales</Enlace>

  return (
    <>
      <Cabecera antes={atras} titulo={bloque.name} descripcion={<><Insignia>{esquema?.nombre ?? bloque.type}</Insignia> <UsadoEn usos={bloque.usado_en} /></>} />
      <div className="op-editor op-editor--bloque">
        <section className="op-editor__formulario" aria-label="Formulario del bloque">
          {!bloque.system ? (
            <div className="op-campo">
              <label className="op-campo__etiqueta" htmlFor="bl-nombre">Nombre del bloque (solo se ve en el panel)</label>
              <input id="bl-nombre" className="op-entrada" type="text" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </div>
          ) : null}
          {bloque.type === 'pie' ? <p className="op-ayuda">Los enlaces legales y «Configurar cookies» (cuando el banner esté activo) se añaden solos al pie.</p> : null}
          {bloque.type === 'menu' ? <p className="op-ayuda">Si la etiqueta de un elemento está vacía, se usa el título de la página.</p> : null}
          {esquema ? (
            <EditorSeccion
              esquema={esquema}
              datos={bloque}
              rutaGuardar={`/bloques/${bloque.id}`}
              referencias={refs.referencias}
              alCambiarEstado={alCambiarEstado}
              alRecargar={carga.recargar}
              alGuardar={(r) => carga.setDatos({ ok: true, bloque: r.bloque })}
              extra={{ sucio: nombreSucio, valores: nombreSucio && nombre.trim() ? { name: nombre.trim() } : {}, descartar: () => setNombre(bloque.name) }}
            />
          ) : <AvisoError error={{ tipo: 'servidor', message: `Tipo de bloque desconocido: ${bloque.type}` }} />}
        </section>
        <aside className="op-editor__vista" aria-label="Vista previa">
          <Hueco fase={2} titulo="Vista previa en vivo" />
        </aside>
      </div>
    </>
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
