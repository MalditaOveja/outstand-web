// Comprueba la web generada en dist/ después de publicar (o de npm run build:local)
// (especificación §8.5 y anexo 02, apartado F):
//
//  - version.json con el número de la versión publicada;
//  - cada página: title, description, canonical sin www ni barra final,
//    hreflang con x-default, og:url, un solo h1 y texto dentro de #root (se lee
//    sin JavaScript), sus datos para arrancar y las precargas en el <head>;
//  - sitemap.xml con todas las páginas; robots.txt con el sitemap;
//  - _redirects con la regla del panel y sin comodín; _headers con la CSP y sin
//    reglas repetidas (una repetida pisa a la anterior).
//
// Uso: npm run comprobar:web   (sin build: mira lo que haya en dist/)
// Termina con código 1 si algo falla. Los textos de relleno solo se avisan.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const fallos = []
const avisos = []
const bien = []
const leer = (n) => readFileSync(join(DIST, n), 'utf8')

if (!existsSync(join(DIST, 'version.json'))) {
  console.error('[comprobar-web] ERROR: no hay dist/version.json: todavía no se ha generado la web. Publica desde el panel (con «npm run dev:cf» en marcha) o usa «npm run build:local».')
  process.exit(1)
}

let version
try {
  version = JSON.parse(leer('version.json'))
  if (!Number.isInteger(version.snapshot)) throw new Error('sin número')
  bien.push(`version.json: versión ${version.snapshot} (${version.generated_at}).`)
} catch (e) {
  fallos.push(`version.json no es válido (${e.message}).`)
}

function htmls(dir) {
  const r = []
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) { if (!['assets', 'data'].includes(n)) r.push(...htmls(p)) } else if (n.endsWith('.html')) r.push(p)
  }
  return r
}
const paginas = htmls(DIST).map((p) => relative(DIST, p).split('\\').join('/')).filter((n) => !['admin.html', '404.html'].includes(n))

const atributo = (html, re) => re.exec(html)?.[1] ?? null
let indexables = 0
for (const n of paginas) {
  const h = readFileSync(join(DIST, n), 'utf8')
  const mal = (m) => fallos.push(`${n}: ${m}`)
  const cabeza = h.slice(0, h.indexOf('</head>'))
  const cuerpo = h.slice(h.indexOf('<body'))
  if (!/<title>[^<]{3,}<\/title>/.test(cabeza)) mal('sin <title>.')
  if (!atributo(cabeza, /<meta name="description" content="([^"]{10,})"/)) mal('sin description.')
  const canonica = atributo(cabeza, /<link rel="canonical" href="([^"]+)"/)
  if (!canonica) mal('sin canonical.')
  else if (/\/\/www\.|[^/]\/$/.test(canonica)) mal(`canonical con www o barra final: ${canonica}`)
  if (!/hreflang="x-default"/.test(cabeza)) mal('sin hreflang x-default.')
  if (atributo(cabeza, /<meta property="og:url" content="([^"]+)"/) !== canonica) mal('og:url distinta del canonical.')
  if (!/<script type="application\/json" id="datos-pagina">/.test(cuerpo)) mal('sin sus datos para arrancar (datos-pagina).')
  if (/<link\b[^>]*rel="preload"/.test(cuerpo)) mal('hay precargas fuera del <head>.')
  const raiz = /<div id="root">([\s\S]*?)<\/div><script type="application\/json"/.exec(cuerpo)?.[1] ?? ''
  const h1 = raiz.match(/<h1\b/g) ?? []
  if (h1.length !== 1) mal(`${h1.length} títulos principales (h1) en el HTML.`)
  const texto = raiz.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (texto.length < 40) mal('casi sin texto en el HTML: no se leería sin JavaScript.')
  if (/\[PENDIENTE|lorem ipsum/i.test(texto)) avisos.push(n)
  if (!/<meta name="robots"[^>]*noindex/.test(cabeza)) indexables++
}
if (paginas.length) bien.push(`${paginas.length} páginas con title, description, canonical, hreflang, un h1 y texto sin JavaScript.`)
else fallos.push('no hay páginas generadas.')

// sitemap y robots
if (existsSync(join(DIST, 'sitemap.xml'))) {
  const urls = (leer('sitemap.xml').match(/<loc>/g) ?? []).length
  if (urls !== indexables) fallos.push(`sitemap.xml tiene ${urls} direcciones y hay ${indexables} páginas indexables.`)
  else bien.push(`sitemap.xml con ${urls} direcciones.`)
  if (/\/admin/.test(leer('sitemap.xml'))) fallos.push('sitemap.xml incluye el panel.')
} else fallos.push('falta sitemap.xml.')
if (!existsSync(join(DIST, 'robots.txt')) || !/^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m.test(leer('robots.txt'))) fallos.push('robots.txt sin la línea Sitemap.')

// _redirects
const redir = existsSync(join(DIST, '_redirects')) ? leer('_redirects') : ''
const reglas = redir.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'))
if (!reglas.some((l) => /^\/admin\/\*\s+\/admin\s+200$/.test(l.trim()))) fallos.push('_redirects sin la regla del panel (/admin/* → /admin 200).')
if (reglas.some((l) => /^\/\*\s/.test(l.trim()))) fallos.push('_redirects con comodín «/*»: las direcciones que no existen no darían 404.')
const malas = reglas.filter((l) => !/^\/\S*\s+\/\S*\s+(200|301|302)$/.test(l.trim()))
if (malas.length) fallos.push(`_redirects con líneas mal escritas: ${malas.join(' | ')}`)
bien.push(`_redirects: ${reglas.length - 1} redirecciones de la web y la del panel.`)

// _headers
const cab = existsSync(join(DIST, '_headers')) ? leer('_headers') : ''
const nombres = cab.split(/\r?\n/).filter((l) => /^\S/.test(l) && !l.startsWith('#'))
const repetidas = nombres.filter((x, i) => nombres.indexOf(x) !== i)
if (repetidas.length) fallos.push(`_headers con reglas repetidas (la última pisa a la anterior): ${[...new Set(repetidas)].join(', ')}`)
if (!/^\/\*\r?\n(?:\s+.*\r?\n)*?\s+Content-Security-Policy: default-src 'self'/m.test(cab)) fallos.push('_headers sin la CSP en la regla /*.')
else bien.push('_headers con la CSP y sin reglas repetidas.')

for (const b of bien) console.log(`  ✓ ${b}`)
if (avisos.length) console.warn(`  ⚠ Textos de relleno en: ${avisos.join(', ')}`)
if (fallos.length) {
  for (const f of fallos) console.error(`  ✗ ${f}`)
  console.error(`[comprobar-web] ${fallos.length} problema(s).`)
  process.exit(1)
}
console.log('[comprobar-web] OK')
