# Fase 4 · Parte 2a — Historial y Redirecciones (en local)

Fecha: 29/11/2026. Solo en local. Boceto aprobado (tableros K y L de la página «Publicar · boceto (fase 4)», y la tira 7 del J). Parte anterior: `docs/fase4-parte1.md`.

**Reparto de la parte 2** (aprobado por Adrián el 29/11, «ok a todo»): no cabía con garantías en una conversación, así que va en dos.
- **2a (esta)**: Historial de publicaciones («Ver» y «Volver a esta versión»), «Lo publicado no coincide con el borrador» y Redirecciones, en Ajustes.
- **2b (la siguiente)**: «Descartar cambios de esta página» en el editor (tablero L, 1, 2 y 4), con la copia privada del borrador al publicar (decisión 7 de abajo), y el cierre de la fase 4.

**Sin migraciones ni dependencias nuevas.** No hay variables nuevas.

## Qué hay

### Ajustes › Historial de publicaciones (tablero K)
- Las versiones guardadas (las 30 últimas), la más nueva arriba: **Versión N**, **En la web** (negro con lima) en la actual, **Vuelta a la 9** si se publicó volviendo atrás, fecha corta («Hoy, 18:42», «Ayer, 09:05», «28/11, 17:05»), quién y la nota («Sin nota» en cursiva).
- **Ver**: abre esa versión en otra pestaña con la vista previa a pantalla completa (`/admin/vista-previa/version/12/es/…`). Banda «Versión 12 · publicada el 28/11 a las 17:05 por Mireia · no es el borrador ni la web de ahora»; se navega por toda la web de esa versión (los enlaces se quedan dentro); solo los idiomas que tenía encendidos; sin «Actualizar»; «Volver al panel» lleva a `Ajustes?abrir=historial`; su «?» abre el apartado del Historial.
- **Volver a esta versión** (botón blanco con ↺; no sale en la actual) abre la confirmación **en negro** (tablero L, 3), con las reglas de B.2 y **el foco en Cancelar**: quién y cuándo la publicó, «La web enseñará otra vez esa versión, en 1–3 minutos», «Se guarda como versión 14: el historial no se borra y puedes volver a la 13», «**El borrador no cambia.** Lo que estés preparando sigue ahí, pero no está en la web» y «Ver la versión 12 antes ↗».
- Al confirmar: `POST /api/admin/publicar` con `{ from }` (lo de la parte 1). La barra dice **«Publicando la versión 12… la web cambia en 1–3 minutos»** → «Publicado ✓ · versión 14» → **«Lo publicado no coincide con el borrador»**.
- **Los 2 minutos**: mientras no pasan, «Volver en 1:23» apagado y con el porqué para el lector de pantalla (como Publicar); la API responde 429 y la ventana lo dice.

### «Lo publicado no coincide con el borrador» (tablero J, tira 7)
- `GET /api/admin/estado` trae `no_coincide`. Solo se calcula si lo que está en la web viene de «Volver a esta versión»: entonces compara lo que se publicaría ahora con lo publicado (todo menos las redirecciones).
- El chip lo dice en ámbar (corto en el móvil: «No coincide») y **Publicar va en lima**. Se quita al publicar o al volver a una versión igual al borrador. Si se sigue cambiando el borrador, sigue diciendo lo mismo.
- La ventana Publicar dice: «La web enseña una versión anterior: al publicar, enseñará otra vez el borrador.»

### «Volver» cuida las direcciones (decisión 3)
- La versión nueva lleva las redirecciones de la versión que vuelve, más las de la web de ahora, más una 301 por cada dirección de la versión que se quita que deja de existir (a la de la versión que vuelve). Cadenas acortadas, sin bucles y sin las que vuelven a ser página (`redireccionesAlVolver`, `src/server/admin/publicar.js`).
- La tabla de redirecciones del borrador **no cambia**.

### Ajustes › Redirecciones (tablero K)
- La lista: desde · lleva a · tipo (**Automática** en verde, **A mano** en gris) · desde cuándo («27/11 · versión 10», o «· sin publicar»).
- **Automáticas**: sin botón, «Se quita sola si vuelve a existir». La API no deja quitarlas (409) ni editarlas (no hay PUT: 405).
- **Añadir** una de la web antigua: «Dirección antigua» (se puede pegar la dirección entera: se queda con lo de después del dominio y sin la barra final) y «Lleva a» (con la lista de páginas para elegir). Lo que no vale se dice debajo del campo, **antes de enviar** (con lo mismo que usa la API) y otra vez en la API:
  - formato: empieza por `/`; letras sin tilde, números, `-`, `_`, `.` y `/`; sin espacios, `?`, `#` ni dos barras; 300 como mucho;
  - sin bucles: no puede llevar a sí misma; y si había una que salía del destino hacia la nueva, se quita;
  - sin cadenas: las que llegaban a la dirección antigua pasan a ir directas al destino (el aviso lo dice);
  - sin pisar una dirección real: ni una página del borrador (aunque esté oculta, en cualquier idioma), ni una legal, ni lo que está ahora en la web, ni Inicio, ni `/admin`, `/api`, `/media`, `/data`, `/assets` y los archivos de la web (`/sitemap.xml`, `/version.json`…);
  - el destino tiene que ser una página que esté en la web (si está oculta, lo dice);
  - no se repite una que ya existe (y si es automática, lo dice).
- **Quitar** (de las de a mano) al momento, sin confirmación; el aviso trae **Deshacer** y el foco va a él. Deshacer la vuelve a poner.
- Como todo el borrador, llegan a la web **al publicar** (y encienden «Cambios sin publicar»). Al publicar **se conservan** (si su página de destino cambia de dirección, la de a mano va directa a la nueva y sigue siendo de a mano).

### La API (solo administradoras, como todo `/api/admin`)
| Ruta | Qué hace |
|---|---|
| `GET /api/admin/historial` | Las versiones (`id, fecha, por, nombre, nota, tipo, desde, actual`) y la `espera`. |
| `GET /api/admin/historial/:id` | Una versión como «sitio» para dibujarla (lo publicado: nada privado). 404 si no está. |
| `GET /api/admin/redirecciones` | La lista, las direcciones a las que se puede llevar (`destinos`) y las que ya son páginas (`ocupadas`, `no_publicadas`). |
| `POST /api/admin/redirecciones` | `{ desde, hacia }`: una de a mano. 400 junto al campo; 201 con `acortadas` y `quitadas`. `audit_log` (`crear`, `redireccion`). |
| `DELETE /api/admin/redirecciones/:id` | Quita una de a mano. Automática: 409. `audit_log` (`borrar`, `redireccion`). |

Seguridad › Registro de actividad dice ahora «publicó la web», «volvió a publicar la web» y «… una redirección».

### Manual (decisiones 23 y 26)
- **Borrador y publicar**: fuera Historial de «todavía no está disponible»; parte nueva «Historial y volver a una versión»; el chip «Lo publicado no coincide con el borrador» y «Publicando la versión 12…».
- **Ajustes**: partes nuevas **Historial de publicaciones** y **Redirecciones** (para qué sirven, pasos y opciones); fuera las dos de «todavía no está disponible».
- **El panel de un vistazo**: el chip nuevo.
- Sin tecnicismos ni jerga de fases (lo comprueba `tests/web/manual.test.jsx`).

### Otro
- `admin.html` lleva `<link rel="icon" href="data:,">`: el navegador ya no pide `/favicon.ico` (daba un 404 en la consola).

## Archivos
| Archivo | Qué es |
|---|---|
| `src/server/admin/historial.js` | **Nuevo.** `GET /historial` y `GET /historial/:id`. |
| `src/server/admin/redirecciones.js` | **Nuevo.** `GET`, `POST` y `DELETE /redirecciones`. |
| `src/admin/componentes/Historial.jsx` | **Nuevo.** La lista, «Ver» y la confirmación de «Volver a esta versión». |
| `src/admin/componentes/Redirecciones.jsx` | **Nuevo.** La lista, añadir, quitar y «Deshacer». |
| `src/shared/redirecciones.js` | `normalizarDireccion`, `errorFormato`, `validarRedireccion` (los usan el panel y la API). |
| `src/server/admin/publicar.js` | «Volver» con las 301 de las direcciones que desaparecen (`redireccionesAlVolver`); `coincideConBorrador`. |
| `src/server/admin/actividad.js` | `/estado` con `no_coincide`; la entidad `redireccion`. |
| `src/server/admin/router.js` | Las rutas nuevas. |
| `src/admin/componentes/Publicar.jsx` | El chip «Lo publicado no coincide…», «Publicando la versión N…», Publicar en lima y el resumen de la ventana. |
| `src/admin/contexto.js`, `src/admin/App.jsx` | `ContextoPublicacion` (la publicación en curso, aparte, para que la cuenta atrás no vuelva a dibujar todo el panel). |
| `src/admin/pantallas/Ajustes.jsx` | Historial y Redirecciones (fuera los «Todavía no está disponible»); `?abrir=historial`. |
| `src/admin/pantallas/VistaPrevia.jsx`, `src/admin/rutas.js` | La vista previa de una versión. |
| `src/admin/formato.js` | `fechaCorta`; nombres de «la web» y «una redirección» en el registro. |
| `src/admin/admin.css` | Bloque «Ajustes › Historial de publicaciones y Redirecciones», con lo del móvil dentro del `@media (max-width: 900px)` del final. |
| `src/admin/manual/apartados.js` | Ver «Manual». |
| `admin.html` | El icono vacío. |
| `README.md` | La parte 2a. |
| `tests/…` | Ver «Pruebas». |

## Pruebas (1943 en verde + 6 pendientes; antes 1843)
- `tests/api-historial.test.js` (17): la lista (orden, nota, tipo, «En la web», espera); **solo las administradoras** (401 sin entrar, 403 con un correo de fuera o desactivado); solo lectura (405); **«Ver» enseña esa versión y no el borrador**; 404; **«Volver» crea una versión nueva, no toca el borrador** (ni `last_change_at`) **y respeta los 2 minutos (429)**; 400 y 404; las 301 de las direcciones que desaparecen; **`no_coincide`** después de volver, al volver a una igual, al publicar, al seguir cambiando y nunca en una publicación normal.
- `tests/api-redirecciones.test.js` (22): la lista y su versión; destinos y ocupadas; **se validan: formato, bucle, cadena, dirección real (página, oculta, legal, panel, lo publicado, Inicio), destino publicado, repetida**; se guarda con `audit_log`; **se conservan al publicar** y su destino se acorta; se quitan; **las automáticas no se pueden quitar ni editar**.
- `tests/web/historial-redirecciones.test.jsx` (54): la lista, «Ver» (otra pestaña, nombre accesible), «Volver en 1:23», **la confirmación en negro con el foco en Cancelar, Tab dentro y Escape que cierra y devuelve el foco**, POST con `from`, 429; **el chip «Lo publicado no coincide con el borrador»**; la vista previa de una versión; Ajustes; Redirecciones (avisos antes de enviar, errores de la API junto al campo, añadir, quitar y Deshacer); fechas; **contraste ≥ 4,5:1 y 44 px de 28 elementos nuevos**; el manual (partes nuevas y fuera de lo no disponible).
- `tests/registro.test.js`: `POST` y `DELETE /redirecciones` dejan su línea. `tests/web/manual.test.jsx` sigue en verde.
- Las esperas de las pruebas van por tiempo (`Date.now`). La de «Deshacer» fallaba 1 de cada 3 veces con todo a la vez: el foco iba a un botón aún apagado. Ahora el foco va cuando ya se puede pulsar.
- `npm test` tres veces seguidas y `npm run comprobar:dist`, en verde.

## Recorrido con Chrome sin pantalla (no se entrega)
Con `npm run db:reset` y `npm run dev:cf`:
1. Dos versiones publicadas desde la barra (10,2 s cada una); `/stands` con la segunda.
2. Ajustes › Historial: «Versión 2 · En la web», «Versión 1 · Volver en 1:49».
3. «Ver» la 1: otra pestaña, banda «Versión 1 · publicada hoy a las 22:20 por Desarrollo · no es el borrador ni la web de ahora», `/stands` con el título de la versión 1 y los enlaces dentro de la versión.
4. «Volver a esta versión»: foco en Cancelar; 12 Tab sin salir; Esc cierra y el foco vuelve al botón. Al confirmar: «Publicando la versión 1… la web cambia en 1–3 minutos» → «Publicado ✓» a los 10,2 s → **«Lo publicado no coincide con el borrador»**; `/stands` con la versión 1; `version.json` con la 3; en el historial, «Versión 3 · En la web · Vuelta a la 1».
5. Redirecciones: los cuatro errores (página real, a sí misma, con espacio, destino que no existe) junto al campo; `/servicios-antiguos → /stands` y `/blog-viejo → /`; quitar (el foco va a «Deshacer») y deshacer. Con un cambio de dirección de «Stands para ferias», publicado: **`/servicios-antiguos` → 301 → `/stands` (200)**, `/blog-viejo` → 301 → `/`, `/stands/stands-para-ferias` → 301 → `/stands/ferias`; `dist/_redirects` con las tres; chip «Todo publicado»; la lista con «versión 4».
6. 1440, 2560 y móvil (390 × 844): sin desborde; en el móvil, el historial y las redirecciones en tarjetas, y la ventana a lo ancho.
7. **Contraste real de 84 textos nuevos ≥ 4,5:1 (mínimo 6,27:1); los 16 controles, de 44 px o más; sin errores en la consola.**

Salieron y se corrigieron con el recorrido:
- Las columnas del historial y de las redirecciones no quedaban alineadas entre filas: ahora tienen anchos fijos.
- Los cuatro avisos de la API (400) salían en la consola: ahora el panel lo comprueba antes de enviar.
- El 404 de `/favicon.ico` en la consola.
- Se ajustó a lo aprobado: «Volver a esta versión» blanco con ↺ en la lista (negro solo en la confirmación), «En la web» en negro y lima, Automática en verde y A mano en gris, «Quitar» con la papelera y «Sin nota» en cursiva.

## Decisiones de esta parte (aprobadas por Adrián el 29/11, «ok a todo»)
1. **Redirecciones de a mano**: el formato de arriba; el destino, una página de la web; **las cadenas se acortan solas** (en lugar de rechazarlas) y los bucles no se aceptan; no pisan una página (aunque esté oculta), ni el panel, ni Inicio; «Quitar» al momento con «Deshacer».
2. **Las automáticas** no tienen botón: «Se quita sola si vuelve a existir».
3. **«Volver a esta versión» cuida las direcciones**: las de la versión que se quita llevan a las de la que vuelve; el borrador no cambia.
4. **«Lo publicado no coincide con el borrador»** se calcula comparando de verdad, solo después de volver atrás; se quita al publicar o al volver a una versión igual; Publicar en lima.
5. **«Ver»**: otra pestaña, la misma vista previa a pantalla completa con la banda de la versión, navegable.
6. **Los 2 minutos**: «Volver en 1:23» y 429 en la API.
7. **Para la 2b**: al publicar se guardará también una copia privada de cada página tal como estaba en el borrador (con sus secciones ocultas y los textos de los idiomas en preparación); nunca sale en la web ni en `/api/public/snapshot`, y «Descartar» vuelve a ella. En las versiones publicadas antes no saldrá «Descartar» (en local da igual: se empieza con `db:reset`).

Además, en esta parte:
- La confirmación de «Volver» empieza con el foco en **Cancelar**, como la de «Descartar» (una pulsación de Intro sin querer no publica).
- En «Desde cuándo», las de a mano también dicen su versión («26/11 · versión 9»), o «sin publicar».
- La vista previa de una versión enseña solo los idiomas que tenía encendidos.

## Para la parte 2b
- «Descartar cambios de esta página» (tablero L, 1, 2 y 4): la API de §7.3, el botón en la cabecera del editor solo en páginas que ya se publicaron y tienen cambios, la confirmación en rojo con lo que se pierde y el foco en Cancelar, y que deshacer y la vista previa queden coherentes.
- La copia privada del borrador al publicar (decisión 7).
- Manual: Editor de página (Descartar cambios).
- Cerrar la fase 4.

## Arreglos después de la entrega (30/11)
Lo que encontró Adrián al probarla:
- **Menú lateral plegado: el nombre que sale al pasar el ratón quedaba tapado** por lo de la derecha (en el editor, la lista de secciones). El menú es `sticky`, y eso le da su propia capa: sin `z-index`, el contenido que va detrás en la página se pintaba encima. Ahora `.op-menu` lleva `z-index: 30` (por encima del contenido y de la barra, 20; por debajo de las ventanas, 50, y del panel de ayuda, 70). En el móvil el menú no es `sticky` y no cambia nada. Comprobado con Chrome en el editor: sin el arreglo, en el borde del nombre quedaban encima la lista de secciones y su número; con él, el nombre. Prueba en `tests/web/historial-redirecciones.test.jsx`.
- **«No encuentro Volver a esta versión»**: con una sola publicación no hay ninguna versión anterior, y la actual no tiene el botón (no se puede volver a la que ya está en la web). Ahora, con una sola versión, debajo de la lista sale: «“Volver a esta versión” sale en las versiones anteriores: cuando vuelvas a publicar, podrás volver a esta desde aquí.»

Pruebas: 1946 en verde + 6 pendientes, tres veces seguidas, y `comprobar:dist` en verde (antes de los dos arreglos siguientes).
- **«Volver a esta versión» bajaba debajo de «Ver»** (panel a unos 1520 px): la columna de los botones (290 px) no daba para los dos. Ahora mide 340 px en todas las filas, los botones no se parten y, si la lista es estrecha (menos de 980 px de ancho, por ejemplo con el menú abierto en una pantalla de 1100 a 1300 px), los botones bajan a su propia línea (`@container`) en lugar de apretar la fecha y la nota. Comprobado con Chrome a 2560, 1520, 1440, 1280, 1100 y 390 px.
- **«Volver a esta versión» apagado sin decir por qué** justo después de publicar: mientras se publica no salía la cuenta atrás. Ahora sale «Volver en 1:59» desde el primer momento (la espera de 2 minutos empieza al publicar), y si pasan los 2 minutos y aún se está publicando, el botón dice el porqué al lector de pantalla («Se está publicando: espera a que termine.»).

Pruebas: 1948 en verde + 6 pendientes, tres veces seguidas, y `comprobar:dist` en verde.
- **Una prueba de la fase 3 fallaba a veces en Windows** (`tests/web/cambiar-imagen.test.jsx`, «las pulsaciones seguidas son UN paso»): con todas las pruebas a la vez, entre dos flechas pasaban más de los 30 ms de pausa y el paso se cerraba antes. Ahora esa prueba abre la ventana con 400 ms de pausa y espera por tiempo (`Date.now`). Las demás pruebas de este tipo ya tenían una pausa larga o un reloj simulado.
