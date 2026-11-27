// Ayudas comunes para las funciones de Cloudflare (functions/). Solo se usan en
// el servidor: no llegan nunca al navegador.

/** Cabeceras de seguridad de todas las respuestas de las funciones (§13.7). */
export const CABECERAS_SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // Hasta el lanzamiento, nada se indexa (§13.7).
  'X-Robots-Tag': 'noindex, nofollow',
}

/** Respuesta JSON. */
export function json(cuerpo, status = 200, cabeceras = {}) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cabeceras },
  })
}

/** Error para el navegador: mensaje genérico, sin detalles internos (§13.3, regla 9). */
export function error(status, mensaje) {
  return json({ ok: false, error: mensaje }, status)
}

export const noEncontrado = () => error(404, 'No encontrado.')
