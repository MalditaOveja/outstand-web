// Atajos para probar la subida de imágenes (POST /api/admin/media), que llega
// como multipart/form-data y no como JSON.
import { ejecutar, ORIGEN_LOCAL } from './api.js'
import { IMAGENES } from './imagenes.js'

/** Bytes de una de las imágenes de prueba (tests/ayuda/imagenes.js). */
export const bytesDe = (nombre) => Uint8Array.from(atob(IMAGENES[nombre]), (c) => c.charCodeAt(0))

/** Un archivo para el formulario. */
export const archivo = (contenido, nombre = 'foto.webp', tipo = 'image/webp') => new File([contenido], nombre, { type: tipo })

/**
 * Formulario de subida.
 * @param {object|string} datos   el JSON de «datos» (o un texto tal cual)
 * @param {Record<string, File|string>} archivos  { w480: File, … } o { svg: File }
 */
export function formulario(datos, archivos = {}) {
  const f = new FormData()
  if (datos !== undefined) f.append('datos', typeof datos === 'string' ? datos : JSON.stringify(datos))
  for (const [nombre, valor] of Object.entries(archivos)) f.append(nombre, valor)
  return f
}

/** Una foto de 600 × 400 válida: sus dos tamaños (480 y 600) en WebP. */
export function fotoValida(extra = {}) {
  return formulario(
    { title: 'Stand de prueba', width: 600, height: 400, dominant_color: '#8c7a62', ...extra },
    { w480: archivo(bytesDe('webp480'), 'a.webp'), w600: archivo(bytesDe('webp600'), 'b.webp') },
  )
}

/**
 * Envía la subida como lo haría el panel (Origin propio y X-Outstand-Panel).
 * @param {FormData|BodyInit} cuerpo
 * @param {{ cabeceras?: Record<string, string|null>, origen?: string, entorno?: object, ruta?: string, metodo?: string }} [o]
 */
export async function subir(cuerpo, { cabeceras = {}, origen = ORIGEN_LOCAL, entorno, ruta = '/media', metodo = 'POST' } = {}) {
  const headers = new Headers({ Origin: origen, 'X-Outstand-Panel': '1' })
  // Con FormData, el tipo (multipart/form-data con su «boundary») lo pone Request.
  const request0 = new Request(`${origen}/api/admin${ruta}`, { method: metodo, body: cuerpo })
  const tipo = request0.headers.get('Content-Type')
  if (tipo) headers.set('Content-Type', tipo)
  for (const [k, v] of Object.entries(cabeceras)) {
    if (v === null) headers.delete(k)
    else headers.set(k, v)
  }
  const request = new Request(request0, { headers })
  const r = await ejecutar(request, entorno)
  const texto = await r.text()
  let json = null
  try { json = texto ? JSON.parse(texto) : null } catch { json = texto }
  return { status: r.status, cuerpo: json, headers: r.headers }
}
