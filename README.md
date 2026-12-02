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
- `herramientas/portal.py`: abre `index.html` para editar el catálogo y lo vuelve a armar cifrado.
- `herramientas/receptor_apps_script.gs`: plantilla del receptor (portero de dispositivos y panel). Los valores secretos no están en este repositorio.
- `herramientas/pedidos_apps_script.gs`: crea los pedidos del portal directo en Holded, revisa las notas que salen de pedidos (envío, vencimiento, descuento, nota del vendedor) y da los datos de la bandeja de Mango. Ver `herramientas/PEDIDOS.md`.
