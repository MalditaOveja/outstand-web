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
  manual: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5" /><path d="M9 8h6" /></>,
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

// Iconos de los controles del panel (fase 3, parte 5b). Siempre decorativos:
// el nombre va en el botón (texto visible o aria-label).
const UI = {
  riel: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /><path d="M13 10l2 2-2 2" /></>,
  riel_plegar: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /><path d="M15 10l-2 2 2 2" /></>,
  ojo: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  ojo_no: <><path d="M3 3l18 18" /><path d="M10.6 5.1A10 10 0 0 1 22 12s-1.2 2.1-3.4 4M6.3 6.3C3.6 8 2 12 2 12s4 7 10 7c1.7 0 3.2-.5 4.5-1.2" /></>,
  mas3: <><circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" /></>,
  mas: <path d="M12 5v14M5 12h14" />,
  copiar: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  enviar: <><path d="M5 12h12M13 6l6 6-6 6" /><path d="M4 5v14" /></>,
  arriba: <path d="M12 19V5M6 11l6-6 6 6" />,
  abajo: <path d="M12 5v14M6 13l6 6 6-6" />,
  papelera: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  restablecer: <><path d="M4 12a8 8 0 1 0 8-8 8 8 0 0 0-6 2.7" /><path d="M4 4v5h5" /></>,
  desplegar: <path d="M6 9l6 6 6-6" />,
  escritorio: <><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></>,
  tableta: <><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M11 18h2" /></>,
  movil: <><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>,
  refrescar: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  fuera: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  cerrar: <path d="M6 6l12 12M18 6L6 18" />,
  aviso: <><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18v.5" /></>,
  ok: <path d="M5 12l5 5 9-10" />,
  // Manual (fase 3, parte 6).
  lupa: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>,
  reloj: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  manual: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 21V5" /><path d="M9 8h6" /></>,
  // Publicar (fase 4).
  publicar: <><path d="M12 19V6" /><path d="M6 11l6-6 6 6" /><path d="M5 21h14" /></>,
  bloqueo: <><circle cx="12" cy="12" r="9" /><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" /></>,
  flecha: <path d="M5 12h14M13 6l6 6-6 6" />,
  candado: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  lapiz: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></>,
}

/** Icono de un control. */
export function Icono({ nombre, tam = 20, className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width={tam} height={tam} fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {UI[nombre] ?? <circle cx="12" cy="12" r="8" />}
    </svg>
  )
}
