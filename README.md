# Catálogo NTX

Portal de ventas NTX para vendedores: catálogo de motores, aspas, bobinas, carboneras, conectores y relays, pedidos, cobros y administración. Se publica en GitHub Pages (`/catalogo-ntx/`).

## Seguridad: código en claro, datos cifrados (4 dic 2026)
- **El código de la app va en claro** (`app/`, `index.html`, `sw.js`). No lleva nada privado: ni precios, ni stock, ni clientes, ni cuentas.
- **Lo privado va en `datos.json`, cifrado por vendedor**: precios, stock, clientes, notas y cobros pendientes, cuentas de la empresa (las que reconoce el lector de capturas) y, solo en el paquete de Mango, la llave de administración. Para abrir su paquete hacen falta el código del vendedor **y** una llave que solo entrega el receptor (Google Apps Script) a un dispositivo aprobado.
- El primer dispositivo de cada vendedor queda registrado solo. Cualquier otro queda esperando la aprobación de administración, que recibe un correo para aprobar o rechazar.
- Sin señal: al entrar con conexión se guarda en el teléfono una llave que no se puede copiar (dura 24 h) y la app con los últimos datos; sin conexión abre con eso. Si el receptor dice que el dispositivo ya no está autorizado, o el vendedor cierra sesión, la llave se borra.
- La página muestra una marca de agua discreta con el nombre del vendedor y la ficha corta de su dispositivo.
- El receptor revisa el código o la llave de administración en cada pedido, cobro o consulta; no depende de que el código de la app sea secreto.

## Dónde está cada cosa
- `fuente/`: **lo que se edita**.
  - `app.html` (pantallas y estilos) y `app.js` (catálogo, pedido, Mis pedidos, Cobros, Admin, avisos). El `app.js` está ordenado por bloques marcados (`/*COBRANZAS*/ … /*FIN-COBRANZAS*/`, `/*RIF*/`, `/*JALAR*/`, `/*AVISOS*/`, `/*FASE0*/`, `/*FASE1*/`, …).
  - `portada_cabeza.html` + `portada_script.html`: portada de acceso (código del vendedor, aprobación del dispositivo, abrir sin señal).
  - `sw.js`: service worker (avisos push de Mango y abrir sin señal).
- `herramientas/armar.py`: publica desde `fuente/`. No necesita ningún secreto.
  - `python3 herramientas/armar.py --beta` → versión de prueba en `/catalogo-ntx/beta/` (`beta/index.html`, `beta/app/`, `beta/sw.js`). Usa los mismos `datos.json`, fotos y letras.
  - `python3 herramientas/armar.py` → para todos (`index.html`, `app/`, `sw.js`). Cada publicación cambia la versión (`?v=…`) del código, y los teléfonos bajan la nueva al abrir con señal.
- `herramientas/publicar_catalogo.py`: publica un catálogo PDF aprobado (copia el PDF, lee páginas, peso y fecha, y arma todo). `--verificar` comprueba que la app diga lo mismo que los PDF.
- `herramientas/refrescar_datos.py`: refresca `datos.json` desde Holded (tarea automática, dos veces al día). Conserva las cuentas de la empresa del `datos.json` anterior; si cambia una cuenta: actualizar `datos/vendedores_ext` del artefacto «Pedidos NTX» y correr con `--solo-cuentas` (no llama a Holded).
- Agregar un vendedor: añadirlo a `vendedores_ext`, correr `refrescar_datos.py` (su paquete aparece en `datos.json`) y que Mango pegue la nueva línea `VENDEDORES` en el receptor de Apps Script y publique una nueva versión. Ya no hace falta rearmar la página.
- `herramientas/*_apps_script.gs`: receptor de Apps Script (portero de dispositivos, pedidos directo a Holded, cobranzas y facturas, avisos, acceso). Los valores secretos no están en este repositorio. Ver `herramientas/PEDIDOS.md`, `COBRANZAS.md`, `AVISOS.md` y `ACCESO.md` (aprobación de dispositivos y aviso al vendedor).
- `ocr/`: lector de capturas de pago (Tesseract.js) que usa la pestaña Cobros. `ocr/partes/`: los archivos grandes en pedazos de 256 KB, para bajarlos con señal débil (`herramientas/ocr_partes.py`).
- Pruebas: `node herramientas/pruebas_pagina/prueba_*.js` (desde esa carpeta) y `node herramientas/*_pruebas.js` (leen los bloques de `fuente/app.js` con `herramientas/fuente_bloque.js`).
- Prueba de extremo a extremo (entrar con y sin señal, pedido en cola, vendedores sin datos o bloqueados), con datos inventados: `herramientas/pruebas_e2e/` (ver su `LEEME.md`). Córrela antes de pasar una versión de prueba a todos.

## Historia
Hasta el 4 dic 2026 el catálogo completo (código y datos) iba cifrado dentro de `index.html` y se armaba con `portal.py abrir` → `aplicar_cobranzas.py` → `aplicar_jalar.py` → `aplicar_rif.py` → `aplicar_factura.py` → `aplicar_avisos.py` → `aplicar_fase0.py` → `aplicar_fase1.py` → `portal.py armar`. Esos archivos y las piezas `*_pagina.js/.css` quedaron en el historial de git; todo lo que hacían ya está en `fuente/app.js` y `fuente/app.html`. Donde los documentos de `herramientas/` nombran un `*_pagina.js`, el código está hoy en el bloque del mismo nombre de `fuente/app.js`.
