// Trabajar en local con todo en marcha (lo arranca «npm run dev:cf», después de
// compilar el panel y el dibujo de la web):
//
//  1. wrangler pages dev en http://localhost:8788 (web, panel, API, D1 y R2 locales);
//  2. un «Cloudflare de mentira» en http://127.0.0.1:8789: cuando se publica,
//     la API lo avisa (DEPLOY_HOOK_URL de .dev.vars, como el Deploy Hook de
//     verdad) y aquí se genera la web en dist/ con scripts/prerender.mjs. Al
//     terminar, dist/version.json lleva el número nuevo y el panel pasa a
//     «Publicado ✓».
//
// Al arrancar se genera una vez (vite build acaba de vaciar dist/). Ctrl+C lo para todo.
// Sin dependencias: solo Node.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUERTO_WEB = 8788
const PUERTO_GANCHO = 8789
const require = createRequire(import.meta.url)
const hora = () => new Date().toLocaleTimeString('es-ES')
const decir = (m) => console.log(`\x1b[32m[publicar ${hora()}]\x1b[0m ${m}`)

// ── 1. wrangler ──────────────────────────────────────────────────────
// wrangler no exporta su bin: se busca junto a su package.json.
const binWrangler = join(dirname(require.resolve('wrangler/package.json')), 'bin', 'wrangler.js')
const wrangler = spawn(process.execPath, [binWrangler, 'pages', 'dev', '--port', String(PUERTO_WEB)], {
  cwd: RAIZ, stdio: 'inherit', env: process.env,
})
wrangler.on('exit', (codigo) => {
  console.log(`[dev-local] wrangler se ha parado (código ${codigo}).`)
  process.exit(codigo ?? 0)
})

// ── 2. Generar la web cuando se publica ─────────────────────────────
let enMarcha = false
let otraVez = false
function generar(motivo) {
  if (enMarcha) { otraVez = true; return }
  enMarcha = true
  decir(`${motivo}: generando la web…`)
  const p = spawn(process.execPath, [join(RAIZ, 'scripts', 'prerender.mjs')], {
    cwd: RAIZ, stdio: 'inherit', env: { ...process.env, SNAPSHOT_URL: `http://127.0.0.1:${PUERTO_WEB}/api/public/snapshot` },
  })
  p.on('exit', (codigo) => {
    enMarcha = false
    decir(codigo === 0 ? `lista: http://localhost:${PUERTO_WEB}/` : `ERROR al generar la web (código ${codigo}). La web sigue como estaba.`)
    if (otraVez) { otraVez = false; generar('Había otra publicación pendiente') }
  })
}

const gancho = createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/publicar') {
    let cuerpo = ''
    req.on('data', (c) => { cuerpo += c; if (cuerpo.length > 10_000) req.destroy() })
    req.on('end', () => {
      let n = '?'
      try { n = JSON.parse(cuerpo).snapshot ?? '?' } catch { /* sin número */ }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}')
      generar(`Publicada la versión ${n}`)
    })
    return
  }
  res.writeHead(404).end()
})
gancho.on('error', (e) => console.error(`[dev-local] no se pudo abrir el puerto ${PUERTO_GANCHO} para publicar: ${e.message}`))
gancho.listen(PUERTO_GANCHO, '127.0.0.1')

// Al arrancar, en cuanto responda wrangler, la web de la última publicación.
async function esperarYGenerar(intentos = 120) {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PUERTO_WEB}/api/public/snapshot`, { method: 'HEAD', signal: AbortSignal.timeout(2000) })
      if (r.status === 200) return generar('Al arrancar')
      if (r.status === 404) return decir('Todavía no se ha publicado nada: publica desde el panel (http://localhost:8788/admin).')
    } catch { /* todavía arrancando */ }
    await new Promise((ok) => setTimeout(ok, 1000))
  }
  decir('wrangler no responde: no se ha generado la web.')
}
esperarYGenerar()

const parar = () => { gancho.close(); wrangler.kill('SIGINT') }
process.on('SIGINT', parar)
process.on('SIGTERM', parar)
