// Comprueba la carpeta dist/ (lo que se publicaría) después de `vite build`:
//
//  1. El código del panel NO está dentro de la web pública: desde dist/index.html
//     no se llega (con imports normales) a ningún archivo con código del panel.
//  2. El panel se carga con import() diferido: el archivo de arranque de
//     dist/admin.html es diminuto y no lleva el código del panel.
//  3. dist/admin.html lleva noindex; _redirects y _headers tienen las reglas de /admin.
//  4. Ningún archivo de dist/ contiene secretos: ni los valores de .dev.vars, ni
//     claves con formato conocido (Resend, Deploy Hook, claves privadas…), ni
//     código del servidor (src/server/, que solo debe estar en las funciones).
//
// Uso: npm run comprobar:dist   (hace el build y luego esta comprobación)
// Termina con código 1 si algo falla.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative, dirname, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(RAIZ, 'dist')
const fallos = []
const bien = []
const ok = (m) => bien.push(m)
const mal = (m) => fallos.push(m)

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('[comprobar-dist] ERROR: no existe dist/index.html. Ejecuta antes «npm run build» (o usa «npm run comprobar:dist»).')
  process.exit(1)
}

const leer = (ruta) => readFileSync(ruta, 'utf8')
function archivos(dir) {
  const r = []
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) r.push(...archivos(p))
    else r.push(p)
  }
  return r
}
const TEXTO = /\.(html|js|mjs|css|json|txt|xml|map|svg|webmanifest)$|^_redirects$|^_headers$|^_routes\.json$/
const todos = archivos(DIST)
const textos = todos.filter((p) => TEXTO.test(p.split(/[\\/]/).pop()))
const rel = (p) => relative(DIST, p).split('\\').join('/')

// ── 1 y 2. Qué descarga cada página (sin contar los import() diferidos) ──
/** Archivos que una página HTML carga directamente: scripts, precargas y estilos. */
function desdeHtml(html) {
  const r = new Set()
  for (const m of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"[^>]*>/g)) {
    if (m[1].startsWith('/') && !m[1].startsWith('//')) r.add(m[1].slice(1))
  }
  return r
}
/** Imports normales de un archivo JS ya minificado (no los import() diferidos). */
function importsEstaticos(js, desde) {
  const r = new Set()
  const base = posix.dirname(desde)
  for (const m of js.matchAll(/(?:\bfrom\s*|\bimport\s*)["'`]([^"'`]+\.js)["'`]/g)) {
    const destino = m[1]
    if (destino.startsWith('.')) r.add(posix.normalize(posix.join(base, destino)))
    else if (destino.startsWith('/')) r.add(destino.slice(1))
  }
  return r
}
/** Todos los archivos que se descargan al abrir una página (cierre de los imports normales). */
function alcanzables(pagina) {
  const pendientes = [...desdeHtml(leer(join(DIST, pagina)))]
  const vistos = new Set()
  while (pendientes.length) {
    const f = pendientes.pop()
    if (vistos.has(f)) continue
    vistos.add(f)
    if (f.endsWith('.js') && existsSync(join(DIST, f))) for (const i of importsEstaticos(leer(join(DIST, f)), f)) pendientes.push(i)
  }
  return [...vistos]
}

// Marcas que solo tiene el código del panel (src/admin/).
const MARCAS_PANEL = ['/api/admin', 'X-Outstand-Panel', 'Cambios sin publicar', 'op-panel', 'Idioma de edición', 'Vista previa del borrador']
const conMarcas = (f) => {
  const ruta = join(DIST, f)
  if (!existsSync(ruta) || !TEXTO.test(f)) return []
  const t = leer(ruta)
  return MARCAS_PANEL.filter((m) => t.includes(m))
}

const web = alcanzables('index.html')
const enWeb = web.flatMap((f) => conMarcas(f).map((m) => `${f} (contiene «${m}»)`))
if (enWeb.length) mal(`La web pública descarga código del panel: ${enWeb.join(', ')}`)
else ok(`La web pública (index.html) descarga ${web.length} archivos y ninguno tiene código del panel.`)

if (!existsSync(join(DIST, 'admin.html'))) {
  mal('No existe dist/admin.html (el panel).')
} else {
  const adminHtml = leer(join(DIST, 'admin.html'))
  if (/<meta\s+name="robots"\s+content="noindex,\s*nofollow"/.test(adminHtml)) ok('dist/admin.html lleva <meta name="robots" content="noindex, nofollow">.')
  else mal('dist/admin.html no lleva <meta name="robots" content="noindex, nofollow">.')

  const panel = alcanzables('admin.html')
  const arranque = panel.filter((f) => f.endsWith('.js'))
  const conPanel = arranque.flatMap((f) => conMarcas(f).map((m) => `${f} («${m}»)`))
  if (conPanel.length) mal(`El arranque del panel no es diferido: ${conPanel.join(', ')}`)
  else ok('El arranque de admin.html no lleva el código del panel: se descarga con import() diferido.')

  // El código del panel existe y se carga con import() desde el arranque.
  const diferidos = new Set()
  for (const f of arranque) {
    for (const m of leer(join(DIST, f)).matchAll(/["'`](\.\/[^"'`]+\.js)["'`]/g)) diferidos.add(posix.normalize(posix.join(posix.dirname(f), m[1])))
  }
  const codigoPanel = [...diferidos].filter((f) => conMarcas(f).includes('X-Outstand-Panel'))
  if (!codigoPanel.length) mal('No se encuentra el código del panel cargado con import() desde admin.html.')
  else if (codigoPanel.some((f) => web.includes(f))) mal('La web pública descarga el código del panel.')
  else ok(`El código del panel (${codigoPanel.join(', ')}) solo se pide desde admin.html.`)
}

const redirects = existsSync(join(DIST, '_redirects')) ? leer(join(DIST, '_redirects')) : ''
// Destino «/admin» (no «/admin.html»: Pages redirige /admin.html → /admin y se formaría un bucle).
if (/^\/admin\/\*\s+\/admin\s+200\s*$/m.test(redirects)) ok('_redirects sirve el panel en /admin/* (con destino /admin, sin bucles).')
else mal('_redirects no tiene la regla «/admin/*  /admin  200».')
if (/^\S+\s+\/admin\.html\s+200/m.test(redirects)) mal('_redirects reescribe a /admin.html: Cloudflare Pages lo redirige a /admin y se forma un bucle.')
if (/^\/\*\s+\S+\s+200/m.test(redirects)) mal('_redirects tiene una regla comodín /* (las URL inexistentes no darían 404).')
const headers = existsSync(join(DIST, '_headers')) ? leer(join(DIST, '_headers')) : ''
if (/^\/admin\*\s*$[\s\S]*?X-Robots-Tag:\s*noindex/m.test(headers)) ok('_headers pone X-Robots-Tag: noindex en /admin.')
else mal('_headers no pone X-Robots-Tag: noindex en /admin*.')

// ── 4. Secretos ─────────────────────────────────────────────────────
const contenido = textos.map((p) => [rel(p), leer(p)])
const buscar = (que, prueba) => contenido.filter(([, t]) => prueba(t)).map(([f]) => f)

// a) Valores de .dev.vars (si existe): ninguno puede acabar en el navegador.
const SOLO_NOMBRE = new Set(['ENVIRONMENT']) // su valor («local») no es secreto
const rutaVars = join(RAIZ, '.dev.vars')
let revisados = 0
const antesVars = fallos.length
if (existsSync(rutaVars)) {
  for (const linea of leer(rutaVars).split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(linea)
    if (!m || SOLO_NOMBRE.has(m[1])) continue
    const valor = m[2].replace(/^["']|["']$/g, '')
    if (valor.length < 6) continue
    revisados++
    const donde = buscar(m[1], (t) => t.includes(valor))
    if (donde.length) mal(`El valor de ${m[1]} (de .dev.vars) aparece en: ${donde.join(', ')}`)
  }
}
if (fallos.length === antesVars) ok(existsSync(rutaVars) ? `Ningún valor de .dev.vars aparece en dist/ (${revisados} revisados).` : 'No hay .dev.vars: se omite la comparación de valores.')

// b) Nombres de secretos y claves con formato conocido.
const antes = fallos.length
const PATRONES = [
  ['nombre de un secreto', /\b(TURNSTILE_SECRET_KEY|RESEND_API_KEY|DEPLOY_HOOK_URL|IP_HASH_SALT|ACCESS_AUD|ACCESS_TEAM_DOMAIN|DEV_ADMIN_EMAIL|DEV_ADMIN_2_EMAIL|CONTACT_TO_EMAIL|CONTACT_FROM_EMAIL)\b/],
  ['URL de un Deploy Hook de Cloudflare', /api\.cloudflare\.com\/client\/v4\/pages\/webhooks\/deploy_hooks/],
  ['clave de Resend', /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/],
  ['clave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['token de la API de Cloudflare', /\bBearer\s+[A-Za-z0-9_-]{30,}/],
  ['código del servidor (token de Access)', /Cf-Access-Jwt-Assertion|cdn-cgi\/access\/certs/],
  ['código del servidor (base de datos)', /\benv\.DB\b|\.prepare\(\s*`/],
]
for (const [nombre, patron] of PATRONES) {
  const donde = buscar(nombre, (t) => patron.test(t))
  if (donde.length) mal(`Posible ${nombre} en: ${donde.join(', ')}`)
}
if (fallos.length === antes) ok(`Sin secretos ni código del servidor en los ${textos.length} archivos de texto de dist/.`)

// ── Resultado ───────────────────────────────────────────────────────
for (const m of bien) console.log(`  ✓ ${m}`)
if (fallos.length) {
  for (const m of fallos) console.error(`  ✗ ${m}`)
  console.error(`[comprobar-dist] ERROR: ${fallos.length} problema(s).`)
  process.exit(1)
}
console.log(`[comprobar-dist] OK: ${todos.length} archivos en dist/, la web pública sin el panel y sin secretos.`)
