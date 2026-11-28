// 17 · Texto largo (§5.3). Nosotros, casos de estudio.
import { disenoComun, ricoLargo, seleccion, ops } from './campos.js'

export default {
  tipo: 'texto_largo',
  nombre: 'Texto largo',
  grupo: 'Texto',
  descripcion: 'Texto con títulos, listas, citas, enlaces e imágenes.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { cuerpo: 'texto' },
  diseno: {
    ...disenoComun(),
    ancho_lectura: seleccion(ops('estrecho', 'medio'), 'estrecho', { etiqueta: 'Ancho de lectura' }),
  },
  contenido: {
    cuerpo: ricoLargo({ etiqueta: 'Texto', obligatorio: true }),
  },
}
