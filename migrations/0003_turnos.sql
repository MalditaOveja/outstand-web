-- ════════════════════════════════════════════════════════════════════
-- OUTSTAND — Migración 0003 · Turno de edición · 30/11/2026 (decisión 30)
-- Que dos personas no editen a la vez la misma página o el mismo bloque global.
--
-- Una fila por página o bloque que alguien tiene abierto en su editor:
--   recurso      'pagina:<id>' o 'bloque:<id>'
--   token        la pestaña que tiene el turno (un número al azar que crea el panel)
--   holder       el correo de quien lo tiene
--   since        desde cuándo
--   last_beat    la última señal de esa pestaña (cada pocos segundos)
--   requested_*  si otra persona ha pulsado «Editar yo» y espera el turno
--
-- Sin señal durante 1 minuto, el turno se da por suelto (lo decide la API).
-- No tiene claves foráneas: un turno de una página que se borra se queda
-- huérfano y no molesta (nadie puede volver a abrir esa página).
--
-- Solo AÑADE esta tabla: no cambia ni borra ningún dato. No tiene
-- disparadores de «cambios sin publicar» ni entra en la instantánea: tener
-- una página abierta no es cambiar el borrador.
--
-- Se aplica con: npm run db:migrar   (o npx wrangler d1 migrations apply DB --local)
-- ════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS edit_turns (
  resource TEXT PRIMARY KEY CHECK (length(resource) <= 80 AND (resource GLOB 'pagina:?*' OR resource GLOB 'bloque:?*')),
  token TEXT NOT NULL CHECK (length(token) BETWEEN 16 AND 64 AND token NOT GLOB '*[^a-z0-9]*'),
  holder TEXT NOT NULL CHECK (length(holder) <= 180),
  since TEXT NOT NULL,
  last_beat TEXT NOT NULL,
  requested_by TEXT CHECK (requested_by IS NULL OR length(requested_by) <= 180),
  requested_token TEXT CHECK (requested_token IS NULL OR (length(requested_token) BETWEEN 16 AND 64 AND requested_token NOT GLOB '*[^a-z0-9]*')),
  requested_at TEXT,
  CHECK ((requested_by IS NULL) = (requested_token IS NULL) AND (requested_token IS NULL) = (requested_at IS NULL))
);
