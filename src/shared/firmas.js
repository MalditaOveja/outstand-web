// Qué es de verdad un archivo de imagen, mirando sus primeros bytes (su
// «firma»), no su nombre ni lo que diga el navegador (especificación §13.2).
// JavaScript puro: lo usan la API (al recibir una subida) y el panel (para
// avisar antes de subir algo que no es una imagen).
//
// - tipoPorFirma: 'webp' | 'jpeg' | 'png' | 'svg' | null
// - dimensiones: ancho y alto que dice la cabecera del archivo
// - metadatos: si lleva datos de la cámara o de ubicación (EXIF, XMP)

const ascii = (b, inicio, largo) => String.fromCharCode(...b.subarray(inicio, inicio + largo))
const u16be = (b, i) => (b[i] << 8) | b[i + 1]
const u32be = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3]
const u24le = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)
const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Extensión y tipo MIME con que se guarda cada tipo en R2. */
export const FORMATOS = {
  webp: { extension: 'webp', mime: 'image/webp' },
  jpeg: { extension: 'jpg', mime: 'image/jpeg' },
  png: { extension: 'png', mime: 'image/png' },
  svg: { extension: 'svg', mime: 'image/svg+xml' },
}

/**
 * Tipo real del archivo. Para el SVG basta con el principio del texto (luego
 * se sanea entero, shared/svg.js).
 * @param {Uint8Array} b  los primeros bytes (bastan 512)
 */
export function tipoPorFirma(b) {
  if (!b || b.length < 12) return null
  if (PNG.every((x, i) => b[i] === x)) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg'
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp'
  // SVG: texto (sin bytes nulos) que empieza por <?xml, <svg, <!DOCTYPE o un comentario y contiene <svg.
  const inicio = b.subarray(0, Math.min(b.length, 1024))
  if (inicio.includes(0)) return null
  let texto
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(inicio)
  } catch {
    // Un corte a mitad de una letra con tilde al final del trozo no es un error.
    texto = new TextDecoder('utf-8').decode(inicio)
  }
  const t = texto.replace(/^﻿/, '').trimStart()
  if (/^(<\?xml|<svg|<!--|<!doctype)/i.test(t) && /<svg[\s>/]/i.test(t)) return 'svg'
  return null
}

/** Recorre los «chunks» de un PNG: [{ tipo, inicio, largo }]. */
function chunksPng(b) {
  const r = []
  let i = 8
  while (i + 8 <= b.length && r.length < 10_000) {
    const largo = u32be(b, i)
    const tipo = ascii(b, i + 4, 4)
    r.push({ tipo, inicio: i + 8, largo })
    if (tipo === 'IEND') break
    i += 12 + largo
  }
  return r
}

/** Recorre los «chunks» de un WebP (RIFF): [{ tipo, inicio, largo }]. */
function chunksWebp(b) {
  const r = []
  let i = 12
  while (i + 8 <= b.length && r.length < 10_000) {
    const tipo = ascii(b, i, 4)
    const largo = u32le(b, i + 4)
    r.push({ tipo, inicio: i + 8, largo })
    i += 8 + largo + (largo % 2)
  }
  return r
}

/** Recorre los segmentos de un JPEG hasta el comienzo de la imagen: [{ marca, inicio, largo }]. */
function segmentosJpeg(b) {
  const r = []
  let i = 2
  while (i + 4 <= b.length && r.length < 10_000) {
    if (b[i] !== 0xff) return r
    const marca = b[i + 1]
    if (marca === 0xff) { i++; continue } // relleno
    if (marca === 0xd8 || (marca >= 0xd0 && marca <= 0xd7) || marca === 0x01) { i += 2; continue }
    if (marca === 0xd9) break
    const largo = u16be(b, i + 2)
    r.push({ marca, inicio: i + 4, largo: largo - 2 })
    if (marca === 0xda) break // empieza la imagen
    i += 2 + largo
  }
  return r
}

/**
 * Ancho y alto que dice la cabecera del archivo. null si no se puede leer.
 * @param {Uint8Array} b
 * @param {'webp'|'jpeg'|'png'} tipo
 */
export function dimensiones(b, tipo) {
  try {
    if (tipo === 'png') {
      const ihdr = chunksPng(b)[0]
      if (!ihdr || ihdr.tipo !== 'IHDR') return null
      return { ancho: u32be(b, ihdr.inicio), alto: u32be(b, ihdr.inicio + 4) }
    }
    if (tipo === 'webp') {
      const c = chunksWebp(b)[0]
      if (!c) return null
      if (c.tipo === 'VP8X') return { ancho: u24le(b, c.inicio + 4) + 1, alto: u24le(b, c.inicio + 7) + 1 }
      if (c.tipo === 'VP8L') {
        if (b[c.inicio] !== 0x2f) return null
        const bits = u32le(b, c.inicio + 1)
        return { ancho: (bits & 0x3fff) + 1, alto: ((bits >>> 14) & 0x3fff) + 1 }
      }
      if (c.tipo === 'VP8 ') {
        const k = c.inicio + 3
        if (b[k] !== 0x9d || b[k + 1] !== 0x01 || b[k + 2] !== 0x2a) return null
        return { ancho: (b[k + 3] | (b[k + 4] << 8)) & 0x3fff, alto: (b[k + 5] | (b[k + 6] << 8)) & 0x3fff }
      }
      return null
    }
    if (tipo === 'jpeg') {
      for (const s of segmentosJpeg(b)) {
        // SOF0–SOF15 salvo DHT (C4), JPG (C8) y DAC (CC)
        if (s.marca >= 0xc0 && s.marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(s.marca)) {
          return { ancho: u16be(b, s.inicio + 3), alto: u16be(b, s.inicio + 1) }
        }
      }
      return null
    }
  } catch {
    return null
  }
  return null
}

/**
 * Datos de la cámara o de ubicación que lleva el archivo: [] si no lleva ninguno.
 * (Las imágenes que prepara el panel nunca los llevan: se vuelven a dibujar.)
 * @param {Uint8Array} b
 * @param {'webp'|'jpeg'|'png'} tipo
 * @returns {string[]}  p. ej. ['EXIF'] o ['EXIF', 'XMP']
 */
export function metadatos(b, tipo) {
  const r = new Set()
  if (tipo === 'jpeg') {
    for (const s of segmentosJpeg(b)) {
      if (s.marca !== 0xe1) continue
      const cabecera = ascii(b, s.inicio, Math.min(29, s.largo))
      if (cabecera.startsWith('Exif')) r.add('EXIF')
      else if (cabecera.startsWith('http://ns.adobe.com/xap/1.0/')) r.add('XMP')
    }
  } else if (tipo === 'png') {
    for (const c of chunksPng(b)) {
      if (c.tipo === 'eXIf') r.add('EXIF')
      else if (c.tipo === 'iTXt' && ascii(b, c.inicio, Math.min(17, c.largo)) === 'XML:com.adobe.xmp') r.add('XMP')
    }
  } else if (tipo === 'webp') {
    for (const c of chunksWebp(b)) {
      if (c.tipo === 'EXIF') r.add('EXIF')
      else if (c.tipo === 'XMP ') r.add('XMP')
    }
  }
  return [...r]
}
