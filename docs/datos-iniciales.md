# Datos iniciales (seed/)

Lo que `npm run db:reset` mete en la base de datos local. Se edita en `seed/datos/` y se comprueba con `npm test`.

## Páginas

```
Inicio                         /                    textos del modelo
Stands                         /stands              textos del modelo
  6 subservicios               /stands/…            lorem ipsum (títulos del modelo)
Retail                         /retail              textos del modelo
  7 subservicios               /retail/…            lorem ipsum (títulos del modelo)
Escenografía                   /escenografia        lorem ipsum
Trabajos                       /trabajos            lorem ipsum
  Lumina, Natura Sens, Oasis   /trabajos/…          trabajos de ejemplo, lorem ipsum
Nosotros                       /nosotros            lorem ipsum
Contacto                       /contacto            formulario
Blog                           /blog                sin artículos
```

Bloques globales: Menú, Pie, CTA de contacto, Cifras, Logos de clientes y Presupuesto.

## Suposiciones (pendientes de confirmar con Outstand)

- **Retail** es un **servicio** del menú, como Stands (así aparece en el menú del modelo), con la composición de la maqueta de «subservicio». Sus 7 subpáginas son las de la lista del final de la maqueta (Diseño de tiendas, Pop-up stores…).
- **Presupuesto**: un único bloque global con el título «Solicita un presupuesto», como en Inicio. En las maquetas de Stands y Retail no lleva título; si lo quieren así, se quita el título del bloque.
- **CTA de Retail**: su texto es distinto («Transformamos espacios de manera fácil…»), así que es una sección propia y no el bloque global.
- **Cifras**: la tercera cifra es «[CIFRA]» (en la maqueta se repetía «+100»).
- **Conservación de los mensajes**: 12 meses provisionales.
- **Textos legales**: de relleno, con los marcadores `{{titulares}}`, `{{correo}}`, `{{tabla_cookies}}` y `{{fecha_actualizacion}}`. Los titulares (nombre, NIF y domicilio) no se cargan: se introducen en el panel.
- **Fotos**: las del modelo, provisionales. Se cambiarán desde el panel (fase 3).
- **Lista de servicios de Inicio** («Marcas que permanecen en la memoria»): centrada y con el título en mayúsculas, como en el modelo aprobado (fase 2, parte 1; antes estaba alineada a la izquierda).
- Como «Pop-up stores» ya viene en los datos iniciales, la prueba de la fase 3 (crear un subservicio desde el panel) se hará con otro nombre.

## Notas técnicas

- Los ids de los datos iniciales son fijos (`pag_inicio`, `blq_cifras`…) y todo se inserta con `INSERT OR IGNORE`. Por eso `npm run db:datos` se puede repetir sin duplicar nada ni pisar lo que se haya editado.
- Las fotos están en `seed/medios/<nombre>/<ancho>.webp` y su ficha en `seed/medios/medios.json`. Se suben al R2 local con las claves `media/<id>/<ancho>.webp`.
- La identidad de desarrollo (`DEV_ADMIN_EMAIL` de `.dev.vars`) se añade a `admins` al cargar los datos.
