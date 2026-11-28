// Formulario generado desde un modelo (src/shared/modelos.js) con su botón
// Guardar: ajustes generales, titulares, páginas legales,
// cookies y servicios externos.
//
// modo:
//  - 'parcial': PUT con solo lo que ha cambiado (+ updated_at)
//  - 'ajuste':  PUT { value: <todo>, updated_at } (site_settings)
//  - 'crear':   POST con todo (sin updated_at)
import { useEffect, useMemo, useState } from 'react'
import { usePanel } from '../contexto.js'
import Formulario from './Formulario.jsx'
import { AvisoError, Hecho, useAccion } from './comun.jsx'
import { cambiosDe } from '../formularios.js'

export default function FormularioGuardable({
  campos, valor, version, ruta, modo = 'parcial', prefijo, alGuardar, alRecargar, omitir, referencias,
  textoBoton, otrasAcciones, antesDeGuardar, contexto,
}) {
  const { cliente } = usePanel()
  const [borrador, setBorrador] = useState(valor ?? {})
  const accion = useAccion()
  const original = useMemo(() => JSON.stringify(valor ?? {}), [valor])
  useEffect(() => { setBorrador(valor ?? {}) }, [valor])
  const sucio = JSON.stringify(borrador) !== original
  const pref = prefijo ?? (modo === 'ajuste' ? 'value' : '')
  const porCampo = accion.error?.tipo === 'validacion' ? accion.error.porCampo : {}

  const guardar = () => accion.ejecutar(async () => {
    const datos = antesDeGuardar ? antesDeGuardar(borrador) : borrador
    let r
    if (modo === 'crear') r = await cliente.post(ruta, datos)
    else if (modo === 'ajuste') r = await cliente.guardar(ruta, { value: datos }, version ?? null)
    else r = await cliente.guardar(ruta, cambiosDe(JSON.parse(original), datos), version)
    alGuardar?.(r)
    if (modo === 'crear') setBorrador(valor ?? {})
    return r
  }, modo === 'crear' ? 'Añadido' : 'Guardado')

  return (
    <div className="op-formulario-guardable">
      {/* Sin guardado automático, no hay historial de pantalla: los textos con formato llevan el suyo (Ctrl+Z). */}
      <Formulario campos={campos} valor={borrador} alCambiar={(v) => setBorrador(v)} prefijo={pref} porCampo={porCampo} omitir={omitir} referencias={referencias} contexto={contexto} historialPropio />
      <AvisoError error={accion.error} alRecargar={accion.error?.tipo === 'conflicto' ? alRecargar : undefined} />
      <div className="op-barra-guardar">
        <button type="button" className="op-boton op-boton--principal" onClick={guardar} disabled={accion.ocupado || (modo !== 'crear' && !sucio)}>
          {accion.ocupado ? 'Guardando…' : textoBoton ?? (modo === 'crear' ? 'Añadir' : 'Guardar')}
        </button>
        {modo !== 'crear' ? (
          <button type="button" className="op-boton" onClick={() => { setBorrador(JSON.parse(original)); accion.limpiar() }} disabled={accion.ocupado || !sucio}>Descartar cambios</button>
        ) : null}
        {otrasAcciones}
        <Hecho texto={accion.hecho} />
        {sucio && modo !== 'crear' && !accion.ocupado ? <span className="op-ayuda">Cambios sin guardar</span> : null}
      </div>
    </div>
  )
}
