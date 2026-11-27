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
