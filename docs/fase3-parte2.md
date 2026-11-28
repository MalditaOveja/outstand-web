# Fase 3 · Parte 2 — Biblioteca de medios con R2 local

Fecha: 27/11/2026. Solo en local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §3.10, §7.3, §13.2, §13.3 (regla 4) y §13.6. Parte anterior: `docs/fase3-parte1.md`.

Antes de esta parte se aprobó la **maqueta del editor** (lienzo «Outstand — maqueta del editor»: editor de página con ajustes finos, ajustes finos gesto a gesto, Medios y Cambiar imagen). Adrián aprobó todo lo recomendado (ver «Decisiones de la maqueta», abajo). Esta pantalla de Medios sigue esa maqueta.

## Qué hay

### Subir (§3.10)
- **Arrastrar varias imágenes a la vez** sobre cualquier parte de la pantalla Medios (se ve «Suelta las imágenes para subirlas») o con el botón **↑ Subir imágenes** (selector de archivos con varias a la vez).
- Cada imagen **se prepara en el navegador** (`src/admin/medios/preparar.js`) y se sube **de una en una**, en el orden en que llegan. La lista de subidas dice en qué va cada una: «Abriendo la imagen…», «Creando tamaños · 2 de 4», «Subiendo…», «✓ Lista · 4 tamaños, 57 KB en total» o el motivo del error. Un error en una no para las demás.
- **4 anchos como máximo: 480, 960, 1440 y 2048 px, nunca mayores que el original**: los de la lista que sean menores que la foto, más la propia foto hasta 2048 (una de 1600 px da 480 · 960 · 1440 · 1600; una de 300 px, solo 300). Es la misma regla con la que están hechas las fotos de los datos iniciales.
- **WebP** con calidad 0,82 (si un tamaño pasara de 4 MB, se baja a 0,72, 0,6 y 0,5). Si el navegador no sabe crear WebP: **JPEG**, o **PNG** si la imagen tiene transparencias (un JPEG las pondría en negro).
- **Sin datos de ubicación ni de la cámara**: la foto se vuelve a dibujar, así que no pasa nada del EXIF. Se **respeta la orientación** de la foto (una foto vertical del móvil sale vertical).
- **Color dominante**: el grupo de colores con más píxeles de una muestra de 48 px, sin contar los transparentes. Sale en la ficha y es el color del hueco mientras carga la miniatura.
- **Original**: hasta 40 MB y 60 megapíxeles (decisión 17). Los SVG (solo logos) se sanean en el navegador y avisan de lo que se ha quitado: «Se ha quitado del SVG: acciones (atributos on…), scripts».
- Lo que no es una imagen (un PDF, un Word…) se rechaza **por sus primeros bytes**, no por el nombre: «No es una imagen. Sube fotos en JPEG, PNG o WebP, o logos en SVG».

### Buscar, filtrar y la ficha
- **Buscar** por nombre y por el texto alternativo de cualquier idioma, sin tener en cuenta tildes ni mayúsculas.
- **Filtros**: Todas · En uso · Sin usar · Sin texto alternativo (con cuántas hay de cada).
- Cada tarjeta: miniatura (fondo de cuadros cuando ha cargado, para ver los logos con transparencias; las imágenes muy alargadas se ven enteras), nombre e insignias «En uso · N» / «Sin usar» y «Sin texto alternativo».
- **Ficha** (al pulsar una tarjeta, con el teclado o el ratón): medidas, tamaños, peso, color dominante, **nombre** (solo para el panel) y **texto alternativo en ES · EN · CA** (EN y CA se pueden ir escribiendo aunque estén «en preparación»; vacíos, se usa el español). Botones **Guardar** y **Descartar cambios**, con el aviso «Mireia ha cambiado esta imagen · Recargar» si otra persona la ha cambiado (409).
- **Dónde se usa · N**: cada sitio con su enlace: «Stands › 2. Galería» (abre el editor con esa sección elegida), «Stands › Ajustes de la página (ficha)», «Bloque global «Presupuesto»», «Marca › logos y favicon», «Blog › «…»» y «La web publicada (hasta la próxima publicación)».
- **Borrar imagen**: desactivado mientras se use, con el motivo («No se puede borrar mientras se use. Cámbiala en esos 14 sitios y el botón se activará»). Si no se usa, pide confirmación («Se borrará «…» con sus 4 archivos. No se puede deshacer») y la quita de la lista.

## API (`src/server/admin/medios.js`)

| Ruta | Qué hace |
|---|---|
| `GET /api/admin/media` | Todas las imágenes, las más nuevas primero, con `usos` (cuántos sitios). |
| `POST /api/admin/media` | Subir. **Formulario `multipart/form-data`**: `datos` (JSON `{ title, alt?, width, height, dominant_color }`) y un archivo por ancho (`w480`, `w960`, `w1440`, `w2048`), o un único archivo `svg`. Responde 201 con la ficha. |
| `GET /api/admin/media/:id` | Una imagen y la lista de sitios donde se usa. |
| `PUT /api/admin/media/:id` | Cambiar `title` y `alt` (`{ es, en, ca }`), con `updated_at` (409 si otra persona la ha cambiado). |
| `DELETE /api/admin/media/:id` | Borrarla **solo si no se usa** (409 con la lista si se usa) y, después, **todos sus archivos de R2** (los de la ficha y cualquier otro bajo `media/<id>/`). |

### Reglas de la subida (§13.2 y §13.6)
1. **Solo esa ruta acepta un formulario**: el middleware (regla 4) sigue exigiendo `Origin` propio y `X-Outstand-Panel: 1`; `multipart/form-data` solo vale en `POST /api/admin/media`. En cualquier otra ruta: 403.
2. **Tamaño**: cada archivo, como máximo 4 MB (400 «Pesa más de 4 MB»); la petición entera, como máximo 16,25 MB (413 antes de leerla).
3. **Tipo real por la firma**: WebP, JPEG o PNG (`src/shared/firmas.js`). Un texto, un PDF o un HTML con nombre `.webp` y tipo `image/webp` se rechazan.
4. **Medidas**: cada archivo tiene que medir lo que toca (480 × 320 para una foto de 600 × 400…), y tienen que llegar justo los anchos que tocan (ni falta ni sobra ninguno).
5. **Sin metadatos**: un archivo con EXIF o XMP se rechaza («Súbela desde el panel, que los quita»).
6. **SVG**: se sanea otra vez en la API (`src/shared/svg.js`). Si llega con algo peligroso (scripts, `foreignObject`, atributos `on…`, referencias externas, `<!DOCTYPE>`), **se rechaza** (el panel ya lo habría limpiado: quien lo envía sucio no viene del panel). Si llega limpio, se guarda la versión reescrita por el saneador.
7. **Claves de R2 generadas por la API**: `media/<id>/<ancho>.webp` (o `.jpg`, `.png`; `logo.svg` para los SVG), con un id aleatorio de 32 caracteres. El nombre de los archivos que llegan no se usa nunca.
8. Primero se guardan los archivos en R2 y luego la ficha en D1 (con su línea en `audit_log`); si la base de datos falla, se borran los archivos.

### Dónde se usa (`src/server/admin/usos.js`, §7.3)
Se busca el id de la imagen en: secciones (contenido y diseño, también las ocultas), bloques globales, SEO y ficha de las páginas, ajustes (logos de Marca, imagen para compartir), artículos del blog (portada y texto) y **la instantánea publicada actual**. Cuenta un texto igual al id (campos de imagen y logos) o que contenga `media/<id>/` (imágenes dentro de un texto largo).

Al borrar, el lote de D1 empieza por una **guarda** que vuelve a buscar el id en todas esas tablas: si alguien la ha puesto en una sección justo en ese momento, no se borra nada.

## Archivos

| Archivo | Qué es |
|---|---|
| `src/shared/medios.js` | Reglas comunes: límites (4 MB, 40 MB, 60 megapíxeles), `anchosPara`, color dominante, validación de los datos y de la ficha, búsqueda de ids (`idsEnValor`). |
| `src/shared/firmas.js` | Tipo real por la firma, medidas de la cabecera (WebP con y sin pérdida y con transparencia, JPEG, PNG) y metadatos (EXIF, XMP). |
| `src/shared/svg.js` | Saneador de SVG: lee etiqueta a etiqueta y escribe un SVG nuevo con una lista cerrada de elementos y atributos. |
| `src/server/admin/medios.js` | Rutas de la API (subir, leer, cambiar, borrar). |
| `src/server/admin/usos.js` | Dónde se usa cada imagen y la guarda del borrado. |
| `src/admin/medios/preparar.js` | Preparación en el navegador (lienzo, WebP/JPEG/PNG, orientación, color). |
| `src/admin/medios/cola.js` | Cola de subida de una en una (sin React). |
| `src/admin/pantallas/Medios.jsx` | La pantalla. |
| Cambiados | `functions/api/admin/_middleware.js` (formulario solo para subir), `src/server/admin/router.js` (rutas nuevas y lectura del formulario), `src/server/admin/comun.js` (versión de `media`), `src/admin/api.js` (`cliente.subir`), `src/admin/formato.js` («una imagen» en la actividad), `src/admin/admin.css`, `README.md`. |

**Sin dependencias nuevas y sin migraciones nuevas** (la tabla `media` ya tenía todo lo necesario).

## Pruebas (1032 en verde + 6 pendientes de fases posteriores)
| Archivo | Qué comprueba |
|---|---|
| `tests/api-medios.test.js` (32) | Contra la API real (mismo motor que Cloudflare, con R2 local): subida correcta (ficha, archivos en R2, tipo, registro); **claves de R2 generadas por la API** aunque el archivo se llame `../../admin.html`; JPEG y PNG con su extensión real; una foto pequeña no se agranda. **Rechazos sin dejar nada en R2 ni en D1**: archivo que no es una imagen, PDF o HTML disfrazados, **más de 4 MB**, petición entera demasiado grande (413), medidas falsas, tamaños que faltan o sobran, **EXIF**, datos que no valen. **SVG**: limpio se guarda saneado; **con script**, `on…`, `foreignObject`, referencias externas o entidades, 400. **Permisos**: sin `X-Outstand-Panel` o desde otra web, 403; un formulario en otra ruta, 403; sin sesión de Access, 401; administradora desactivada, 403. **Dónde se usa**: galería y ficha de Stands; logos de Marca, bloques, secciones ocultas, blog y web publicada. **Borrar**: en uso, 409 y los archivos siguen; sin usar, se borran todos sus archivos de R2; después de quitarla de donde estaba, ya se puede; la guarda deshace el lote. **Ficha**: texto alternativo por idioma, 409 con versión antigua y 400 con datos que no valen. |
| `tests/medios-compartido.test.js` (17) | Firmas, medidas y metadatos de cada formato; saneador de SVG (logo de Illustrator intacto, scripts y trucos de escritura fuera, entidades rechazadas); anchos, color dominante, nombre y validación; búsqueda de ids. |
| `tests/web/medios.test.jsx` (20) | La pantalla en un navegador simulado: lista, filtros y búsqueda; ficha con dónde se usa y enlaces; borrar desactivado si se usa; texto alternativo por idioma con su versión; 409 y Recargar; borrar con confirmación; **subir varias** (una no es una imagen y las demás siguen); la cola de una en una; textos de cada uso. |
| Cambiados | `tests/permisos.test.js` (la prueba pendiente de la subida del §13.8 ya es real), `tests/registro.test.js` (las 3 escrituras nuevas dejan línea en `audit_log`), `tests/api-lecturas.test.js` (`GET /media` trae `usos`; `POST /media` con JSON da 400). |

`npm run comprobar:dist` sigue en verde, también desde una instalación limpia con `npm ci`.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, Chrome sin pantalla a 1680 px y a 390 px, con fotos de verdad:
- **Cuatro archivos a la vez** con «Subir imágenes» (1,1 s en total):
  - `feria-ifema.jpg` (3000 × 2000, JPEG con **GPS** y orientación «girar 90°»): ✓ 4 tamaños WebP (480 · 960 · 1440 · 2000), **en vertical 2000 × 3000** (orientación respetada), color #8c7a62; ninguno de los 4 archivos lleva EXIF ni GPS.
  - `logo-transparente.png` (1200 × 600 con transparencia): ✓ 480 · 960 · 1200 en WebP, color #ff6b42 (sin contar lo transparente).
  - `presupuesto.pdf`: ✕ «No es una imagen…»; las demás siguen.
  - `logo-con-script.svg` (con `onload` y `<script>`): ✓ «Se ha quitado del SVG: acciones (atributos on…), scripts»; el archivo guardado no tiene ni `script` ni `onload` y se sirve como `image/svg+xml`.
- **Arrastrar y soltar** un WebP de 700 × 500 sobre la pantalla: aparece «Suelta las imágenes para subirlas» y queda ✓ en 480 · 700.
- **Ficha**: texto alternativo en ES y en EN, Guardar → «✓ Guardado» y guardado en la base de datos.
- **Stand Natura Sens**: «Dónde se usa · 14» (10 galerías y 4 fichas de página) y Borrar desactivado con el motivo.
- **Borrar** `feria-ifema` (sin usar): confirmación, «Se ha borrado «feria-ifema» con todos sus archivos», y sus 4 archivos de R2 responden **404**.
- **Teclado**: Tab hasta una tarjeta e Intro abre su ficha y lleva el foco a su título.
- **A 390 px**: nada se desborda (ancho de la página 390 px); la ficha va debajo de la rejilla y el foco la lleva a la vista. Sin errores en la consola.

Durante el recorrido salieron y se corrigieron dos fallos que las pruebas sin navegador no podían ver:
1. **Chrome no creaba WebP**: la comprobación «¿sabe crear WebP?» usaba un lienzo sin dibujar, que Chrome no deja guardar, y todo salía en JPEG. Ahora se pinta un punto antes.
2. **Las clases `op-biblioteca` ya existían** (biblioteca de secciones del editor): la pantalla salía en columnas. Ahora son `op-medioteca`.

## Decisiones de esta parte (revisables)
1. **La ficha de una imagen se guarda con el botón Guardar** (no sola), como las demás pantallas fuera del editor (decisión 17).
2. **Una imagen que sale en la web publicada cuenta como «en uso»** aunque ya no esté en el borrador: si se borrara, la web dejaría de enseñarla hasta la siguiente publicación. Las instantáneas antiguas del historial no cuentan: si se vuelve a una versión antigua con una imagen ya borrada, esa imagen no saldrá (la revisión de la fase 4 lo avisará).
3. **La API rechaza un SVG peligroso en lugar de limpiarlo en silencio**: el panel ya lo limpia y avisa; si llega sucio, no viene del panel.
4. **PNG en lugar de JPEG para imágenes con transparencia** cuando el navegador no sabe crear WebP (hoy lo saben Chrome, Edge, Firefox y Safari recientes).
5. **De una en una**: preparar una foto grande usa mucha memoria; en paralelo podría colgar el navegador del móvil.
6. **Los SVG no tienen color dominante** (se ven sobre el fondo de cuadros).

## Decisiones de la maqueta (aprobadas por Adrián el 27/11/2026, «todo lo recomendado»)
- Selección de los ajustes finos en **azul `#2563EB`** (`colors.blue.600` de los tokens), que se ve sobre todos los fondos de sección; ámbar para topes y avisos.
- En el editor, el **menú lateral se pliega a iconos** para dar ancho a la vista previa.
- Interruptor **«Ajustes finos»** en la vista previa: apagado, un clic elige la sección; encendido, el elemento.
- **Tercera pestaña «Ajustes finos»** en el formulario, con la cifra de cada asa (el camino con el teclado).
- **Mover** = desplazarse dentro de su hueco (↑ ↓ pasan aire de arriba a abajo; ← → dentro del ancho libre de la columna): nada puede tapar otra cosa.
- **Móvil**: hereda la mitad del aire de escritorio hasta que se toca; anchos y desplazamientos laterales no se heredan.
- **Datos**: `design.finos` en cada sección y bloque, `{ escritorio: {…}, movil: {…} }`, por elemento (`seccion`, `titulo`, `tarjetas.<id>.titulo`…), en píxeles a 1440 (escritorio) y 390 (móvil); validado en `shared/finos.js` (claves y propiedades cerradas, enteros con mínimos y máximos, sin alto y proporción a la vez); los topes los garantiza el dibujo de la web. Sin migración. Se construye en la parte 5.

## Siguiente: fase 3 · parte 3
«Cambiar imagen» desde una sección, con su encuadre (punto focal arrastrando, zoom del 100 al 200 %, viéndolo en escritorio y en móvil) y la casilla «Imagen decorativa», como en la maqueta.
