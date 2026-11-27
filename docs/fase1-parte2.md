# Fase 1 · Parte 2 — API del panel y pruebas de permisos

Fecha: 27/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §2.2, §3, §5, §7, §13 y §15. Saneador: anexo 02, C.3.

## Qué hay

### `src/shared/` (JavaScript puro: lo usan el panel, la API y el build)
- **`schemas/`**: el catálogo de secciones. Un archivo por tipo: los 19 del §5.3, `bloque_global`, `menu` y `pie`. Cada uno dice qué campos tiene (Contenido) y qué opciones (Diseño), con su etiqueta para el panel, sus límites y sus valores por defecto. Las claves son **las mismas que ya usan los datos de `seed/datos/`**.
  - `campos.js`: los tipos de campo (§5.1) y las opciones de diseño comunes (§5.2).
  - `index.js`: la lista de tipos, la biblioteca según los módulos activos, los valores por defecto y el contenido con el que nace una sección (`[PENDIENTE: …]`).
- **`validate.js`**: valida cualquier escritura contra el catálogo (campos desconocidos, tipos, longitudes, listas cerradas, imágenes, enlaces, ids, NIF…). Devuelve el valor «limpio» que se guarda, con el HTML saneado, y la lista de imágenes y páginas a las que apunta (la API comprueba que existen).
- **`sanitize.js`**: el saneador del anexo C.3, sin dependencias (no usa el DOM, así que funciona igual en el navegador, en Cloudflare y en Node).
- **`modelos.js`**: los campos de lo que no son secciones: ajustes de página (SEO y ficha), ajustes generales, Legal, cookies y servicios externos.
- **`plantillas.js`**: las secciones con las que nace cada plantilla de página (§6.1).

### La API del panel (`/api/admin/*`)
- **`functions/api/admin/_middleware.js`**: la puerta, con las 11 reglas del §13.3 (detalle abajo).
- **`functions/api/admin/[[path]].js`**: recibe todas las rutas y las reparte con `src/server/admin/router.js`.
- **`src/server/access.js`**: la comprobación del token de Cloudflare Access.
- **`src/server/admin/`**: una carpeta por grupo de rutas (páginas, secciones, bloques, ajustes, legal, cookies, mensajes y actividad) y `comun.js` con lo común: guarda de versión (409), registro de actividad, traducción de errores y comprobación de referencias.

### Pruebas nuevas (`npm test`)
| Archivo | Qué comprueba |
|---|---|
| `tests/sanitize.test.js` | El saneador contra los trucos habituales (`javascript:` escondido, `//otra-web`, atributos `on*`, `<svg><script>`…), y que sanear dos veces da lo mismo. |
| `tests/catalogo.test.js` | El catálogo y el validador. **Todos los datos iniciales de `seed/` pasan el validador sin que cambie nada.** |
| `tests/permisos.test.js` | Las pruebas de seguridad del §13.8 que corresponden a esta parte, regla por regla del §13.3, y las de fases posteriores apuntadas como **pendientes** (`todo`). |
| `tests/registro.test.js` | Que **todas** las rutas de escritura dejan línea en el registro de actividad (si se añade una ruta sin su ejemplo, la prueba falla). |
| `tests/api-paginas.test.js`, `tests/api-secciones.test.js`, `tests/api-ajustes.test.js` | Cada ruta de la API: lo que hace y lo que rechaza. |

## Las 11 reglas del §13.3, dónde están

| Regla | Dónde |
|---|---|
| 1. Token de Access: firma con las claves del equipo (por `kid`, sin fijarlas), `iss`, `aud`, `exp` y `nbf`. Si no: 401. | `src/server/access.js` y la puerta |
| 2. Correo en minúsculas, activo en `admins`. Si no: 403. `last_seen_at` como mucho una vez por hora. | la puerta |
| 3. Cerrada también en `*.pages.dev` (no depende de que Access esté delante). | la puerta |
| 4. Escrituras: `Origin` propio, `X-Outstand-Panel: 1` y `Content-Type: application/json`. Si no: 403. | la puerta |
| 5. Validación con el catálogo; campos desconocidos: 400; HTML saneado. | `src/shared/validate.js` en cada ruta |
| 6. SQL siempre con parámetros; tablas y columnas de listas fijas. | todas las rutas |
| 7. `updated_at` distinto: 409 (el lote entero se deshace). | `guardaVersion` en `comun.js` |
| 8. Toda escritura deja una línea en `audit_log`, en el mismo lote. | `registro` en `comun.js` |
| 9. Errores genéricos al navegador; el detalle, en los registros. | `functions/_middleware.js` y `comun.js` |
| 10. Identidad de desarrollo solo con `ENVIRONMENT=local` y en `localhost`/`127.0.0.1`; fuera de local, sin `ACCESS_TEAM_DOMAIN` o `ACCESS_AUD`: 503. | la puerta |
| 11. Sin rutas para administradoras, secretos ni SQL libre. | (no existen; lo comprueban las pruebas) |

## Rutas

Todas devuelven JSON `{ ok: true, … }` o `{ ok: false, error, errores? }`. Las actualizaciones (`PUT`) llevan el `updated_at` que leyó el panel. Solo se cambia lo que se envía.

| Método y ruta | Qué hace |
|---|---|
| `GET /yo` | Quién ha entrado (correo, nombre y entorno). |
| `GET /estado` | «Todo publicado» o «Cambios sin publicar», con lo tocado desde la última publicación. |
| `GET /actividad?pagina=&entidad=` | Registro de actividad, de 50 en 50. |
| `GET /administradoras` | Quién tiene acceso y su último acceso (solo lectura). |
| `GET /paginas` · `POST /paginas` | Árbol de páginas y plantillas · nueva página desde una plantilla (`plantilla`, `parent_id`, `internal_name`, `title`, `slug`, `en_menu`…). |
| `GET /paginas/:id` · `PUT /paginas/:id` · `DELETE /paginas/:id` | Una página con sus secciones · guardar sus ajustes (recalcula las URL de ella y de sus subpáginas) · borrar (con `redirigir_a` opcional). |
| `PUT /paginas/orden` | Ordenar páginas hermanas (`parent_id`, `ids`). |
| `POST /paginas/:id/duplicar` | Duplicar (oculta, con dirección `-copia`). |
| `POST /paginas/:id/secciones` · `PUT /paginas/:id/secciones/orden` | Añadir sección (`type`, `despues_de`…) · ordenar todas. |
| `PUT /secciones/:id` · `DELETE /secciones/:id` | Guardar diseño, contenido u ocultar · borrar. |
| `POST /secciones/:id/duplicar` · `…/copiar` | Duplicar debajo · copiar al final de otra página. |
| `POST /secciones/:id/convertir-en-bloque` · `…/desvincular` | De sección a bloque global y al revés. |
| `GET /bloques` · `POST /bloques` · `GET/PUT/DELETE /bloques/:id` | Bloques globales (con «Usado en»), incluidos el menú y el pie. |
| `GET /ajustes` · `PUT /ajustes/:clave` | Ajustes generales (`value`). |
| `GET /marca/colores` · `PUT /marca/colores/:clave` | Los 10 colores de marca (`#RRGGBB`). |
| `GET /idiomas` · `PUT /idiomas/:codigo` | Encender y apagar EN y CA. |
| `GET/POST /legal/titulares` · `PUT/DELETE /legal/titulares/:id` | Titulares (NIF o NIE con su letra comprobada). |
| `GET /legal/paginas` · `PUT /legal/paginas/:clave` | Las 4 páginas legales. |
| `GET /cookies` · `POST /cookies` · `PUT/DELETE /cookies/:id` | Tabla de cookies, servicios externos y estado del banner. |
| `POST /servicios-externos` · `PUT/DELETE /servicios-externos/:id` | Tag Manager, Analytics y píxel de Meta, solo por identificador. |
| `GET /mensajes?filtro=&pagina=` · `PUT/DELETE /mensajes/:id` | Mensajes del formulario: listar, marcar leído (`leido`) y borrar. |

## Decisiones tomadas en esta parte (revisables)

1. **Al guardar no se exigen los campos obligatorios.** El panel guarda solo mientras se escribe, así que un texto puede estar a medias. Lo obligatorio lo revisará la publicación (§8.4). Sí se exigen el tipo de cada campo, las longitudes y el mínimo y el máximo de las listas.
2. **Las imágenes y páginas a las que apunta un contenido tienen que existir** al guardar (400 si no). Si después se borra una página enlazada, lo avisará la revisión (§8.4).
3. **En los enlaces de tipo correo y teléfono**, el valor va en `url` (como en el §5.1, que no tiene campo propio para ellos).
4. **Textos vacíos**: un idioma con texto vacío se guarda como «pendiente de traducir» (se quita la clave).
5. **Orden de las secciones con huecos** (10, 20, 30…): al añadir o duplicar se usa un hueco libre, así no se corta el guardado a otra persona que esté editando otra sección de la misma página. Solo «ordenar» renumera todas.
6. **«Cambios sin publicar» por página** (en `GET /paginas`) es aproximado: cambió la página o alguna sección después de la última publicación. Borrar una sección no se detecta ahí (sí en el estado general). En la fase 4, al comparar con la instantánea, será exacto.
7. **Al borrar una página con «redirigir a»** se crea ya la redirección 301 de sus URL (en los idiomas activos). Sin elegir destino, la publicación (fase 4) redirigirá a la madre o a Inicio. **Nota para la fase 4**: respetar una redirección ya elegida en lugar de sobrescribirla.
8. **No se borran las páginas del sistema** (inicio, trabajos, blog y contacto) ni las que tienen subpáginas.
9. **Las escrituras exigen `Content-Type: application/json` también en `DELETE`**, aunque no lleven datos: el panel lo enviará siempre. La excepción para la subida de imágenes llega con ella (fase 3).
10. **Un 409 incluye `updated_at` y `updated_by`** de la versión actual, para que el panel pueda decir quién la cambió.
11. **Límite de 1 MB por petición** y de 500 KB por sección (D1 admite 2 MB por fila).
12. **Las claves de Access se guardan en memoria una hora.** Un `kid` desconocido provoca una nueva descarga, como mucho cada 30 segundos (así nadie puede forzar descargas sin límite).
13. **D1 no admite muchas uniones de `SELECT` en una consulta** (lo detectó una prueba): `GET /estado` pregunta todo en una sola fila.

## Pendiente (fases posteriores)

En `tests/permisos.test.js` están a la vista, como `todo`: subida de imágenes (fase 3); instantánea pública, segunda publicación antes de 2 minutos y `dist/` sin secretos (fase 4); formulario (fase 8); newsletter (fase 9).

También pendientes de esas fases: la biblioteca de medios (`/api/admin/media`, fase 3), «Descartar cambios de esta página» y la publicación (fase 4), y la tabla de contraste de Marca (fase 6).
