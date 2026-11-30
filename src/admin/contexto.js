// Datos comunes a todas las pantallas del panel: el cliente de la API, quién
// ha entrado, el idioma de edición, los idiomas, los módulos activos, el
// estado del borrador y la función para navegar.
import { createContext, useContext } from 'react'

export const ContextoPanel = createContext(null)

export function usePanel() {
  const c = useContext(ContextoPanel)
  if (!c) throw new Error('usePanel fuera del panel')
  return c
}

// La publicación en curso (fase, versión, espera de 2 minutos y «empezar»),
// aparte del resto: cambia cada segundo mientras dura la espera y así solo se
// vuelven a dibujar las pantallas que la usan (Ajustes › Historial).
export const ContextoPublicacion = createContext(null)

export function usePublicacionPanel() {
  return useContext(ContextoPublicacion) ?? { fase: 'reposo', espera: 0, version: null, vuelta: null, empezar: () => {} }
}
