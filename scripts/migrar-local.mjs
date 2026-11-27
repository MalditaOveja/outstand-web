// Aplica las migraciones (migrations/*.sql) a la base de datos LOCAL.
// Es lo mismo que «npx wrangler d1 migrations apply DB --local», pero sin la
// pregunta de confirmación (en local no hace falta: no hay nadie usando la web).
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url))

const r = spawnSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: { ...process.env, CI: '1' },
})
process.exit(r.status ?? 1)
