# Fase 3 · Parte 5b — Rediseño del editor de página

Fecha: 28/11/2026. Solo en local. Boceto de alta fidelidad aprobado por Adrián el 28/11 (lienzo «Outstand — maqueta del editor», página «Rediseño 5b · boceto», tableros A a E). Parte anterior: `docs/fase3-parte5.md`. Siguiente: fase 3, parte 6 (manual dentro del panel).

**Por qué**: el editor funcionaba, pero no era vendible. No se entendía, no era intuitivo y no tenía el acabado de la maqueta (lista en `claude/outstand-requisitos.md`, «Arreglos pendientes»). **No cambian los datos** (`design.finos`), la validación, el guardado, el 409 ni el deshacer. **Sin dependencias nuevas y sin migraciones.**

## Qué cambia

### Reparto del ancho
- En el editor, el panel usa **toda la pantalla** (antes, un máximo de 1840 px y una franja vacía a la derecha a 2560 px).
- **Lista de 304 px y formulario fijo de 384 px** (420 px desde 1920). **Todo lo que sobra va a la vista previa**: a 1440 px se queda en 624 px (43 %); a 2560 px, 1708 px, así que la web de 1440 se ve **al 100 %**.
- Con el menú plegado caben las tres zonas hasta 1200 px. Con el menú desplegado, hasta 1360. Por debajo, la vista previa va debajo, y en el móvil se abre con un botón.

### Barra superior y menú lateral
- Barra de 56 px: estado, **«Editando en» con tres botones (ES · EN · CA)** en lugar del desplegable (EN y CA subrayados con puntos: «en preparación») y la persona.
- **«Publicar» no aparece hasta la fase 4** (lo que aún no existe no se enseña). Tampoco «Descartar cambios», «Convertir en bloque global» ni ningún «· fase N» en el editor.
- **El menú plegado** lleva abajo el botón para desplegarlo, con su icono, en lugar del «»» que parecía una caja suelta. Plegado, **el nombre de cada icono sale en una etiqueta oscura** al pasar el ratón o con el foco.
- **En el móvil**, la barra se ajusta a 390 px: sale «Sin publicar» corto, sin la marca ni el nombre, y no hay desbordes. El menú abierto enseña los nombres.

### Cabecera del editor
Una sola fila con:
- «Páginas › Servicio», el nombre, la dirección y Visible u Oculta;
- las pestañas «Secciones» y «Ajustes de la página»;
- el guardado, Deshacer y Rehacer, y «Vista previa ↗».
- **El botón «?» está preparado** (`src/admin/componentes/Ayuda.jsx`). Se enseña en cuanto el manual de la parte 6 tenga el apartado de esa pantalla (`src/admin/manual/indice.js`, ahora vacío).

### Lista de secciones
- **Una fila por sección**: asa ⠿ · número, nombre y primer texto · ojo · «⋯». Sin bloque de botones apilados.
- Si la sección no tiene texto, la fila dice cuántos elementos tiene su lista («3 imágenes») o la opción elegida («Subpáginas de una página»).
- **El ojo y el «⋯»** salen en la fila elegida, al pasar el ratón o con el foco. Una sección oculta enseña siempre el ojo tachado. En pantallas táctiles se ven siempre.
- **Menú «⋯»** (`src/admin/componentes/MenuAcciones.jsx`, patrón «menu button» de WAI-ARIA):
  - opciones: Añadir sección debajo, Duplicar, Copiar a otra página…, Subir, Bajar y, aparte y en rojo, Borrar…;
  - con el teclado: ↑ ↓, Inicio y Fin recorren; Intro elige; Esc cierra y devuelve el foco; Tab cierra;
  - se abre hacia arriba si abajo no cabe y no lo recorta la lista.
- **El asa ya es un botón**: con el foco, ↑ ↓ suben o bajan la sección y el foco se queda en ella.
- **«+ Añadir sección» entre dos secciones**: una línea negra con su botón aparece al pasar el ratón por el hueco (también antes de la primera). Con el teclado: «⋯ › Añadir sección debajo» o «Añadir sección» al final.
- La línea que marca dónde cae una sección al arrastrar pasa de naranja a negra (el naranja no llegaba a 3:1 sobre blanco).

### Pestaña «Ajustes finos»: esquema de caja
- **El aire va fuera de la caja** (bandas de arriba y abajo, rayadas en azul cuando tienen ajuste). **Mover, ancho, alto y proporción van dentro de la caja**, con su nombre en azul, como en la vista previa.
- **Cada cifra tiene − y +** (1 px; 10 px con Mayús; también ↑ ↓ en el campo) y se puede escribir. Las pulsaciones seguidas cuentan como un paso de deshacer. Mover lleva ← →. Ya no hay cruz de flechas ni «Mover» repetido.
- **Cuatro estados que se distinguen sin depender del color**:

  | Estado | Cómo se ve |
  |---|---|
  | Automático | «auto» en cursiva y borde discontinuo (el «0 falso» desaparece) |
  | Ajustado | cifra azul en negrita, borde doble y ✕ para volver a automático |
  | Hereda del escritorio (móvil) | la cifra en gris normal y «· hereda» escrito, más una línea que lo explica |
  | Tope | en ámbar, con «⚠ tope» escrito, el botón que ya no hace nada apagado y el motivo debajo («Tope: es el ancho de su columna (1296 px)…») |

- Una cifra fuera de los límites sigue siendo un error en rojo junto al campo, no un tope.
- **Un ancho escrito por encima de su columna se queda en la columna** al salir del campo.
- **Un solo «↺ Restablecer»**, que solo aparece si hay algo que restablecer. Si solo hay una cosa, es un botón directo («Restablecer «Título» en escritorio»). Si hay varias, abre un menú con lo que existe: el elemento en escritorio, el elemento en móvil y toda la sección.
- **El dispositivo lo decide la barra de la vista previa**. La pestaña solo lo dice con una etiqueta: «Escritorio», «Móvil» o «Escritorio · viendo la tableta».
- Ayuda en **una línea**: «Arrastra las asas o usa ← ↑ ↓ → · Mayús 10 px». Desaparece por debajo de 1100 px, porque allí no hay asas.

### Vista previa
- **Barra en una línea**: Escritorio · Tableta · Móvil con icono (el tamaño real va en el nombre accesible), el zoom («43 %»), Actualizar como icono y el interruptor «Ajustes finos». **Sin línea de texto gris.**
- **El idioma de la vista previa es el de «Editando en»**: ya no tiene su propio ES · EN · CA. Un solo lugar decide el idioma, igual que el tamaño. Si ese idioma está apagado en la web, el aviso sigue.
- **Un solo recuadro cada vez**:
  - con el interruptor apagado, la sección elegida lleva un marco negro con su nombre en lima (antes, naranja);
  - encendido, solo el azul del elemento, con su nombre corto («Título»).
- **Asas más grandes** (40 × 12 px; la zona que responde, 44 × 44).
- **Sin tarjeta flotante de Restablecer** (tapaba el menú de la web).
- El aire automático no se raya: solo el ajustado o el heredado (este, más claro y con borde discontinuo). Si la zona es fina, la cifra sale fuera, a la derecha, a la izquierda o debajo, según quepa.

### Menos texto gris
- Fuera los textos de ayuda de la lista (el asa), del formulario («Se guarda solo en el borrador…»), de Diseño («(§4.2)»), de los bloques globales («· fase 6») y de la vista previa.
- Lo que explican irá al manual de la parte 6.

## Archivos
| Archivo | Qué es |
|---|---|
| `src/admin/componentes/MenuAcciones.jsx` | **Nuevo.** Menú «⋯» y de Restablecer, accesible. |
| `src/admin/componentes/Ayuda.jsx`, `src/admin/manual/indice.js` | **Nuevos.** Botón «?» preparado para el manual (sale cuando hay apartado). |
| `src/admin/componentes/Iconos.jsx` | Iconos de los controles (ojo, ⋯, dispositivos, restablecer…). |
| `src/admin/App.jsx` | Barra superior e idioma en tres botones; menú lateral con el botón abajo y etiquetas al plegarlo. |
| `src/admin/pantallas/EditorPagina.jsx` | Cabecera de una fila; lista con una fila por sección, menú «⋯», asa con teclado y «+ Añadir sección» entre dos. |
| `src/admin/componentes/AjustesFinos.jsx` | Pestaña como esquema de caja (cifras con − y +, estados, Restablecer único); capa sin tarjeta flotante. |
| `src/admin/finos.js` | `pasoCifra` (− y +) y `topeCifra` (cuándo una cifra está en su tope). Sin React. |
| `src/admin/componentes/VistaEnVivo.jsx` | Barra de una línea; idioma del panel; un solo recuadro. |
| `src/admin/componentes/EditorSeccion.jsx`, `src/admin/pantallas/Bloques.jsx` | Pestañas segmentadas y menos texto gris. |
| `src/admin/admin.css` | Todo lo anterior (bloque «Fase 3 · parte 5b»). |
| `tests/web/*.test.js(x)` (5) | Pruebas adaptadas y nuevas. |

## Pruebas (1377 en verde + 6 pendientes; antes 1341)
- **`tests/web/finos-panel.test.js`**: − y + parten de lo que vale ahora (automático medido, heredado o propio), con Mayús 10 px y nunca pasan de los topes, el del ancho incluido (su columna). Al ensanchar, el desplazamiento se acerca al centro. `topeCifra` solo marca en ámbar lo propio que está en el límite; fuera de los límites es un error.
- **`tests/web/finos-editor.test.jsx`**: nombre corto de la selección; sin tarjeta flotante; sin marco de sección con el interruptor encendido; el dispositivo lo decide la barra de la vista previa (la pestaña ya no tiene Escritorio | Móvil). **Restablecer** es un botón directo con una sola cosa y un menú con varias.
- **`tests/web/editor-guardado.test.jsx`**: ocultar con el ojo de la fila; **↑ ↓ en el asa** ordena y el foco se queda; **menú «⋯»** (sus opciones, ↓, Esc y el foco de vuelta, «Bajar» guarda el orden); y que **ningún «fase N»** se ve en el editor.
- **`tests/web/vista-en-vivo.test.jsx`**: el tamaño real en cada botón y el zoom; **el idioma de la vista previa es el de edición** (sin su propio ES · EN · CA).
- **`tests/web/finos-web.test.jsx`**: **contraste ≥ 4,5:1 de 52 controles nuevos** (cifras en sus cuatro estados, ✕, − y +, menú «⋯», Borrar, lista, barra, etiquetas…) y zonas de 44 px (− y +, ✕, opciones de los menús, ojo y «⋯»).

`npm run comprobar:dist` sigue en verde: la web pública no lleva el panel.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, Chrome sin pantalla (Playwright de la máquina de pruebas):
1. **1440 × 900**: columnas `304px 384px 624px`. Con el título elegido, «Aire abajo» a 24 px: banda rayada, cifra en azul con ✕ y la cifra en la vista previa. El menú plegado, con su etiqueta. «+ Añadir sección» entre dos filas.
2. **Tope**: ancho 1420 y + con Mayús → ámbar, «⚠ tope», + apagado y el motivo «Tope: es el ancho de su columna (1368 px)». Al escribir 1400 en el título de «3. Texto» y salir del campo, se queda en **1296** (su columna).
3. **2560 × 1440**: columnas `304px 420px 1708px` y el contenido hasta el borde (2560). Vista previa al **100 %**. Galería a 4:3 con aire abajo 48 y menú «⋯» abierto.
4. **Móvil en el escritorio**: Título con «Aire abajo · hereda 12» y la etiqueta «Móvil» en la pestaña.
5. **Panel en el móvil (390 × 844)**: 0 px de desborde, la barra cabe (390 px), «Ver la vista previa» dentro de la pantalla, la pestaña con Mover y Ancho en una fila, y el menú abierto con sus nombres.
6. **Contraste real**: 76 controles a 1440, 86 a 2560 y 55 a 390. **Todos ≥ 4,5:1** (el mínimo, 5,17:1: blanco sobre azul). Todos los botones, de 44 px o más; el único más pequeño es el enlace «Páginas» de las migas, que va dentro del texto.
7. Inicio, Páginas, Medios y el editor del pie, sin cambios rotos. **Sin errores en la consola.**

Salieron y se corrigieron con el recorrido:
- con la lista a 288 px, el nombre de la fila elegida se cortaba («Título de pá…»): ahora la lista es de 304;
- «Sin texto» en Galería y Lista de enlaces: ahora sale el resumen;
- el + y el − medían 42 px por dentro;
- la cifra del aire se salía por la derecha;
- en el móvil, la barra no cabía, el menú se veía abierto y el botón de cerrarlo quedaba en blanco sobre gris claro;
- con un solo ajuste, «Restablecer» abría un menú con dos opciones que hacían lo mismo.

## Decisiones de esta parte (aprobadas con el boceto, 28/11)
1. **La vista previa sigue al idioma de «Editando en»** (pierde su propio ES · EN · CA).
2. **Lo que aún no existe no se enseña**: ni «Publicar» (fase 4), ni «Descartar cambios», ni «Convertir en bloque global» (fase 6), ni el botón «?» (parte 6).
3. **Restablecer solo en la pestaña** (fuera la tarjeta flotante de la vista previa).
4. **El dispositivo lo decide solo la barra de la vista previa**. La pestaña lo dice.
5. **Reparto**: lista de 304 px, formulario de 384 px (420 desde 1920) y el resto para la vista previa. El editor, sin ancho máximo.
6. **El aire automático no se raya** en la vista previa (solo el ajustado o el heredado).
7. **Un ancho escrito por encima de su columna se queda en la columna** al salir del campo.
