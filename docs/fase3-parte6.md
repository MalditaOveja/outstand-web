# Fase 3 · Parte 6 — Manual dentro del panel

Fecha: 29/11/2026. Solo en local. Boceto aprobado por Adrián el 29/11 («dale»): lienzo «Outstand — maqueta del editor», página «Manual · boceto (parte 6)», tableros F, G y H. Reparto del manual aprobado el 28/11 (decisión 23). Parte anterior: `docs/fase3-parte5b.md`. Siguiente: fase 4 (publicación en local).

**Para qué**: que Silvana y Mireia sepan qué es cada cosa del panel y cómo se usa, sin salir de lo que están haciendo. **Sin dependencias nuevas, sin migraciones y sin cambios en los datos**: el manual es un archivo del panel, no va en la base de datos.

## Qué hay

### Pantalla «Manual»
- Grupo nuevo **«Ayuda»** al final del menú lateral, con **Manual** (`/admin/manual` y `/admin/manual/<apartado>`).
- **Índice** a la izquierda (el apartado actual en negro con letras lima, como el menú), **apartado** en el centro (como mucho 760 px) y, desde 1800 px, **«En este apartado»** a la derecha con sus partes.
- **Buscador** arriba (la tecla `/` lleva a él). Sin tildes ni mayúsculas («AIRE», «aíre» y «aire» dan lo mismo) y con una raíz sencilla («ocultar» encuentra «Oculta», «secciones» encuentra «sección»). Los resultados sustituyen al apartado; al elegir uno, se abre con lo encontrado **en lima** (`?buscar=…`) y un botón «Quitar».
- `/admin/manual` sin apartado: todos los apartados con su primera frase. Un apartado que no existe lo dice y enseña todos.
- En el móvil, el índice se abre con un botón («Índice · Contenido / Editor de página»).

### Botón «?»
- **En la cabecera de cada pantalla** (sale solo, desde `Cabecera`, con el apartado de la pantalla en la que se está). Abre el apartado en un **panel lateral** de 440 px (480 desde 1920; a pantalla entera en el móvil), sin salir de lo que se hace.
- **En el editor**, abre el apartado de la pestaña: Secciones → «Editor de página»; Ajustes de la página → «Ajustes de la página». En el editor del menú y del pie, «Menú y pie»; en un bloque, «Bloques globales». En la vista previa a pantalla completa, en su banda.
- **Panel lateral**, con las reglas de las ventanas (anexo B.2): `role="dialog"` y `aria-modal`; el foco entra en su título; Tab no sale; **Esc** o ✕ cierran y el foco vuelve al «?»; un clic en el fondo cierra solo si empieza y acaba en él. Tiene buscador (↓ baja a los resultados; Esc con texto lo borra), enlaces entre apartados dentro del propio panel y **«Abrir el manual completo ↗»** en otra pestaña.
- **En las ventanas grandes** (Cambiar imagen, Poner un enlace, Añadir sección y Nueva página), el «?» lleva ↗ y abre el apartado **en otra pestaña**; la ventana sigue abierta. Nueva página y Poner un enlace van a su parte (`/admin/manual/paginas#nueva-pagina`, `…/editor-de-texto#enlace`). `Modal` tiene la propiedad `ayuda`.

### Contenido: 31 apartados
| Grupo | Apartados |
|---|---|
| Primeros pasos | El panel de un vistazo · Borrador y publicar · Guardado y deshacer · Dos personas a la vez · Escribir en varios idiomas · El panel en el móvil |
| Contenido | Inicio · Páginas y Nueva página · Editor de página · Biblioteca de secciones · Ajustes de la página · Ajustes finos · Editor de texto y enlaces · Cambiar imagen · Medios · Bloques globales · Menú y pie · Vista previa a pantalla completa · Trabajos · Blog |
| Diseño | Marca |
| Legal e idiomas | Legal · Cookies · Idiomas |
| Gestión | Newsletter · Mensajes · Ajustes · Seguridad |
| Referencia | Tipos de sección · Atajos de teclado · Glosario |

- Cada apartado de pantalla lleva: **para qué sirve** (dos frases), **cómo se usa** (pasos numerados), **qué hace cada opción**, **atajos** y **qué llega a la web al publicar y qué no** (dos tarjetas: verde «Llega», gris «No llega»).
- Lo que aún no existe va en un recuadro discontinuo: **«… : todavía no está disponible»**, sin hablar de fases (Publicar, Revisión antes de publicar, Crear bloques, la tabla de contraste de Marca, Redirecciones, Historial, Suscriptores…).
- **Tipos de sección** sale de los propios esquemas (`src/shared/schemas`): nombre, descripción, campos de Contenido y opciones propias de Diseño; si cambia un tipo, cambia el manual. **Atajos de teclado** se arma con los atajos de cada apartado.
- Sin capturas (se desfasan) y sin tecnicismos.

### Jerga de fases y tecnicismos fuera del manual
- `Hueco` dice **«Todavía no está disponible»** (antes, «Llega en la fase N»).
- Inicio: sin «La publicación llega en la fase 4», sin el botón «Nuevo artículo · fase 7» y sin «avisos del §8.4»; el texto de los mensajes ya no habla de la fase 8.
- Blog: sin el botón apagado «Nuevo artículo · fase 7» (lo que no existe no se enseña). Cookies, Mensajes e Idiomas: sin «(fase 8)» ni «(fase 9)».
- Seguridad, Marca, Newsletter, Ajustes de la página y la ventana del enlace: sin «Cloudflare Access», «tabla admins», «JSON DTCG», «CSV», «URL» ni «redirección 301».

## Archivos
| Archivo | Qué es |
|---|---|
| `src/admin/manual/apartados.js` | **Nuevo.** Los apartados escritos (datos puros) y el glosario. |
| `src/admin/manual/referencia.js` | **Nuevo.** Tipos de sección (de los esquemas), Atajos de teclado y Glosario. |
| `src/admin/manual/texto.js` | **Nuevo.** Marcas de los textos (`**negrita**`, `[[apartado#parte\|texto]]`, `{Ctrl+Z}`), buscar sin tildes, raíz, resaltar y extracto. Sin React. |
| `src/admin/manual/indice.js` | Índice, `hayApartado`, el apartado de cada pantalla (`AYUDA_PANTALLA`) y de cada ventana (`AYUDA_VENTANA`), `ayudaDe`, `rutaManual` y `buscarEnManual`. |
| `src/admin/pantallas/Manual.jsx` | **Nuevo.** Pantalla «Manual». |
| `src/admin/componentes/Ayuda.jsx` | `BotonAyuda` (panel o pestaña), `PanelAyuda`, `Articulo`, `Marcas`, `Buscador` y `Resultados`. |
| `src/admin/rutas.js` | Grupo «Ayuda» y direcciones `/admin/manual(/<apartado>)`. |
| `src/admin/App.jsx` | Pantalla Manual y panel lateral (`abrirAyuda` en el contexto; se cierra al navegar). |
| `src/admin/componentes/comun.jsx` | `Cabecera` con el «?» de su pantalla (propiedad `ayuda` para cambiarlo); `Hueco` sin fases. |
| `src/admin/componentes/Modal.jsx` | Propiedad `ayuda`: «?» que abre el manual en otra pestaña. |
| `CambiarImagen.jsx`, `EditorTexto.jsx`, `NuevaPagina.jsx`, `EditorPagina.jsx` | El «?» de las ventanas grandes y de las pestañas del editor. |
| `Bloques.jsx`, `VistaPrevia.jsx` | «?» del bloque (menú y pie → «Menú y pie») y de la vista previa. |
| `Inicio.jsx`, `Blog.jsx`, `Cookies.jsx`, `Mensajes.jsx`, `Idiomas.jsx`, `Marca.jsx`, `Newsletter.jsx`, `Seguridad.jsx` | Sin jerga de fases ni tecnicismos. |
| `src/admin/componentes/Iconos.jsx` | Iconos del manual, la lupa y el reloj. |
| `src/admin/admin.css` | Bloque «Fase 3 · parte 6». |
| `tests/web/manual.test.jsx` | **Nuevo** (206 pruebas). |
| `tests/panel-formularios.test.js` | El menú acaba con «Manual». |
| `tests/web/finos-editor.test.jsx` | Más margen de tiempo en sus esperas (3 s y 1,1 s tras las flechas): en Windows, con todas las pruebas a la vez, «deshacer las tres flechas de una vez» llegaba tarde. No cambia lo que se comprueba. |

## Pruebas (1583 en verde + 6 pendientes; antes 1377)
`tests/web/manual.test.jsx`:
- **Cobertura**: fallan si una pantalla del menú, el editor, el bloque, la vista previa o una de las cuatro ventanas grandes no tiene apartado (o su parte), o si una ventana grande deja de llevar su «?».
- **Enlaces**: todos los `[[…]]` y «Relacionado» llevan a un apartado y a una parte que existen; cada apartado se dibuja, sus enlaces apuntan a `/admin/manual/…` y sus partes tienen su `id`.
- **Forma**: cada apartado de pantalla tiene para qué sirve en dos frases como mucho, pasos, opciones, «Llega» y «No llega»; Tipos de sección tiene los 19 tipos; Atajos recoge los de cada apartado; el glosario tiene aire, ajuste fino, bloque global, borrador y heredar.
- **Tecnicismos y fases**: ningún apartado dice API, JSON, slug, HTML, CSS, URL, D1, R2, SQL, JavaScript, Cloudflare, Access, token, build, deploy, DTCG, CSV ni h1; ninguna pantalla ni componente del panel dice «fase N» ni «§».
- **Buscador**: sin tildes ni mayúsculas, raíz, todas las palabras, el título pesa más, resultado de una parte y resaltado con tildes.
- **«?»**: en la cabecera de las 15 pantallas del menú (nombre accesible y apartado), sin «?» si no hay apartado, y en las ventanas en otra pestaña.
- **Panel lateral**: ventana con título, foco dentro, Tab sin salir, Esc cierra y devuelve el foco, enlaces dentro del panel, buscador con ↓ e Intro, y Esc en el buscador borra.
- **Pantalla Manual**: índice con el apartado actual, buscador que navega con `?buscar`, resaltado, apartado que no existe y la tecla `/`.
- **Contraste ≥ 4,5:1** de 23 controles nuevos y zonas de 44 px.

`npm run comprobar:dist` sigue en verde: la web pública no lleva el panel ni el manual.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, Chrome sin pantalla (Playwright de la máquina de pruebas):
1. **Inicio a 1440**: «?» con nombre «Ayuda: Inicio»; el foco entra en el título del panel; 80 Tab sin salir del panel; Esc lo cierra y el foco vuelve al «?».
2. **Editor de Stands**: «?» → «Editor de página»; buscar «AIRE» → 7 apartados con «aire» en lima; ↓ e Intro abren «Ajustes finos» con 7 marcas; «Abrir el manual completo» abre `/admin/manual/ajustes-finos` en otra pestaña. Con la pestaña «Ajustes de la página», el «?» abre su apartado.
3. **Ventanas grandes**: Añadir sección, Cambiar imagen, Poner un enlace y Nueva página llevan su «?» con `target="_blank"`; el de Añadir sección abre «Biblioteca de secciones» en otra pestaña y la ventana sigue abierta; el de Nueva página abre el apartado con la parte «Nueva página» arriba.
4. **«?» desde 14 sitios**: Medios, Marca, Legal, Cookies, Idiomas, Mensajes, Ajustes, Seguridad, Menú y pie, Bloques globales, Trabajos, Blog, el editor del pie y la vista previa a pantalla completa: cada uno abre el suyo.
5. **Pantalla Manual**: `/` y «ocultar seccion» → 5 apartados, el primero «Editor de página»; al elegirlo, `?buscar=ocultar%20seccion` y lo encontrado en lima. Portada y Tipos de sección.
6. **2560**: «En este apartado» a la derecha; panel lateral de 480 px.
7. **Móvil (390 × 844)**: 0 px de desborde; índice con botón; el panel ocupa los 390 px.
8. **Contraste real** de 6 + 16 + 2 + 45 + 50 + 16 + 46 + 6 controles: **todos ≥ 4,5:1** (mínimo 10,82:1). Todos los botones y enlaces sueltos, de 44 px o más; los únicos más pequeños son los enlaces dentro del texto. Inicio y Blog sin «fase». **Sin errores en la consola.**

Salieron y se corrigieron con el recorrido:
- el «?» de Inicio se anunciaba «Ayuda: Hola, Desarrollo»: ahora lleva el nombre de la pantalla;
- los títulos del apartado no tenían margen (les ganaba la regla general de los encabezados del panel);
- la cabecera del Manual pegaba con el índice; en el móvil, la tecla `/` sobraba.

## Decisiones de esta parte (aprobadas con el boceto, 29/11)
1. **El panel lateral es una ventana**: mientras está abierto, el resto se oscurece un poco y no se puede tocar (foco dentro, como pide B.2).
2. **En el editor, el «?» abre el apartado de la pestaña** en la que se está.
3. **«Abrir el manual completo» va en otra pestaña**, para no salir de lo que se hace.
4. **Primeros pasos en seis apartados cortos**.
5. **Nueva página y Poner un enlace son partes** de Páginas y de Editor de texto; su «?» abre esa parte.
6. **Newsletter tiene apartado aunque el módulo esté apagado**, y lo dice.
7. **Lo encontrado, en lima con texto oscuro (14:1)**; `/` lleva al buscador del Manual.

Además, de esta parte: el buscador usa una **raíz sencilla** («ocultar» → «Oculta»); el foco del panel lateral entra en su **título** (lo lee el lector de pantalla), y el buscador está a un Tab.

## Cómo se mantiene
- Al cambiar una pantalla, se cambia su apartado en `src/admin/manual/apartados.js`. Una pantalla nueva necesita su línea en `AYUDA_PANTALLA` (`indice.js`) y su apartado; si falta, las pruebas fallan.
- Cuando algo deje de estar «Todavía no disponible» (Publicar en la fase 4…), se quita de `noDisponible` y se escribe en pasos y opciones.
- En la fase 10, `docs/manual-panel.md` se genera de los mismos datos (copia para revisarlo con Silvana y Mireia).
