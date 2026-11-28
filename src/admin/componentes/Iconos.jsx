// Iconos del menú lateral (se ve solo con iconos en el editor, para dar ancho
// a la vista previa: decisión 19). SVG de línea, sin librerías.
const TRAZOS = {
  inicio: <path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z" />,
  paginas: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  bloques: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></>,
  menu_pie: <><path d="M4 6h16M4 12h10M4 18h16" /></>,
  trabajos: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>,
  blog: <><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h4" /></>,
  medios: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 17l-6-6-9 9" /></>,
  marca: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" /></>,
  legal: <><path d="M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6z" /></>,
  cookies: <><circle cx="12" cy="12" r="9" /><circle cx="9" cy="10" r="1" /><circle cx="15" cy="14" r="1" /><circle cx="10" cy="15" r="1" /></>,
  idiomas: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  newsletter: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  mensajes: <><path d="M4 5h16v11H8l-4 4z" /></>,
  ajustes: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>,
  seguridad: <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /></>,
}

/** Icono de una pantalla del menú (decorativo: el nombre va en el enlace). */
export function IconoPantalla({ clave }) {
  return (
    <svg className="op-menu__icono" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {TRAZOS[clave] ?? <circle cx="12" cy="12" r="8" />}
    </svg>
  )
}
