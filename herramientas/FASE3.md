# Fase 3 del portal (administración)

Receptor: `fase3_apps_script.gs` (archivo nuevo en el proyecto de Apps Script) + una línea en `pdRuta` de `pedidos_apps_script.gs`.
Pruebas: `node herramientas/fase3_pruebas.js` (receptor real con Holded y Google simulados) y el paso 2g/2h/2c2 de `pruebas_e2e`.

- **Hoy** (ADMIN): datos de `refrescar_datos.py` → campo `hoy` del paquete de `rm` (9:40, 12:40, 15:40 y 18:40). Comisiones sobre la base del mes (5 %), con las notas sin cobrar resaltadas.
- **Convertir en nota** (ADMIN › Pedidos): `?a=f3conv` usa la API v2 de Holded (`documents/convert`, salesorder → invoice), que deja la nota enlazada al pedido como al convertir en pantalla. Después corre `pdRevisarNotas` (envío del pedido para que baje el stock, vencimiento, descuento, nota del vendedor). No convierte si el pedido ya tiene nota, si es de CLIENTE NUEVO o si falta stock (conectores: 8 o menos = sin stock).
- **Imprimir** (`f3pdf`): PDF de Holded; el teléfono lo comparte (Imprimir está en la hoja de compartir).
- **Descuento BCV** (`f3bcv`): solo en notas BCV sin descuento; con pagos, solo si lo pagado no pasa del total con el ajuste. También sale en la tarjeta del cobro por registrar (ADMIN › Cobros, `data-ad="cbbcv"`). PUT con fecha, vencimiento, etiquetas y descripción (lección NE4244) y relectura.
- **Equipo** (ADMIN › Hoy › Equipo): dispositivos y solicitudes; aprobar usa `acDecidir` (avisa al vendedor).
- **Entregas de efectivo**: el vendedor arma la entrega en Cobros › Por entregar (hoja «Entregas efectivo»); administración la confirma en ADMIN › Cobros; las dos partes pueden compartir el acta (imagen).

La API v2 no acepta la clave V1 (403): hace falta una clave nueva de Holded (Configuración › API, con permisos de facturas y pedidos de venta) en la propiedad HOLDED_KEY_V2.

Instalar: pegar `fase3_apps_script.gs` como archivo nuevo, reemplazar `pedidos`, ejecutar una vez `probarHoldedV2` (solo lee) y publicar versión nueva.
