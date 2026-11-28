// 14 · Trabajos (§5.3). Índice de Trabajos y «trabajos relacionados».
import { disenoComun, parrafo, pagina, paginas, numero, enlace, seleccion, interruptor, ops } from './campos.js'

export default {
  tipo: 'trabajos',
  nombre: 'Trabajos',
  grupo: 'Contenido automático',
  descripcion: 'Rejilla de trabajos del portafolio: todos, destacados, de un servicio o elegidos a mano.',
  biblioteca: true,
  // Ajustes finos (shared/finos.js): qué elementos se ajustan además de la sección.
  finos: { titulo: 'texto', boton: 'boton' },
  diseno: {
    ...disenoComun(),
    columnas: seleccion(ops(2, 3), 3, { etiqueta: 'Columnas' }),
    proporcion: seleccion([['libre', 'Libre'], ['4:3', '4:3'], ['1:1', '1:1'], ['3:4', '3:4']], '4:3', { etiqueta: 'Proporción' }),
    mostrar_cliente: interruptor(true, { etiqueta: 'Mostrar cliente y año' }),
    filtro: interruptor(false, { etiqueta: 'Filtro por servicio (para el índice)' }),
  },
  contenido: {
    titulo: parrafo({ etiqueta: 'Título', max: 300 }),
    origen: seleccion([['todos', 'Todos'], ['destacados', 'Destacados'], ['servicio', 'De un servicio'], ['manual', 'Selección manual']], 'todos', { etiqueta: 'Origen' }),
    servicio: pagina({ etiqueta: 'Servicio' }),
    seleccion: paginas({ etiqueta: 'Selección', max: 24 }),
    maximo: numero({ etiqueta: 'Número máximo (0 = todos)', min: 0, max: 48, defecto: 0 }),
    boton: enlace({ etiqueta: 'Botón «Ver todos»' }),
  },
}
