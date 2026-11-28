// Pie de página (§3.7). Solo para el bloque del sistema «pie».
// Los enlaces legales y «Configurar cookies» se añaden solos: no van aquí.
import { imagen, parrafo, correo, url, lista, seleccion, FONDOS, elementoEnlace } from './campos.js'

export const REDES = [
  ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'], ['vimeo', 'Vimeo'], ['pinterest', 'Pinterest'], ['behance', 'Behance'], ['x', 'X'],
]

export default {
  tipo: 'pie',
  nombre: 'Pie',
  grupo: 'Bloques del sistema',
  descripcion: 'Logo, frase, correo, redes sociales y enlaces del pie.',
  biblioteca: false,
  soloBloque: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: {},
  diseno: {
    fondo: seleccion(FONDOS, 'oscuro', { etiqueta: 'Fondo' }),
  },
  contenido: {
    logo: imagen({ etiqueta: 'Logo', encuadre: false }),
    frase: parrafo({ etiqueta: 'Frase', max: 500 }),
    correo: correo({ etiqueta: 'Correo' }),
    redes: lista({
      red: seleccion(REDES, 'instagram', { etiqueta: 'Red', obligatorio: true }),
      url: url({ etiqueta: 'Dirección', obligatorio: true }),
    }, { etiqueta: 'Redes sociales', min: 0, max: 12 }),
    enlaces: lista(elementoEnlace(), { etiqueta: 'Enlaces', min: 0, max: 20 }),
  },
}
