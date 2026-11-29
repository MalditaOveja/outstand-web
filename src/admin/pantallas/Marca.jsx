// Marca (§3.11 y §4.3): los 10 colores con nombre, cada uno con su muestra,
// código y «Restaurar original». Es el único sitio del panel donde se escribe
// un color. La tabla de contraste en vivo, el aviso de contraste y la
// importación del JSON DTCG llegan en la fase 6. Los logos y el favicon se
// cambian con «Cambiar imagen» (desde la fase 3, parte 3) y se guardan con Guardar.
import { useEffect, useState } from 'react'
import { usePanel } from '../contexto.js'
import { Cabecera, Cargando, ErrorCarga, Hueco, Panel, AvisoError, Hecho, useCarga, useAccion, useReferencias } from '../componentes/comun.jsx'
import AjusteForm, { conAjuste } from '../componentes/AjusteForm.jsx'

const RE_COLOR = /^#[0-9A-Fa-f]{6}$/

function Color({ color, alGuardar, alRecargar }) {
  const { cliente } = usePanel()
  const [valor, setValor] = useState(color.value)
  const accion = useAccion()
  useEffect(() => setValor(color.value), [color.value])
  const valido = RE_COLOR.test(valor)
  const cambiado = valor.toUpperCase() !== color.value.toUpperCase()
  const id = `color-${color.key}`
  return (
    <li className="op-color">
      <span className="op-color__muestra" style={{ backgroundColor: valido ? valor : color.value }} aria-hidden="true" />
      <div className="op-color__datos">
        <label className="op-campo__etiqueta" htmlFor={id}>{color.label}</label>
        <div className="op-color__fila">
          <input id={id} className="op-entrada op-entrada--corta" type="text" value={valor} maxLength={7} spellCheck={false}
            aria-invalid={!valido || undefined} onChange={(e) => setValor(e.target.value.trim())} />
          <input type="color" className="op-color__selector" value={valido ? valor.toLowerCase() : color.value.toLowerCase()} aria-label={`Elegir ${color.label}`}
            onChange={(e) => setValor(e.target.value.toUpperCase())} />
          <button type="button" className="op-boton op-boton--principal" disabled={!valido || !cambiado || accion.ocupado}
            onClick={() => accion.ejecutar(async () => { const r = await cliente.guardar(`/marca/colores/${color.key}`, { value: valor }, color.updated_at); alGuardar(r.color); return r })}>Guardar</button>
          <button type="button" className="op-boton" disabled={valor.toUpperCase() === color.default_value.toUpperCase()} onClick={() => setValor(color.default_value)}>Restaurar original</button>
        </div>
        <p className="op-ayuda">Original: {color.default_value}{color.dtcg_path ? ` · ${color.dtcg_path}` : ''}{!valido ? ' · Escribe el color como #RRGGBB.' : ''}</p>
        <AvisoError error={accion.error} alRecargar={alRecargar} />
        <Hecho texto={accion.hecho} />
      </div>
    </li>
  )
}

export default function Marca() {
  const carga = useCarga(['/marca/colores', '/ajustes'])
  const refs = useReferencias()
  if (carga.cargando && !carga.datos) return <><Cabecera titulo="Marca" /><Cargando /></>
  if (carga.error) return <><Cabecera titulo="Marca" /><ErrorCarga error={carga.error} alReintentar={carga.recargar} /></>
  const [{ colores }, { ajustes }] = carga.datos
  const actualizar = (c) => carga.setDatos(([a, b]) => [{ ...a, colores: a.colores.map((x) => (x.key === c.key ? c : x)) }, b])
  return (
    <>
      <Cabecera titulo="Marca" descripcion="Los colores de la web. Si cambias uno aquí, cambia en toda la web (al publicar). Los fondos de las secciones se eligen entre estos colores." />
      <Panel titulo="Colores" id="mc-colores">
        <ul className="op-colores">
          {colores.map((c) => <Color key={c.key} color={c} alGuardar={actualizar} alRecargar={carga.recargar} />)}
        </ul>
      </Panel>
      <Hueco fase={6} titulo="Tabla de contraste, aviso de contraste y colores del sistema de diseño">
        <p>Los 6 fondos con el texto, los enlaces grandes y el botón, con la cifra de contraste y un aviso si alguna combinación no llega al mínimo. También se podrán traer y llevar los colores de vuestro sistema de diseño.</p>
      </Hueco>
      <Panel titulo="Logos y favicon" id="mc-logos">
        <p className="op-ayuda">El logo claro va sobre fondos oscuros (portada y cabecera oscura) y el oscuro, sobre fondos claros. Pulsa «Cambiar imagen» para elegir otro de Medios o subir uno nuevo (mejor en SVG). Los logos se ven siempre enteros: no tienen encuadre.</p>
        <AjusteForm clave="marca" ajustes={ajustes} referencias={refs.referencias} alRecargar={carga.recargar}
          alGuardar={(clave, r) => carga.setDatos(([a, b]) => [a, conAjuste(b, clave, r)])} />
        <p className="op-ayuda">Se guarda con el botón Guardar, como el resto de Marca. La tipografía (TikTok Sans) es fija, como en la maqueta.</p>
      </Panel>
    </>
  )
}
