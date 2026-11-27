-- ════════════════════════════════════════════════════════════════════
-- OUTSTAND — Migración 0002 · Fase 3, parte 1 · 27/11/2026
-- Ordenar ya no cambia la versión (updated_at) de las páginas ni de las
-- secciones.
--
-- Por qué: con el guardado automático, cada sección y cada página guarda con
-- el updated_at que leyó (dos personas a la vez, §3.0 y §13.3 regla 7). Antes,
-- al ordenar se renovaba el updated_at de TODAS las secciones de la página (o
-- de todas las páginas hermanas), y el siguiente guardado de cualquiera de
-- ellas daba un conflicto (409) aunque nadie hubiera tocado su contenido.
--
-- Ahora el updated_at automático solo se renueva cuando cambia algo que se
-- edita en un formulario (no el orden). El orden sigue marcando «cambios sin
-- publicar» (los disparadores *_touch_update no cambian) y queda en audit_log.
--
-- Se aplica con: npm run db:migrar   (o npx wrangler d1 migrations apply DB --local)
-- ════════════════════════════════════════════════════════════════════

DROP TRIGGER IF EXISTS page_sections_set_updated_at;
CREATE TRIGGER IF NOT EXISTS page_sections_set_updated_at
AFTER UPDATE OF page_id, type, global_block_id, hidden, design, content, schema_version ON page_sections
WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE page_sections SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;

DROP TRIGGER IF EXISTS pages_set_updated_at;
CREATE TRIGGER IF NOT EXISTS pages_set_updated_at
AFTER UPDATE OF kind, system_key, parent_id, internal_name, title, slug, path, seo, meta, header_style, visible, show_in_lists ON pages
WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE pages SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id; END;
