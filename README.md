# Catálogo NTX

Catálogo de motores, aspas, bobinas, carboneras, conectores y relays NTX para vendedores (portal de ventas NTX). La página se genera automáticamente; no edites estos archivos a mano.

## Seguridad
- Todo el catálogo, los precios, el stock y los clientes van cifrados. Para abrirlos hacen falta el código del vendedor **y** una llave que solo entrega el receptor (Google Apps Script) a un dispositivo aprobado.
- El primer dispositivo de cada vendedor queda registrado solo. Cualquier otro queda esperando la aprobación de administración, que recibe un correo para aprobar o rechazar.
- La página muestra una marca de agua discreta con el nombre del vendedor y la ficha corta de su dispositivo.

## Herramientas
- `herramientas/refrescar_datos.py`: refresca `datos.json` desde Holded (tarea automática).
- `herramientas/cobranzas_pagina.js/.css` + `aplicar_cobranzas.py`: pestañas Cobranzas y ADMIN (bandeja de pedidos, presupuestos y facturas de Mango). Flujo: `portal.py abrir` → `aplicar_cobranzas.py plano.json V.json` (inyecta también las cuentas que reconoce el lector de capturas) → `aplicar_jalar.py` → `portal.py armar`.
- `ocr/`: lector de capturas de pago (Tesseract.js) que usa la pestaña Cobranzas en el teléfono del vendedor.
- `herramientas/aplicar_jalar.py`: agrega «jalar para actualizar» (se aplica sobre el plano antes de armar).
- `herramientas/aplicar_rif.py` + `rif_pagina.js/.css`: teléfono y foto del RIF del cliente nuevo en el pedido (después de `aplicar_jalar.py`). Ver `herramientas/PEDIDOS.md`.
- `herramientas/aplicar_factura.py` + `factura_pagina.js/.css`: casilla «Pedir factura fiscal» en el pedido (después de `aplicar_rif.py`). Ver `herramientas/PEDIDOS.md`.
- `herramientas/avisos_apps_script.gs` + `avisos_pagina.js/.css` + `aplicar_avisos.py` + `sw.js`: avisos al teléfono de Mango (tono suave y notificaciones push) cuando los vendedores mandan pedidos, cobros, solicitudes de factura, etc. Ver `herramientas/AVISOS.md`.
- `herramientas/aplicar_fase0.py` + `fase0_pagina.js/.css` + `fonts/Inter.woff2`: arreglos de la Fase 0 del dictamen de diseño (3 dic 2026): números en formato venezolano, total del pedido línea por línea como Holded, campos con borde visible, zona táctil de 44 px, «Enviado» en gris, íconos en vez de emoji, Inter local, hora de los datos, aviso «Actualizando…» bajo el título y número en el ícono de la app. Se aplica **al final** (después de `aplicar_avisos.py`) y se puede repetir.
- `herramientas/aplicar_fase1.py` + `fase1_pagina.js/.css` + `sw_sin_senal.js` (Fase 1 del dictamen, 3 dic 2026): pestañas Catálogo · Pedidos · Cobros · Admin, regreso arriba a la izquierda y botón atrás del teléfono en las subpantallas, perfil con «Cerrar sesión», búsqueda en todo el catálogo, rojo solo para lo principal, pedido enviado dentro de la app (cola sin señal) con su estado (receptor `?a=misped`), y abrir sin señal 24 h (portada: llave no exportable en el teléfono; `sw.js` guarda la app y los datos). Se aplica **después** de `aplicar_fase0.py`.
- `beta/`: versión de prueba de la Fase 1 (`/catalogo-ntx/beta/`, con `<base href="/catalogo-ntx/">` y su propio `beta/sw.js` = `sw.js` + `sw_sin_senal.js`). Para pasarla a todos: armar `index.html` con el mismo plano (sin la línea `<base>`), y `sw.js` = `sw.js` + `herramientas/sw_sin_senal.js`.
- `herramientas/portal.py`: abre `index.html` para editar el catálogo y lo vuelve a armar cifrado.
- `herramientas/receptor_apps_script.gs`: plantilla del receptor (portero de dispositivos y panel). Los valores secretos no están en este repositorio.
- `herramientas/pedidos_apps_script.gs`: crea los pedidos del portal directo en Holded, revisa las notas que salen de pedidos (envío, vencimiento, descuento, nota del vendedor) y da los datos de la bandeja de Mango. Ver `herramientas/PEDIDOS.md`.
