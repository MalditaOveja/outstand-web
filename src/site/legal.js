// Marcadores de los textos legales (especificación §3.12): {{titulares}},
// {{correo}}, {{fecha_actualizacion}} y {{tabla_cookies}}. Los datos salen de
// Legal (titulares) y de Ajustes; no están en el código.
import { formatearFecha } from '../shared/i18n.js'

const escapar = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** «Ana López (NIF 12345678Z), con domicilio en …; y Marta Ruiz (…)». */
export function textoTitulares(titulares = []) {
  const partes = titulares.map((x) => `${x.full_name} (NIF ${x.nif}), con domicilio en ${x.address}`)
  if (partes.length <= 1) return partes[0] ?? '[PENDIENTE: titulares]'
  return `${partes.slice(0, -1).join('; ')} y ${partes[partes.length - 1]}`
}

/**
 * Sustituye los marcadores de un HTML legal (salvo {{tabla_cookies}}, que es
 * una tabla y la dibuja el componente de la página legal).
 * @param {string} html
 * @param {{ sitio: object, idioma: string }} ctx
 * @param {{ fecha?: string }} [opciones]
 */
export function textoLegal(html, { sitio, idioma }, { fecha } = {}) {
  const correo = sitio.ajustes?.legal?.correo_privacidad || sitio.ajustes?.contacto?.correo || ''
  return String(html ?? '')
    .replaceAll('{{titulares}}', escapar(textoTitulares(sitio.titulares)))
    .replaceAll('{{correo}}', escapar(correo))
    .replaceAll('{{fecha_actualizacion}}', escapar(fecha ? formatearFecha(fecha, idioma) : ''))
}
