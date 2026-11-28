// Menú principal (§3.7). Solo para el bloque del sistema «menu».
// Cada elemento es una página de la web o un enlace externo; si su etiqueta
// está vacía, se usa el título de la página.
import { lista, elementoEnlace } from './campos.js'

export default {
  // Sin ajustes finos.
  finos: false,
  tipo: 'menu',
  nombre: 'Menú',
  grupo: 'Bloques del sistema',
  descripcion: 'Los elementos del menú principal, en orden.',
  biblioteca: false,
  soloBloque: true,
  diseno: {},
  contenido: {
    elementos: lista(elementoEnlace(), { etiqueta: 'Elementos', min: 0, max: 12 }),
  },
}
