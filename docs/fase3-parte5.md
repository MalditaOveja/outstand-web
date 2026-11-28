# Fase 3 · Parte 5 — Ajustes finos sobre la vista previa

Fecha: 28/11/2026. Solo en local. Decisiones 18 y 19 del documento de requisitos; especificación v2, §3.0, §3.4, §4, §5.2, §13.3 (regla 5) y §15; anexo 02, B.2. Maqueta del editor aprobada, tableros 1 y 2. Parte anterior: `docs/fase3-parte4.md`.

**El manual dentro del panel (decisión 23) pasa a la parte 6 de la fase 3** (acordado con Adrián al empezar esta parte): así los ajustes finos salen con todas sus pruebas y el manual los describe ya terminados.

## Qué hace

### Interruptor «Ajustes finos» (barra de la vista previa)
- **Apagado**: un clic elige la sección, como hasta ahora.
- **Encendido**: al pasar el ratón, un contorno azul discontinuo dice qué es cada cosa. Un clic **elige el elemento** (y su sección), abre la pestaña «Ajustes finos» y dibuja la selección:
  - recuadro azul `#2563EB` con el nombre: «Título · 1. Título de página»;
  - **asas** (zona de 44 × 44 px): arriba y abajo (aire), a los lados (ancho de las cajas de texto) y en la esquina de las imágenes (alto);
  - **zonas de aire rayadas con sus px**; al arrastrar, la cifra («Aire abajo: 24 px»);
  - **topes en ámbar**: el asa se queda en el límite, sale una línea ámbar y el motivo («Tope: es el ancho de su columna. Nada se sale de la pantalla.»). Al cambiar el ancho se ven las dos líneas de la columna;
  - «↺ Restablecer» del elemento en el dispositivo que se está viendo.
- **Flechas** con un elemento elegido (y la vista previa con el foco, que lo coge al hacer clic): **↑ ↓** pasan aire de arriba a abajo (el elemento sube o baja dentro de su hueco); **← →** lo mueven dentro del ancho libre de su columna (si su ancho era automático, se fija el que tiene). 1 px; 10 px con Mayús. **Esc** lo suelta. **Nunca hay posición libre.**
- Con el interruptor encendido no salen los botones «Imagen · clic para cambiar» (un clic en una foto la elige para ajustarla).
- Con el panel a menos de 1100 px de ancho no salen el interruptor ni las asas: los ajustes se hacen con la pestaña.

### Tercera pestaña «Ajustes finos» (formulario de la sección o del bloque)
El camino con el teclado. Elemento (botones; los que tienen ajustes llevan un punto azul) · **Escritorio | Móvil** (cambia también la vista previa) · las cifras de cada asa en px (vacío = automático; debajo, «Automático: 48 px» o «Hereda del escritorio: 24 px») · Proporción (Automática, 16:9, 17:10, 4:3, 1:1, 3:4) · Mover con cuatro botones de 44 px (Mayús + clic: 10 px) · «↺ Restablecer «Título» · escritorio» y «Restablecer toda la sección». Los errores salen junto a su cifra.

### Qué se puede ajustar (lo declara cada esquema, `finos:` en `src/shared/schemas/<tipo>.js`)
| Elemento | Escritorio | Móvil |
|---|---|---|
| **Sección** (todas, también el pie) | aire arriba y abajo (su relleno) | hereda la mitad mientras no se toque |
| **Cajas de texto** (título, subtítulo, frase, párrafos, introducción, destacado, pie de foto, texto largo) | aire, **ancho**, mover ← → | aire (hereda la mitad); ancho y mover propios, no se heredan |
| **Botón** | aire | aire (hereda la mitad) |
| **Imagen suelta** (imagen a todo el ancho, texto e imagen) | aire, **alto o proporción** | proporción heredada; alto, la mitad |
| **Galería** (todas las fotos) | aire, alto o proporción de todas | igual |
| **Píldoras** (todas) | aire, alto | igual |
| **Listas** (cifras, columnas, tarjetas, enlaces, logos) y sus elementos (`tarjetas.k3f9.titulo`…) | aire | aire (hereda la mitad) |
| Ficha del trabajo, trabajos y artículos | sección; título y botón donde los hay | |
| **Menú** | no tiene | |

Un bloque global se ajusta en Bloques globales y vale en todas las páginas; en el editor de una página, al elegirlo, lo dice con un enlace a «Editar el bloque».

### Escritorio, tableta y móvil
- **Escritorio** en px a 1440, **escalados con cqi**: la **tableta escala desde el escritorio** (a 820, un ancho de 1110 se ve de 632) y por encima de 1440 no crecen.
- **Móvil** en px a 390. Mientras no se toque, **hereda la mitad del aire (y del alto) del escritorio** y la misma proporción. **Anchos y desplazamientos laterales no se heredan** (en el móvil todo va en una columna).
- El dispositivo que se ajusta va con el ancho de la vista previa: Escritorio y Tableta → escritorio; Móvil → móvil.

### Guardado, 409 y deshacer
Como el resto del editor: cada cambio se ve al momento en la vista previa, se guarda solo 1,5 s después (o al soltar) y el 409 de dos personas a la vez sale igual. **Soltar un asa es un paso** de deshacer; **las flechas seguidas, un solo paso** (se corta al parar 0,7 s); restablecer también es un paso. Las etiquetas dicen qué y dónde: «Deshacer: Aire abajo de «Título» · escritorio en «1. Título de página»».

### Menú lateral plegado
En el editor de página y en el de bloques, el menú lateral se pliega a **iconos** (72 px) para dar ancho a la vista previa (con él, las tres zonas del editor caben hasta 1200 px de ventana). Cada icono conserva su nombre (lector de pantalla y `title`). El botón «Ver los nombres del menú» (») lo despliega, y se recuerda en el navegador. En las demás pantallas, el menú de siempre.

## Datos y validación
`design.finos` de cada sección y bloque, como en la decisión 19:

```json
{ "escritorio": { "seccion": { "aire_arriba": 96 }, "titulo": { "aire_abajo": 24, "mover_x": 0, "ancho": 960 },
                  "imagen": { "proporcion": "4:3" }, "tarjetas.k3f9.titulo": { "aire_abajo": 32 } },
  "movil": { "titulo": { "aire_abajo": 12 } } }
```

**`src/shared/finos.js`** (panel, API, web y build):
- Solo `escritorio` y `movil`; elementos que existen en el tipo; propiedades de la lista cerrada de su clase; **enteros** dentro de los topes; proporciones de la lista; **nunca alto y proporción a la vez**.

| Propiedad | Escritorio | Móvil |
|---|---|---|
| Aire arriba / abajo | 0–400 | 0–200 |
| Ancho | 120–1440 (y nunca más que su columna) | 120–390 |
| Mover | −720 a 720 (y solo el hueco libre) | −195 a 195 |
| Alto | 80–1200 | 60–800 |

- **API**: `validarSeccion` lo valida con el resto del diseño: **400 junto al campo** (`design.finos.escritorio.titulo.ancho`, «Entre 120 y 1440 px.»).
- **Al borrar un elemento de una lista se borran sus ajustes**: el panel lo limpia al quitarlo (`limpiarFinos`) y la API también, aunque solo llegue el contenido (entonces guarda también el diseño limpio).
- **La web y el build** usan `normalizarFinos`: lo que no vale no se dibuja.
- **Sin migración**: vive dentro de `design`; aprovecha guardado, 409, deshacer, bloques y la publicación (fase 4).

## Cómo lo dibuja la web (`src/site/comun.jsx` y `site.css`)
- Cada sección da sus ajustes a sus elementos (`ConFinos` → `useFinos()` → `f('titulo', …)`); `Titulo`, `Parrafo`, `Html`, `Boton` e `Imagen` reciben `fino="…"`. **Solo la vista previa del panel** lleva `data-os-fino` (para elegir con un clic); la web pública no.
- **Clases y variables propias de cada elemento** (`os-fe-mt` + `--fe-t: 24`, `os-fm-mb` + `--fm-b: 12`…), así que un elemento sin ajustes nunca hereda los de otro.
- **Los topes los garantiza el dibujo**: el aire es margen (en la sección, relleno) y empuja lo demás; el ancho es `min(px, 100 %)`; mover es un `margin-left` con `clamp(0, …, 100 % − ancho)`, sin `position` ni `transform`. Las reglas van con `!important` porque mandan sobre las opciones de Diseño.
- Escritorio y tableta: `@container os-site (min-width: 640px)`, unidad `min(1px, 100cqi / 1440)`; móvil: `(max-width: 639.98px)`, unidad `min(1px, 100cqi / 390)` (el mismo corte que el resto de la web).
- **Contraste y orden de lectura siguen automáticos**: los ajustes solo tocan márgenes, rellenos, anchos y altos; nunca el color ni el orden del HTML.
- **La proporción elegida llega a «Cambiar imagen»**: `proporcionesDe` (`src/shared/encuadre.js`) usa la de los ajustes finos (o convierte el alto en la proporción de su caja) y lo dice («4:3 (ajuste fino)»). En la pestaña Diseño, un aviso ámbar dice que manda sobre «Proporción» y «Altura».

## Accesible
- Asas con zona de **44 × 44 px**; todo se puede hacer **con el teclado** por la pestaña (y con las flechas sobre la vista previa).
- **Cifras anunciadas**: la vista previa tiene una zona `role="status"` que dice cada cambio («Título: Aire abajo: 24 px») y los topes (en ámbar).
- Interruptor con `role="switch"`; botones con `aria-pressed`; cifras con su etiqueta, nota y error (`aria-describedby`, `aria-invalid`).
- **Contraste AA** de todos los controles nuevos (prueba automática y medido en Chrome).

## Archivos
| Archivo | Qué es |
|---|---|
| `src/shared/finos.js` | **Nuevo.** Catálogo por tipo, validación, herencia del móvil, clases para la web, proporción para «Cambiar imagen». |
| `src/admin/finos.js` | **Nuevo.** Lo que hacen asas, flechas y pestaña (fijar, restablecer, topes, etiquetas). Sin React. |
| `src/admin/componentes/AjustesFinos.jsx` | **Nuevo.** `useAjustesFinos`, la pestaña y la capa de la selección. |
| `src/admin/componentes/Iconos.jsx` | **Nuevo.** Iconos del menú plegado. |
| `src/admin/componentes/VistaEnVivo.jsx` | Interruptor, clic en un elemento, contorno, medidas de la selección, flechas y Esc, ancho controlado. |
| `src/admin/componentes/EditorSeccion.jsx` | Tercera pestaña; limpia los ajustes al quitar un elemento de una lista; aviso en Diseño. |
| `src/admin/pantallas/EditorPagina.jsx`, `Bloques.jsx` | Ajustes finos en el editor de página y en el de bloques; punto azul en la lista. |
| `src/admin/App.jsx`, `src/admin/admin.css` | Menú plegado; estilos de la selección y de la pestaña. |
| `src/shared/schemas/*.js` (20) | `finos:` de cada tipo (`false` en el menú y el bloque global). |
| `src/shared/validate.js`, `src/server/admin/secciones.js`, `bloques.js` | Validación de `design.finos` y limpieza al borrar elementos. |
| `src/shared/encuadre.js` | `proporcionesDe` con los ajustes finos. |
| `src/site/comun.jsx`, `Secciones.jsx`, `chrome/Pie.jsx`, `sections/*.jsx` (17), `site.css` | La web dibuja los ajustes. |
| `README.md`, `docs/fase3-parte5.md` | Estado y esta guía. |

**Sin dependencias nuevas y sin migraciones nuevas.**

## Pruebas (1341 en verde + 6 pendientes de fases posteriores; antes 1263)
| Archivo | Qué comprueba |
|---|---|
| `tests/finos.test.js` (17) | Cada tipo declara elementos que existen; clases y propiedades; validación (lo de la decisión 19, desconocidos con su ruta, topes por dispositivo, enteros, alto o proporción, lista cerrada); **al borrar un elemento de una lista se quitan sus ajustes**; `validarSeccion`; `normalizarFinos`; **herencia del móvil** (la mitad del aire y del alto, la misma proporción, ni ancho ni mover); clases y variables; **`proporcionesDe`** con los ajustes. |
| `tests/api-finos.test.js` (6) | La API de verdad: se guardan dentro de `design`; **400 junto al campo** (topes, propiedad, elemento, dispositivo, alto y proporción, texto con CSS); **409**; borrar una tarjeta enviando solo el contenido borra sus ajustes en la base de datos; bloques globales; el menú no tiene. |
| `tests/web/finos-panel.test.js` (16) | Elementos del panel (los de las listas, uno por elemento); dispositivo y unidad (la tableta escala); fijar y restablecer; alto ↔ proporción; flechas (↑↓ pasan aire, Mayús 10 px, **topes**, ← → solo en el hueco, fija el ancho, botones solo arriba y abajo); asas (escala de la vista previa y de la tableta, ancho centrado por los dos lados, **nunca más que la columna**, alto); etiquetas. |
| `tests/web/finos-web.test.jsx` (30) | La web: clases y variables, herencia, **sin `data-os-fino` en la web pública**, elementos de las listas por id, galería, encuadre conservado, ajuste no válido ignorado; **las reglas de `site.css` garantizan los topes** (100 % de la columna, `clamp`, sin posiciones libres, cortes de 640 px); **contraste ≥ 4,5:1 del texto de 21 controles nuevos**; asas de 44 px. |
| `tests/web/finos-editor.test.jsx` (9) | El editor en happy-dom: interruptor, clic en un elemento (también de otra sección), pestaña, asas, Esc; **una cifra se ve al momento, se guarda sola y se deshace**; **las flechas seguidas son un paso**; tope en ámbar; errores junto al campo; **Móvil** (vista a 390, «Hereda del escritorio», guardado aparte; Tableta ajusta el escritorio); **Restablecer** y su deshacer; **quitar una tarjeta quita sus ajustes**; bloques globales; el menú sin pestaña. |

`npm run comprobar:dist` sigue en verde: la web pública no lleva el panel.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, Chrome sin pantalla (Playwright de la máquina de pruebas, no se añade al proyecto), ventana de 1600 × 1000, editor de Stands:
1. **Menú plegado**: columnas `72px 1528px`; la vista previa, 623 px de ancho (antes, debajo del formulario).
2. **Aire a una sección**: interruptor, clic en el título de «3. Texto», «Sección» en la pestaña y el asa de arriba 40 px hacia abajo → `seccion.aire_arriba: 93`.
3. **Ensanchar un título**: de 485 px (automático) arrastrando el asa derecha → **tope en ámbar** «Tope: es el ancho de su columna. Nada se sale de la pantalla.» con 1296 px (la columna); luego un poco hacia dentro → `titulo.ancho: 1110`.
4. **Proporción de una imagen y moverla en escritorio**: Galería, «4:3»; aire abajo con el asa; ↓ con Mayús y ↑ tres veces → `imagenes: { proporcion: "4:3", aire_arriba: 7, aire_abajo: 49 }`, anunciado «Imágenes (todas): Aire arriba: 7 px, Aire abajo: 49 px»; las flechas, un solo paso: «Deshacer: Mover «Imágenes (todas)» · escritorio en «2. Galería»».
5. **Solo el móvil**: «Móvil» en la pestaña (la vista previa pasa a 390), aire abajo del título 8 → `movil: { titulo: { aire_abajo: 8 } }`; el escritorio, igual.
6. **Restablecer** (el botón de la vista previa, en móvil) → se va solo lo del móvil.
7. **Deshacer** (Ctrl+Z) → vuelve el ajuste del móvil, guardado en la base de datos.
8. **Nada se sale ni se solapa** (vista previa a pantalla completa, los mismos componentes que la web): a **1440** px, 6 elementos ajustados, 0 px de desborde, ninguno fuera de su columna ni encima de su vecino; título de 1110 px, relleno de la sección 93 px y fotos de 444 × 333 (4:3). A **390** px: lo mismo, título de 310 (el ancho no se hereda), aire abajo de 8, relleno de 47 (la mitad heredada) y fotos de 366 × 275 (4:3 heredado). A **820** (tableta): título de 632 px (= 1110 × 820 / 1440) y relleno de 52,96 px.
9. **Contraste real**: 41 controles nuevos visibles (interruptor, pestaña, cifras, notas, nombre de la selección, px del aire, Restablecer, menú plegado): **todos ≥ 4,5:1** (el mínimo, 5,17:1: nombre blanco sobre azul); los botones y enlaces del menú plegado, de 44 px.
10. **Sin errores en la consola.**

Salieron y se corrigieron con el recorrido: al elegir con un clic un elemento de **otra** sección, el formulario se abría en «Contenido» (ahora abre en «Ajustes finos»); el botón «Restablecer» de la vista previa **tapaba el elemento** (ahora va fuera de la selección); y la etiqueta naranja de la sección **se montaba** sobre el nombre azul del elemento (con el interruptor encendido no sale).

## Decisiones de esta parte (revisables)
1. **El manual va en la parte 6** de la fase 3 (Adrián, 28/11).
2. **Qué se ajusta** en cada tipo: la tabla de arriba (propuesta aprobada). El menú no tiene; el pie, solo el aire.
3. **Bloques globales**: sus ajustes se hacen en Bloques y valen en todas las páginas.
4. **Ajuste fino y Diseño**: la proporción o el alto del ajuste fino **mandan** sobre «Proporción» o «Altura» de Diseño; Diseño lo avisa.
5. **Aire = margen** del elemento (en la sección, su relleno), en px. «Automático» es el que tiene ahora (se mide en la vista previa).
6. **Mover ↑ ↓ pasa aire** de arriba a abajo: si no hay aire, no se mueve (tope). **← →** necesita un ancho: si era automático, se fija el que tiene; si ocupa toda la columna, avisa de que primero hay que estrecharlo.
7. **Galería y píldoras**: alto o proporción de **todas las fotos** a la vez (no foto a foto).
8. **Móvil**: hereda la mitad del aire **y del alto**, y la misma proporción.
9. **Panel estrecho (< 1100 px)**: sin asas; la pestaña.
10. **El ancho que ajusta cada dispositivo va con el de la vista previa** (Tableta ajusta el escritorio).
11. **Menú plegado** solo en los editores, con «Ver los nombres del menú» recordado en el navegador.

## Siguiente: fase 3 · parte 6
Manual dentro del panel (decisión 23), con el reparto que apruebe Adrián.
