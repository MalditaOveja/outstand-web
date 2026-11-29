// Genera la web pública en dist/ a partir de la instantánea publicada
// (especificación §8.5 y anexo 02, apartado E). Lo que se genera y cómo está
// en src/build/prerender.js; aquí solo se lee y se escribe.
//
// Antes: «vite build» (dist/) y «vite build --ssr src/entry-server.jsx --outDir dist-ssr».
// Uso:   node scripts/prerender.mjs        (npm run build:local lo hace todo)
//
// Variables (ninguna es secreta):
//   SNAPSHOT_URL  de dónde leer la instantánea (por defecto, la API local:
//                 http://localhost:8788/api/public/snapshot)
//   SITE_URL      dominio canónico (por defecto, el de Ajustes › General)
//   MEDIA_BASE    de dónde salen las imágenes ('' = /media/… de la propia web;
//                 en producción, https://media.outstandesign.com)
//
// Si algo falla EN CLOUDFLARE (CF_PAGES=1), termina con código 1: el build
// falla y sigue publicada la versión anterior (anexo E.5). En local, si
// todavía no hay nada publicado, lo dice y deja la página provisional.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, copyFileSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { generarWeb } from '../src/build/prerender.js'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(RAIZ, 'dist')
const SSR = join(RAIZ, 'dist-ssr')
const PLANTILLA = join(SSR, 'plantilla.html') // copia limpia de dist/index.html (fuera de dist: no se publica)
const GENERADOS = join(SSR, 'generados.json') // lo que se escribió la vez anterior (para quitar lo que sobre)
const EN_CLOUDFLARE = process.env.CF_PAGES === '1'
const SNAPSHOT_URL = process.env.SNAPSHOT_URL || 'http://localhost:8788/api/public/snapshot'

function fallar(motivo) {
  console.error(`[prerender] ERROR: ${motivo}`)
  process.exit(1)
}

// 1. La plantilla: dist/index.html tal como lo deja Vite, leída una sola vez.
if (!existsSync(join(DIST, 'index.html'))) fallar('no existe dist/index.html. Ejecuta antes «vite build».')
if (!existsSync(join(SSR, 'entry-server.js'))) fallar('no existe dist-ssr/entry-server.js. Ejecuta antes «vite build --ssr src/entry-server.jsx --outDir dist-ssr».')
// Si dist/index.html es el de Vite (recién compilado), es la plantilla y se
// guarda; si ya es una página generada, se usa la copia guardada.
const indice = readFileSync(join(DIST, 'index.html'), 'utf8')
if (!indice.includes('id="datos-pagina"')) copyFileSync(join(DIST, 'index.html'), PLANTILLA)
else if (!existsSync(PLANTILLA)) fallar('dist/index.html ya es una página generada y no hay plantilla guardada. Vuelve a hacer «vite build».')
const plantilla = readFileSync(PLANTILLA, 'utf8')

// 2. La instantánea publicada (una sola lectura, 10 s de espera).
let instantanea
try {
  const r = await fetch(SNAPSHOT_URL, { signal: AbortSignal.timeout(10_000), headers: { Accept: 'application/json' } })
  if (r.status === 404 && !EN_CLOUDFLARE) {
    console.log('[prerender] Todavía no se ha publicado nada: la web queda con la página provisional.')
    process.exit(0)
  }
  if (!r.ok) throw new Error(`${SNAPSHOT_URL} respondió ${r.status}`)
  instantanea = await r.json()
  if (!instantanea?.parts || !Number.isInteger(instantanea.id)) throw new Error('la instantánea no tiene el formato esperado')
} catch (e) {
  if (!EN_CLOUDFLARE && /fetch failed|ECONNREFUSED|timeout|aborted/i.test(String(e?.cause?.code ?? e?.message ?? e))) {
    console.log(`[prerender] No se puede leer ${SNAPSHOT_URL} (¿está en marcha «npm run dev:cf»?): la web queda como estaba.`)
    process.exit(EN_CLOUDFLARE ? 1 : 0)
  }
  fallar(`no se pudo leer la instantánea (${e?.message ?? e})`)
}

// 3. Generar.
const { render } = await import(pathToFileURL(join(SSR, 'entry-server.js')).href)
const fuente = (() => {
  const dir = join(DIST, 'assets')
  if (!existsSync(dir)) return null
  // La parte «latin» de TikTok Sans (la que usa el español), no «latin-ext».
  const f = readdirSync(dir).find((n) => /^tiktok-sans-latin-standard-normal-[\w-]+\.woff2$/.test(n))
  return f ? `/assets/${f}` : null
})()
const leerPublico = (n) => (existsSync(join(RAIZ, 'public', n)) ? readFileSync(join(RAIZ, 'public', n), 'utf8') : '')

let resultado
try {
  resultado = generarWeb({
    instantanea, plantilla, render, fuente,
    sitioUrl: process.env.SITE_URL || undefined,
    baseMedios: process.env.MEDIA_BASE || '',
    redirectsBase: leerPublico('_redirects'),
    headersBase: leerPublico('_headers'),
  })
} catch (e) {
  fallar(`no se pudo generar la web (${e?.stack ?? e})`)
}

/**
 * Cambia el nombre del temporal al definitivo. En Windows puede fallar un
 * momento si otro programa (wrangler) está leyendo el archivo: se reintenta
 * y, si sigue sin poder, se escribe directamente.
 */
function renombrar(temporal, destino, contenido) {
  for (let i = 0; i < 5; i++) {
    try { renameSync(temporal, destino); return } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50) }
  }
  writeFileSync(destino, contenido)
  rmSync(temporal, { force: true })
}

// 4. Escribir (dist/index.html, el último) y quitar lo que generó la vez anterior y ya no existe.
try {
  const anteriores = existsSync(GENERADOS) ? JSON.parse(readFileSync(GENERADOS, 'utf8')) : []
  const nuevos = [...resultado.archivos.keys()]
  for (const viejo of anteriores) {
    if (!nuevos.includes(viejo) && /^[a-z0-9_./-]+$/i.test(viejo) && !viejo.includes('..')) rmSync(join(DIST, viejo), { force: true })
  }
  const orden = [...nuevos.filter((n) => n !== 'index.html'), ...(nuevos.includes('index.html') ? ['index.html'] : [])]
  for (const nombre of orden) {
    const destino = join(DIST, nombre)
    mkdirSync(dirname(destino), { recursive: true })
    // Primero a un archivo temporal y luego se cambia de nombre: quien lo lea
    // a la vez (wrangler vuelve a leer _redirects y _headers en cuanto cambian)
    // nunca ve el archivo a medias. Con una escritura normal, wrangler llegó a
    // leer un _redirects vacío y el panel daba 404.
    const temporal = join(dirname(destino), `.${nombre.split('/').pop()}.${process.pid}.tmp`)
    writeFileSync(temporal, resultado.archivos.get(nombre))
    renombrar(temporal, destino, resultado.archivos.get(nombre))
  }
  writeFileSync(GENERADOS, JSON.stringify(nuevos))
} catch (e) {
  fallar(`no se pudo escribir dist/ (${e?.message ?? e})`)
}

// 5. Control final: textos de relleno (anexo E.3, punto 5, ampliado a «lorem ipsum»).
if (resultado.pendientes.length) {
  console.warn(`⚠ PENDIENTES EN PRODUCCIÓN (textos de relleno «[PENDIENTE» o «lorem ipsum»): ${resultado.pendientes.join(', ')}`)
}
console.log(resultado.linea)
