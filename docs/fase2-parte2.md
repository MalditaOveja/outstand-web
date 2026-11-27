# Fase 2 · Parte 2 — Vista previa en vivo dentro del editor

Fecha: 27/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §2.2, §3.4, §3.6, §8.2, §8.5 y §15. Parte anterior: `docs/fase2-parte1.md`.

Con esta parte queda **terminada la fase 2**.

## Qué hay

### En el editor de página (§3.4)
La columna derecha (`.op-editor__vista`), que decía «Llega en la fase 2», enseña ahora la página con **los mismos componentes de la web** (`src/site/Sitio.jsx`), sin iframe:

- **Escritorio (1440) · Tableta (820) · Móvil (390).** La web se dibuja en una caja de ese ancho y se escala para que quepa en la columna (debajo pone, por ejemplo, «Escritorio · 1440 px · al 40 %»). Como los estilos de la web usan *container queries* (se adaptan al ancho de `.os-site`, no al de la ventana), a 390 se ve **la versión móvil de verdad**: botón de hamburguesa, una columna, títulos del móvil… El último ancho elegido se recuerda en ese navegador.
- **Idioma: ES · EN · CA**, también los apagados (en cursiva, con el aviso «está apagado en la web: aquí lo puedes revisar, y lo que falte se ve en español»). Empieza en el idioma de edición del panel y lo sigue si se cambia arriba.
- **En vivo**: cambia mientras se escribe en el formulario (textos y opciones de Diseño), **sin esperar a guardar**. «Descartar cambios» también vuelve atrás en la vista previa.
- **Clic para elegir**: un clic en una sección de la vista previa la elige en el formulario (por `data-seccion`). La sección elegida se marca con un recuadro naranja y su número y tipo («6. Tarjetas»). Si se elige en la lista de la izquierda, la vista previa baja sola hasta ella.
- **Los enlaces no navegan** y los formularios de la web no se envían. (Con la rueda del ratón, un enlace se abre en otra pestaña en la vista previa a pantalla completa.) El botón de hamburguesa sí funciona: se puede ver el menú del móvil abierto.
- **«Actualizar»**: vuelve a leer el resto de la web (menú, pie, bloques, otras páginas), por si alguien lo ha cambiado en otra pestaña.
- Avisos: página oculta, y sección elegida oculta (las secciones ocultas no se ven, salvo la que se está editando).

### En Bloques globales (§3.6) y Menú y pie (§3.7)
La misma vista previa, con el bloque tal como está en el formulario:
- **«Ver en»**: las páginas donde se usa el bloque, y además una **página de ejemplo** con solo el bloque entre la cabecera y el pie. Un bloque que no se usa en ninguna página se ve directamente en la página de ejemplo, con aviso.
- El **menú** y el **pie** se pueden ver en cualquier página (empieza en Inicio) y lo marcado es la cabecera o el pie.
- Cada vez que el bloque aparece en la página se marca.

### En el móvil (panel a una columna, ≤ 900 px)
La vista previa no ocupa sitio: el botón **«Ver la vista previa»** (abajo a la derecha, siempre a mano) la abre a pantalla completa, empezando en Móvil. Se cierra con «Cerrar la vista previa» o con Escape, y el foco vuelve al botón. Si se hace clic en una sección, se cierra y se va al formulario de esa sección. Igual en Bloques globales.

### Tamaños del panel
- Pantallas de más de 1360 px: tres columnas (secciones · formulario · vista previa). En el editor, el contenido del panel puede llegar a 1840 px de ancho para que la vista previa sea más grande.
- De 901 a 1360 px: la vista previa va debajo, a todo el ancho.
- Hasta 900 px: con el botón.

### Estilos que no se mezclan
- La web va bajo `.os-site` y el panel con el prefijo `op-`.
- La caja de la vista previa (`.op-previa__lienzo`) parte de los **valores iniciales de CSS** (`all: initial`), como si fuera una página aparte: la fuente, el color o el interlineado del panel no llegan a la web.
- Las reglas generales del panel (`.op-panel a`, `.op-panel h2`, `.op-panel *`…) llevan `:where(:not(.os-site, .os-site *))`, así que **no entran en la web** de la vista previa (y su especificidad no cambia, por lo que el panel se ve igual que antes).
- Comprobado en Chrome: en Inicio, Stands y Retail a 1440, los estilos calculados de la web dentro del editor (fuente, tamaño, peso, interlineado, color, márgenes, mayúsculas…) son **idénticos** a los de la vista previa a pantalla completa.

## Archivos
| Archivo | Qué cambia |
|---|---|
| `src/admin/componentes/VistaEnVivo.jsx` | **Nuevo.** La vista previa: barra (anchos, idioma, Actualizar, Cerrar), caja escalada, marcas, clic para elegir, enlaces y formularios que no salen, aviso si un cambio a medio escribir no se puede dibujar. Y lo del móvil (`useVistaMovil`, `BotonVerVista`, `ColumnaVista`). |
| `src/admin/vista-en-vivo.js` | **Nuevo.** JavaScript puro: el sitio con la página del editor y el formulario sin guardar (`sitioConPagina`), con el bloque (`sitioConBloque`), la página de ejemplo, qué se marca y la escala. |
| `src/admin/componentes/EditorSeccion.jsx` | Avisa de lo que hay en el formulario en cada cambio (`alCambiarBorrador`). |
| `src/admin/pantallas/EditorPagina.jsx` | La columna derecha con la vista previa y el botón del móvil. |
| `src/admin/pantallas/Bloques.jsx` | La vista previa del bloque, con «Ver en». |
| `src/admin/admin.css` | Estilos de la vista previa, columnas del editor y reglas generales con la guarda `:where(:not(.os-site, .os-site *))`. |
| `src/site/site.css` | El menú del móvil ocupa `var(--os-alto-pantalla, 100svh)`: en la web pública, igual que antes; en la vista previa, el alto de la caja. |
| `src/shared/sitio.js` | `normalizarPagina` y `normalizarSeccion` (las usa `construirSitio` y la vista previa en vivo). Sin cambios de comportamiento. |
| `README.md` | Estado y estructura. |

No hay dependencias nuevas ni cambios en la base de datos: no hace falta `npm install` ni `npm run db:reset`.

## Pruebas nuevas (`npm test`: 903 en verde + 7 pendientes)
| Archivo | Qué comprueba |
|---|---|
| `tests/web/vista-en-vivo.test.jsx` | El editor de página y de bloques en el navegador simulado, con los datos de `seed/` y una API de mentira que **falla si algo intenta guardar**: la vista previa **refleja un cambio sin guardar** (texto y fondo) y vuelve atrás al descartar; **un clic en una sección la elige** en el formulario y la marca; los enlaces no navegan (del menú y de dentro de una sección); **Escritorio 1440, Tableta 820 y Móvil 390** (y se recuerda el último); **ES · EN · CA** con el aviso de idioma apagado y el español de respaldo; sigue al idioma de edición; secciones ocultas; bloques globales en la página; botón y pantalla completa del móvil (foco y Escape); formularios que no se envían; en Bloques: «Ver en», página de ejemplo, menú en la cabecera y pie. |
| `tests/web/vista-en-vivo-datos.test.js` | `src/admin/vista-en-vivo.js`: escala, direcciones por idioma, el borrador solo se aplica a la sección elegida, no se toca el original, orden y ajustes del editor, página de ejemplo oculta y sin chocar con páginas de verdad, marcas y «Ver en». |
| `tests/web/estilos.test.js` | Los estilos no se mezclan: cada regla de `site.css` empieza por una clase `os-` y no toca `html`, `body`, `:root` ni el panel; ninguna regla de `admin.css` entra en `.os-site` (con ejemplos de lo que sí y lo que no) y la caja de la vista previa lleva `all: initial`. |

`npm run comprobar:dist` sigue en verde (la web pública no descarga nada del panel ni de la vista previa).

### Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, por el editor de **Inicio, Stands y Retail** en los tres anchos:
- La caja mide 1440, 820 y 390 px y la web dentro también (escalas 40 %, 70 % y 100 % en una pantalla de 1680). A 390 se ve el botón de hamburguesa y no el menú de escritorio; a 820 y 1440, al revés. **Nada se desborda** en horizontal y no hay imágenes rotas ni errores en la consola.
- Escribir en el título de Stands cambia la vista previa al momento, con «Cambios sin guardar».
- Clic en la sección de tarjetas: la dirección pasa a `?seccion=pag_stands_s06`, el formulario enseña «Tarjetas» y el recuadro coincide con la sección. Un enlace del menú de la web no cambia la dirección. Elegir en la lista lleva la sección a la vista.
- EN: `lang="en"` y el aviso de idioma apagado.
- Móvil con el menú abierto: ocupa justo el alto de la caja.
- Estilos de la web dentro del editor = vista previa a pantalla completa, sin ninguna diferencia.
- Panel a 390 px: el botón se ve, la columna no; al pulsarlo, pantalla completa con el foco en «Cerrar», Móvil al 94 %; Escape la cierra.
- Bloques: la CTA y el Presupuesto se ven en Inicio, marcados; «Ver en» lista sus páginas y la de ejemplo; el recuadro del menú coincide con la cabecera.

## Decisiones de esta parte (revisables)
1. **Secciones ocultas**: no se ven en la vista previa, como en la web, salvo la que se está editando (con aviso).
2. **Idioma de la vista previa**: empieza en el idioma de edición del panel y se puede cambiar aparte.
3. **El ancho se recuerda** en cada navegador (en el móvil, la primera vez empieza en Móvil).
4. **Móvil**: un clic en una sección de la vista previa a pantalla completa la cierra y lleva al formulario de esa sección.
5. **Menú de la web**: el botón de hamburguesa funciona dentro de la vista previa (la cabecera no es una sección); sus enlaces no navegan.
6. **Bloques**: «Ver en» con las páginas donde se usa y una página de ejemplo; el menú y el pie, en cualquier página.
7. Si un cambio a medio escribir hace fallar algún componente, la vista previa lo dice y **el formulario no pierde nada**; con el siguiente cambio lo vuelve a intentar.

## Siguiente: fase 3 · Editor y medios
Guardado automático (1,5 s), deshacer y rehacer, editor de texto con botones, biblioteca de medios con subida a R2 local y encuadre. La vista previa en vivo ya está lista para todo eso: escucha el formulario, no el guardado.
