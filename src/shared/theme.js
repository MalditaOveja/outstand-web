// Colores automáticos según el fondo (especificación §4.2) y contraste WCAG.
// JavaScript puro, sin dependencias: lo usan la web, la vista previa del panel,
// la pestaña Marca (fase 6) y el build. Así, el mismo cálculo da el mismo
// resultado en todas partes.
//
// Las administradoras solo eligen el FONDO de cada sección (§4.1). El color
// del texto, de los enlaces, de los botones y del foco se calcula aquí a
// partir de los 10 colores de Marca (tabla brand_tokens).

/** Los 10 colores de Marca con sus valores originales (los mismos que la migración y los tokens DTCG). */
export const TOKENS_POR_DEFECTO = Object.freeze({
  fondo: '#F9FCF6', // surface.100
  blanco: '#FFFFFF', // surface.50
  texto: '#171915', // surface.800
  oscuro: '#15170B', // surface.900
  gris_oscuro: '#242424', // accent.800
  lima: '#99FF00', // primary.500
  naranja: '#FF6B42', // secondary.400
  naranja_enlace: '#F3633B', // secondary.500
  texto_secundario: '#595959', // accent.500
  texto_pie: '#B8B8B8', // accent.300
})

/** Ruta de cada color en el archivo DTCG de Outstand (columna dtcg_path). */
export const RUTAS_DTCG = Object.freeze({
  fondo: 'colors.surface.100',
  blanco: 'colors.surface.50',
  texto: 'colors.surface.800',
  oscuro: 'colors.surface.900',
  gris_oscuro: 'colors.accent.800',
  lima: 'colors.primary.500',
  naranja: 'colors.secondary.400',
  naranja_enlace: 'colors.secondary.500',
  texto_secundario: 'colors.accent.500',
  texto_pie: 'colors.accent.300',
})

/** Fondos que se pueden elegir en una sección (§4.1), en el orden del panel. */
export const FONDOS = ['fondo', 'blanco', 'lima', 'naranja', 'oscuro', 'gris_oscuro']

/** Mínimos de WCAG 2.2 AA. */
export const MINIMOS = Object.freeze({
  texto: 4.5, // texto normal
  grande: 3, // texto grande (≥ 24 px, o ≥ 18,7 px en negrita)
  interfaz: 3, // botones, foco y otros elementos gráficos
})

/** Límites del oscurecimiento de las píldoras con imagen (§4.2). */
export const OSCURECIMIENTO = Object.freeze({ min: 0.35, max: 0.75 })

const RE_HEX = /^#?([0-9a-f]{6})$/i

/** '#99ff00' → [153, 255, 0]. Lanza un error si no es un color hexadecimal de 6 cifras. */
export function hexARgb(hex) {
  const m = RE_HEX.exec(String(hex ?? '').trim())
  if (!m) throw new Error(`Color no válido: ${hex}`)
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** [153, 255, 0] → '#99FF00'. */
export function rgbAHex([r, g, b]) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase()
}

const lineal = (v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Luminancia relativa de WCAG (0 = negro, 1 = blanco). */
export function luminancia(hex) {
  const [r, g, b] = hexARgb(hex)
  return 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b)
}

/** Contraste de WCAG entre dos colores: de 1 a 21. */
export function contraste(a, b) {
  const la = luminancia(a)
  const lb = luminancia(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Contraste con un decimal y coma, como lo lee una persona: 3.0526 → «3,05» (dos decimales si hace falta). */
export function formatearContraste(valor) {
  if (valor >= 10) return valor.toFixed(1).replace('.', ',')
  return valor.toFixed(2).replace(/\.?0+$/, '').replace('.', ',')
}

/** Los tokens completos: los que faltan o no son válidos, con su valor original. */
export function completarTokens(tokens = {}) {
  const r = {}
  for (const [clave, original] of Object.entries(TOKENS_POR_DEFECTO)) {
    const v = tokens[clave]
    r[clave] = typeof v === 'string' && RE_HEX.test(v) ? `#${RE_HEX.exec(v)[1].toUpperCase()}` : original
  }
  return r
}

/** De dos colores, el que más contraste tiene con el fondo (en caso de empate, el primero). */
function mejor(fondo, a, b) {
  return contraste(a, fondo) >= contraste(b, fondo) ? a : b
}

/**
 * Colores de una sección según su fondo (§4.2).
 * @param {string} fondo  clave de FONDOS (o cualquier token de color)
 * @param {object} [tokens]  los colores de Marca; los que falten, con su valor original
 */
export function coloresDeFondo(fondo, tokens = {}) {
  const t = completarTokens(tokens)
  const bg = t[fondo] ?? t.fondo

  // Texto: de «texto» (oscuro) y «fondo» (claro), el que más contraste tenga.
  const texto = mejor(bg, t.texto, t.fondo)
  const oscuro = texto !== t.texto // fondo oscuro: el texto es el claro

  // Texto secundario: gris en claros, gris del pie en oscuros, si llegan a 4,5:1.
  const candidatoSecundario = oscuro ? t.texto_pie : t.texto_secundario
  const textoSecundario = contraste(candidatoSecundario, bg) >= MINIMOS.texto ? candidatoSecundario : texto

  // Enlaces grandes (≥ 24 px): naranja de enlaces si llega a 3:1; si no, el texto subrayado.
  const naranjaVale = contraste(t.naranja_enlace, bg) >= MINIMOS.grande
  const enlaceGrande = naranjaVale ? t.naranja_enlace : texto

  // Botón: gris oscuro con texto claro si destaca del fondo (≥ 3:1); si no, lima con texto oscuro.
  const grisVale = contraste(t.gris_oscuro, bg) >= MINIMOS.interfaz
  const botonFondo = grisVale ? t.gris_oscuro : t.lima
  const botonTexto = mejor(botonFondo, t.blanco, t.texto)

  // Foco del teclado: el color del texto en fondos claros, lima en oscuros (si se ve).
  const foco = oscuro && contraste(t.lima, bg) >= MINIMOS.interfaz ? t.lima : texto

  // Acento (correo del pie): lima en oscuros si llega a 4,5:1; si no, el texto.
  const acento = oscuro && contraste(t.lima, bg) >= MINIMOS.texto ? t.lima : texto

  return {
    fondo: bg,
    oscuro,
    texto,
    texto_secundario: textoSecundario,
    enlace_grande: enlaceGrande,
    enlace_grande_subrayado: !naranjaVale,
    enlace_parrafo: texto, // siempre subrayado (el naranja no llega a 4,5:1 en claros)
    boton_fondo: botonFondo,
    boton_texto: botonTexto,
    foco,
    acento,
    // Líneas separadoras de las listas de enlaces medianas (decorativas).
    linea: oscuro ? t.texto_secundario : t.texto_pie,
    contrastes: {
      texto: contraste(texto, bg),
      texto_secundario: contraste(textoSecundario, bg),
      enlace_grande: contraste(enlaceGrande, bg),
      boton: contraste(botonFondo, bg),
      boton_texto: contraste(botonTexto, botonFondo),
      foco: contraste(foco, bg),
    },
  }
}

/** Los colores de los 6 fondos: { fondo: {…}, blanco: {…}, … }. */
export function tema(tokens = {}) {
  return Object.fromEntries(FONDOS.map((f) => [f, coloresDeFondo(f, tokens)]))
}

/**
 * Revisión de contraste de los 6 fondos (pestaña Marca, §4.3, y revisión
 * antes de publicar, §8.4). Devuelve las combinaciones que quedan por debajo
 * del mínimo AUN aplicando la alternativa automática. Vacío = todo bien.
 * @returns {Array<{ fondo: string, elemento: string, contraste: number, minimo: number, mensaje: string }>}
 */
export function revisarContraste(tokens = {}) {
  const NOMBRES = { fondo: 'Fondo', blanco: 'Blanco', lima: 'Lima', naranja: 'Naranja', oscuro: 'Oscuro', gris_oscuro: 'Gris oscuro' }
  const ELEMENTOS = [
    ['texto', 'El texto', MINIMOS.texto],
    ['texto_secundario', 'El texto secundario', MINIMOS.texto],
    ['enlace_grande', 'Los enlaces grandes', MINIMOS.grande],
    ['boton', 'El botón', MINIMOS.interfaz],
    ['boton_texto', 'El texto del botón', MINIMOS.texto],
    ['foco', 'El foco del teclado', MINIMOS.interfaz],
  ]
  const avisos = []
  for (const f of FONDOS) {
    const c = coloresDeFondo(f, tokens).contrastes
    for (const [clave, nombre, minimo] of ELEMENTOS) {
      if (c[clave] + 1e-9 < minimo) {
        avisos.push({
          fondo: f, elemento: clave, contraste: c[clave], minimo,
          mensaje: `${nombre} sobre ${NOMBRES[f]} queda en ${formatearContraste(c[clave])}:1; el mínimo es ${formatearContraste(minimo)}:1.`,
        })
      }
    }
  }
  return avisos
}

/**
 * Oscurecimiento de la foto de una píldora (§4.2): la capa negra mínima, entre
 * el 35 % y el 75 %, para que el texto blanco llegue a 4,5:1 sobre el color
 * dominante de la foto. Sin color dominante se supone una foto blanca (el peor caso).
 * @param {string | null | undefined} colorDominante
 * @param {string} [colorTexto]
 * @returns {number} opacidad de la capa negra, de 0,35 a 0,75
 */
export function oscurecimientoPildora(colorDominante, colorTexto = '#FFFFFF') {
  let base
  try { base = hexARgb(colorDominante) } catch { base = [255, 255, 255] }
  const oscurecer = (a) => rgbAHex(base.map((v) => v * (1 - a)))
  for (let p = Math.round(OSCURECIMIENTO.min * 100); p <= OSCURECIMIENTO.max * 100; p++) {
    const a = p / 100
    if (contraste(colorTexto, oscurecer(a)) >= MINIMOS.texto) return a
  }
  return OSCURECIMIENTO.max
}

/**
 * Hoja de estilos con los colores de Marca y las clases de cada fondo ya
 * calculadas (§8.5: <style id="marca">). Todo bajo `ambito` para no tocar el
 * panel. Cada clase .os-f-<fondo> pone su fondo, su texto y las variables que
 * usan los componentes (--os-tx, --os-en, --os-btn-bg…).
 * @param {object} [tokens]
 * @param {{ ambito?: string }} [opciones]
 */
export function cssMarca(tokens = {}, { ambito = '.os-site' } = {}) {
  const t = completarTokens(tokens)
  const variables = Object.entries(t).map(([k, v]) => `--os-c-${k.replace(/_/g, '-')}:${v}`).join(';')
  const reglas = [`${ambito}{${variables}}`]
  for (const f of FONDOS) {
    const c = coloresDeFondo(f, t)
    const v = [
      `--os-bg:${c.fondo}`,
      `--os-tx:${c.texto}`,
      `--os-tx2:${c.texto_secundario}`,
      `--os-en:${c.enlace_grande}`,
      `--os-en-deco:${c.enlace_grande_subrayado ? 'underline' : 'none'}`,
      `--os-en-p:${c.enlace_parrafo}`,
      `--os-btn-bg:${c.boton_fondo}`,
      `--os-btn-tx:${c.boton_texto}`,
      `--os-foco:${c.foco}`,
      `--os-acento:${c.acento}`,
      `--os-linea:${c.linea}`,
    ].join(';')
    // El fondo «fondo» es también el de toda la web.
    const selector = f === 'fondo' ? `${ambito},${ambito} .os-f-fondo` : `${ambito} .os-f-${f.replace(/_/g, '-')}`
    reglas.push(`${selector}{${v};background-color:var(--os-bg);color:var(--os-tx)}`)
  }
  return reglas.join('\n')
}

/** Clase CSS de un fondo: 'gris_oscuro' → 'os-f-gris-oscuro'. Fondos desconocidos → 'os-f-fondo'. */
export function claseFondo(fondo) {
  return `os-f-${(FONDOS.includes(fondo) ? fondo : 'fondo').replace(/_/g, '-')}`
}
