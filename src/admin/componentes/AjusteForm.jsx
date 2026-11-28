// Formulario de una clave de Ajustes (site_settings): general, contacto, SEO,
// módulos, formulario, consentimiento, newsletter, legal o interfaz.
import FormularioGuardable from './FormularioGuardable.jsx'
import { AJUSTES } from '../../shared/modelos.js'

/** Para el título de «Cambiar imagen»: «Ajustes › SEO global». */
const TITULOS = { seo: 'Ajustes › SEO global', marca: 'Marca › Logos y favicon' }

/**
 * @param {object} p
 * @param {string} p.clave
 * @param {Record<string, { value: object|null, updated_at: string|null }>} p.ajustes  respuesta de GET /ajustes
 * @param {(clave: string, r: object) => void} p.alGuardar
 */
export default function AjusteForm({ clave, ajustes, alGuardar, alRecargar, referencias }) {
  const a = ajustes[clave] ?? { value: null, updated_at: null }
  return (
    <FormularioGuardable
      campos={AJUSTES[clave]}
      valor={a.value ?? {}}
      version={a.updated_at}
      ruta={`/ajustes/${clave}`}
      modo="ajuste"
      referencias={referencias}
      contexto={{ uso: clave === 'seo' ? 'seo' : undefined, donde: TITULOS[clave] }}
      alRecargar={alRecargar}
      alGuardar={(r) => alGuardar(clave, r)}
    />
  )
}

/** Actualiza la respuesta de GET /ajustes con lo que devuelve PUT /ajustes/:clave. */
export const conAjuste = (datos, clave, r) => ({ ...datos, ajustes: { ...datos.ajustes, [clave]: { value: r.value, updated_at: r.updated_at } } })
