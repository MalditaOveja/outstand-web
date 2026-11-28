// API del panel: el campo «imagen» { media, x, y, zoom, decorativa } (§5.1 y
// §13.3, regla 5) al cambiar una imagen desde «Cambiar imagen» (fase 3,
// parte 3): rangos del encuadre, imagen que no existe, campos desconocidos
// (400 junto al campo), y que «Dónde se usa» y «no se puede borrar si está en
// uso» siguen funcionando al cambiar una imagen.
import { describe, it, expect, beforeEach } from 'vitest'
import { get, put, del, cargarDatos } from './ayuda/api.js'
import { first } from './ayuda/db.js'
import { subir, fotoValida } from './ayuda/medios.js'

beforeEach(cargarDatos)

const NATURA = '79cb00e80f65a00d0e636941d97783d0' // stand-natura-sens: en la galería de Stands y en su ficha
const NO_EXISTE = '0123456789abcdef0123456789abcdef'
const errorDe = (r, campo) => r.cuerpo?.errores?.find((e) => e.campo === campo)?.mensaje ?? ''

/** La galería de Stands (sección 2) tal como la devuelve la API. */
const galeria = async () => (await get('/paginas/pag_stands')).cuerpo.pagina.secciones.find((s) => s.type === 'galeria')

/** Cambia la primera imagen de la galería de Stands. */
async function ponerPrimera(imagen, seccion) {
  const s = seccion ?? await galeria()
  const imagenes = s.content.imagenes.map((el, i) => (i === 0 ? { ...el, imagen } : el))
  return put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { ...s.content, imagenes } })
}

async function subirFoto() {
  const r = await subir(fotoValida())
  expect(r.status, JSON.stringify(r.cuerpo)).toBe(201)
  return r.cuerpo.medio
}

describe('El campo imagen en una sección', () => {
  it('guarda el encuadre y la casilla «decorativa» tal cual', async () => {
    const r = await ponerPrimera({ media: NATURA, x: 72, y: 35, zoom: 1.4, decorativa: true })
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(200)
    expect(r.cuerpo.seccion.content.imagenes[0].imagen).toEqual({ media: NATURA, x: 72, y: 35, zoom: 1.4, decorativa: true })
    expect((await galeria()).content.imagenes[0].imagen).toEqual({ media: NATURA, x: 72, y: 35, zoom: 1.4, decorativa: true })
  })

  it('acepta los extremos: 0 y 100 en x e y; 1 y 2 en el zoom; decimales', async () => {
    for (const imagen of [
      { media: NATURA, x: 0, y: 100, zoom: 1 },
      { media: NATURA, x: 100, y: 0, zoom: 2 },
      { media: NATURA, x: 33.5, y: 66.25, zoom: 1.35, decorativa: false },
      { media: NATURA },
    ]) {
      const r = await ponerPrimera(imagen)
      expect(r.status, JSON.stringify(imagen)).toBe(200)
      expect(r.cuerpo.seccion.content.imagenes[0].imagen).toEqual(imagen)
    }
  })

  it('x e y fuera de 0–100: 400 junto al campo', async () => {
    const campo = 'content.imagenes[0].imagen'
    for (const [cambio, clave] of [[{ x: 101 }, 'x'], [{ x: -1 }, 'x'], [{ y: 100.5 }, 'y'], [{ y: -0.1 }, 'y'], [{ x: '50' }, 'x'], [{ y: null }, 'y'], [{ x: Number.NaN }, 'x']]) {
      const r = await ponerPrimera({ media: NATURA, x: 50, y: 50, zoom: 1, ...cambio })
      expect(r.status, JSON.stringify(cambio)).toBe(400)
      expect(errorDe(r, `${campo}.${clave}`), JSON.stringify(r.cuerpo)).toMatch(/entre 0 y 100/)
    }
  })

  it('zoom fuera de 1–2: 400 junto al campo', async () => {
    for (const zoom of [0.99, 2.01, 0, 3, '1.5', true]) {
      const r = await ponerPrimera({ media: NATURA, x: 50, y: 50, zoom })
      expect(r.status, String(zoom)).toBe(400)
      expect(errorDe(r, 'content.imagenes[0].imagen.zoom')).toMatch(/entre 1 y 2/)
    }
  })

  it('«decorativa» tiene que ser un sí o un no', async () => {
    for (const decorativa of ['sí', 1, 'true', null]) {
      const r = await ponerPrimera({ media: NATURA, decorativa })
      expect(r.status, String(decorativa)).toBe(400)
      expect(errorDe(r, 'content.imagenes[0].imagen.decorativa')).toBe('Debe ser sí o no.')
    }
  })

  it('campos desconocidos dentro de la imagen: 400 («Campo desconocido»)', async () => {
    for (const extra of [{ recorte: 'libre' }, { alt: 'texto' }, { src: '/media/x/480.webp' }, { style: 'position:fixed' }]) {
      const r = await ponerPrimera({ media: NATURA, ...extra })
      expect(r.status).toBe(400)
      expect(errorDe(r, `content.imagenes[0].imagen.${Object.keys(extra)[0]}`)).toBe('Campo desconocido.')
    }
  })

  it('sin imagen o con un id raro: 400', async () => {
    let r = await ponerPrimera({ x: 50, y: 50, zoom: 1 })
    expect(r.status).toBe(400)
    expect(errorDe(r, 'content.imagenes[0].imagen.media')).toBe('Falta la imagen.')
    for (const media of ['../../admin', 'ABC', '', 42]) {
      r = await ponerPrimera({ media })
      expect(r.status).toBe(400)
      expect(errorDe(r, 'content.imagenes[0].imagen.media')).toBe('Imagen no válida.')
    }
    r = await ponerPrimera('79cb00e8')
    expect(r.status).toBe(400)
  })

  it('una imagen que no está en la biblioteca: 400 junto a su campo y no se guarda nada', async () => {
    const s = await galeria()
    const r = await ponerPrimera({ media: NO_EXISTE, x: 50, y: 50, zoom: 1 }, s)
    expect(r.status).toBe(400)
    expect(errorDe(r, 'content.imagenes[0].imagen.media')).toMatch(/no está en la biblioteca/)
    const despues = await galeria()
    expect(despues.updated_at).toBe(s.updated_at)
    expect(despues.content.imagenes[0].imagen.media).toBe(NATURA)
  })

  it('con varias imágenes que no existen, cada error va a su campo', async () => {
    const s = await galeria()
    const imagenes = s.content.imagenes.map((el, i) => (i === 0 || i === 2 ? { ...el, imagen: { media: NO_EXISTE } } : el))
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: { ...s.content, imagenes } })
    expect(r.status).toBe(400)
    expect(r.cuerpo.errores.map((e) => e.campo).sort()).toEqual(['content.imagenes[0].imagen.media', 'content.imagenes[2].imagen.media'])
  })

  it('quitar la imagen: el borrador lo admite (lo obligatorio lo avisa la revisión antes de publicar)', async () => {
    // En una sección «imagen_ancha» el campo es obligatorio para publicar, pero
    // el borrador lo admite vacío (lo avisa la revisión antes de publicar, §8.4).
    const s = (await get('/paginas/pag_inicio')).cuerpo.pagina.secciones.find((x) => x.type === 'imagen_ancha')
    const { imagen, ...resto } = s.content
    expect(imagen).toBeTruthy()
    const r = await put(`/secciones/${s.id}`, { updated_at: s.updated_at, content: resto })
    expect(r.status).toBe(200)
    expect(r.cuerpo.seccion.content.imagen).toBeUndefined()
  })
})

describe('Las demás imágenes del panel: ficha y SEO de la página, logos de Marca e imagen para compartir', () => {
  it('ficha y SEO de una página: encuadre validado y la imagen tiene que existir', async () => {
    const p = (await get('/paginas/pag_stands')).cuerpo.pagina
    let r = await put('/paginas/pag_stands', { updated_at: p.updated_at, seo: { ...p.seo, imagen: { media: NATURA, x: 20, y: 80, zoom: 1.25 } } })
    expect(r.status, JSON.stringify(r.cuerpo)).toBe(200)
    expect(r.cuerpo.pagina.seo.imagen).toEqual({ media: NATURA, x: 20, y: 80, zoom: 1.25 })
    const v = r.cuerpo.pagina.updated_at
    r = await put('/paginas/pag_stands', { updated_at: v, seo: { imagen: { media: NATURA, zoom: 2.5 } } })
    expect(r.status).toBe(400)
    expect(errorDe(r, 'seo.imagen.zoom')).toMatch(/entre 1 y 2/)
    r = await put('/paginas/pag_stands', { updated_at: v, meta: { ...p.meta, imagen: { media: NO_EXISTE } } })
    expect(r.status).toBe(400)
    expect(errorDe(r, 'meta.imagen.media')).toMatch(/no está en la biblioteca/)
  })

  it('logos y favicon de Marca: solo ids de la biblioteca', async () => {
    const marca = (await get('/ajustes')).cuerpo.ajustes.marca
    let r = await put('/ajustes/marca', { value: { ...marca.value, favicon: NO_EXISTE }, updated_at: marca.updated_at })
    expect(r.status).toBe(400)
    expect(errorDe(r, 'value.favicon')).toMatch(/no está en la biblioteca/)
    r = await put('/ajustes/marca', { value: { ...marca.value, favicon: { media: NATURA } }, updated_at: marca.updated_at })
    expect(r.status).toBe(400)
    expect(errorDe(r, 'value.favicon')).toBe('Imagen no válida.')
    r = await put('/ajustes/marca', { value: { ...marca.value, favicon: NATURA }, updated_at: marca.updated_at })
    expect(r.status).toBe(200)
  })

  it('la imagen para compartir del SEO global: con encuadre, como las demás', async () => {
    const seo = (await get('/ajustes')).cuerpo.ajustes.seo
    let r = await put('/ajustes/seo', { value: { ...(seo.value ?? {}), imagen: { media: NATURA, x: 50, y: 120 } }, updated_at: seo.updated_at })
    expect(r.status).toBe(400)
    expect(errorDe(r, 'value.imagen.y')).toMatch(/entre 0 y 100/)
    r = await put('/ajustes/seo', { value: { ...(seo.value ?? {}), imagen: { media: NATURA, x: 50, y: 40, zoom: 1, decorativa: false } }, updated_at: seo.updated_at })
    expect(r.status).toBe(200)
    expect(r.cuerpo.value.imagen).toEqual({ media: NATURA, x: 50, y: 40, zoom: 1, decorativa: false })
  })
})

describe('«Dónde se usa» y «no se puede borrar si está en uso» al cambiar una imagen', () => {
  it('al poner una foto nueva en la galería, la nueva pasa a usarse allí y la anterior deja de contar ese uso', async () => {
    const antes = (await get(`/media/${NATURA}`)).cuerpo.usos
    const m = await subirFoto()
    expect((await get(`/media/${m.id}`)).cuerpo.usos).toEqual([])
    const r = await ponerPrimera({ media: m.id, x: 72, y: 35, zoom: 1.4, decorativa: false })
    expect(r.status).toBe(200)

    const nueva = await get(`/media/${m.id}`)
    expect(nueva.cuerpo.usos).toEqual([expect.objectContaining({ tipo: 'seccion', pagina: 'Stands', seccion: 'Galería', numero: 2 })])
    expect(nueva.cuerpo.medio.usos).toBe(1)
    const despues = (await get(`/media/${NATURA}`)).cuerpo.usos
    // La foto del modelo sigue en la ficha de Stands, pero ya no en su galería.
    expect(despues).toEqual(expect.arrayContaining([expect.objectContaining({ tipo: 'pagina', pagina: 'Stands', campo: 'ficha' })]))
    expect(despues.some((u) => u.tipo === 'seccion' && u.pagina === 'Stands' && u.seccion === 'Galería')).toBe(false)
    expect(despues.length).toBe(antes.length - 1)
    // La lista de Medios también lo cuenta.
    const lista = (await get('/media')).cuerpo.medios
    expect(lista.find((x) => x.id === m.id).usos).toBe(1)
  })

  it('la foto nueva no se puede borrar mientras esté en la galería (409); al cambiarla por otra, sí', async () => {
    const m = await subirFoto()
    await ponerPrimera({ media: m.id })
    let r = await del(`/media/${m.id}`)
    expect(r.status).toBe(409)
    expect(r.cuerpo.usos).toEqual([expect.objectContaining({ tipo: 'seccion', pagina: 'Stands' })])
    expect(await first(`SELECT id FROM media WHERE id = ?`, m.id)).toEqual({ id: m.id })
    // Deshacer en el panel = volver a poner la de antes.
    expect((await ponerPrimera({ media: NATURA, x: 50, y: 50, zoom: 1, decorativa: false })).status).toBe(200)
    r = await del(`/media/${m.id}`)
    expect(r.status).toBe(200)
    expect(await first(`SELECT id FROM media WHERE id = ?`, m.id)).toBeNull()
  })

  it('marcar una imagen como decorativa o cambiar su encuadre no cambia dónde se usa', async () => {
    const antes = (await get(`/media/${NATURA}`)).cuerpo.usos
    await ponerPrimera({ media: NATURA, x: 10, y: 90, zoom: 2, decorativa: true })
    expect((await get(`/media/${NATURA}`)).cuerpo.usos).toEqual(antes)
    expect((await del(`/media/${NATURA}`)).status).toBe(409)
  })

  it('en la ficha y el SEO de la página y en los logos de Marca también cuenta y bloquea el borrado', async () => {
    const m = await subirFoto()
    const p = (await get('/paginas/pag_retail')).cuerpo.pagina
    expect((await put('/paginas/pag_retail', { updated_at: p.updated_at, seo: { ...p.seo, imagen: { media: m.id, x: 50, y: 50, zoom: 1 } } })).status).toBe(200)
    const usos = (await get(`/media/${m.id}`)).cuerpo.usos
    expect(usos).toEqual([expect.objectContaining({ tipo: 'pagina', pagina: 'Retail', campo: 'seo' })])
    expect((await del(`/media/${m.id}`)).status).toBe(409)
    const marca = (await get('/ajustes')).cuerpo.ajustes.marca
    const otra = await subirFoto()
    expect((await put('/ajustes/marca', { value: { ...marca.value, logo_pie: otra.id }, updated_at: marca.updated_at })).status).toBe(200)
    expect((await get(`/media/${otra.id}`)).cuerpo.usos).toEqual([{ tipo: 'ajuste', clave: 'marca' }])
    expect((await del(`/media/${otra.id}`)).status).toBe(409)
  })
})
