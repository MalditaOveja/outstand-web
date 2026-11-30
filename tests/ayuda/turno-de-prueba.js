// Turno de edición en las pruebas de pantallas que no tratan del turno: los
// editores piden el turno al abrirse (src/admin/turno.js). Este envoltorio
// contesta esas peticiones como si el turno fuera siempre de esta pestaña y
// deja pasar todo lo demás al cliente de mentira de cada prueba, sin que las
// peticiones del turno cuenten en sus vi.fn().
const cache = new WeakMap()

/** Respuesta de la API del turno: siempre «tuyo». */
export function turnoTuyo(ruta, quien = { email: 'dev@outstand.local', nombre: 'Desarrollo' }) {
  const [, , tipo, id] = ruta.split('/')
  return {
    ok: true,
    turno: { recurso: `${tipo}:${id}`, tuyo: true, libre: false, de: quien, desde: '2030-03-04T10:42:00.000Z', misma_persona: true, pedido: null, esperando: false },
  }
}

const esTurno = (ruta) => typeof ruta === 'string' && ruta.startsWith('/turnos/')

/** El mismo cliente, con el turno siempre de esta pestaña (siempre el mismo objeto para el mismo cliente). */
export function conTurnoTuyo(cliente) {
  if (!cliente || typeof cliente !== 'object') return cliente
  if (cache.has(cliente)) return cache.get(cliente)
  const llamadas = []
  const responder = (metodo) => (ruta, ...resto) => {
    if (esTurno(ruta)) { llamadas.push([metodo, ruta, ...resto]); return Promise.resolve(turnoTuyo(ruta)) }
    return cliente[metodo.toLowerCase() === 'delete' ? 'del' : metodo.toLowerCase()](ruta, ...resto)
  }
  const envuelto = new Proxy(cliente, {
    get(objetivo, prop) {
      if (prop === 'put') return responder('put')
      if (prop === 'post') return responder('post')
      if (prop === 'del') return responder('del')
      if (prop === 'alSalir') return (metodo, ruta, cuerpo) => { llamadas.push([metodo, ruta, cuerpo]); return Promise.resolve(turnoTuyo(ruta)) }
      if (prop === 'llamadasTurno') return llamadas
      return objetivo[prop]
    },
  })
  cache.set(cliente, envuelto)
  return envuelto
}
