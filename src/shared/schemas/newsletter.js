// 18 · Suscripción a la newsletter (§5.3). Solo aparece en la biblioteca con el
// módulo activo (§11). La casilla de consentimiento viene de Legal.
import { disenoComun, parrafo, texto } from './campos.js'

export default {
  tipo: 'newsletter',
  nombre: 'Suscripción a la newsletter',
  grupo: 'Formularios',
  descripcion: 'Formulario de alta en la newsletter, con doble confirmación.',
  biblioteca: true,
  modulo: 'newsletter',
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', texto: 'texto' },
  diseno: { ...disenoComun() },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    texto: parrafo({ etiqueta: 'Texto', max: 1000 }),
    texto_boton: texto({ etiqueta: 'Texto del botón', max: 60 }),
  },
}
