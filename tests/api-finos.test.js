// API del panel y ajustes finos (decisión 19 · §13.3, regla 5): design.finos se
// valida con shared/finos.js (400 junto al campo), se guarda con el resto del
// diseño (guardado automático, 409) y, al borrar un elemento de una lista, se
// borran sus ajustes. Sin migración: vive dentro de «design».
import { describe, it, expect, beforeEach } from 'vitest'
import { put, cargarDatos } from './ayuda/api.js'
import { first } from './ayuda/db.js'

beforeEach(cargarDatos)

const seccionDe = async (pagina, tipo) => {
  const s = await first(`SELECT * FROM page_sections WHERE page_id = ? AND type = ? ORDER BY sort_order LIMIT 1`, pagina, tipo)
  return { ...s, design: JSON.parse(s.design), content: JSON.parse(s.content) }
}

describe('Ajustes finos en las secciones', () => {
  it('se guardan dentro de design y no tocan lo demás', async () => {
    const s = await seccionDe('pag_stands', 'titulo_pagina')
    const finos = { escritorio: { seccion: { aire_arriba: 96 }, titulo: { aire_abajo: 24, ancho: 960, mover_x: 0 } }, movil: { titulo: { aire_abajo: 12 } } }
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, design: { ...s.design, finos } })
    expect(r.status).toBe(200)
    expect(r.cuerpo.seccion.design).toEqual({ ...s.design, finos })
    expect(JSON.parse((await first(`SELECT design FROM page_sections WHERE id = ?`, s.id)).design).finos).toEqual(finos)
  })

  it('400 junto al campo: fuera de los topes, propiedad o elemento que no existe, alto y proporción a la vez', async () => {
    const s = await seccionDe('pag_stands', 'titulo_pagina')
    const prueba = async (finos) => put(`/secciones/${s.id}`, { updated_at: s.updated_at, design: { ...s.design, finos } })
    const a = await prueba({ escritorio: { titulo: { aire_abajo: 401 } } })
    expect(a.status).toBe(400)
    expect(a.cuerpo.errores).toEqual([{ campo: 'design.finos.escritorio.titulo.aire_abajo', mensaje: 'Entre 0 y 400 px.' }])
    expect((await prueba({ movil: { titulo: { ancho: 600 } } })).cuerpo.errores[0].campo).toBe('design.finos.movil.titulo.ancho')
    expect((await prueba({ escritorio: { titulo: { left: 10 } } })).cuerpo.errores[0].campo).toBe('design.finos.escritorio.titulo.left')
    expect((await prueba({ escritorio: { foto: { aire_abajo: 1 } } })).cuerpo.errores[0].campo).toBe('design.finos.escritorio.foto')
    expect((await prueba({ tableta: { titulo: { aire_abajo: 1 } } })).cuerpo.errores[0].campo).toBe('design.finos.tableta')
    expect((await prueba({ escritorio: { titulo: { aire_abajo: '10px; position:fixed' } } })).status).toBe(400)
    const img = await seccionDe('pag_inicio', 'imagen_ancha')
    const r = await put(`/secciones/${img.id}`, { updated_at: img.updated_at, design: { ...img.design, finos: { escritorio: { imagen: { alto: 500, proporcion: '4:3' } } } } })
    expect(r.status).toBe(400)
    expect(r.cuerpo.errores[0].campo).toBe('design.finos.escritorio.imagen.alto')
    // Nada se ha guardado.
    expect(JSON.parse((await first(`SELECT design FROM page_sections WHERE id = ?`, s.id)).design).finos).toBeUndefined()
  })

  it('con una versión vieja: 409, como el resto del editor', async () => {
    const s = await seccionDe('pag_stands', 'titulo_pagina')
    const ok = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, design: { ...s.design, finos: { escritorio: { titulo: { aire_abajo: 10 } } } } })
    expect(ok.status).toBe(200)
    const viejo = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, design: { ...s.design, finos: { escritorio: { titulo: { aire_abajo: 20 } } } } })
    expect(viejo.status).toBe(409)
  })

  it('al borrar un elemento de una lista se borran sus ajustes (aunque solo se envíe el contenido)', async () => {
    const s = await seccionDe('pag_stands', 'tarjetas')
    const [primera, segunda] = s.content.tarjetas
    const finos = { escritorio: { [`tarjetas.${primera.id}.titulo`]: { aire_abajo: 32 }, [`tarjetas.${segunda.id}.titulo`]: { aire_abajo: 8 } } }
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, design: { ...s.design, finos } })
    expect(r.status).toBe(200)
    const sinPrimera = { ...s.content, tarjetas: s.content.tarjetas.slice(1) }
    const r2 = await put(`/secciones/${s.id}`, { updated_at: r.cuerpo.seccion.updated_at, content: sinPrimera })
    expect(r2.status).toBe(200)
    expect(r2.cuerpo.seccion.design.finos).toEqual({ escritorio: { [`tarjetas.${segunda.id}.titulo`]: { aire_abajo: 8 } } })
    const fila = JSON.parse((await first(`SELECT design FROM page_sections WHERE id = ?`, s.id)).design)
    expect(fila.finos).toEqual({ escritorio: { [`tarjetas.${segunda.id}.titulo`]: { aire_abajo: 8 } } })
  })
})

describe('Ajustes finos en los bloques globales', () => {
  it('se guardan en el bloque (valen en todas las páginas) y se validan igual', async () => {
    const b = await first(`SELECT id, updated_at, design FROM global_blocks WHERE id = 'blq_cifras'`)
    const r = await put('/bloques/blq_cifras', { updated_at: b.updated_at, design: { ...JSON.parse(b.design), finos: { escritorio: { seccion: { aire_abajo: 120 } } } } })
    expect(r.status).toBe(200)
    expect(r.cuerpo.bloque.design.finos).toEqual({ escritorio: { seccion: { aire_abajo: 120 } } })
    const mal = await put('/bloques/blq_cifras', { updated_at: r.cuerpo.bloque.updated_at, design: { finos: { escritorio: { titulo: { ancho: 300 } } } } })
    expect(mal.status).toBe(400)
    expect(mal.cuerpo.errores[0].campo).toBe('design.finos.escritorio.titulo')
  })
  it('el menú no tiene ajustes finos', async () => {
    const m = await first(`SELECT id, updated_at FROM global_blocks WHERE key = 'menu'`)
    const r = await put(`/bloques/${m.id}`, { updated_at: m.updated_at, design: { finos: { escritorio: { seccion: { aire_abajo: 10 } } } } })
    expect(r.status).toBe(400)
  })
})
