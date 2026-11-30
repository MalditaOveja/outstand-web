# outstand-web

Web de Outstand (outstandesign.com). Todo en Cloudflare: Pages (web y funciones de la API), D1 (base de datos), R2 (imágenes) y Access (entrada al panel). React + Vite.

Documentación del proyecto (en el proyecto de Claude «purawebxpress»):
- `claude/outstand-requisitos.md`: contexto, decisiones y pendientes.
- `claude/outstand-especificacion-panel.md`: especificación técnica (v2, 27/11/2026).

En este repositorio: `docs/fase1-parte1.md`, `docs/fase1-parte2.md`, `docs/fase1-parte3.md`, `docs/fase2-parte1.md`, `docs/fase2-parte2.md`, `docs/fase3-parte1.md`, `docs/fase3-parte2.md`, `docs/fase3-parte3.md`, `docs/fase3-parte4.md`, `docs/fase3-parte5.md` y `docs/fase3-parte5b.md` (qué se construyó y por qué, con la lista de rutas de la API y las pantallas del panel) y `docs/datos-iniciales.md` (qué páginas trae la base de datos local).

## Primera vez en un ordenador

```bash
npm ci                      # instala exactamente las versiones de package-lock.json
cp .dev.vars.example .dev.vars   # en Windows (PowerShell): copy .dev.vars.example .dev.vars
npm run db:reset            # crea la base de datos local y carga los datos iniciales
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Solo la web, con recarga al instante: http://localhost:5173 (sin base de datos ni API). |
| `npm run dev:cf` | Web **y** funciones de Cloudflare con la base de datos y el R2 locales: http://localhost:8788. **El panel, en http://localhost:8788/admin**. Además hace de Cloudflare al publicar: cuando se pulsa **Publicar**, genera la web en `dist/` y la sirve en http://localhost:8788/. Para pararlo: Ctrl+C. |
| `npm run build:local` | Lo que hará Cloudflare al publicar: compila y genera la web desde lo publicado (con `dev:cf` en marcha en otra ventana). |
| `npm run comprobar:web` | Comprueba la web generada en `dist/` (title, description, canonical, hreflang, texto sin JavaScript, sitemap, `_redirects`, `_headers`, `version.json`). |
| `npm test` | Pruebas automáticas (esquema, datos iniciales, URL, funciones, catálogo, saneador, API del panel, permisos, cliente de la API, formularios del panel, colores y contraste, y los componentes de la web dibujados y arrancados en un navegador simulado). |
| `npm run comprobar:dist` | Genera `dist/` y comprueba que la web pública no lleva el código del panel ni ningún secreto. (Deja `dist/` sin la web generada: vuelve a publicar o usa `build:local`.) |
| `npm run verificar` | `npm test` y `npm run comprobar:dist` seguidos. |
| `npm run db:reset` | Borra la base de datos y el R2 locales y los vuelve a crear con los datos iniciales. **Antes, para `dev:cf`.** |
| `npm run db:resumen` | Muestra el árbol de páginas que hay en la base de datos local. |
| `npm run db:migrar` | Aplica las migraciones pendientes a la base de datos local. |
| `npm run db:datos` | Carga los datos iniciales que falten (no pisa lo que ya exista). |
| `npm run build` | Genera `dist/`. |

Todo lo de `db:` trabaja **solo en local** (carpeta `.wrangler/`, fuera de git). Nada de esto toca Cloudflare en Internet.

## Estructura

```
functions/            funciones de Cloudflare (API y /media/)
  api/admin/          API del panel: la puerta (_middleware.js) y sus rutas
migrations/           esquema de la base de datos D1
seed/                 datos iniciales: páginas del modelo, fotos provisionales y script de carga
scripts/              utilidades de la base de datos local
admin.html            página del panel (/admin), con noindex
src/admin/            el panel: se descarga aparte, con import() diferido
  api.js              cliente único de la API del panel
  formularios.js      formularios generados desde el catálogo
  vista-en-vivo.js    el sitio con lo que hay en pantalla (vista previa en vivo)
  guardado.js         guardado automático (1,5 s después de dejar de escribir, con la versión leída)
  historial.js        deshacer y rehacer durante la sesión
  arrastre.js         dónde cae lo que se arrastra (ordenar secciones y páginas)
  componentes/Edicion.jsx       guardado + deshacer de una pantalla, Ctrl+Z y el aviso «Guardando…» → «Guardado»
  componentes/Arrastre.jsx      ordenar arrastrando por el asa ⠿
  componentes/VistaEnVivo.jsx   la web dentro del panel: 1440 · 820 · 390, idioma y clic para elegir
  componentes/CambiarImagen.jsx «Cambiar imagen»: biblioteca, subir, punto focal, zoom, decorativa
  componentes/EditorTexto.jsx   editor de texto con botones (campos «rico» y «rico_largo», marcadores de Legal)
  editor/dom.js       órdenes del editor sobre la caja (negrita, títulos, listas, enlaces…), sin execCommand
  editor/html.js      de la caja a lo guardado (saneador), pegar desde Word o una web, reglas del enlace
  pantallas/          una por pantalla
src/site/             la web pública (la usan el build, el navegador y la vista previa del panel)
  Sitio.jsx           cabecera, secciones de la página y pie
  sections/<tipo>.jsx un componente por tipo de sección (los 19 del catálogo)
  chrome/             cabecera, selector de idioma y pie
  site.css            estilos públicos, todos bajo .os-site, con container queries
src/entry-server.jsx  render(url, datos) → HTML, para el build (fase 4) y las pruebas
src/shared/           JavaScript puro que usan la web, el panel, la API y el build
  schemas/            catálogo de secciones (campos, opciones y valores por defecto)
  validate.js         validación de todo lo que se guarda
  sanitize.js         saneador de HTML (el mismo en navegador, API y build)
  theme.js            contraste WCAG y colores automáticos según el fondo
  sitio.js            los datos de la web en una sola estructura y sus consultas
  i18n.js, links.js, images.js   textos por idioma, enlaces por id, srcset y encuadre
  encuadre.js         punto focal, zoom y proporción real de cada uso (escritorio y móvil)
src/server/           solo para las funciones (no llega al navegador)
  admin/              rutas de la API del panel
tests/                pruebas automáticas (en el mismo motor que Cloudflare)
tests/web/            pruebas de la web, de la vista previa en vivo y de los estilos (navegador simulado)
public/_routes.json   solo /api y /media pasan por las funciones; el resto es estático
public/_redirects     /admin/* sirve el panel
scripts/comprobar-dist.mjs   comprobación de dist/ (sin panel en la web pública, sin secretos)
```

## Secretos

`.dev.vars` (copia de `.dev.vars.example`) guarda las variables de local y **nunca se sube a git**. En pruebas y producción, los secretos van en Cloudflare (Pages → Ajustes → Variables y secretos).

## Estado

Fase 1 terminada (solo local): base de datos, datos iniciales, API del panel (`/api/admin/*`) con las reglas de seguridad del §13.3 y **el esqueleto del panel en `/admin`** con todas las pantallas del §3.

Fase 2, parte 1 (solo local): **el motor visual** (los 19 tipos de sección, cabecera y pie, colores automáticos, versión móvil) y **la vista previa a pantalla completa** del borrador en `/admin/vista-previa/es` (y `/admin/vista-previa/es/stands`, `/admin/vista-previa/es/retail`…). Lo que depende de fases posteriores aparece marcado como «Llega en la fase X». `http://localhost:8788/` sigue siendo la página provisional «Hola» hasta que el build genere la web (fase 4). Toda la web lleva `noindex` hasta el lanzamiento.

Fase 2, parte 2 (solo local): **la vista previa en vivo dentro del editor** (columna derecha del editor de página y de Bloques globales): Escritorio 1440 · Tableta 820 · Móvil 390, ES · EN · CA, cambia mientras se escribe sin esperar a guardar y un clic en una sección la elige en el formulario. En el móvil, con el botón «Ver la vista previa». Detalle en `docs/fase2-parte2.md`.

Fase 3, parte 1 (solo local): **guardado automático** de secciones, bloques globales y ajustes de la página 1,5 s después de dejar de escribir («Guardando…» → «Guardado», con el aviso de conflicto si otra persona ha cambiado lo mismo), **deshacer y rehacer** (Ctrl+Z, Ctrl+Mayús+Z o Ctrl+Y, y con botones) y **ordenar arrastrando** las secciones y el árbol de páginas. Migración nueva `0002`: ordenar ya no cambia la versión de las páginas ni de las secciones (hay que aplicarla con `npm run db:migrar`). Detalle en `docs/fase3-parte1.md`.

Fase 3, parte 2 (solo local): **biblioteca de medios** con el R2 local. Se arrastran varias imágenes a la vez; el navegador las prepara (4 anchos en WebP, nunca mayores que el original, sin datos de ubicación y con su color dominante) y la API comprueba cada archivo (firma real, 4 MB como máximo, medidas, SVG saneado) y genera las claves de R2. Buscar, filtrar, ficha con el texto alternativo en ES · EN · CA, «Dónde se usa» y borrar solo si no se usa (también sus archivos de R2). Sin migraciones nuevas. Detalle en `docs/fase3-parte2.md`.

Fase 3, parte 3 (solo local): **«Cambiar imagen» y encuadre**. Desde cualquier campo de imagen (formulario de una sección, ajustes y ficha de la página, SEO, logos y favicon de Marca) o con un clic en una foto de la vista previa, una ventana con dos pasos: elegir una foto de la biblioteca (con buscador) o subir una nueva ahí mismo, y ajustar el punto focal (arrastrando o con las flechas) y el zoom (100–200 %), viendo cómo queda en escritorio y en móvil con la proporción real de esa sección. Casilla «Imagen decorativa» (la web la pinta con `alt=""`), texto alternativo de la biblioteca con «Editar en Medios» y «Quitar». Cada cambio se guarda solo y es un paso de deshacer. La web respeta el encuadre (object-position, zoom, `srcset` y `sizes` agrandados con el zoom). Sin migraciones ni dependencias nuevas. Detalle en `docs/fase3-parte3.md`.

Fase 3, parte 4 (solo local): **editor de texto con botones** para los textos con formato (sustituye a la caja de HTML). «rico»: negrita, cursiva y enlace; «rico_largo»: además títulos H2 y H3, listas, cita, salto de línea e imagen de la biblioteca. Enlaces a una página de la web (guardados por id, `pagina:<id>`), a una dirección https://, a un correo o a un teléfono; pegar desde Word o una web se limpia al momento con el saneador; Ctrl+B, Ctrl+I, Ctrl+K y el deshacer del editor; en Legal, botón «Marcador» con fichas que no se rompen. Arreglado el texto negro sobre negro de los botones que son enlaces, con una prueba automática de contraste. Prueba final de la fase 3 hecha con Chrome sin pantalla. Sin migraciones ni dependencias nuevas. Detalle en `docs/fase3-parte4.md`.

Fase 3, parte 5 (solo local): **ajustes finos sobre la vista previa** (decisiones 18 y 19). Interruptor «Ajustes finos»: con él encendido, un clic elige un elemento (título, texto, imagen, botón…) y se ajusta con asas en azul, con los px a la vista: aire arriba y abajo, ancho de las cajas de texto, alto o proporción de las imágenes, y mover con las flechas (1 px; 10 px con Mayús), siempre dentro de su hueco. Escritorio y móvil por separado (el móvil hereda la mitad del aire; la tableta escala desde el escritorio), botón «Restablecer» y topes en ámbar: nada se sale ni tapa otra cosa. Tercera pestaña «Ajustes finos» en el formulario (el camino con el teclado). El menú lateral se pliega a iconos en el editor. Se guarda en `design.finos` (validado con `src/shared/finos.js` en el panel, la API y la web), con guardado automático, 409 y deshacer. Sin migraciones ni dependencias nuevas. Detalle en `docs/fase3-parte5.md`.

Fase 3, parte 5b (solo local): **rediseño del editor de página** con el boceto aprobado. El editor usa toda la pantalla y lo que sobra va a la vista previa (a 2560 px, la web al 100 %). La lista tiene una fila por sección (asa · nombre · ojo · menú «⋯»), con «+ Añadir sección» entre dos. La pestaña «Ajustes finos» es un esquema de caja con − y + y cuatro estados (automático, ajustado, heredado y tope en ámbar), y tiene un solo «Restablecer». Un solo mando decide el tamaño (la barra de la vista previa) y el idioma («Editando en»). Barra superior más baja y menú plegado con etiquetas. Lo que aún no existe no se enseña. Sin cambios en los datos, sin migraciones ni dependencias nuevas. Detalle en `docs/fase3-parte5b.md`.

Fase 4, parte 1 (solo local): **publicar**. Botón «Publicar» en la barra superior con la revisión antes de publicar (rojo impide, ámbar avisa y pide marcar la casilla; cada aviso con «Arreglar») y nota opcional; «Publicando…» → «Publicado ✓» (o el aviso si la web no se actualiza) y «Publicar en 1:23» mientras no pasan 2 minutos. La instantánea se crea en un solo lote de D1 (`/api/admin/publicar`, con `deploy_log` y `audit_log`), con 301 automáticas al cambiar o borrar una dirección (cadenas acortadas). La web se genera entera desde la instantánea (`/api/public/snapshot`): HTML por página con title, description, canonical, hreflang, Open Graph y datos estructurados, JSON de datos, `sitemap.xml`, `robots.txt`, `_redirects`, `_headers` con la CSP y `version.json`. Inicio enseña la revisión de verdad. Hay que copiar la línea `DEPLOY_HOOK_URL` de `.dev.vars.example` a `.dev.vars`. Sin migraciones ni dependencias nuevas. Detalle en `docs/fase4-parte1.md`.

Fase 4, parte 2a (solo local): **Historial y Redirecciones en Ajustes**. Historial de publicaciones (las 30 últimas) con «Ver» (la vista previa de esa versión en `/admin/vista-previa/version/<n>/…`) y «Volver a esta versión» (confirmación en negro; crea una versión nueva, no toca el borrador y lleva las 301 de las direcciones que desaparecen). La barra dice «Lo publicado no coincide con el borrador» después de volver a una versión distinta. Redirecciones: las automáticas y las de a mano (añadir con validación y quitar con «Deshacer»). API de solo lectura `/api/admin/historial` y `/api/admin/redirecciones`. Manual al día. Sin migraciones ni dependencias nuevas. Detalle en `docs/fase4-parte2a.md`.

Fase 4, parte 2b (solo local; cierra la fase 4, salvo la parte 3): **«Descartar cambios de esta página»**. Al publicar se guarda también una copia privada de cada página del borrador (partes `borrador:<id>` de la instantánea, con sus secciones ocultas, los textos de los idiomas apagados y su nombre interno), que nunca sale en `/api/public/snapshot` ni en la web. En el editor, «Descartar cambios» (solo en páginas que están en la web y tienen cambios) abre una confirmación en rojo con lo que se pierde y el foco en Cancelar; después, la página y la vista previa quedan como en la web, deshacer empieza de cero y la barra se pone al día. API `GET` y `POST /api/admin/paginas/:id/descartar` (409 si otra persona ha cambiado la página). Manual al día. Sin migraciones, dependencias ni variables nuevas. Detalle en `docs/fase4-parte2b.md`.

Turno de edición, parte A (solo local; decisión 30): que dos personas no editen a la vez la misma página o el mismo bloque global. La primera pestaña que abre su editor tiene el turno; da señal cada 5 s y lo suelta al cerrar el editor o la pestaña, o tras 1 minuto sin señal. La API rechaza (409 `sin_turno`, «Mireia está editando «Stands»…») todo cambio de esa página, sus secciones o ese bloque que venga de otra pestaña, también Descartar. «Editar yo» ya está en la API. Migración nueva `0003_turnos.sql` (solo añade una tabla; `npm run db:migrar`). Segunda identidad en local para probar con dos navegadores: `DEV_ADMIN_2_EMAIL` y `DEV_ADMIN_2_NAME` en `.dev.vars` y `http://localhost:8788/admin/?identidad=2`. Además, al publicar sin aviso a Cloudflare el panel lo dice al momento, y en local el chip dice «en unos segundos». Detalle en `docs/turno-de-edicion.md`.

Turno de edición, parte B (lo que se ve): quien abre una página o un bloque que otra pestaña está editando lo ve en solo lectura, con la banda «Mireia está editando «Stands» desde las 10:42» y «Editar yo» (confirmación con el foco en Cancelar). Se guarda lo que la otra tenía a medias, a ella le sale «Silvana ha tomado el turno. Lo tuyo ya está guardado.» y su pantalla pasa a solo lectura; otra pestaña de la misma persona dice «Editar aquí»; si la otra cierra, el turno pasa solo (en verde). Sin migraciones ni variables nuevas. Detalle en `docs/turno-de-edicion.md` (Parte B).

Para abrir el panel en local: `npm run dev:cf` y http://localhost:8788/admin (se entra directamente con la identidad de desarrollo de `.dev.vars`).
