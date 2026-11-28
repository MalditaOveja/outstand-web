// 19 · Ficha del trabajo (§5.3). Solo en páginas de trabajo y fuera de la
// biblioteca: la pone la plantilla. Muestra los datos de la ficha de la página
// (pages.meta): título como h1, cliente, año, servicios y portada.
import { disenoComun, seleccion } from './campos.js'

export default {
  tipo: 'ficha_trabajo',
  nombre: 'Ficha del trabajo',
  grupo: 'Cabeceras',
  descripcion: 'Título, cliente, año, servicios y portada del trabajo.',
  biblioteca: false,
  soloEn: ['trabajo'],
  h1: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: {},
  diseno: {
    ...disenoComun(),
    portada: seleccion([['ancha', 'A todo el ancho'], ['caja', 'En caja'], ['sin', 'Sin portada']], 'ancha', { etiqueta: 'Portada' }),
  },
  contenido: {},
}
