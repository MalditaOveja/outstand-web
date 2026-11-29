// GET /api/public/snapshot: la instantánea publicada, solo lectura (§13.2).
// La lee el build para generar la web (scripts/prerender.mjs).
import { atenderInstantanea } from '../../../src/server/publico.js'

export const onRequest = (context) => atenderInstantanea(context)
