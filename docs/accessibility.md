# Accesibilidad del cliente web

El cliente apunta a WCAG 2.2 en el nivel AAA; el criterio de M16 exige el nivel AA. Las reglas para escribir una vista están en la sección [Accesibilidad del README](../README.md#accesibilidad). Este documento dice qué se revisa, cómo y qué falta ([#15](https://github.com/JAguilar4k/ArchivumParfums-Web/issues/15)).

## Revisión automática

Playwright abre cada vista contra la API simulada y axe-core busca violaciones de WCAG 2.0, 2.1 y 2.2 (A, AA y AAA) y de sus buenas prácticas. Corre en el job `Web` de cada pull request con `npm run test:e2e`, en los colores claros y en los oscuros.

| Vistas | Prueba | Anchos |
|---|---|---|
| Inicio, vitrina con filtros, detalle del perfume, carrito, iniciar sesión, crear cuenta, reserva, recomendador, paquetes, pago del paquete y tiendas de la plataforma | `e2e/accessibility.spec.ts` | 1280 y 390 px |
| Métodos de pago del pedido, con teclado | `e2e/checkout.spec.ts` | 1280 px |
| Ayuda, mis citas, mis pedidos, mis avisos, mi lista de espera y mis datos | `e2e/accountViews.spec.ts` | 1280 y 320 px |
| Panel: importar catálogo, vista previa de la importación, paquetes y paquetes vendidos | `e2e/accountViews.spec.ts` | 1280 y 320 px |
| Panel: pedidos, perfumes, botellas, servicios y horario, bloqueos, personal, datos y ajustes | `e2e/panel.spec.ts` | 1280 y 390 px |

Las mismas pruebas revisan que estas páginas no se desborden a 320 px de ancho, y que la vitrina con la letra más grande y el contraste alto no tenga hallazgos. Las pruebas de Vitest y de Playwright comprueban adónde va el foco al navegar, al abrir y cerrar un diálogo, al recibir un error y al desaparecer un botón.

## Idioma

`index.html` declara `lang="es"`. Los textos están en español, las fechas salen de `Intl.DateTimeFormat` y los montos en colones, sin decimales, de `Intl.NumberFormat`, los dos con `es-CR`.

## Hallazgos

Al sumar las vistas de la importación, axe encontró dos regiones con el mismo nombre en cada una (`landmark-unique`); la tabla lleva ahora su propio nombre. No quedan hallazgos automáticos.

## Pendiente

- Recorrido manual con un lector de pantalla (NVDA o VoiceOver): lo hace una persona del equipo y lo anota aquí con la fecha, el navegador y lo que encontró.
- Recorrido manual de todas las vistas solo con el teclado y con la página al 200 %.
- La agenda del personal ([#13](https://github.com/JAguilar4k/ArchivumParfums-Web/issues/13)), que todavía no tiene vista.
