// 12 · Llamada a la acción (§5.3). «Creamos experiencias de marca únicas.» + Contacto.
import { disenoComun, parrafo, enlace, seleccion, ops } from './campos.js'

export default {
  tipo: 'cta',
  nombre: 'Llamada a la acción',
  grupo: 'Llamadas a la acción',
  descripcion: 'Una frase y un botón. Por defecto, en lima y en caja.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { texto: 'texto', boton: 'boton' },
  diseno: {
    ...disenoComun({ fondo: 'lima', extension: 'caja' }),
    tamano_texto: seleccion(ops('normal', 'grande'), 'normal', { etiqueta: 'Tamaño del texto' }),
  },
  contenido: {
    texto: parrafo({ etiqueta: 'Texto', obligatorio: true, max: 400 }),
    boton: enlace({ etiqueta: 'Botón', obligatorio: true }),
  },
}
