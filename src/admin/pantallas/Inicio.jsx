// Inicio del panel (§3.2): última publicación, cambios sin publicar, revisión
// antes de publicar (§8.4, la misma que la ventana Publicar), últimos mensajes
// y accesos rápidos.
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Enlace, Panel, Vacio, Insignia, useCarga } from '../componentes/comun.jsx'
import { ListaRevision } from '../componentes/Publicar.jsx'
import { fechaHora, nombreDe } from '../formato.js'
import { rutaDe } from '../rutas.js'

const OTROS = {
  colores: ['Colores de marca', 'marca'], idiomas: ['Idiomas', 'idiomas'], legal: ['Legal', 'legal'],
  cookies: ['Cookies y servicios externos', 'cookies'], imagenes: ['Imágenes', 'medios'], redirecciones: ['Redirecciones', 'ajustes'],
}

export default function Inicio() {
  const { estado, nombres, yo, modulos } = usePanel()
  const mensajes = useCarga('/mensajes?filtro=todos')
  const revision = useCarga('/revision')
  const cambios = estado?.cambios ?? { paginas: [], bloques: [], ajustes: [], otros: [] }
  const total = cambios.paginas.length + cambios.bloques.length + cambios.ajustes.length + cambios.otros.length
  const saludo = yo?.name ? `Hola, ${yo.name}` : 'Inicio'

  return (
    <>
      <Cabecera titulo={saludo} descripcion="Resumen del borrador de la web y accesos rápidos." />
      <div className="op-rejilla op-rejilla--2">
        <Panel titulo="Última publicación" id="ini-pub">
          {estado?.publicado ? (
            <p>{fechaHora(estado.publicado.fecha)} · {nombreDe(estado.publicado.por, nombres)}{estado.publicado.nota ? ` · «${estado.publicado.nota}»` : ''}</p>
          ) : (
            <p>Todavía no se ha publicado nunca.</p>
          )}
          <p className="op-ayuda">Último cambio en el borrador: {fechaHora(estado?.ultimo_cambio)}</p>
        </Panel>

        <Panel titulo="Accesos rápidos" id="ini-rapidos">
          <ul className="op-acciones-rapidas">
            <li><Enlace className="op-boton" a="/admin/paginas?nueva=1">Nueva página</Enlace></li>
            {modulos.trabajos ? <li><Enlace className="op-boton" a="/admin/trabajos?nuevo=1">Nuevo trabajo</Enlace></li> : null}
          </ul>
        </Panel>
      </div>

      <Panel titulo={`Cambios sin publicar${total ? ` (${total})` : ''}`} id="ini-cambios">
        {!estado ? <Cargando /> : total === 0 ? <Vacio>No hay cambios desde la última publicación.</Vacio> : (
          <div className="op-rejilla op-rejilla--2">
            {cambios.paginas.length ? (
              <div>
                <h3 className="op-subtitulo">Páginas</h3>
                <ul className="op-lista-simple">
                  {cambios.paginas.slice(0, 8).map((p) => <li key={p.id}><Enlace a={rutaDe('editor', { id: p.id })}>{p.internal_name}</Enlace></li>)}
                  {cambios.paginas.length > 8 ? <li><Enlace a="/admin/paginas">y {cambios.paginas.length - 8} más</Enlace></li> : null}
                </ul>
              </div>
            ) : null}
            {cambios.bloques.length ? (
              <div>
                <h3 className="op-subtitulo">Bloques globales</h3>
                <ul className="op-lista-simple">
                  {cambios.bloques.map((b) => <li key={b.id}><Enlace a={rutaDe('bloque', { id: b.id })}>{b.name}</Enlace></li>)}
                </ul>
              </div>
            ) : null}
            {cambios.ajustes.length || cambios.otros.length ? (
              <div>
                <h3 className="op-subtitulo">Ajustes y otros</h3>
                <ul className="op-lista-simple">
                  {cambios.ajustes.length ? <li><Enlace a="/admin/ajustes">Ajustes ({cambios.ajustes.join(', ')})</Enlace></li> : null}
                  {cambios.otros.map((o) => <li key={o}>{OTROS[o] ? <Enlace a={`/admin/${OTROS[o][1]}`}>{OTROS[o][0]}</Enlace> : o}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </Panel>

      <Panel titulo="Revisión antes de publicar" id="ini-revision"
        acciones={<button type="button" className="op-boton" onClick={revision.recargar} disabled={revision.cargando}>Revisar otra vez</button>}>
        {revision.cargando && !revision.datos ? <Cargando texto="Revisando la web…" /> : revision.error ? <ErrorCarga error={revision.error} alReintentar={revision.recargar} /> : (
          revision.datos.revision.rojos.length + revision.datos.revision.ambar.length === 0
            ? <Vacio>Todo en orden: no hay nada que revisar antes de publicar.</Vacio>
            : <>
              <p className="op-ayuda">Lo rojo impide publicar; lo ámbar conviene revisarlo, pero se puede publicar igualmente.</p>
              <ListaRevision revision={revision.datos.revision} plegarAmbar={false} />
            </>
        )}
      </Panel>

      <Panel titulo="Últimos mensajes" id="ini-mensajes" acciones={<Enlace a="/admin/mensajes">Ver todos</Enlace>}>
        {mensajes.cargando ? <Cargando /> : mensajes.error ? <ErrorCarga error={mensajes.error} alReintentar={mensajes.recargar} /> : (
          mensajes.datos.mensajes.length === 0 ? <Vacio>No hay mensajes. Llegarán aquí cuando el formulario de contacto de la web esté funcionando.</Vacio> : (
            <ul className="op-lista-simple">
              {mensajes.datos.mensajes.slice(0, 5).map((m) => (
                <li key={m.id}>
                  {!m.read_at ? <Insignia tono="lima">Nuevo</Insignia> : null} <strong>{m.name}</strong> · {fechaHora(m.created_at)}
                </li>
              ))}
            </ul>
          )
        )}
      </Panel>
    </>
  )
}
