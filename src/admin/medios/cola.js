// Cola de subida de la biblioteca de medios (especificación §3.10).
// JavaScript puro, sin React: lo usa la pantalla Medios y se prueba sin
// navegador (tests/web/medios-cola.test.js).
//
// Se pueden soltar muchas fotos a la vez: se preparan y se suben DE UNA EN UNA
// (preparar una foto grande usa mucha memoria), en el orden en que llegan.
// Cada una pasa por: 'esperando' → 'preparando' → 'subiendo' → 'lista' o 'error'.
// Un error en una no para las demás.

export const FASES_SUBIDA = ['esperando', 'preparando', 'subiendo', 'lista', 'error']

let contador = 0

/** Formulario de la subida a partir de lo que devuelve prepararArchivo(). */
export function formularioSubida(preparado) {
  const f = new FormData()
  f.append('datos', JSON.stringify(preparado.datos))
  for (const a of preparado.archivos) f.append(a.campo, a.blob, a.nombre)
  return f
}

/**
 * @param {object} o
 * @param {(file: File, o: { alPaso: Function }) => Promise<object>} o.preparar   prepararArchivo (src/admin/medios/preparar.js)
 * @param {(form: FormData) => Promise<{ medio: object }>} o.subir                 cliente.subir('/media', form)
 * @param {(elementos: object[]) => void} [o.alCambiar]                             cada vez que cambia algo
 * @param {(medio: object) => void} [o.alSubir]                                     cada imagen que queda subida
 */
export function crearCola({ preparar, subir, alCambiar, alSubir }) {
  let elementos = []
  let trabajando = false

  const avisar = () => alCambiar?.(elementos.map((e) => ({ ...e })))
  const cambiar = (id, cambios) => {
    elementos = elementos.map((e) => (e.id === id ? { ...e, ...cambios } : e))
    avisar()
  }

  async function siguiente() {
    if (trabajando) return
    trabajando = true
    try {
      for (;;) {
        const e = elementos.find((x) => x.fase === 'esperando')
        if (!e) break
        const archivo = e.archivo
        try {
          cambiar(e.id, { fase: 'preparando', hecho: 0, total: 0 })
          const preparado = await preparar(archivo, { alPaso: ({ hecho, total }) => cambiar(e.id, { hecho, total }) })
          cambiar(e.id, { fase: 'subiendo', avisos: preparado.avisos ?? [], formato: preparado.formato ?? null })
          const r = await subir(formularioSubida(preparado))
          cambiar(e.id, { fase: 'lista', medio: r.medio, archivo: null })
          alSubir?.(r.medio)
        } catch (error) {
          cambiar(e.id, { fase: 'error', mensaje: mensajeDe(error), archivo: null })
        }
      }
    } finally {
      trabajando = false
    }
  }

  return {
    /** Añade archivos (FileList o lista) y empieza a subirlos. */
    anadir(archivos) {
      const nuevos = [...archivos].map((archivo) => ({
        id: `s${++contador}`, nombre: archivo.name || 'imagen', bytes: archivo.size ?? 0, fase: 'esperando',
        hecho: 0, total: 0, mensaje: null, avisos: [], medio: null, archivo,
      }))
      if (!nuevos.length) return
      elementos = [...elementos, ...nuevos]
      avisar()
      siguiente()
    },
    /** Quita de la lista las que ya han terminado (listas o con error). */
    limpiar() {
      elementos = elementos.filter((e) => e.fase !== 'lista' && e.fase !== 'error')
      avisar()
    },
    get elementos() { return elementos },
    get ocupada() { return elementos.some((e) => e.fase === 'esperando' || e.fase === 'preparando' || e.fase === 'subiendo') },
  }
}

/** Mensaje de un error para la lista de subidas. */
export function mensajeDe(error) {
  // Errores de validación de la API: el primero que diga algo concreto.
  const concreto = error?.errores?.find?.((x) => x && typeof x.mensaje === 'string')
  if (concreto) return concreto.mensaje
  return error?.message || 'No se ha podido subir.'
}

/** Texto de la fase de cada subida. */
export function textoFase(e) {
  if (e.fase === 'esperando') return 'En espera'
  if (e.fase === 'preparando') return e.total ? `Creando tamaños · ${Math.min(e.hecho + 1, e.total)} de ${e.total}` : 'Abriendo la imagen…'
  if (e.fase === 'subiendo') return 'Subiendo…'
  if (e.fase === 'lista') {
    const v = e.medio?.variants ?? []
    const total = v.reduce((t, x) => t + (x.bytes ?? 0), 0)
    const kb = total < 1024 * 1024 ? `${Math.max(1, Math.round(total / 1024))} KB` : `${(total / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
    return e.medio?.kind === 'svg' ? `Lista · SVG saneado, ${kb}` : `Lista · ${v.length} ${v.length === 1 ? 'tamaño' : 'tamaños'}, ${kb} en total`
  }
  return e.mensaje ?? 'No se ha podido subir.'
}
