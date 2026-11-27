-- ════════════════════════════════════════════════════════════════════
-- OUTSTAND — Esquema de la base de datos D1 (Cloudflare) · v2 · 27/11/2026
-- Migración 0001. Se aplica con:
--   local:      npx wrangler d1 migrations apply DB --local
--   en la nube: npx wrangler d1 migrations apply DB --remote
-- Se puede ejecutar varias veces sin errores ni pérdida de datos.
--
-- SEGURIDAD: D1 no tiene usuarios ni roles. La base de datos NO es accesible
-- desde Internet: solo la leen y escriben las funciones de la web (binding DB).
-- Quién puede hacer qué lo decide la API (especificación §13). Aquí se
-- garantizan los datos: tipos, JSON válido, formatos, unicidad, relaciones,
-- jerarquía de páginas y que nunca se quede la web sin administradora.
-- ════════════════════════════════════════════════════════════════════

PRAGMA foreign_keys = ON;

-- ── 1. Administradoras ──────────────────────────────────────────────
-- Segunda lista además de la política de Cloudflare Access: hay que estar
-- en las dos. Solo se modifica desde la consola (wrangler), nunca desde la API.
CREATE TABLE IF NOT EXISTS admins (
  email TEXT PRIMARY KEY CHECK (email = lower(email) AND email LIKE '%_@_%._%' AND length(email) <= 180),
  name TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 120),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TRIGGER IF NOT EXISTS admins_keep_one_delete
BEFORE DELETE ON admins
WHEN OLD.active = 1 AND (SELECT count(*) FROM admins WHERE active = 1) <= 1
BEGIN SELECT RAISE(ABORT, 'No se puede quitar la última administradora activa.'); END;

CREATE TRIGGER IF NOT EXISTS admins_keep_one_update
BEFORE UPDATE OF active ON admins
WHEN OLD.active = 1 AND NEW.active = 0 AND (SELECT count(*) FROM admins WHERE active = 1) <= 1
BEGIN SELECT RAISE(ABORT, 'No se puede desactivar la última administradora activa.'); END;

-- ── 2. Estado del borrador («cambios sin publicar») ─────────────────
CREATE TABLE IF NOT EXISTS site_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_change_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT OR IGNORE INTO site_state (id) VALUES (1);

-- ── 3. Idiomas ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS site_locales (
  code TEXT PRIMARY KEY CHECK (code IN ('es', 'en', 'ca')),
  name TEXT NOT NULL,
  html_lang TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (is_default = 0 OR enabled = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS site_locales_one_default ON site_locales (is_default) WHERE is_default = 1;
INSERT OR IGNORE INTO site_locales (code, name, html_lang, enabled, is_default, sort_order) VALUES
  ('es', 'Español', 'es-ES', 1, 1, 1),
  ('en', 'English', 'en',    0, 0, 2),
  ('ca', 'Català',  'ca-ES', 0, 0, 3);

-- ── 4. Ajustes generales (clave → JSON). Nada aquí es secreto. ──────
CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY CHECK (key NOT GLOB '*[^a-z0-9_]*' AND length(key) BETWEEN 1 AND 40),
  value TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(value) AND json_type(value) = 'object'),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ── 5. Colores de marca (pestaña «Marca») ───────────────────────────
CREATE TABLE IF NOT EXISTS brand_tokens (
  key TEXT PRIMARY KEY CHECK (key NOT GLOB '*[^a-z0-9_]*'),
  label TEXT NOT NULL,
  value TEXT NOT NULL CHECK (length(value) = 7 AND value GLOB '#*' AND substr(value, 2) NOT GLOB '*[^0-9A-Fa-f]*'),
  default_value TEXT NOT NULL CHECK (length(default_value) = 7 AND default_value GLOB '#*' AND substr(default_value, 2) NOT GLOB '*[^0-9A-Fa-f]*'),
  dtcg_path TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT OR IGNORE INTO brand_tokens (key, label, value, default_value, dtcg_path, sort_order) VALUES
  ('fondo',            'Fondo',                  '#F9FCF6', '#F9FCF6', 'colors.surface.100',   1),
  ('blanco',           'Blanco (tarjetas)',      '#FFFFFF', '#FFFFFF', 'colors.surface.50',    2),
  ('texto',            'Texto',                  '#171915', '#171915', 'colors.surface.800',   3),
  ('oscuro',           'Oscuro (portada y pie)', '#15170B', '#15170B', 'colors.surface.900',   4),
  ('gris_oscuro',      'Gris oscuro (botones)',  '#242424', '#242424', 'colors.accent.800',    5),
  ('lima',             'Lima',                   '#99FF00', '#99FF00', 'colors.primary.500',   6),
  ('naranja',          'Naranja de marca',       '#FF6B42', '#FF6B42', 'colors.secondary.400', 7),
  ('naranja_enlace',   'Naranja de enlaces',     '#F3633B', '#F3633B', 'colors.secondary.500', 8),
  ('texto_secundario', 'Texto secundario',       '#595959', '#595959', 'colors.accent.500',    9),
  ('texto_pie',        'Texto del pie',          '#B8B8B8', '#B8B8B8', 'colors.accent.300',   10);

-- ── 6. Biblioteca de imágenes (archivos en R2) ──────────────────────
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  kind TEXT NOT NULL DEFAULT 'image' CHECK (kind IN ('image', 'svg')),
  r2_prefix TEXT NOT NULL UNIQUE CHECK (r2_prefix GLOB 'media/*' AND r2_prefix NOT GLOB '*..*' AND r2_prefix NOT GLOB '*[^a-z0-9/-]*'),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  variants TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(variants) AND json_type(variants) = 'array'),
  alt TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(alt) AND json_type(alt) = 'object'),
  title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 160),
  dominant_color TEXT CHECK (dominant_color IS NULL OR (length(dominant_color) = 7 AND dominant_color GLOB '#*' AND substr(dominant_color, 2) NOT GLOB '*[^0-9a-f]*')),
  bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ── 7. Páginas ──────────────────────────────────────────────────────
-- La API calcula «path» a partir del slug y de la página madre
-- (shared/paths.js); la base de datos comprueba formato y unicidad.
CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  kind TEXT NOT NULL CHECK (kind IN ('inicio', 'servicio', 'subservicio', 'pagina', 'trabajo')),
  system_key TEXT UNIQUE CHECK (system_key IS NULL OR system_key IN ('inicio', 'trabajos', 'blog', 'contacto')),
  parent_id TEXT REFERENCES pages(id) ON DELETE RESTRICT,
  internal_name TEXT NOT NULL CHECK (length(internal_name) BETWEEN 1 AND 120),
  title TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(title) AND json_type(title) = 'object'),
  slug TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(slug) AND json_type(slug) = 'object'),
  path TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(path) AND json_type(path) = 'object'),
  seo TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(seo) AND json_type(seo) = 'object'),
  meta TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(meta) AND json_type(meta) = 'object'),
  header_style TEXT NOT NULL DEFAULT 'clara' CHECK (header_style IN ('clara', 'oscura')),
  visible INTEGER NOT NULL DEFAULT 0 CHECK (visible IN (0, 1)),
  show_in_lists INTEGER NOT NULL DEFAULT 1 CHECK (show_in_lists IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (parent_id IS NULL OR parent_id <> id),
  CHECK (json_extract(slug, '$.es') IS NULL OR (json_extract(slug, '$.es') <> '' AND length(json_extract(slug, '$.es')) <= 80 AND json_extract(slug, '$.es') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.es') NOT GLOB '-*' AND json_extract(slug, '$.es') NOT GLOB '*-' AND json_extract(slug, '$.es') NOT GLOB '*--*')),
  CHECK (json_extract(slug, '$.en') IS NULL OR (json_extract(slug, '$.en') <> '' AND length(json_extract(slug, '$.en')) <= 80 AND json_extract(slug, '$.en') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.en') NOT GLOB '-*' AND json_extract(slug, '$.en') NOT GLOB '*-' AND json_extract(slug, '$.en') NOT GLOB '*--*')),
  CHECK (json_extract(slug, '$.ca') IS NULL OR (json_extract(slug, '$.ca') <> '' AND length(json_extract(slug, '$.ca')) <= 80 AND json_extract(slug, '$.ca') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.ca') NOT GLOB '-*' AND json_extract(slug, '$.ca') NOT GLOB '*-' AND json_extract(slug, '$.ca') NOT GLOB '*--*')),
  CHECK (json_extract(path, '$.es') IS NULL OR (json_extract(path, '$.es') GLOB '/*' AND json_extract(path, '$.es') NOT GLOB '//*' AND json_extract(path, '$.es') NOT GLOB '*[ ]*' AND length(json_extract(path, '$.es')) <= 300)),
  CHECK (json_extract(path, '$.en') IS NULL OR (json_extract(path, '$.en') GLOB '/*' AND json_extract(path, '$.en') NOT GLOB '//*' AND json_extract(path, '$.en') NOT GLOB '*[ ]*' AND length(json_extract(path, '$.en')) <= 300)),
  CHECK (json_extract(path, '$.ca') IS NULL OR (json_extract(path, '$.ca') GLOB '/*' AND json_extract(path, '$.ca') NOT GLOB '//*' AND json_extract(path, '$.ca') NOT GLOB '*[ ]*' AND length(json_extract(path, '$.ca')) <= 300)),
  CHECK (kind = 'inicio' OR json_extract(slug, '$.es') IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS pages_one_home ON pages (kind) WHERE kind = 'inicio';
CREATE UNIQUE INDEX IF NOT EXISTS pages_path_es ON pages (json_extract(path, '$.es')) WHERE json_extract(path, '$.es') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pages_path_en ON pages (json_extract(path, '$.en')) WHERE json_extract(path, '$.en') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS pages_path_ca ON pages (json_extract(path, '$.ca')) WHERE json_extract(path, '$.ca') IS NOT NULL;
CREATE INDEX IF NOT EXISTS pages_parent_order ON pages (parent_id, sort_order);

CREATE TRIGGER IF NOT EXISTS pages_hierarchy_insert
BEFORE INSERT ON pages
BEGIN
  SELECT RAISE(ABORT, 'Un subservicio debe colgar de un servicio.')
   WHERE NEW.kind = 'subservicio'
     AND (NEW.parent_id IS NULL OR (SELECT kind FROM pages WHERE id = NEW.parent_id) IS NOT 'servicio');
  SELECT RAISE(ABORT, 'Un trabajo debe colgar de la página de Trabajos.')
   WHERE NEW.kind = 'trabajo'
     AND (NEW.parent_id IS NULL OR (SELECT system_key FROM pages WHERE id = NEW.parent_id) IS NOT 'trabajos');
  SELECT RAISE(ABORT, 'Esta página no puede tener página madre.')
   WHERE NEW.kind IN ('inicio', 'servicio', 'pagina') AND NEW.parent_id IS NOT NULL;
  SELECT RAISE(ABORT, 'La dirección está reservada.')
   WHERE NEW.parent_id IS NULL
     AND json_extract(NEW.slug, '$.es') IN ('admin','api','assets','data','media','legal','newsletter',
                                            'es','en','ca','404','sitemap','robots','version');
END;

CREATE TRIGGER IF NOT EXISTS pages_hierarchy_update
BEFORE UPDATE OF kind, parent_id ON pages
BEGIN
  SELECT RAISE(ABORT, 'Un subservicio debe colgar de un servicio.')
   WHERE NEW.kind = 'subservicio'
     AND (NEW.parent_id IS NULL OR (SELECT kind FROM pages WHERE id = NEW.parent_id) IS NOT 'servicio');
  SELECT RAISE(ABORT, 'Un trabajo debe colgar de la página de Trabajos.')
   WHERE NEW.kind = 'trabajo'
     AND (NEW.parent_id IS NULL OR (SELECT system_key FROM pages WHERE id = NEW.parent_id) IS NOT 'trabajos');
  SELECT RAISE(ABORT, 'Esta página no puede tener página madre.')
   WHERE NEW.kind IN ('inicio', 'servicio', 'pagina') AND NEW.parent_id IS NOT NULL;
  SELECT RAISE(ABORT, 'La dirección está reservada.')
   WHERE NEW.parent_id IS NULL
     AND json_extract(NEW.slug, '$.es') IN ('admin','api','assets','data','media','legal','newsletter',
                                            'es','en','ca','404','sitemap','robots','version');
END;

-- ── 8. Bloques globales y secciones ─────────────────────────────────
CREATE TABLE IF NOT EXISTS global_blocks (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  key TEXT NOT NULL UNIQUE CHECK (key NOT GLOB '*[^a-z0-9_]*' AND length(key) BETWEEN 1 AND 40),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  type TEXT NOT NULL CHECK (type NOT GLOB '*[^a-z_]*' AND length(type) BETWEEN 1 AND 40),
  design TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(design) AND json_type(design) = 'object'),
  content TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(content) AND json_type(content) = 'object'),
  schema_version INTEGER NOT NULL DEFAULT 1,
  system INTEGER NOT NULL DEFAULT 0 CHECK (system IN (0, 1)),
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
INSERT OR IGNORE INTO global_blocks (key, name, type, system) VALUES
  ('menu', 'Menú principal', 'menu', 1),
  ('pie',  'Pie de página',  'pie',  1);

CREATE TRIGGER IF NOT EXISTS global_blocks_protect_system
BEFORE DELETE ON global_blocks
WHEN OLD.system = 1
BEGIN SELECT RAISE(ABORT, 'Este bloque es del sistema y no se puede borrar.'); END;

CREATE TABLE IF NOT EXISTS page_sections (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type NOT GLOB '*[^a-z_]*' AND length(type) BETWEEN 1 AND 40),
  global_block_id TEXT REFERENCES global_blocks(id) ON DELETE RESTRICT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  design TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(design) AND json_type(design) = 'object'),
  content TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(content) AND json_type(content) = 'object'),
  schema_version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK ((type = 'bloque_global') = (global_block_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS page_sections_page_order ON page_sections (page_id, sort_order);

-- ── 9. Blog ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS blog_posts (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  title TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(title) AND json_type(title) = 'object'),
  slug TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(slug) AND json_type(slug) = 'object'),
  meta_description TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(meta_description) AND json_type(meta_description) = 'object'),
  body_html TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(body_html) AND json_type(body_html) = 'object'),
  cover TEXT CHECK (cover IS NULL OR (json_valid(cover) AND json_type(cover) = 'object')),
  locales TEXT NOT NULL DEFAULT '["es"]' CHECK (json_valid(locales) AND json_type(locales) = 'array'),
  related_page_ids TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(related_page_ids) AND json_type(related_page_ids) = 'array'),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  published_at TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (json_extract(slug, '$.es') IS NULL OR (json_extract(slug, '$.es') <> '' AND length(json_extract(slug, '$.es')) <= 80 AND json_extract(slug, '$.es') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.es') NOT GLOB '-*' AND json_extract(slug, '$.es') NOT GLOB '*-' AND json_extract(slug, '$.es') NOT GLOB '*--*')),
  CHECK (json_extract(slug, '$.en') IS NULL OR (json_extract(slug, '$.en') <> '' AND length(json_extract(slug, '$.en')) <= 80 AND json_extract(slug, '$.en') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.en') NOT GLOB '-*' AND json_extract(slug, '$.en') NOT GLOB '*-' AND json_extract(slug, '$.en') NOT GLOB '*--*')),
  CHECK (json_extract(slug, '$.ca') IS NULL OR (json_extract(slug, '$.ca') <> '' AND length(json_extract(slug, '$.ca')) <= 80 AND json_extract(slug, '$.ca') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.ca') NOT GLOB '-*' AND json_extract(slug, '$.ca') NOT GLOB '*-' AND json_extract(slug, '$.ca') NOT GLOB '*--*')),
  CHECK (published = 0 OR cover IS NOT NULL),
  CHECK (published = 0 OR json_extract(slug, '$.es') IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS blog_slug_es ON blog_posts (json_extract(slug, '$.es')) WHERE json_extract(slug, '$.es') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS blog_slug_en ON blog_posts (json_extract(slug, '$.en')) WHERE json_extract(slug, '$.en') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS blog_slug_ca ON blog_posts (json_extract(slug, '$.ca')) WHERE json_extract(slug, '$.ca') IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS blog_published_at
AFTER UPDATE OF published ON blog_posts
WHEN NEW.published = 1 AND NEW.published_at IS NULL
BEGIN UPDATE blog_posts SET published_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

CREATE TRIGGER IF NOT EXISTS blog_published_at_insert
AFTER INSERT ON blog_posts
WHEN NEW.published = 1 AND NEW.published_at IS NULL
BEGIN UPDATE blog_posts SET published_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

-- ── 10. Redirecciones 301 ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS redirects (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  from_path TEXT NOT NULL UNIQUE CHECK (from_path IS NOT NULL AND (from_path GLOB '/*' AND from_path NOT GLOB '//*' AND from_path NOT GLOB '*[ ]*' AND length(from_path) <= 300)),
  to_path TEXT NOT NULL CHECK (to_path IS NOT NULL AND (to_path GLOB '/*' AND to_path NOT GLOB '//*' AND to_path NOT GLOB '*[ ]*' AND length(to_path) <= 300)),
  status INTEGER NOT NULL DEFAULT 301 CHECK (status IN (301, 302)),
  auto INTEGER NOT NULL DEFAULT 0 CHECK (auto IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (from_path <> to_path AND from_path <> '/')
);

-- ── 11. Legal ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS legal_owners (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  full_name TEXT NOT NULL CHECK (length(full_name) BETWEEN 1 AND 160),
  nif TEXT NOT NULL CHECK (nif GLOB '[0-9XYZ][0-9][0-9][0-9][0-9][0-9][0-9][0-9][A-Z]'),
  address TEXT NOT NULL CHECK (length(address) BETWEEN 1 AND 300),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS legal_pages (
  key TEXT PRIMARY KEY CHECK (key IN ('aviso_legal', 'privacidad', 'cookies', 'accesibilidad')),
  title TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(title) AND json_type(title) = 'object'),
  slug TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(slug) AND json_type(slug) = 'object'),
  body_html TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(body_html) AND json_type(body_html) = 'object'),
  seo TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(seo) AND json_type(seo) = 'object'),
  content_updated_at TEXT NOT NULL DEFAULT (date('now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (json_extract(slug, '$.es') IS NULL OR (json_extract(slug, '$.es') <> '' AND length(json_extract(slug, '$.es')) <= 80 AND json_extract(slug, '$.es') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.es') NOT GLOB '-*' AND json_extract(slug, '$.es') NOT GLOB '*-' AND json_extract(slug, '$.es') NOT GLOB '*--*')),
  CHECK (json_extract(slug, '$.en') IS NULL OR (json_extract(slug, '$.en') <> '' AND length(json_extract(slug, '$.en')) <= 80 AND json_extract(slug, '$.en') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.en') NOT GLOB '-*' AND json_extract(slug, '$.en') NOT GLOB '*-' AND json_extract(slug, '$.en') NOT GLOB '*--*')),
  CHECK (json_extract(slug, '$.ca') IS NULL OR (json_extract(slug, '$.ca') <> '' AND length(json_extract(slug, '$.ca')) <= 80 AND json_extract(slug, '$.ca') NOT GLOB '*[^a-z0-9-]*' AND json_extract(slug, '$.ca') NOT GLOB '-*' AND json_extract(slug, '$.ca') NOT GLOB '*-' AND json_extract(slug, '$.ca') NOT GLOB '*--*'))
);
INSERT OR IGNORE INTO legal_pages (key, title, slug) VALUES
  ('aviso_legal',   '{"es":"Aviso legal"}',                  '{"es":"aviso-legal"}'),
  ('privacidad',    '{"es":"Política de privacidad"}',       '{"es":"privacidad"}'),
  ('cookies',       '{"es":"Política de cookies"}',          '{"es":"cookies"}'),
  ('accesibilidad', '{"es":"Declaración de accesibilidad"}', '{"es":"accesibilidad"}');

CREATE TRIGGER IF NOT EXISTS legal_touch_date
AFTER UPDATE OF body_html ON legal_pages
WHEN NEW.body_html IS NOT OLD.body_html
BEGIN UPDATE legal_pages SET content_updated_at = date('now') WHERE key = NEW.key; END;

-- ── 12. Servicios de terceros (solo por identificador) y cookies ────
CREATE TABLE IF NOT EXISTS third_party_scripts (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  provider TEXT NOT NULL CHECK (provider IN ('gtm', 'ga4', 'meta_pixel')),
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  category TEXT NOT NULL CHECK (category IN ('analitica', 'publicidad')),
  config TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(config) AND json_type(config) = 'object'),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (
    (provider = 'gtm' AND json_extract(config, '$.id') GLOB 'GTM-?*' AND substr(json_extract(config, '$.id'), 5) NOT GLOB '*[^A-Z0-9]*'
       AND length(json_extract(config, '$.id')) BETWEEN 8 AND 16) OR
    (provider = 'ga4' AND json_extract(config, '$.id') GLOB 'G-?*' AND substr(json_extract(config, '$.id'), 3) NOT GLOB '*[^A-Z0-9]*'
       AND length(json_extract(config, '$.id')) BETWEEN 6 AND 16) OR
    (provider = 'meta_pixel' AND typeof(json_extract(config, '$.id')) = 'text'
       AND json_extract(config, '$.id') NOT GLOB '*[^0-9]*' AND length(json_extract(config, '$.id')) BETWEEN 10 AND 20)
  )
);

CREATE TABLE IF NOT EXISTS cookies (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  provider TEXT NOT NULL CHECK (length(provider) BETWEEN 1 AND 120),
  party TEXT NOT NULL DEFAULT 'propia' CHECK (party IN ('propia', 'tercero')),
  category TEXT NOT NULL CHECK (category IN ('tecnica', 'preferencias', 'analitica', 'publicidad')),
  purpose TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(purpose) AND json_type(purpose) = 'object'),
  duration TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(duration) AND json_type(duration) = 'object'),
  script_id TEXT REFERENCES third_party_scripts(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TRIGGER IF NOT EXISTS legal_owners_touch_legal_insert
AFTER INSERT ON legal_owners
BEGIN UPDATE legal_pages SET content_updated_at = date('now') WHERE body_html LIKE '%{{titulares}}%'; END;

CREATE TRIGGER IF NOT EXISTS legal_owners_touch_legal_update
AFTER UPDATE ON legal_owners
BEGIN UPDATE legal_pages SET content_updated_at = date('now') WHERE body_html LIKE '%{{titulares}}%'; END;

CREATE TRIGGER IF NOT EXISTS legal_owners_touch_legal_delete
AFTER DELETE ON legal_owners
BEGIN UPDATE legal_pages SET content_updated_at = date('now') WHERE body_html LIKE '%{{titulares}}%'; END;

CREATE TRIGGER IF NOT EXISTS cookies_touch_legal_insert
AFTER INSERT ON cookies
BEGIN UPDATE legal_pages SET content_updated_at = date('now') WHERE body_html LIKE '%{{tabla_cookies}}%'; END;

CREATE TRIGGER IF NOT EXISTS cookies_touch_legal_update
AFTER UPDATE ON cookies
BEGIN UPDATE legal_pages SET content_updated_at = date('now') WHERE body_html LIKE '%{{tabla_cookies}}%'; END;

CREATE TRIGGER IF NOT EXISTS cookies_touch_legal_delete
AFTER DELETE ON cookies
BEGIN UPDATE legal_pages SET content_updated_at = date('now') WHERE body_html LIKE '%{{tabla_cookies}}%'; END;

-- ── 13. Mensajes del formulario (los inserta solo la función «contact») ─
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 180 AND email LIKE '%_@_%._%'),
  phone TEXT CHECK (phone IS NULL OR length(phone) <= 60),
  service TEXT CHECK (service IS NULL OR length(service) <= 160),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 5000),
  locale TEXT NOT NULL DEFAULT 'es' CHECK (locale IN ('es', 'en', 'ca')),
  consent_version TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'website',
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS contact_messages_created ON contact_messages (created_at);

-- ── 14. Newsletter (preparada; desactivada) ─────────────────────────
CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 180 AND email LIKE '%_@_%._%'),
  email_key TEXT GENERATED ALWAYS AS (lower(trim(email))) STORED,
  locale TEXT NOT NULL DEFAULT 'es' CHECK (locale IN ('es', 'en', 'ca')),
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'confirmado', 'baja')),
  confirm_token_hash TEXT,
  confirm_expires_at TEXT,
  unsubscribe_token_hash TEXT NOT NULL,
  consent_text TEXT NOT NULL CHECK (length(consent_text) > 0),
  consent_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at TEXT,
  unsubscribed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_email_unique ON newsletter_subscribers (email_key);

-- ── 15. Instantáneas publicadas ─────────────────────────────────────
-- D1 limita cada fila a 2 MB: la instantánea se guarda en partes
-- (ajustes, bloques, una por página, una por artículo…).
CREATE TABLE IF NOT EXISTS site_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  is_current INTEGER NOT NULL DEFAULT 0 CHECK (is_current IN (0, 1)),
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 200),
  parts_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS site_snapshots_one_current ON site_snapshots (is_current) WHERE is_current = 1;

CREATE TABLE IF NOT EXISTS snapshot_parts (
  snapshot_id INTEGER NOT NULL REFERENCES site_snapshots(id) ON DELETE CASCADE,
  part_key TEXT NOT NULL CHECK (length(part_key) BETWEEN 1 AND 200),
  data TEXT NOT NULL CHECK (json_valid(data) AND length(data) <= 1900000),
  PRIMARY KEY (snapshot_id, part_key)
);

-- ── 16. Registro de publicaciones, actividad y límites de uso ───────
CREATE TABLE IF NOT EXISTS deploy_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requested_by TEXT,
  snapshot_id INTEGER REFERENCES site_snapshots(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'publicar' CHECK (kind IN ('publicar', 'republicar')),
  ok INTEGER NOT NULL DEFAULT 1 CHECK (ok IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  actor TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('crear', 'editar', 'borrar', 'publicar', 'republicar', 'acceso')),
  entity TEXT NOT NULL,
  entity_id TEXT,
  detail TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(detail) AND json_type(detail) = 'object')
);
CREATE INDEX IF NOT EXISTS audit_log_at ON audit_log (at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY CHECK (length(key) <= 200),
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);

-- ── 17. updated_at automático y «cambios sin publicar» ──────────────
-- (Bloques generados: uno por cada tabla del borrador.)

CREATE TRIGGER IF NOT EXISTS site_locales_set_updated_at
AFTER UPDATE ON site_locales WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE site_locales SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE code = NEW.code; END;
CREATE TRIGGER IF NOT EXISTS site_locales_touch_insert AFTER INSERT ON site_locales
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS site_locales_touch_update AFTER UPDATE ON site_locales
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS site_locales_touch_delete AFTER DELETE ON site_locales
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS site_settings_set_updated_at
AFTER UPDATE ON site_settings WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE site_settings SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE key = NEW.key; END;
CREATE TRIGGER IF NOT EXISTS site_settings_touch_insert AFTER INSERT ON site_settings
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS site_settings_touch_update AFTER UPDATE ON site_settings
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS site_settings_touch_delete AFTER DELETE ON site_settings
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS brand_tokens_set_updated_at
AFTER UPDATE ON brand_tokens WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE brand_tokens SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE key = NEW.key; END;
CREATE TRIGGER IF NOT EXISTS brand_tokens_touch_insert AFTER INSERT ON brand_tokens
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS brand_tokens_touch_update AFTER UPDATE ON brand_tokens
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS brand_tokens_touch_delete AFTER DELETE ON brand_tokens
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS media_set_updated_at
AFTER UPDATE ON media WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE media SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS media_touch_insert AFTER INSERT ON media
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS media_touch_update AFTER UPDATE ON media
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS media_touch_delete AFTER DELETE ON media
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS pages_set_updated_at
AFTER UPDATE ON pages WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE pages SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS pages_touch_insert AFTER INSERT ON pages
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS pages_touch_update AFTER UPDATE ON pages
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS pages_touch_delete AFTER DELETE ON pages
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS global_blocks_set_updated_at
AFTER UPDATE ON global_blocks WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE global_blocks SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS global_blocks_touch_insert AFTER INSERT ON global_blocks
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS global_blocks_touch_update AFTER UPDATE ON global_blocks
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS global_blocks_touch_delete AFTER DELETE ON global_blocks
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS page_sections_set_updated_at
AFTER UPDATE ON page_sections WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE page_sections SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS page_sections_touch_insert AFTER INSERT ON page_sections
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS page_sections_touch_update AFTER UPDATE ON page_sections
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS page_sections_touch_delete AFTER DELETE ON page_sections
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS blog_posts_set_updated_at
AFTER UPDATE ON blog_posts WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE blog_posts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS blog_posts_touch_insert AFTER INSERT ON blog_posts
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS blog_posts_touch_update AFTER UPDATE ON blog_posts
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS blog_posts_touch_delete AFTER DELETE ON blog_posts
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS redirects_set_updated_at
AFTER UPDATE ON redirects WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE redirects SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS redirects_touch_insert AFTER INSERT ON redirects
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS redirects_touch_update AFTER UPDATE ON redirects
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS redirects_touch_delete AFTER DELETE ON redirects
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS legal_owners_set_updated_at
AFTER UPDATE ON legal_owners WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE legal_owners SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS legal_owners_touch_insert AFTER INSERT ON legal_owners
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS legal_owners_touch_update AFTER UPDATE ON legal_owners
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS legal_owners_touch_delete AFTER DELETE ON legal_owners
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS legal_pages_set_updated_at
AFTER UPDATE ON legal_pages WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE legal_pages SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE key = NEW.key; END;
CREATE TRIGGER IF NOT EXISTS legal_pages_touch_insert AFTER INSERT ON legal_pages
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS legal_pages_touch_update AFTER UPDATE ON legal_pages
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS legal_pages_touch_delete AFTER DELETE ON legal_pages
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS third_party_scripts_set_updated_at
AFTER UPDATE ON third_party_scripts WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE third_party_scripts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS third_party_scripts_touch_insert AFTER INSERT ON third_party_scripts
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS third_party_scripts_touch_update AFTER UPDATE ON third_party_scripts
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS third_party_scripts_touch_delete AFTER DELETE ON third_party_scripts
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS cookies_set_updated_at
AFTER UPDATE ON cookies WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE cookies SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
CREATE TRIGGER IF NOT EXISTS cookies_touch_insert AFTER INSERT ON cookies
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cookies_touch_update AFTER UPDATE ON cookies
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;
CREATE TRIGGER IF NOT EXISTS cookies_touch_delete AFTER DELETE ON cookies
BEGIN UPDATE site_state SET last_change_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1; END;

CREATE TRIGGER IF NOT EXISTS admins_set_updated_at
AFTER UPDATE ON admins WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE admins SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE email = NEW.email; END;

-- ── 18. PASO MANUAL: la primera administradora ──────────────────────
-- npx wrangler d1 execute DB --local  --command "INSERT INTO admins (email, name) VALUES ('correo@ejemplo.com', 'Nombre')"
-- (con --remote en la nube). Además, ese correo tiene que estar en la política de Cloudflare Access.
