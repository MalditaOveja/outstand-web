# Fase 1 · Parte 3 — Esqueleto del panel (/admin)

Fecha: 27/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §2.2, §3, §4, §5, §13.2, §13.3 y §15. Panel: anexo 02, B.2.

## Qué hay

### `/admin`, página aparte
- **`admin.html`** (en la raíz del repositorio, como `index.html`): la página del panel, con `<meta name="robots" content="noindex, nofollow">`. Vite la construye como segunda entrada (`vite.config.js`).
- **`src/admin/main.js`**: arranque diminuto. Descarga el panel con **`import()` diferido**. La web pública (`index.html`) no lo carga nunca: lo comprueba `npm run comprobar:dist`.
- **`public/_redirects`**: `/admin/*  /admin  200`. Así, cualquier dirección del panel (`/admin/paginas/pag_stands`…) sirve el panel.
  - **Ojo, cambio respecto al anexo E.6**: el destino es `/admin`, no `/admin.html`. Cloudflare Pages redirige siempre `/admin.html` → `/admin` (308), y con `/admin.html` como destino las direcciones del panel acababan en un bucle de redirecciones. Lo detectó la prueba con `wrangler pages dev`. `/admin` ya lo sirve Pages con `admin.html`.
- **`public/_headers`**: `/admin*` con `X-Robots-Tag: noindex, nofollow`. Se queda también después del lanzamiento.

### `src/admin/` (el panel)
| Archivo | Qué hace |
|---|---|
| `api.js` | **Cliente único de la API.** Escrituras con `X-Outstand-Panel: 1` y `Content-Type: application/json` (también `DELETE`). La cabecera `Origin` la pone el navegador (JavaScript no puede fijarla), así que el cliente solo acepta rutas del propio sitio (`mode: 'same-origin'`). `guardar(ruta, cambios, updated_at)` exige el `updated_at` leído. Convierte cada error en un `ErrorPanel` con su tipo: 401/403 → «Acceso no autorizado»; 409 → «[persona] ha cambiado esto» + Recargar; 400 → errores por campo; 404; 500 → mensaje genérico; sin conexión; sesión de Access caducada (redirección). |
| `rutas.js` | Las pantallas, sus direcciones y el menú (la Newsletter, el Blog y Trabajos solo aparecen con su módulo activado). |
| `formularios.js` | **Formularios generados desde el catálogo** (`src/shared/schemas/`) y los modelos (`src/shared/modelos.js`): convierte los campos en un árbol de controles con las **mismas rutas que los errores de la API** (`content.tarjetas[0].titulo.es`), y las operaciones de cambio (textos por idioma, listas, enlaces…). |
| `modal.js` | Regla de los modales del anexo B.2 (Escape; clic en el fondo solo si empieza y termina en él; el foco no sale del modal). |
| `formato.js` | Fechas en hora de España, tamaños, frases del registro de actividad, miniaturas. |
| `App.jsx` | Estructura común del §3.0: menú lateral (desplegable en el móvil), barra superior fija con el estado («Todo publicado» o «Cambios sin publicar», de `/estado`, que se refresca tras cada guardado), botón Publicar (desactivado hasta la fase 4), idioma de edición y la persona que ha entrado (`/yo`). |
| `componentes/` | Formulario (dibuja el árbol de controles), editor de sección (pestañas Contenido y Diseño + Guardar), formulario con Guardar para los modelos, modal, nueva página y piezas comunes. |
| `pantallas/` | Una por pantalla del §3. |
| `admin.css` | Estilos del panel, todos con el prefijo `op-` (no se mezclan con los de la web pública, `.os-site`, que en la fase 2 se verán dentro del panel). Botones de 44 px como mínimo. |

### Pantallas (§3)
| Pantalla | Funciona ya | Llega después |
|---|---|---|
| Inicio | Última publicación, cambios sin publicar, últimos mensajes, accesos rápidos | Revisión antes de publicar (fase 4) |
| Páginas | Árbol, nueva página (plantilla, madre, nombre, dirección, «añadir al menú»), duplicar, ocultar/mostrar, subir/bajar, borrar con redirección | Ordenar arrastrando (fase 3) |
| Editor de página | Lista de secciones (añadir desde la biblioteca, ocultar, subir/bajar, duplicar, copiar a otra página, borrar); formularios Contenido y Diseño con **Guardar**; ajustes de la página (nombre, título, dirección, cabecera, visible, listas, SEO por idioma, ficha) y página madre de un subservicio | Vista previa (fase 2), guardado automático, deshacer, editor de texto enriquecido, cambiar imágenes (fase 3), descartar cambios de la página (fase 4), convertir en bloque y desvincular (fase 6) |
| Bloques globales | Lista con «Usado en», editar (con nombre), borrar los que no se usan | Crear desde una sección (fase 6) |
| Menú y pie | Acceso directo a los dos bloques del sistema | — |
| Trabajos | Lista en el orden de la web, subir/bajar, nuevo trabajo | Miniaturas, filtro y arrastre (fase 7) |
| Blog | Lista de borradores y publicados | Editor (fase 7) |
| Medios | Biblioteca con miniaturas y búsqueda | Subir, encuadre, dónde se usa, borrar (fase 3) |
| Marca | Los 10 colores (muestra, código, selector, Restaurar original, Guardar); logos y favicon (vista) | Tabla de contraste, DTCG (fase 6); cambiar logos (fase 3) |
| Legal | Titulares (editar, añadir, quitar), privacidad y conservación, las 4 páginas legales, textos del formulario | Editor enriquecido con marcadores (fase 3) |
| Cookies | Estado del banner, servicios externos y tabla de cookies (editar, añadir, quitar), textos del banner | Banner en la web (fase 8) |
| Idiomas | Encender y apagar EN y CA con aviso | Porcentaje traducido (fase 9) |
| Newsletter | Oculta con el módulo apagado; con él, textos | Suscriptores (fase 9) |
| Mensajes | Filtro, leído/no leído, borrar, aviso de plazo | (llegan con el formulario, fase 8) |
| Ajustes | General, correo, SEO global, módulos, textos de la interfaz | Redirecciones e historial (fase 4) |
| Seguridad | Administradoras y último acceso, registro de actividad, cerrar sesión (fuera de local) | — |

### API: dos rutas nuevas, solo de lectura
- `GET /api/admin/blog`: artículos (sin el cuerpo), borradores primero.
- `GET /api/admin/media`: imágenes de la biblioteca (sin `r2_prefix`).

### Pruebas nuevas (`npm test`: 620 en verde + 7 pendientes)
| Archivo | Qué comprueba |
|---|---|
| `tests/panel-api.test.js` | El cliente: cabeceras, `updated_at`, rutas permitidas y cada tipo de error. **Y de principio a fin contra la API real**: que la API acepta sus escrituras, que un 409 dice quién cambió la sección y que los errores 400 caen en los mismos campos que dibuja el formulario. |
| `tests/panel-formularios.test.js` | Que todo el catálogo y todos los modelos se pueden dibujar; rutas iguales a las de los errores de la API (un texto demasiado largo en cualquier tipo de sección da el error en su campo); idiomas; listas; enlaces; direcciones del panel; modales; formatos. |
| `tests/api-lecturas.test.js` | Las dos rutas nuevas y que **todas** las rutas de lectura exigen haber entrado (401 sin token fuera de local). |

### Comprobación de `dist/` (`npm run comprobar:dist`)
`scripts/comprobar-dist.mjs`, después de `vite build`:
1. Desde `index.html` no se descarga (con imports normales) ningún archivo con código del panel.
2. El arranque de `admin.html` no lleva el código del panel: va en un `import()` diferido.
3. `admin.html` lleva `noindex`; `_redirects` y `_headers` tienen las reglas de `/admin` (y ninguna reescritura a `/admin.html`).
4. Ningún archivo de `dist/` contiene los valores de `.dev.vars`, nombres de secretos, URL de Deploy Hook, claves de Resend o privadas, ni código del servidor.

`npm run verificar` = `npm test` + `npm run comprobar:dist`.

## Decisiones tomadas en esta parte (revisables)
1. **Guardar con botón** hasta la fase 3 (guardado automático). Si hay cambios sin guardar, el panel avisa antes de salir de la sección o de la pantalla, y bloquea reordenar u ocultar secciones (cambiarían su versión).
2. **El idioma de edición de la barra decide qué idioma se edita** en todos los formularios; en EN y CA se ve el español como referencia. Se recuerda en el navegador.
3. **Textos con formato como HTML** en una caja de texto hasta la fase 3. La API los sanea igual.
4. **401 y 403 → «Acceso no autorizado»** con botón Salir (`/cdn-cgi/access/logout`), también el 403 «Petición rechazada» (solo pasaría con un fallo del panel).
5. **Los ajustes de la página envían solo lo que cambia**; lo vaciado se envía vacío (`{}` si era un texto por idioma o un grupo).
6. **Blog y Trabajos se ocultan del menú** con su módulo apagado, igual que la Newsletter.
7. **Clases CSS del panel con prefijo `op-`** (la web pública usa `.os-site`).

## Probado además en el navegador
Con `npm run dev:cf` y Chrome sin pantalla (no se entrega): las 14 pantallas del menú sin errores; guardar una sección; un 409 provocado desde otra «persona»; un 400 con el error junto al campo; cambiar el fondo; añadir, ocultar, subir y borrar una sección; SEO de una página; editar en inglés; crear un subservicio; editar el pie; cerrar un modal con Escape; encender y apagar la Newsletter; y el móvil (390 px).

## Para la fase 2
- La vista previa irá en la columna derecha del editor (`.op-editor__vista`) y en `/admin/vista-previa/<idioma>/<ruta>` (la dirección ya existe).
- Los estilos de la web deben ir bajo `.os-site` para no chocar con los del panel.
