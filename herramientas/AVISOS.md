# Avisos de administración — notificaciones al teléfono de Mango (2 dic 2026)

> **Nota (4 dic 2026):** el código de la página ya no se arma con `portal.py` ni `aplicar_*.py`: vive en claro en `fuente/app.js` y `fuente/app.html` (el de cada `*_pagina.js` está en el bloque marcado del mismo nombre) y se publica con `herramientas/armar.py`. Las cuentas de la empresa (`CB_CTAS`) llegan cifradas en `datos.json` (campo `ctas`). Ver el README.

Pedido de Mango: que el portal le avise, con un tono suave, cada vez que pase algo que pide su atención y que antes solo veía abriendo ADMIN.

## Qué avisa
Lo que cuenta la insignia de ADMIN, más los dispositivos nuevos. Nunca lo que hizo Mango mismo (tag `rm`, cobros de origen `admin`).
- Pedido o presupuesto nuevo de un vendedor (hoja «Pedidos»); pedido que quedó «por revisar».
- Cobro anotado por un vendedor (hoja «Cobros»; un pago para varias notas = un aviso); descuento de contado «por aprobar»; vendedor que avisa una diferencia.
- Solicitud de factura fiscal pendiente; comprobante de retención sin recibir.
- Nota con stock por corregir («Revisión notas», avisos `STOCK:` sin revisar).
- Vendedor que pide entrar desde otro dispositivo (la aprobación sigue por correo).
Ventana: lo de los últimos 3 días. Lo ya avisado queda en `AV_VISTOS` (huellas de 10 caracteres).

## Piezas
- `avisos_apps_script.gs` (archivo «avisos» del proyecto del receptor, sin secretos). `avRevisar` cada 5 min; `avPronto` (llamado desde `pdRuta` cuando llega un pedido, cobro, solicitud de factura o aviso de diferencia) revisa en ~1 min con un disparador de una sola vez (`avProntoCorre`). Avisos numerados en `AV_LOG` (últimos 25) y `AV_SEC`; teléfonos en `AV_SUBS` (máx. 6).
- Web Push con VAPID ES256 hecho a mano con BigInt (RFC 6979; probado contra los vectores del RFC y verificado con node). El push va **sin contenido**: el service worker pide el texto con `?a=avlist&e=<huella del endpoint>` (cada teléfono recibe lo suyo una vez). Llaves en `AV_PRIV`/`AV_PUB` (se crean solas). 404/410 borra el teléfono.
- `sw.js` (raíz del sitio, sin manejador de fetch: no toca la carga del portal). Con la app abierta y a la vista no muestra notificación (salvo iPhone, que la exige): le avisa a la página.
- `avisos_pagina.js/.css` + `aplicar_avisos.py` (después de `aplicar_factura.py`): cabecera en ADMIN «Activar avisos en este teléfono» / Probar / Apagar; con la app abierta pregunta `?a=avlist&k=ADMIN&d=<n>` cada minuto (y al volver a la app, y cuando llega un push): tono suave de dos notas (Web Audio, bajito), aviso arriba que lleva a ADMIN, y refresca la bandeja. Lo de hace más de 10 min solo se muestra, no suena.
- El sonido de la notificación con la app cerrada lo pone el teléfono: Android › Ajustes › Notificaciones › NTX (el portal instalado) › Sonido. En iPhone suena el tono de notificación del sistema y el portal tiene que estar agregado a la pantalla de inicio.

## Instalación (Mango, en script.google.com)
1. Archivo nuevo «avisos» → pegar `avisos_apps_script.gs`.
2. Reemplazar el archivo de pedidos por el `pedidos_apps_script.gs` nuevo (solo cambian las 2 primeras líneas de `pdRuta`).
3. Ejecutar `avInstalar` una vez (manda el correo «avisos instalados»).
4. Implementar › Gestionar implementaciones › editar › Versión nueva › Implementar.
5. En el teléfono: portal › ADMIN › «Activar avisos en este teléfono» › Permitir › Probar.

Prueba: `node herramientas/pruebas_pagina/prueba_avisos.js`.
