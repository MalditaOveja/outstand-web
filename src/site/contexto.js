// Datos comunes a todos los componentes de la web: el sitio, el idioma, la
// página actual, las funciones de enlace y de imagen. Sin nada del navegador:
// los componentes se dibujan igual con renderToString (build) y hydrateRoot.
import { createContext, useContext } from 'react'

export const ContextoSitio = createContext(null)

/** @returns {{ sitio, idioma, destino, pagina, madres, enlazar, baseMedios, interfaz, modo }} */
export function useSitio() {
  const c = useContext(ContextoSitio)
  if (!c) throw new Error('useSitio fuera de <Sitio>')
  return c
}
