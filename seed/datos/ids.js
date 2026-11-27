// Identificadores fijos de los datos iniciales. Son fijos para que volver a
// cargar los datos no duplique nada (se usa INSERT OR IGNORE).
// Las páginas y bloques que se creen después desde el panel tendrán ids aleatorios.

export const PAG = {
  inicio: 'pag_inicio',
  stands: 'pag_stands',
  retail: 'pag_retail',
  escenografia: 'pag_escenografia',
  trabajos: 'pag_trabajos',
  nosotros: 'pag_nosotros',
  contacto: 'pag_contacto',
  blog: 'pag_blog',
}

export const BLQ = {
  cta: 'blq_cta_contacto',
  cifras: 'blq_cifras',
  logos: 'blq_logos',
  presupuesto: 'blq_presupuesto',
}
