# Fase 1 · Parte 1 — Base de datos y servidor local

Fecha: 27/11/2026. Solo local. Especificación: `claude/outstand-especificacion-panel.md` (v2), §2.2, §7, §13 y §15.

## Qué hay

- **wrangler** (herramienta de Cloudflare) configurado en `wrangler.toml` con la base de datos D1 (`DB`) y el almacén de imágenes R2 (`MEDIA`). En local, los datos viven en `.wrangler/` (fuera de git).
- **`migrations/0001_esquema.sql`**: el esquema del §7.5, tal cual.
- **Datos iniciales** (`seed/`): 24 páginas, 6 bloques globales, ajustes, textos de relleno de las 4 páginas legales y las 15 fotos del modelo en WebP (4 anchos como máximo, sin metadatos). Detalle en `docs/datos-iniciales.md`.
- **Funciones comunes**:
  - `functions/_middleware.js`: cabeceras de seguridad y errores genéricos.
  - `functions/api/[[path]].js`: cualquier ruta de `/api` que no exista responde 404.
  - `functions/media/[[path]].js`: imágenes desde R2, solo en local y en pruebas, solo lectura, sin listados y solo claves `media/<id>/<nombre>.<ext>`.
- **`public/_routes.json`**: solo `/api/*` y `/media/*` pasan por las funciones. Las visitas a la web estática no gastan cuota de funciones (§14).
- **`src/shared/paths.js`**: cálculo de las URL por idioma (§7.3), que usan los datos iniciales y usará la API.
- **Pruebas automáticas** (`npm test`), que se ejecutan en el mismo motor que Cloudflare (workerd):
  - `tests/esquema.test.js`: 123 pruebas de las reglas de la base de datos (§7.4), sustituyen a las 93 de la especificación, que no estaban en el proyecto.
  - `tests/datos-iniciales.test.js`: coherencia de los datos iniciales (imágenes y enlaces que existen, un solo `h1` por página, tipos del catálogo, nada secreto…).
  - `tests/paths.test.js`: las URL.
  - `tests/funciones.test.js`: cabeceras, 404 de `/api` y `/media/`.

## Decisiones tomadas en esta parte (revisables)

1. **Versiones**: wrangler 4.168.0, vitest 5.1.2 y `@cloudflare/vitest-plugin` 1.9.2. Es el sucesor de `@cloudflare/vitest-pool-workers`, que ha quedado obsoleto.
2. **`ENVIRONMENT` y `DEV_ADMIN_EMAIL` van en `.dev.vars`**, no en `wrangler.toml`. Si falta `.dev.vars`, no hay identidad de desarrollo y la API del panel (parte 2) responderá 503 en lugar de quedarse abierta (regla 10).
3. **Pruebas aisladas**: antes de cada prueba se vacían la base de datos y el R2 de pruebas y se vuelve a aplicar el esquema.
4. **Ayudas del servidor en `src/server/`**: Cloudflare convierte en ruta cualquier archivo dentro de `functions/`, así que el código compartido de las funciones no puede vivir ahí.

## Aún no (llega en las partes 2 y 3, o en fases posteriores)

- La API del panel (`/api/admin/*`) y sus pruebas de permisos (§13.8): **parte 2**.
- El esqueleto del panel (`/admin`): **parte 3**.
- `/api/public/snapshot` y la publicación: fase 4. Formulario (`/api/contact`): fase 8.
- Página 404 propia: hasta la fase 4, cualquier dirección desconocida muestra la página «Hola» (comportamiento de Cloudflare sin `404.html`).
