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

# Avisos al equipo — notificaciones a los vendedores (15 dic 2026)
- **Un solo lugar:** `config.json › avisos_equipo` = `[{ id, desde, hasta, titulo, texto }]` (hora con zona, `-04:00`). La app lo muestra cada vez que se abre, y el receptor manda la notificación al teléfono al llegar la hora `desde` (puede tardar hasta 5 min). Cada `id` sale una sola vez: para mandar otro aviso, otro `id`. El archivo es público: nada privado.
- **Receptor** (`avisos_apps_script.gs`): `avEquipo` corre con `avRevisar`. Teléfonos de vendedores en `AVV_<huella>`; texto por entregar en `AVM_<huella>`; ids enviados en `AV_EQ_HECHO`. Solo a dispositivos que siguen aprobados; nunca al almacén ni nada de administración. Mango recibe la confirmación «Aviso al equipo: … · Enviado a …».
- **App** (bloque `/*AVISO-EQUIPO*/`): tarjeta «Recibe los avisos de administración» en el catálogo y «Avisos en este teléfono» en el perfil. No aparece mientras el receptor no tenga la versión nueva (`avvclave`). En iPhone, solo desde el ícono de la pantalla de inicio. Cerrar sesión da de baja el teléfono.
- **Arreglo del mismo día:** el disparador de 5 min pasa un objeto como primer dato y `avRevisar` lo tomaba como «silencio»: marcaba la novedad como vista sin avisar. Ahora compara con `true`.
- **Instalar:** reemplazar el archivo «avisos» en Apps Script y publicar una versión nueva. No hay que correr `avInstalar`.

## «Hoy en el almacén» y «Emerson ya llegó» (16 dic 2026)
- **Mañana va Emerson:** cuando administración lo dice, se agrega EN ESE MOMENTO una entrada a `config.json › avisos_equipo` con `desde` = ahora y `hasta` = medianoche de ese mismo día (id único, p. ej. `emerson-va-2026-12-17`; título «Emerson va mañana al almacén», texto con la fecha). NO se programa nada a las 7:00 del día de la visita: ese día el único aviso es «Ya llegué», que da Emerson.
- **Ya llegó:** en su inicio (`#despachos`) el almacén toca «YA LLEGUÉ», confirma («los vendedores recibirán una notificación») y tiene 90 s (`AV_GRACIA`) para «DESHACER»: antes de que salga, deshacer no avisa a nadie. Pasada la gracia, el receptor (`avAlmEnvia`, desde `avalm estado` o desde `avRevisar` cada 5 min) manda un solo push al día a los vendedores (id `alm-AAAA-MM-DD`, nunca al almacén) y a los vendedores con la app abierta les sale el banner. Receptor `avalm` (`m=aqui|fuera|estado`, estado en `AV_ALM`). Carga: los vendedores consultan cada 5 min solo con la app abierta, de 6:00 a 20:00, y dejan de consultar el día que ven la llegada.
- **Prueba de ADMIN:** ADMIN › Hoy › «Ver como Emerson (prueba)». Como admin no avisa a nadie (el receptor rechaza `aqui/fuera` del admin).

## Cada aviso abre su pantalla (23 dic 2026)
- Tocar una notificación (o el cartel de arriba) lleva a lo que pide atención, no a la última pestaña vista: cobros → Cobros (Por registrar, Efectivo o Con diferencia, según el cobro), pedidos y stock → Pedidos, presupuestos, facturas, retenciones, devoluciones y garantías, «No alcanza» → Cambios, diferencias de inventario, dispositivo nuevo → Equipo. Lo que no tiene pantalla propia → Hoy.
- El destino sale del título con `avDest`, **duplicada** en `fuente/app.js` y `fuente/sw.js` (la prueba exige que sean iguales). Si se agrega un aviso nuevo en un `.gs`, agregar su título ahí y en `prueba_avisos.js`.
- Llegan juntas varias novedades: sale una notificación por pantalla. Con un solo aviso se busca su tarjeta y se señala.
- App cerrada o dormida: el destino queda en la Cache «ntx-ir» (vale 2 min, una vez) y `avIrPend` lo lee al abrir. Con algo a medio llenar no se mueve la pantalla: sale un cartel.
- No cambia Apps Script. Pruebas: `prueba_avisos.js` y `pruebas_e2e/prueba_aviso_destino.py` (`--chrome` usa el Chrome instalado; `--todos` la versión para todos).

## Alcance del equipo (23 dic 2026)
- **Confirmación** «Aviso al equipo: …»: dice a quién se envió y «No les llegó: …» con el motivo (nunca han entrado, avisos sin activar, bloqueados, sin teléfono aprobado, falló el envío). Al tocarla abre Equipo.
- **Equipo** (ADMIN › Hoy): último aviso (a quién salió, a quién no, quién tocó «Entendido»); por teléfono, avisos activos y si la app está al día; orden: quien pide entrar, luego los que llevan más tiempo sin entrar, administración al final. Horas de Caracas.
- **Receptor:** `avvisto` (avisos) guarda último uso y versión en `EST_<tag>` (`visto`, `ver`) y los leídos en `AV_EQ_REG` (últimos 4 avisos). `f3Equipo` (fase3) lo entrega con `nv:1`. Sin los archivos nuevos, la app se ve como antes.
- **App:** `eqPing` al abrir, al volver (máx. una vez por hora) y con «Entendido». No usa Holded. Prueba: `pruebas_e2e/prueba_equipo_alcance.py --chrome`.
