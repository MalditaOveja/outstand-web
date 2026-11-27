# Fase 2 · Parte 1 — Motor visual y vista previa a pantalla completa

Fecha: 27/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §2.2, §4.1, §4.2, §5, §6.4, §8.2, §8.5 y §15. Modelo visual: https://claude.ai/artifact/1ihoK19yRwpns3EDiFV5kX.

La fase 2 va en dos partes (acordado el 27/11):
1. **Esta**: motor visual (19 secciones, cabecera y pie, colores automáticos, TikTok Sans, imágenes, enlaces, idiomas, versión móvil) y vista previa a pantalla completa.
2. **Siguiente**: vista previa dentro del editor (columna derecha, Escritorio 1440 · Tableta 820 · Móvil 390, en vivo mientras se escribe y con clic para elegir sección), también en Bloques globales.

## Qué hay

### `src/shared/` (JavaScript puro: web, panel, API y build)
| Archivo | Qué hace |
|---|---|
| `theme.js` | Contraste WCAG y **colores automáticos según el fondo** (§4.2): texto, texto secundario, enlaces grandes (naranja si llega a 3:1; si no, el texto subrayado), enlaces en párrafos, botón (gris oscuro o lima), foco del teclado y oscurecimiento de las píldoras (35–75 %, según el color dominante de la foto). `revisarContraste(tokens)` da la lista de combinaciones por debajo del mínimo (la usará la pestaña Marca en la fase 6). `cssMarca(tokens)` genera la hoja con los colores y una clase por fondo (`.os-f-lima`…), todo bajo `.os-site`. |
| `sitio.js` | **«El sitio»**: todos los datos de la web en un solo objeto JSON (páginas con sus secciones, bloques, ajustes, colores, idiomas, imágenes, legales, cookies). `construirSitio(filas)` lo arma a partir de las filas del borrador (o, en la fase 4, de la instantánea). Consultas: qué hay en una dirección, subpáginas, hermanas, trabajos de un servicio, servicios publicados, páginas legales en `/legal/…`. |
| `i18n.js` | `t(valor, idioma)` con el **español de respaldo** (D7), textos sin traducir, textos de relleno, fechas y números con `Intl` (siempre en hora de España, para que el build y el navegador escriban lo mismo) y los textos fijos de la web en ES, EN y CA (Ajustes → Textos de la interfaz gana si los tiene). |
| `links.js` | **Enlaces por id** (página, URL, correo, teléfono, ancla). Un enlace a una página borrada u oculta no se dibuja. Las URL externas pasan por el saneador y se abren en otra pestaña. |
| `images.js` | `srcset` con todas las variantes, `sizes`, `width`/`height`, texto alternativo del idioma (vacío si es decorativa), **encuadre** (punto focal y zoom) y carga diferida salvo las de arriba de la página (`fetchpriority="high"`). En local las imágenes salen de `/media/…`; en producción, de `media.outstandesign.com`. |

### `src/site/` (la web)
| Archivo | Qué hace |
|---|---|
| `Sitio.jsx` | Cabecera, secciones de la página (o página legal, o «no encontrada») y pie, con los colores de Marca. Lo usan el build (`renderToString`), el arranque de la web (`hydrateRoot`) y la vista previa del panel. |
| `sections/<tipo>.jsx` | **Un componente por cada uno de los 19 tipos** del catálogo. Leen los mismos datos que guarda el panel (`src/shared/schemas/`). |
| `Secciones.jsx` | Dibuja las secciones; una sección «bloque global» muestra el bloque tal cual. |
| `comun.jsx` | Envoltorio con las **opciones de diseño comunes** (§5.2): fondo a sangre o en caja, espaciado, sin espacio arriba/abajo, alineación, título ancho (TikTok Sans al 150 %), mayúsculas y ancla. Más imagen, enlace, botón y textos con saltos de línea. |
| `chrome/` | **Cabecera** clara y oscura con el bloque Menú (§6.4), **selector de idioma** (solo con 2 o más idiomas activos) y **pie** con el bloque Pie y los **enlaces legales automáticos** (las 4 páginas legales). |
| `PaginaLegal.jsx`, `legal.js` | Páginas legales con los marcadores `{{titulares}}`, `{{correo}}`, `{{fecha_actualizacion}}` y `{{tabla_cookies}}` sustituidos (la fase 8 las termina). |
| `site.css` | Estilos públicos, **todos bajo `.os-site`** (el panel usa `op-`). `.os-site` es un contenedor (*container queries*) y las medidas van en `cqi`: la web se adapta a su propio ancho, así que la vista previa «móvil» del panel será real sin iframe. |
| `arranque.js` | Dónde deja el build los datos de cada página (`<script type="application/json" id="datos-pagina">`, escapando `<`) y cómo los lee el navegador. |

- **`src/entry-server.jsx`**: `render(url, datos)` → HTML y datos de la página. Lo usará el prerenderizado (fase 4); ya lo usan las pruebas.
- **`src/main.jsx`**: con datos del build, `hydrateRoot`; sin datos (como ahora), la página provisional «Hola» (`src/App.jsx`, con sus estilos en `src/hola.css`).
- **Reglas para que `hydrateRoot` no falle** (§8.5): los componentes solo dependen de sus datos. El menú del móvil y el filtro de trabajos usan `useState`; el HTML sale con el menú cerrado y todos los trabajos, y lo demás pasa después de arrancar. Nada lee la hora, el tamaño de la ventana ni `localStorage` al dibujar.

### Versión móvil (decisión 7: diseñada a partir de la de escritorio)
- **Menú**: por debajo de 760 px, **botón de hamburguesa** (☰, 44 × 44 px) que abre el menú a pantalla completa sobre fondo oscuro, con los enlaces grandes en naranja de marca. Con el menú abierto, el icono es una ✕ en el mismo sitio. El nombre del botón («Menú» / «Cerrar») va como texto oculto para los lectores de pantalla. Escape cierra el menú y el foco vuelve al botón.
- **Una columna**: galería, columnas, tarjetas, píldoras, texto e imagen (la foto arriba), trabajos y formulario. Las **cifras**, en dos columnas.
- **Títulos que caben**: tamaños propios del móvil. Un título enorme de una sola palabra muy larga («ESCENOGRAFÍA») se parte con guion: para esas páginas va mejor el tamaño «grande».
- **Logos en imagen única**: se desplaza en horizontal para que no queden diminutos.
- En frases cortas con salto de línea forzado (llamada a la acción, cifras), el salto se quita en el móvil para que no quede una palabra sola.
- Tableta (< 1024 px): galerías de 4 y trabajos en 2 columnas; el formulario, en una columna.

### Vista previa a pantalla completa (§8.2)
- **`/admin/vista-previa/<idioma>/<ruta>`** (por ejemplo `/admin/vista-previa/es/stands`). Enseña el **borrador guardado** con los mismos componentes que la web.
- **Banda** arriba: «Vista previa del borrador · no es la web pública», idioma (ES · EN · CA, también los apagados, para revisar traducciones), «Actualizar» y «Volver al panel». Avisa si la página está oculta o el idioma, apagado.
- **Se navega por toda la web**: los enlaces internos se quedan dentro de la vista previa. Los externos se abren en otra pestaña.
- **noindex**: la vista previa es parte del panel (`admin.html` lleva `<meta name="robots" content="noindex, nofollow">` y `_headers` pone `X-Robots-Tag: noindex` en `/admin*`).
- El botón **«Vista previa a pantalla completa»** del editor de página ya funciona (abre otra pestaña). Se adelanta de la parte 2.
- **API**: ruta nueva de solo lectura **`GET /api/admin/vista-previa`** (`src/server/admin/vista-previa.js`): el borrador entero como «sitio», sin secciones ocultas ni artículos sin publicar. Pasa por el mismo middleware que el resto: en pruebas y producción, sin token de Access, 401.

## Pruebas nuevas (`npm test`: 857 en verde + 7 pendientes)
Las pruebas van ahora en dos grupos (`vitest.config.js`): **workers** (las de siempre, en el motor de Cloudflare) y **navegador** (`tests/web/`, en Node con un navegador simulado, **happy-dom**, nueva dependencia de desarrollo).

| Archivo | Qué comprueba |
|---|---|
| `tests/theme.test.js` | Los 10 colores coinciden con el archivo DTCG y con la tabla `brand_tokens`; las cifras de contraste de la especificación; las reglas de §4.2 para los 6 fondos; **prueba automática de contraste**: con los colores de Outstand todo cumple WCAG 2.2 AA y, con un color que no llega, avisa con la cifra; oscurecimiento de las píldoras con todas las fotos; la hoja de Marca solo toca `.os-site`. |
| `tests/i18n.test.js` | Español de respaldo, textos sin traducir, relleno, fechas y números por idioma, textos fijos en los 3 idiomas. |
| `tests/images.test.js` | Direcciones de R2 (local y producción), `srcset` ordenado, variante para `src`, encuadre, atributos de `<img>`, decorativas y prioridad. |
| `tests/links.test.js` | Enlaces por id en cada idioma (y si la página cambia de URL), etiquetas, anclas, páginas ocultas o borradas, URL externas seguras, correo y teléfono, menú con la página actual y enlaces de la vista previa. |
| `tests/sitio.test.js` | Qué hay en cada dirección (páginas, legales, 404), subpáginas, hermanas, páginas ocultas, «aparecer en listas», trabajos por origen, idiomas activos y las direcciones de la vista previa (ida y vuelta). |
| `tests/api-vista-previa.test.js` | La API devuelve exactamente lo mismo que los datos iniciales; sin secciones ocultas; enseña lo guardado aunque no esté publicado; colores de Marca; nada privado; 401 sin token fuera de local. |
| `tests/web/secciones.test.jsx` | **Cada sección se dibuja sin errores con todos los datos de `seed/`** (24 páginas, en ES, EN y CA, con un solo `h1`); cada uno de los 19 tipos recién añadido, vacío y con **cada fondo, a sangre y en caja, y cada valor de sus opciones de diseño**; textos escapados y HTML saneado otra vez; cabecera clara y oscura con la página actual marcada; menú del móvil cerrado; enlaces legales del pie; selector de idioma; imágenes con `srcset`, tamaño y prioridad; páginas legales y 404. |
| `tests/web/hidratacion.test.jsx` | **`renderToString` + `hydrateRoot` sin diferencias ni avisos** en todas las páginas de los datos iniciales, una en inglés, una legal, la 404 y con los tres idiomas encendidos; después de arrancar, el menú del móvil (abrir, cerrar, Escape, foco) y el filtro de trabajos funcionan; el JSON de la página no puede cerrar su `<script>`. |

`npm run comprobar:dist` sigue en verde y ahora comprueba también que la banda de la vista previa no llega a la web pública.

### Comparación con el modelo (Chrome sin pantalla, no se entrega)
Con `npm run dev:cf` y la D1 local recién cargada, se capturaron Inicio, Stands y Retail a 1440 y 390 px, junto al modelo (sus mismas fotos y la misma fuente):
- **Todos los textos del modelo están en la web** (Inicio 39/40, Stands 64/64, Retail 53/53). El que falta es la descripción de «[CIFRA]», que en los datos iniciales es «lorem ipsum».
- Ninguna página se desborda en horizontal a 390 px. No hay errores en la consola.
- **Diferencias conscientes con el modelo**:
  1. **Galería de 3 fotos**: en la web van las 3 en fila a 1440 px. En el modelo, un efecto de su maquetación las ponía en 2 + 1.
  2. **Presupuesto en Stands y Retail**: lleva el título «Solicita un presupuesto», porque es el mismo bloque global que en Inicio (pendiente de Outstand).
  3. **Pie**: suma «Declaración de accesibilidad» a los enlaces legales automáticos.
  4. **Píldoras**: el oscurecimiento se ajusta a cada foto (§4.2), así que algunas quedan un poco más claras que con el 42 % fijo del modelo, pero siempre con 4,5:1 o más.
  5. **Separación entre secciones**: es la misma regla en toda la web. Por eso puede variar unos píxeles respecto al modelo.

## Decisiones de esta parte (revisables)
1. **Lista de enlaces de tamaño medio en el color del texto.** Es la lista oscura de Stands, en blanco como en el modelo, con líneas en gris. La de tamaño grande sigue la regla del naranja (§4.2).
2. **Títulos de los elementos de «Columnas» siempre en mayúsculas**, como en el modelo («CONCEPTO PRIMERO»…). La opción «Título en mayúsculas» afecta al título de la sección.
3. **Dos secciones seguidas con el mismo fondo no suman sus dos espacios**: la de abajo empieza sin espacio arriba. Así la separación es como en el modelo. Con «Sin espacio abajo» en la de arriba, no se aplica.
4. **«Texto e imagen»**: el texto va siempre alineado a la izquierda junto a la foto. «Alineación del botón» decide dónde va el botón.
5. **Botones en secciones con título ancho**: van también anchos y en mayúsculas («RESERVA», como en el modelo).
6. **Logos en imagen única**: en el móvil se desplaza en horizontal, aunque la opción diga «Rejilla» (una sola imagen no se puede reordenar en rejilla).
7. **Formularios** de contacto y newsletter: se dibujan enteros, pero todavía **no envían** (fase 8 y fase 9). La primera capa informativa y la casilla salen de Legal. Sin titulares aún, se lee «[PENDIENTE: titulares]».
8. **Lista de enlaces automática sin enlaces**: no sale en la web. En la vista previa sale con un aviso, para que se vea y se pueda elegir.
9. **Vista previa**: muestra las páginas ocultas si se abren por su dirección (con aviso), pero los menús y listas las omiten, como en la web publicada.
10. **Datos iniciales**: la lista de servicios de Inicio pasa a estar **centrada y con el título en mayúsculas**, como en el modelo. Para verlo en local hay que ejecutar `npm run db:reset`.

## Para la parte 2
- La columna derecha del editor (`.op-editor__vista`) y la de Bloques siguen con su hueco. Allí irá `<Sitio>` dentro de una caja de 1440, 820 o 390 px, escalada para que quepa. Como los estilos usan *container queries*, a 390 se verá la versión móvil de verdad.
- Para la vista en vivo hará falta construir el sitio con la sección que se está editando sin guardar (`construirSitio` + sustituir esa sección) y escuchar el clic con `data-seccion`.
