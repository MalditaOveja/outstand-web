// Pantallas pequeñas: no encontrada, vista previa (fase 2) y sin acceso.
import { Cabecera, Enlace, Hueco } from '../componentes/comun.jsx'

export function NoEncontrada({ modulo }) {
  return (
    <>
      <Cabecera titulo={modulo ? 'Módulo desactivado' : 'No encontrada'} />
      <div className="op-tarjeta">
        <p>{modulo ? `Esta pantalla solo existe con el módulo «${modulo}» activado (Ajustes → Módulos).` : 'Esta pantalla del panel no existe.'}</p>
        <p><Enlace a="/admin">Volver al inicio del panel</Enlace></p>
      </div>
    </>
  )
}

export function VistaPrevia({ params }) {
  return (
    <>
      <Cabecera titulo="Vista previa" descripcion={params?.ruta ? `/${params.ruta}` : null} />
      <Hueco fase={2} titulo="Vista previa a pantalla completa">
        <p>Aquí se verá el borrador con los mismos componentes que la web pública, con la banda «Vista previa del borrador · no es la web pública», en escritorio, tableta o móvil.</p>
      </Hueco>
    </>
  )
}

/** «Acceso no autorizado» (401/403) o sesión caducada: sin el resto del panel. */
export function SinAcceso({ error }) {
  const caducada = error?.tipo === 'sesion'
  return (
    <div className="op-panel op-panel--arranque">
      <main className="op-sin-acceso" id="contenido">
        <p className="op-barra__marca">Outstand <span>panel</span></p>
        <h1>{caducada ? 'Tu sesión ha caducado' : 'Acceso no autorizado'}</h1>
        <p>
          {caducada
            ? 'Recarga la página para volver a entrar con el código que te llega por correo.'
            : 'Este correo no tiene acceso al panel. Si crees que es un error, avisa a Adrián. Para entrar con otro correo, sal y vuelve a entrar.'}
        </p>
        <p className="op-sin-acceso__acciones">
          {caducada ? <button type="button" className="op-boton op-boton--principal" onClick={() => window.location.reload()}>Recargar</button> : null}
          <a className="op-boton" href="/cdn-cgi/access/logout">Salir</a>
        </p>
      </main>
    </div>
  )
}
