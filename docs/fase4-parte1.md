# Fase 4 · Parte 1 — Publicar (en local)

Fecha: 29/11/2026. Solo en local. Boceto aprobado por Adrián el 29/11 («aprobado»): lienzo «Outstand — maqueta del editor», página «Publicar · boceto (fase 4)», tableros I, J, K y L. La fase 4 va en **dos partes** (aprobado con el boceto): esta, publicar de principio a fin; la parte 2, Historial («Ver» y «Volver a esta versión»), Redirecciones en Ajustes y «Descartar cambios de esta página» (tableros K y L). Parte anterior: `docs/fase3-parte6.md`.

**Para qué**: que Silvana y Mireia publiquen desde el panel, con la revisión antes, y que la web se genere entera desde lo publicado. **Sin migraciones ni dependencias nuevas.** Hay una variable nueva en `.dev.vars` (`DEPLOY_HOOK_URL`).

## Qué hay

### Botón «Publicar» (barra superior)
- Al lado del estado. **En lima** si hay cambios; **sin destacar** si está todo publicado (se puede publicar igualmente: la revisión lo dice).
- **«Publicar en 1:23»**, apagado y con el porqué para el lector de pantalla, mientras no pasan los 2 minutos desde la última publicación (lo dice la API en `/estado`: `espera_publicar`).
- Estados del chip (anunciados con `role="status"`): «Cambios sin publicar» · «Todo publicado» · **«Publicando… la web cambia en 1–3 minutos»** (con un círculo que gira, quieto si el sistema pide menos movimiento) · **«Publicado ✓ · versión N»** con **«Ver la web ↗»** durante 10 s · **«La web no está al día»**.
- Si en **6 minutos** `version.json` no tiene la versión nueva (o Cloudflare no aceptó el aviso), debajo de la barra: «La web aún no se ha actualizado. Sigue en línea la versión anterior; avisa a Adrián.» con **Comprobar otra vez** y cerrar (`role="alert"`).
- En el móvil, la barra va en dos líneas: ☰ · estado · Publicar arriba; idiomas y persona debajo.

### Ventana «Publicar en la web»
- Ventana con las reglas de B.2 (`Modal`): foco dentro, Tab sin salir, Esc o ✕ cierran y el foco vuelve a «Publicar». «?» ↗ al apartado «Borrador y publicar» en otra pestaña.
- Debajo del título, qué se publica: «Cambios desde la última publicación (fecha): 3 páginas, 1 bloque global y los ajustes.» (o «Es la primera publicación…» / «No hay cambios…»).
- **Revisión** (`GET /api/admin/revision`): **«Hay que arreglar (N)»** en rojo arriba y **«Conviene revisar (N)»** en ámbar (plegado si hay algo rojo). Cada aviso con su título, una frase y sus lugares (3 a la vista y «Ver N más»), cada uno con **«Arreglar →»**, que cierra la ventana y lleva a la sección, a los Ajustes de la página, a Medios, a Legal, a Marca o a Ajustes.
- **Nota** opcional (200 letras, con contador) y, si hay avisos ámbar, la casilla **«He visto los avisos y quiero publicar igualmente»**. Publicar está apagado (con el motivo al lado) si hay algo rojo, si falta la casilla o si hay que esperar.
- Si al publicar la API encuentra algo nuevo (409), la ventana lo enseña; si se acaba de publicar (429), el botón cuenta los segundos.
- En el móvil, a pantalla entera, con Cancelar y Publicar siempre abajo.

### Inicio
- **«Revisión antes de publicar»** de verdad: la misma lista que la ventana (ámbar desplegado), con «Revisar otra vez». Sin avisos: «Todo en orden».

### La revisión (§8.4) — `src/shared/revision.js`
Solo lo que sale en la web (páginas publicadas, secciones visibles, los bloques que usan, el menú y el pie, las legales y los ajustes que se ven).
- **Rojo**: dos páginas, artículos o legales con la misma dirección · un campo obligatorio vacío en español (textos, imágenes, enlaces, listas con menos elementos de los necesarios, el título de la página) · un enlace interno a una página borrada (botones, campos de página y enlaces dentro de un texto).
- **Ámbar**: textos sin traducir en un idioma encendido · fotos sin texto alternativo que no son decorativas · páginas sin título o descripción para buscadores · sin h1 o con más de uno · contraste por debajo del mínimo (`revisarContraste`) · enlaces a páginas ocultas · textos de relleno · datos legales incompletos (titulares, correo de privacidad, correo de contacto).
- Como mucho 12 lugares por aviso (el total va aparte).

### Publicar (§7.3, §8.3, §13.2) — `POST /api/admin/publicar`
- Cuerpo: `{ nota?, confirmar_avisos?, from? }`. Campos desconocidos o nota de más de 200: **400**.
- **Una publicación cada 2 minutos**: **429** con `espera` (segundos). Además, una «guarda» dentro del lote: dos pulsaciones a la vez no publican dos veces.
- Con algo rojo: **409** con la revisión. Con avisos ámbar sin `confirmar_avisos: true`: **409**.
- **Un solo lote de D1** (atómico): redirecciones (solo si cambian), instantánea actual, sus partes, borrar las que pasen de 30, `deploy_log` y `audit_log` (`publicar`, entidad `publicacion`). Las redirecciones van antes que la instantánea para que «Cambios sin publicar» no se encienda por ellas.
- Después avisa al **Deploy Hook** (`DEPLOY_HOOK_URL`, secreto; nunca llega al navegador). Responde `construccion`: `lanzada`, `sin_aviso` (no hay gancho) o `fallo` (y `deploy_log.ok = 0`).
- Con `from` («Volver a esta versión», el botón llega en la parte 2): copia aquella instantánea como nueva actual; el borrador y las redirecciones no cambian; `kind`/`action` `republicar`.

### La instantánea — `src/shared/snapshot.js`
- `sitioPublicable`: solo páginas publicadas (visibles y con sus madres visibles), sin secciones ocultas, artículos publicados, servicios externos activos, **solo las imágenes que se usan**, sin nombres internos; **sin los textos, direcciones y SEO de los idiomas apagados** (`quitarIdiomas`). Mensajes, suscriptores, administradoras y registros no se leen nunca.
- Partes: `settings · tokens · locales · globals · legal · cookies · scripts · media · redirects · page:<id> · post:<id>`, cada una de 1,9 MB como mucho.
- `GET /api/public/snapshot` (`functions/api/public/snapshot.js`): solo la actual, solo lectura (405 con otro método), `no-store`, 404 si no hay.

### Redirecciones 301 automáticas — `src/shared/redirecciones.js`
- Dirección cambiada → a la nueva; página que desaparece (borrada u oculta) → a su madre publicada más cercana o a Inicio del mismo idioma; idioma apagado → a la misma página en español.
- Cadenas acortadas (A→B→C pasa a A→C), sin bucles, y fuera las que vuelven a ser una página real. Las añadidas a mano se conservan.

### La web generada (§8.5) — `src/build/prerender.js` + `scripts/prerender.mjs`
- Por cada idioma activo, cada página publicada y cada página legal: el HTML con **los mismos componentes** (`render` de `src/entry-server.jsx`) en la plantilla de Vite, con `<html lang>`, `title` (con la plantilla de Ajustes › SEO; Inicio sin ella), `description` (si falta, el principio del texto de la página), `canonical` sin www ni barra final, `hreflang` (idiomas activos + `x-default`), `og:*`, `twitter:*`, **Organization** en Inicio y **BreadcrumbList** en subservicios y trabajos.
- **Precargas en el `<head>`**: la fuente (la parte «latin» de TikTok Sans) y las de la primera imagen que React 19 ponía delante del HTML (arreglado lo de «Aprendido»).
- Cada página lleva en `datos-pagina` **solo lo que necesita** (las demás páginas sin sus secciones): unos 55 KB por página. `hydrateRoot` arranca sin diferencias.
- `dist/data/<idioma>/<ruta>.json` y `_global.json`, `404.html` (noindex, sin canonical), `sitemap.xml` (con `xhtml:link` si hay más de un idioma), `robots.txt` (con el sitemap, sin bloquear `/admin`), `_redirects` (la del panel + las de la instantánea, sin comodín), `_headers` (las de `public/_headers` + CSP en la regla `/*`, el panel sin CSP, `/data/*` y `/version.json` sin caché) y `version.json`.
- Sin `meta robots` en las páginas (hasta el lanzamiento lo hace la cabecera `X-Robots-Tag`); sí en las marcadas «no indexar» y en la 404.
- Aviso final de los textos de relleno y la línea `[prerender] OK: N páginas en L idiomas, M artículos, sitemap con K URL, R redirecciones`.
- En Cloudflare (`CF_PAGES=1`) cualquier fallo termina con código 1 (sigue la versión anterior). En local, si no hay nada publicado o el servidor no está en marcha, lo dice y termina bien.
- Se escribe cada archivo en un temporal y se renombra (wrangler lee `_redirects` en cuanto cambia: con una escritura normal llegó a leerlo vacío). Se quitan los archivos que generó la vez anterior y ya no existen (`dist-ssr/generados.json`). La plantilla limpia se guarda en `dist-ssr/plantilla.html`.
- **Las páginas de los artículos del blog** se generarán con el blog (todavía no hay editor de artículos).

### Probar en local
- `npm run dev:cf` sigue siendo el único comando: compila el panel y el dibujo de la web y arranca **wrangler** y, junto a él, **`scripts/dev-local.mjs`**, que hace de Cloudflare: escucha en `http://127.0.0.1:8789/publicar` (el `DEPLOY_HOOK_URL` de `.dev.vars`), genera la web con `scripts/prerender.mjs` y, al acabar, `version.json` tiene el número nuevo. Al arrancar genera la web de lo último publicado (Vite acaba de vaciar `dist/`).
- `npm run build:local`: lo mismo que hará Cloudflare (Vite + SSR + generar), leyendo la API local (con `dev:cf` abierto).
- `npm run comprobar:web`: comprueba lo generado en `dist/`.
- `npm run comprobar:dist` sigue igual (y deja `dist/` sin la web generada).

## Archivos
| Archivo | Qué es |
|---|---|
| `src/shared/snapshot.js` | **Nuevo.** La instantánea: lo que se publica, sus partes, la vuelta a «sitio» y las direcciones. |
| `src/shared/redirecciones.js` | **Nuevo.** Las 301 automáticas (madres, idiomas, cadenas y bucles). |
| `src/shared/revision.js` | **Nuevo.** La revisión antes de publicar (§8.4). |
| `src/server/admin/publicar.js` | **Nuevo.** `GET /revision`, `POST /publicar`, la espera de 2 minutos y el aviso al Deploy Hook. |
| `src/server/publico.js`, `functions/api/public/snapshot.js` | **Nuevos.** `GET /api/public/snapshot`. |
| `src/build/prerender.js` | **Nuevo.** La web generada (sin leer ni escribir archivos: se prueba entera). |
| `scripts/prerender.mjs` | **Nuevo.** Lee la instantánea y escribe `dist/`. |
| `scripts/dev-local.mjs` | **Nuevo.** wrangler + el «Cloudflare de mentira» que genera la web al publicar. |
| `scripts/comprobar-web.mjs` | **Nuevo.** `npm run comprobar:web`. |
| `src/admin/componentes/Publicar.jsx` | **Nuevo.** Botón, estado, ventana, aviso, lista de la revisión y `usePublicacion`. |
| `src/admin/App.jsx` | La barra con Publicar, el aviso y la ventana. |
| `src/admin/pantallas/Inicio.jsx` | La revisión de verdad (fuera el «Todavía no está disponible»). |
| `src/admin/api.js` | `ErrorPanel` lleva `revision` (409) y `espera` (429). |
| `src/admin/componentes/Iconos.jsx` | Iconos publicar, bloqueo y flecha. |
| `src/admin/admin.css` | Bloque «Fase 4 · publicar» (con su `@media` al final). |
| `src/admin/manual/apartados.js` | «Borrador y publicar» escrito entero (partes Publicar, Revisión antes de publicar y Si la web no se actualiza); Inicio, El panel de un vistazo y Editor de página; fuera «Publicar» y «Revisión» de lo no disponible. |
| `src/server/admin/actividad.js` | `/estado` con `espera_publicar`; la entidad `publicacion` en el registro. |
| `src/server/admin/router.js` | Las dos rutas nuevas. |
| `package.json` | Scripts `dev:cf` (con `dev-local.mjs`), `build:ssr`, `build:local`, `prerender` y `comprobar:web`. Sin dependencias nuevas. |
| `.dev.vars.example` | `DEPLOY_HOOK_URL=http://127.0.0.1:8789/publicar`. |
| `vitest.config.js` | En las pruebas, `DEPLOY_HOOK_URL` vacío (nunca avisan a nadie). |
| `README.md` | Los comandos nuevos y la fase 4. |
| `tests/…` | Ver «Pruebas». |

## Pruebas (1843 en verde + 6 pendientes; antes 1583)
- `tests/api-publicar.test.js` (21): revisión; publicar con y sin confirmar; instantánea, partes, `deploy_log` y `audit_log`; «Todo publicado» después; **segunda publicación antes de 2 minutos: 429**; 400 y 403; 30 instantáneas; **rojo: enlace borrado y obligatorio vacío**; **la instantánea pública no contiene borradores, páginas o secciones ocultas, idiomas apagados ni datos privados** (§13.8: mensajes, suscriptores, artículos sin publicar, servicios apagados, fotos sin usar, el correo de la administradora, nombres internos…); con el inglés encendido, sí; 405; **301 automáticas en la tabla y en la instantánea, cadenas acortadas y dirección que vuelve a existir**; página oculta → su madre; las de a mano se conservan; **«Volver a esta versión» no cambia el borrador**; Deploy Hook llamado y fallo anotado.
- `tests/web/revision.test.js` (14): **cada caso de §8.4**, rojo y ámbar, con sus enlaces; lo oculto no se revisa.
- `tests/web/redirecciones-instantanea.test.js` (12): madres, idiomas apagados, cadenas, bucles, a mano; `quitarIdiomas`, `sitioPublicable`, partes y vuelta, 1,9 MB.
- `tests/web/prerender.test.jsx` (164): **cada página generada tiene title, description, canonical, hreflang y Open Graph, y se lee sin JavaScript** (un h1 y texto en el HTML); precargas en el `<head>`; datos sin `<`; datos estructurados; 404, sitemap, robots, `_redirects` y `_headers` (sin reglas repetidas, CSP, panel sin CSP); idiomas; **`hydrateRoot` sin errores sobre el HTML generado** de 8 páginas.
- `tests/web/publicar.test.jsx` (46): botón, estados, aviso, ventana (B.2, ámbar con casilla, rojo, «Arreglar», sin avisos, 409 y 429), «Publicando… → Publicado ✓», el aviso a los 6 minutos y «Comprobar otra vez», Inicio y **contraste ≥ 4,5:1 y 44 px de 24 controles nuevos**.
- `tests/registro.test.js`: `POST /publicar` deja su línea en `audit_log`. `tests/web/manual.test.jsx` sigue en verde (207).
- `npm run comprobar:dist` y `npm run comprobar:web` en verde.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`, Playwright de la máquina de pruebas:
1. Inicio a 1440 con la revisión. Editor de Stands: se cambia el subtítulo; «Publicar» en lima; la ventana: 60 Tab sin salir, Esc vuelve al botón.
2. Sin la casilla, Publicar apagado. Nota + casilla + Publicar → «Publicando…» → **«Publicado ✓» a los 9,9 s** → «Publicar en 1:39». `/stands` generada con el subtítulo nuevo, sin errores en la consola; `version.json` con la versión 1.
3. Dirección de «Stands para ferias» cambiada a `ferias` y publicada: **`/stands/stands-para-ferias` → 301 → `/stands/ferias`** (200). Seis publicaciones seguidas cambiando la dirección: todas las antiguas llevan a la última y el panel sigue respondiendo.
4. Un botón a una página borrada: la ventana en rojo, Publicar apagado, «Arreglar» lleva a la sección y cierra la ventana.
5. Cloudflare que no acepta el aviso (simulado): el aviso de debajo de la barra y «La web no está al día».
6. 2560 y móvil (390 × 844): sin desborde; en el móvil, la ventana a pantalla entera con Publicar abajo.
7. **Contraste real de 94 textos de controles nuevos: todos ≥ 4,5:1 (mínimo 5,71:1); todos los botones y enlaces nuevos de 44 px o más. Sin errores en la consola.**

Salieron y se corrigieron con el recorrido:
- Si `_headers` repetía una regla (`/*` o `/admin*`), wrangler se quedaba con la última y se perdían `noindex` y la caché: ahora las cabeceras se añaden a su regla.
- wrangler llegó a leer `_redirects` vacío mientras se escribía y el panel daba 404: ahora se escribe en un temporal y se renombra.
- La barra del móvil se salía 83 px con el botón nuevo: ahora va en dos líneas.
- «Arreglar» no navegaba (el `onClick` pisaba el del enlace) y los textos «Publicado ✓ · versión» y «Publicar en 1:39» tenían el doble de espacio.

## Decisiones de esta parte (para revisar)
1. **La API también vigila**: con algo rojo no publica (409) y con avisos ámbar exige `confirmar_avisos` (409), aunque alguien se salte el panel.
2. **Cada aviso enseña 3 lugares y «Ver N más»** (la API manda 12 como mucho y el total).
3. **Sin descripción para buscadores**, la página generada usa el principio de su texto (las legales no tienen); la revisión sigue avisando.
4. **«Publicar» siempre se puede pulsar** (salvo los 2 minutos o mientras publica), como en el boceto: sin cambios, publica lo mismo otra vez.
5. **Si la web no se actualiza**, el chip dice «La web no está al día» (el boceto ponía «Cambios sin publicar», que no es verdad: el borrador ya está publicado).
6. **En el móvil, la barra en dos líneas** (el boceto no tenía los idiomas): ☰ · estado · Publicar; debajo, idiomas y persona.
7. **Cada página lleva solo sus datos** (las demás sin secciones): unos 55 KB por página en lugar de la web entera.
8. Los colores de Marca siguen en el `<style>` dentro de la web (no en el `<head>`): el build y `hydrateRoot` lo pintan igual.

## Para la parte 2
- Historial en Ajustes (fecha, persona, nota, «Ver» con la vista previa de esa versión y «Volver a esta versión» con su confirmación) y la API para leerlo.
- «Lo publicado no coincide con el borrador» después de volver a una versión (hoy `/estado` dice «Todo publicado»).
- Redirecciones en Ajustes (lista y añadir o quitar las de a mano).
- «Descartar cambios de esta página» en el editor, con su confirmación.
- Manual: Ajustes (Historial y Redirecciones), Editor de página (Descartar) y Borrador y publicar (Historial).
