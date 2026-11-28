// API del panel: biblioteca de imágenes (especificación §3.10, §13.2 y §13.6).
//
//   GET    /api/admin/media          todas las imágenes (las más nuevas primero), con cuántos usos tiene cada una
//   POST   /api/admin/media          subir una imagen (multipart/form-data, ver abajo)
//   GET    /api/admin/media/:id      una imagen y dónde se usa
//   PUT    /api/admin/media/:id      cambiar su nombre o su texto alternativo { title?, alt?, updated_at }
//   DELETE /api/admin/media/:id      borrarla, solo si no se usa (y con ella sus archivos de R2)
//
// SUBIDA. El panel prepara la imagen en el navegador (shared/medios.js y
// src/admin/medios/preparar.js) y envía un formulario con:
//  - «datos»: JSON { title, alt?, width, height, dominant_color } (del original);
//  - un archivo por ancho: «w480», «w960», «w1440», «w2048» (los de anchosPara(width));
//  - o, para un logo en SVG, un único archivo «svg» (y «datos» sin medidas).
// Reglas (§13.2): cada archivo, como máximo 4 MB; su tipo real por la firma
// (WebP, JPEG o PNG; el SVG, saneado otra vez aquí); sus medidas, las que
// tocan; sin datos de la cámara ni de ubicación. El nombre de los archivos que
// llegan no se usa nunca: la clave de R2 la genera la API (media/<id>/<ancho>.webp).
import { ok, ErrorApi, MENSAJES, ejecutarLote, registro, leerJson, nuevoId, exigirValido, versionDe, comprobarVersion, guardaVersion } from './comun.js'
import {
  MAX_BYTES_ARCHIVO, anchosPara, altoPara, campoDeAncho, RE_CAMPO_ANCHO, validarDatosSubida, validarCambiosMedio,
} from '../../shared/medios.js'
import { tipoPorFirma, dimensiones, metadatos, FORMATOS } from '../../shared/firmas.js'
import { sanearSvg } from '../../shared/svg.js'
import { buscarUsos, guardaSinUsos } from './usos.js'

/** Lo más que puede ocupar la petición entera (4 archivos de 4 MB y los datos). */
export const MAX_SUBIDA = 4 * MAX_BYTES_ARCHIVO + 256 * 1024

const COLUMNAS = 'id, kind, r2_prefix, width, height, variants, alt, title, dominant_color, bytes, created_at, updated_at'

const filaAMedio = (f) => ({
  id: f.id,
  kind: f.kind,
  width: f.width,
  height: f.height,
  variants: leerJson(f.variants, []),
  alt: leerJson(f.alt),
  title: f.title,
  dominant_color: f.dominant_color,
  bytes: f.bytes,
  created_at: f.created_at,
  updated_at: f.updated_at,
})

const leerFila = (db, id) => db.prepare(`SELECT ${COLUMNAS} FROM media WHERE id = ?`).bind(id).first()

const errorDatos = (errores) => new ErrorApi(400, MENSAJES.noValido, { errores })

export async function listar({ db }) {
  const [{ results }, usos] = await Promise.all([
    db.prepare(`SELECT ${COLUMNAS} FROM media ORDER BY created_at DESC, title`).all(),
    buscarUsos(db),
  ])
  return ok({ medios: results.map((f) => ({ ...filaAMedio(f), usos: usos.get(f.id)?.length ?? 0 })) })
}

export async function leer({ db, params }) {
  const fila = await leerFila(db, params.id)
  if (!fila) throw new ErrorApi(404, MENSAJES.noEncontrado)
  const usos = (await buscarUsos(db, [fila.id])).get(fila.id) ?? []
  return ok({ medio: { ...filaAMedio(fila), usos: usos.length }, usos })
}

// ── Subir ───────────────────────────────────────────────────────────
async function leerFormulario(request) {
  const largo = Number(request.headers.get('Content-Length') ?? 0)
  if (largo > MAX_SUBIDA) throw new ErrorApi(413, 'Los archivos son demasiado grandes: cada uno puede pesar como máximo 4 MB.')
  let form
  try {
    form = await request.formData()
  } catch {
    throw new ErrorApi(400, MENSAJES.cuerpo)
  }
  const archivos = new Map()
  let datos
  const errores = []
  for (const [nombre, valor] of form.entries()) {
    if (nombre === 'datos') {
      if (datos !== undefined || typeof valor !== 'string') { errores.push({ campo: 'datos', mensaje: 'Datos repetidos o no válidos.' }); continue }
      try { datos = JSON.parse(valor) } catch { errores.push({ campo: 'datos', mensaje: 'Los datos no son JSON.' }) }
      continue
    }
    if (nombre !== 'svg' && !RE_CAMPO_ANCHO.test(nombre)) { errores.push({ campo: nombre, mensaje: 'Campo desconocido.' }); continue }
    if (typeof valor === 'string') { errores.push({ campo: nombre, mensaje: 'Debe ser un archivo.' }); continue }
    if (archivos.has(nombre)) { errores.push({ campo: nombre, mensaje: 'Archivo repetido.' }); continue }
    archivos.set(nombre, valor)
  }
  if (datos === undefined && !errores.some((e) => e.campo === 'datos')) errores.push({ campo: 'datos', mensaje: 'Faltan los datos de la imagen.' })
  if (!archivos.size) errores.push({ campo: 'archivos', mensaje: 'No ha llegado ningún archivo.' })
  if (archivos.has('svg') && archivos.size > 1) errores.push({ campo: 'svg', mensaje: 'Un SVG se sube solo, sin otros tamaños.' })
  if (errores.length) throw errorDatos(errores)
  // Peso de cada archivo (antes de leerlo).
  for (const [nombre, archivo] of archivos) {
    if (archivo.size > MAX_BYTES_ARCHIVO) errores.push({ campo: nombre, mensaje: 'Pesa más de 4 MB.' })
    if (archivo.size === 0) errores.push({ campo: nombre, mensaje: 'Está vacío.' })
  }
  if (errores.length) throw errorDatos(errores)
  return { datos, archivos }
}

/** Comprueba las variantes de una foto y devuelve lo que se guarda en R2. */
async function prepararFoto(datos, archivos) {
  const valor = exigirValido(validarDatosSubida(datos))
  const errores = []
  const esperados = anchosPara(valor.width)
  const recibidos = [...archivos.keys()].map((n) => Number(RE_CAMPO_ANCHO.exec(n)?.[1]))
  for (const w of esperados) if (!recibidos.includes(w)) errores.push({ campo: campoDeAncho(w), mensaje: `Falta el tamaño de ${w} px.` })
  for (const w of recibidos) if (!esperados.includes(w)) errores.push({ campo: campoDeAncho(w), mensaje: `Sobra el tamaño de ${w} px: para una imagen de ${valor.width} px van ${esperados.join(', ')}.` })
  if (errores.length) throw errorDatos(errores)

  const objetos = []
  for (const w of esperados) {
    const campo = campoDeAncho(w)
    const bytes = new Uint8Array(await archivos.get(campo).arrayBuffer())
    const tipo = tipoPorFirma(bytes)
    if (!['webp', 'jpeg', 'png'].includes(tipo)) { errores.push({ campo, mensaje: 'No es una imagen WebP, JPEG ni PNG.' }); continue }
    const d = dimensiones(bytes, tipo)
    const alto = altoPara(w, valor.width, valor.height)
    if (!d || d.ancho !== w || Math.abs(d.alto - alto) > 1) {
      errores.push({ campo, mensaje: d ? `Mide ${d.ancho} × ${d.alto} px y debería medir ${w} × ${alto} px.` : 'No se pueden leer sus medidas.' })
      continue
    }
    const meta = metadatos(bytes, tipo)
    if (meta.length) { errores.push({ campo, mensaje: `Lleva datos de la cámara o de ubicación (${meta.join(', ')}). Súbela desde el panel, que los quita.` }); continue }
    objetos.push({ w, bytes, formato: FORMATOS[tipo] })
  }
  if (errores.length) throw errorDatos(errores)
  return { valor, kind: 'image', width: valor.width, height: valor.height, objetos, nombre: (o) => `${o.w}.${o.formato.extension}` }
}

/** Comprueba y sanea un SVG. */
async function prepararSvg(datos, archivo) {
  const valor = exigirValido(validarDatosSubida(datos, { svg: true }))
  const bytes = new Uint8Array(await archivo.arrayBuffer())
  if (tipoPorFirma(bytes) !== 'svg') throw errorDatos([{ campo: 'svg', mensaje: 'No es un SVG.' }])
  let texto
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw errorDatos([{ campo: 'svg', mensaje: 'El SVG no es texto UTF-8.' }])
  }
  const r = sanearSvg(texto)
  if (!r.ok) throw errorDatos([{ campo: 'svg', mensaje: r.error }])
  if (r.peligroso) {
    throw errorDatos([{ campo: 'svg', mensaje: `El SVG lleva código no permitido (${r.quitado.join(', ')}). Súbelo desde el panel, que lo limpia.` }])
  }
  const limpio = new TextEncoder().encode(r.svg)
  return {
    valor, kind: 'svg', width: r.ancho, height: r.alto,
    objetos: [{ w: r.ancho, bytes: limpio, formato: FORMATOS.svg }],
    nombre: () => 'logo.svg',
  }
}

export async function subir({ request, env, db, admin }) {
  const { datos, archivos } = await leerFormulario(request)
  const p = archivos.has('svg') ? await prepararSvg(datos, archivos.get('svg')) : await prepararFoto(datos, archivos)

  const id = nuevoId()
  const prefijo = `media/${id}`
  const variants = p.objetos.map((o) => ({ w: o.w, key: `${prefijo}/${p.nombre(o)}`, bytes: o.bytes.byteLength }))
  const total = variants.reduce((t, v) => t + v.bytes, 0)

  // Primero los archivos; si la base de datos falla, se borran.
  await Promise.all(p.objetos.map((o, i) => env.MEDIA.put(variants[i].key, o.bytes, {
    httpMetadata: { contentType: o.formato.mime, cacheControl: 'public, max-age=31536000, immutable' },
  })))
  try {
    await ejecutarLote(db, [
      db.prepare(`INSERT INTO media (id, kind, r2_prefix, width, height, variants, alt, title, dominant_color, bytes)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, p.kind, prefijo, p.width, p.height, JSON.stringify(variants), JSON.stringify(p.valor.alt ?? {}),
          p.valor.title, p.valor.dominant_color ?? null, total),
      registro(db, admin.email, 'crear', 'medio', id, { anchos: variants.map((v) => v.w), tipo: p.kind }),
    ])
  } catch (e) {
    await env.MEDIA.delete(variants.map((v) => v.key)).catch(() => {})
    throw e
  }
  const fila = await leerFila(db, id)
  return ok({ medio: { ...filaAMedio(fila), usos: 0 } }, 201)
}

// ── Cambiar nombre y texto alternativo ──────────────────────────────
export async function guardar({ db, params, cuerpo, admin }) {
  const version = versionDe(cuerpo)
  const valor = exigirValido(validarCambiosMedio(cuerpo))
  const fila = await leerFila(db, params.id)
  comprobarVersion(fila, version)
  if (!Object.keys(valor).length) return ok({ medio: filaAMedio(fila) })
  const sets = []
  const binds = []
  if (valor.title !== undefined) { sets.push('title = ?'); binds.push(valor.title) }
  if (valor.alt !== undefined) { sets.push('alt = ?'); binds.push(JSON.stringify(valor.alt)) }
  await ejecutarLote(db, [
    guardaVersion(db, 'media', fila.id, version),
    db.prepare(`UPDATE media SET ${sets.join(', ')} WHERE id = ?`).bind(...binds, fila.id),
    registro(db, admin.email, 'editar', 'medio', fila.id, { campos: Object.keys(valor) }),
  ])
  return ok({ medio: filaAMedio(await leerFila(db, fila.id)) })
}

// ── Borrar ──────────────────────────────────────────────────────────
const textoUsos = (n) => `No se puede borrar: se usa en ${n === 1 ? '1 sitio' : `${n} sitios`}. Cámbiala en ${n === 1 ? 'ese sitio' : 'esos sitios'} y podrás borrarla.`

export async function borrar({ env, db, params, admin }) {
  const fila = await leerFila(db, params.id)
  if (!fila) throw new ErrorApi(404, MENSAJES.noEncontrado)
  const usos = (await buscarUsos(db, [fila.id])).get(fila.id) ?? []
  if (usos.length) throw new ErrorApi(409, textoUsos(usos.length), { usos })

  try {
    await ejecutarLote(db, [
      // Si alguien la ha puesto en una sección justo ahora, no se borra nada.
      guardaSinUsos(db, fila.id),
      db.prepare(`DELETE FROM media WHERE id = ?`).bind(fila.id),
      registro(db, admin.email, 'borrar', 'medio', fila.id, { title: fila.title }),
    ])
  } catch (e) {
    if (e instanceof ErrorApi && e.status === 409) throw new ErrorApi(409, textoUsos(1), { usos: [] })
    throw e
  }

  // Los archivos de R2: los de la ficha y cualquier otro que haya bajo su carpeta.
  const claves = new Set(leerJson(fila.variants, []).map((v) => v?.key).filter((k) => typeof k === 'string' && k.startsWith(`${fila.r2_prefix}/`)))
  let cursor
  do {
    const lista = await env.MEDIA.list({ prefix: `${fila.r2_prefix}/`, cursor })
    for (const o of lista.objects) claves.add(o.key)
    cursor = lista.truncated ? lista.cursor : undefined
  } while (cursor)
  if (claves.size) await env.MEDIA.delete([...claves])
  return ok({ borrado: fila.id, archivos: claves.size })
}
