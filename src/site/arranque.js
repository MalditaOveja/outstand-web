// Lo que comparten el build (que escribe el HTML) y el arranque de la web
// (que lo lee): dónde van los datos de la página y cómo se escapan (§8.5).

/** id del <div> donde se dibuja la web. */
export const ID_RAIZ = 'root'
/** id del <script type="application/json"> con los datos de la página. */
export const ID_DATOS = 'datos-pagina'

/** JSON seguro dentro de <script>: sin «<», así no se puede cerrar la etiqueta desde los datos. */
export function jsonParaScript(datos) {
  return JSON.stringify(datos).replace(/</g, '\\u003c')
}

/** Lee los datos de la página que dejó el build (o null si no hay). */
export function leerDatosPagina(doc) {
  const el = doc.getElementById(ID_DATOS)
  if (!el) return null
  try {
    const datos = JSON.parse(el.textContent)
    return datos && datos.sitio && typeof datos.ruta === 'string' ? datos : null
  } catch {
    return null
  }
}
