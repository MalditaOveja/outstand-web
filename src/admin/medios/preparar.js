// Preparar una imagen EN EL NAVEGADOR antes de subirla (especificación §3.10,
// D9 y decisión 17). Solo se usa en el panel.
//
// - Se mira qué es de verdad por sus primeros bytes (shared/firmas.js).
// - Una foto se vuelve a dibujar en 4 anchos como máximo (480, 960, 1440 y
//   2048 px, nunca más que el original) y se guarda en WebP. Si el navegador
//   no sabe crear WebP, en JPEG (o en PNG si tiene transparencias, para no
//   perderlas). Al volver a dibujarla desaparecen los datos de la cámara y de
//   ubicación (EXIF, GPS…), y se respeta la orientación de la foto.
// - Se calcula su color dominante (shared/medios.js).
// - Un SVG (solo logos) se sanea aquí (shared/svg.js) y otra vez en la API.
// - Cada archivo que se envía pesa como máximo 4 MB: si no cabe, se baja la calidad.
import {
  MAX_BYTES_ARCHIVO, MAX_BYTES_ORIGINAL, MAX_PIXELES, MAX_LADO, anchosPara, altoPara, colorDominante, nombreDesdeArchivo, campoDeAncho,
} from '../../shared/medios.js'
import { tipoPorFirma } from '../../shared/firmas.js'
import { sanearSvg } from '../../shared/svg.js'

/** Error de preparación con un mensaje para la persona que sube la foto. */
export class ErrorPreparar extends Error {}

const CALIDADES = [0.82, 0.72, 0.6, 0.5]
const MB = (n) => `${Math.round(n / (1024 * 1024))} MB`

/** Un lienzo (OffscreenCanvas si existe; si no, <canvas>). */
function lienzo(ancho, alto) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(ancho, alto)
  const c = document.createElement('canvas')
  c.width = ancho
  c.height = alto
  return c
}

/** Lienzo → Blob en el formato pedido (el navegador puede devolver otro si no lo sabe crear). */
function aBlob(c, tipo, calidad) {
  if (typeof c.convertToBlob === 'function') return c.convertToBlob({ type: tipo, quality: calidad })
  return new Promise((resolver, rechazar) => c.toBlob((b) => (b ? resolver(b) : rechazar(new ErrorPreparar('El navegador no ha podido preparar la imagen.'))), tipo, calidad))
}

let webp // ¿sabe este navegador crear WebP? (se comprueba una vez)
async function sabeWebp() {
  if (webp === undefined) {
    try {
      // Un lienzo sin dibujar no se puede guardar (OffscreenCanvas da error): se pinta un punto.
      const c = lienzo(2, 2)
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#99ff00'
      ctx.fillRect(0, 0, 2, 2)
      const b = await aBlob(c, 'image/webp', 0.8)
      webp = b.type === 'image/webp'
    } catch {
      webp = false
    }
  }
  return webp
}

/**
 * Dibuja la imagen en un ancho dado, bajando a la mitad paso a paso para que
 * no salga dentada cuando se reduce mucho.
 */
function dibujar(fuente, anchoFuente, altoFuente, ancho, alto) {
  let actual = fuente
  let w = anchoFuente
  let h = altoFuente
  while (w / 2 >= ancho * 1.05) {
    const mitadW = Math.round(w / 2)
    const mitadH = Math.max(1, Math.round(h / 2))
    const paso = lienzo(mitadW, mitadH)
    const ctx = paso.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(actual, 0, 0, mitadW, mitadH)
    actual = paso
    w = mitadW
    h = mitadH
  }
  const final = lienzo(ancho, alto)
  const ctx = final.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(actual, 0, 0, ancho, alto)
  return final
}

/** Muestra pequeña de la imagen: color dominante y si tiene transparencias. */
function muestra(fuente, ancho, alto) {
  const lado = 48
  const w = Math.max(1, Math.round(ancho >= alto ? lado : (lado * ancho) / alto))
  const h = Math.max(1, Math.round(alto >= ancho ? lado : (lado * alto) / ancho))
  const c = lienzo(w, h)
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(fuente, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  let transparente = false
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) { transparente = true; break }
  return { color: colorDominante(data), transparente }
}

/**
 * Prepara un archivo para subirlo.
 * @param {File} file
 * @param {{ alPaso?: (p: { hecho: number, total: number }) => void }} [o]
 * @returns {Promise<{ datos: object, archivos: { campo: string, blob: Blob, nombre: string }[], avisos: string[], formato: string }>}
 */
export async function prepararArchivo(file, { alPaso } = {}) {
  if (file.size > MAX_BYTES_ORIGINAL) throw new ErrorPreparar(`Pesa ${MB(file.size)}: el máximo es ${MB(MAX_BYTES_ORIGINAL)}.`)
  const tipo = tipoPorFirma(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
  if (!tipo) throw new ErrorPreparar('No es una imagen. Sube fotos en JPEG, PNG o WebP, o logos en SVG.')
  const title = nombreDesdeArchivo(file.name)

  if (tipo === 'svg') {
    const r = sanearSvg(await file.text())
    if (!r.ok) throw new ErrorPreparar(r.error)
    const blob = new Blob([r.svg], { type: 'image/svg+xml' })
    if (blob.size > MAX_BYTES_ARCHIVO) throw new ErrorPreparar('El SVG pesa más de 4 MB.')
    const avisos = r.quitado.length ? [`Se ha quitado del SVG: ${r.quitado.join(', ')}.`] : []
    alPaso?.({ hecho: 1, total: 1 })
    return { datos: { title }, archivos: [{ campo: 'svg', blob, nombre: 'logo.svg' }], avisos, formato: 'SVG' }
  }

  let imagen
  try {
    imagen = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new ErrorPreparar('El navegador no puede abrir esta imagen. Prueba a guardarla de nuevo en JPEG o PNG.')
  }
  try {
    const { width, height } = imagen
    if (width > MAX_LADO || height > MAX_LADO || width * height > MAX_PIXELES) {
      throw new ErrorPreparar(`Mide ${width} × ${height} px: es demasiado grande (máximo 60 megapíxeles).`)
    }
    const { color, transparente } = muestra(imagen, width, height)
    const formato = (await sabeWebp()) ? 'image/webp' : transparente ? 'image/png' : 'image/jpeg'
    const extension = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[formato]
    const anchos = anchosPara(width)
    const archivos = []
    for (const [i, ancho] of anchos.entries()) {
      alPaso?.({ hecho: i, total: anchos.length })
      const alto = altoPara(ancho, width, height)
      const c = dibujar(imagen, width, height, ancho, alto)
      let blob
      for (const calidad of formato === 'image/png' ? [undefined] : CALIDADES) {
        blob = await aBlob(c, formato, calidad)
        if (blob.size <= MAX_BYTES_ARCHIVO) break
      }
      if (blob.size > MAX_BYTES_ARCHIVO) throw new ErrorPreparar(`El tamaño de ${ancho} px sigue pesando más de 4 MB. Prueba con una foto más ligera.`)
      archivos.push({ campo: campoDeAncho(ancho), blob, nombre: `${ancho}.${extension}` })
    }
    alPaso?.({ hecho: anchos.length, total: anchos.length })
    return {
      datos: { title, width, height, dominant_color: color },
      archivos,
      avisos: [],
      formato: extension.toUpperCase(),
    }
  } finally {
    imagen.close?.()
  }
}
