// Botón «?» de la cabecera de cada pantalla (preparado para el manual de la
// parte 6). Solo se ve cuando el manual tiene el apartado de esa pantalla.
import { hayApartado, APARTADOS } from '../manual/indice.js'

/**
 * @param {{ apartado: string, nombre: string, alAbrir?: (apartado: string) => void }} p
 *   nombre: el de la pantalla, para el lector de pantalla («Ayuda: Editor de página»).
 */
export function BotonAyuda({ apartado, nombre, alAbrir }) {
  if (!hayApartado(apartado)) return null
  return (
    <button type="button" className="op-ayuda-boton" aria-label={`Ayuda: ${nombre ?? APARTADOS[apartado].titulo}`}
      title="Ayuda" onClick={() => alAbrir?.(apartado)}>?</button>
  )
}
