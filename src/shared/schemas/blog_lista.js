// 15 · Artículos del blog (§5.3).
import { disenoComun, parrafo, numero, enlace, seleccion, interruptor, ops } from './campos.js'

export default {
  tipo: 'blog_lista',
  nombre: 'Artículos del blog',
  grupo: 'Contenido automático',
  descripcion: 'Los últimos artículos publicados, o todos con páginas de 12.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', boton: 'boton' },
  diseno: {
    ...disenoComun(),
    columnas: seleccion(ops(2, 3), 3, { etiqueta: 'Columnas' }),
    mostrar_fecha: interruptor(true, { etiqueta: 'Mostrar la fecha' }),
    mostrar_extracto: interruptor(true, { etiqueta: 'Mostrar el extracto' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    numero: numero({ etiqueta: 'Número de artículos (0 = todos, con páginas de 12)', min: 0, max: 48, defecto: 0 }),
    boton: enlace({ etiqueta: 'Botón' }),
  },
}
