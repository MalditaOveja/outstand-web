// Muestra qué hay en la base de datos LOCAL: el árbol de páginas con sus URL.
// Uso: npm run db:resumen
import { fileURLToPath } from 'node:url'
import { getPlatformProxy } from 'wrangler'

const raiz = fileURLToPath(new URL('..', import.meta.url))
const { env, dispose } = await getPlatformProxy({ configPath: `${raiz}wrangler.toml`, persist: true })
try {
  const { results: paginas } = await env.DB.prepare(
    `SELECT p.id, p.parent_id, p.kind, p.internal_name, json_extract(p.path, '$.es') AS url, p.visible,
            (SELECT count(*) FROM page_sections s WHERE s.page_id = p.id) AS secciones
       FROM pages p ORDER BY p.sort_order, p.internal_name`).all()
  if (!paginas.length) {
    console.log('\nNo hay páginas. Ejecuta: npm run db:reset\n')
  } else {
    const hijas = (id) => paginas.filter((p) => p.parent_id === id)
    const linea = (p, nivel) => {
      const sangria = '   '.repeat(nivel) + (nivel ? '└─ ' : '')
      const oculta = p.visible ? '' : '  (oculta)'
      console.log(`${sangria}${p.internal_name.padEnd(48 - sangria.length)} ${p.url.padEnd(46)} ${String(p.secciones).padStart(2)} secciones${oculta}`)
      hijas(p.id).forEach((h) => linea(h, nivel + 1))
    }
    console.log('\nPáginas en la base de datos local:\n')
    hijas(null).forEach((p) => linea(p, 0))
    const estado = await env.DB.prepare(`SELECT last_change_at FROM site_state`).first()
    const admins = await env.DB.prepare(`SELECT email FROM admins WHERE active = 1`).all()
    console.log(`\nÚltimo cambio del borrador: ${estado.last_change_at}`)
    console.log(`Administradoras activas:    ${admins.results.map((a) => a.email).join(', ') || '(ninguna)'}\n`)
  }
} finally {
  await dispose()
}
