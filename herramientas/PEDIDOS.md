# Pedidos directo a Holded y bandeja de Mango — estado y contrato (nov 2026)

> **Nota (4 dic 2026):** el código de la página ya no se arma con `portal.py` ni `aplicar_*.py`: vive en claro en `fuente/app.js` y `fuente/app.html` (el de cada `*_pagina.js` está en el bloque marcado del mismo nombre) y se publica con `herramientas/armar.py`. Las cuentas de la empresa (`CB_CTAS`) llegan cifradas en `datos.json` (campo `ctas`). Ver el README.

Hecho y probado en seco contra Holded real (Opus): `pedidos_apps_script.gs` (archivo aparte del proyecto de Apps Script del receptor).
Hecho (21 nov 2026): las pantallas de la bandeja en la pestaña ADMIN del portal (`cobranzas_pagina.js/.css`, sección «administración»; abajo, «Pantallas»). La tarea horaria «Procesar pedidos NTX» ya está apagada.

## Qué cambió
- El receptor crea el pedido (`salesorder`) o presupuesto (`estimate`) en Holded **en el momento** en que el vendedor envía. Ya no hace falta la tarea horaria «Procesar pedidos NTX» (se apaga cuando Mango confirma la instalación).
- Reglas iguales a las de esa tarea: cliente tipo client; cartera = primera etiqueta del contacto igual al tag del vendedor (salvo `rm` y CLIENTE NUEVO); tarifa usd|bcv; descuento 0–15; código con precio; cantidad entera 1–999; conectores de 4 en 4 y con stock > 8; cantidad ≤ stock. Vencimiento 30 días si no es de contado. `notes` con «Pedido desde Pedidos NTX · Vendedor · TARIFA BCV · Pago de contado / Descuento · CLIENTE NUEVO · Nota · Ref <id>». `desc` visible con la nota del vendedor.
- Hoja «Pedidos» (en el libro de Cobranzas NTX): un registro por pedido del portal, con estado `holded` | `revisar` | `cola`. El mismo `id` no se duplica (recargar la pestaña no crea otro).
- El vendedor ve en la pestaña que se abre el número (SO… / E…) o el motivo. El correo a Mango ahora tiene asunto «NTX · Pedido SO260034 · cliente · vendedor» o «NTX · REVISAR pedido · …» (ya no empieza con «PEDIDO NTX»).
- `pdCiclo` (cada 10 min): reintenta la cola y revisa las notas que salieron de pedidos o presupuestos de los últimos 3–4 días (hoja «Revisión notas»; hasta el 1 dic 2026 también las del 16 nov en adelante, para arreglar NE4248, NE4254, NE4256, NE4258, NE4259 y NE4262):
  - **Envío**: en una nota que sale de un pedido, el stock solo baja con el envío del pedido (albarán W…). Si falta, lo envía solo (`POST documents/salesorder/<id>/shipbylines {lines:[{itemLinePosition, units}]}`), solo lo facturado.
  - **Piezas agregadas a la nota que no estaban en el pedido NO bajan del stock** (comprobado en el historial: NE4262 A612/MT1, NE4256 C251A/C128A). Se avisa por correo «stock por corregir» y en la bandeja; no se corrige solo.
  - Notas que salen de presupuestos bajan el stock solas (comprobado: NE4261, NE4254).
  - **Vencimiento**: 30 días; 3 si el pedido era de contado. Si la nota no está pagada y vence antes, se corrige (PUT con date, dueDate, discount, tags y desc, y se relee).
  - **Descuento**: si la nota tiene menos descuento que el pedido en las mismas piezas → «falta» (no se corrige: Mango imprime y luego aplica el global).
  - **Nota del vendedor**: si nombra códigos, comprueba que estén en la nota con esa cantidad; si no nombra códigos → «leer» (Mango la marca revisada).
  - CLIENTE NUEVO que sigue como CLIENTE NUEVO en la nota → aviso.
- Notas creadas por API (Claude, skill facturar-ntx) no tienen enlace con el pedido: se enlazan con la etiqueta del número de origen en minúsculas (`so260025`, `e260009`). Esas no necesitan envío (la nota por API baja el stock).

## Cliente nuevo: teléfono y foto del RIF (25 nov 2026)
- Portal (`rif_pagina.js/.css` + `aplicar_rif.py`, después de `aplicar_jalar.py`): con «Cliente nuevo» pide nombre, **teléfono** (10+ dígitos) y **foto del RIF** (cámara o galería; también PDF). Los tres son obligatorios, salvo que el vendedor marque la casilla **«El cliente ya existe en el sistema»** (decisión de Mango, 25 nov 2026: la cartera en Holded puede tener errores de asignación de vendedor). Con la casilla, el pedido lleva `ye:1`, no pide teléfono ni foto, y las notas dicen «EL VENDEDOR DICE QUE EL CLIENTE YA EXISTE (revisar ficha y vendedor asignado)». La foto se reduce en el teléfono (1400 px, JPEG) y queda en `localStorage` (`ntx-rif`; los pedidos en espera guardan la suya).
- El pedido (`?p=`) lleva `tl` (teléfono) y `rf:1`. Al tocar ENVIAR, la foto pasa a la cola `ntx-rif-cola` y sube por POST `{a:"rif", cod, d, x:{id del pedido, cn}, tipo, b64}`; sin señal se reintenta (al abrir la página y al volver la conexión; se descarta tras 8 fallos).
- Receptor: `doPost` (cobranzas) → `pdRif` (pedidos): guarda en Drive «RIF clientes nuevos NTX» y adjunta al pedido/presupuesto en Holded con V1 `POST documents/<salesorder|estimate>/<id>/attach` (multipart, campo `file`; probado el 25 nov 2026). Pedido y foto llegan en cualquier orden: propiedad `RIF_<id>`; `pdCiclo` reintenta y, si el pedido quedó en «revisar» o nunca llegó, manda un correo a Mango con el enlace de Drive.
- Notas del documento: «CLIENTE NUEVO: nombre · Tel: … · RIF adjunto». Descripción: «CLIENTE NUEVO: nombre · Tel … · 📝 nota». El correo del pedido dice el teléfono y dónde está la foto.
- La API V1 no adjunta a contactos (probado: 404). Al registrar al cliente, copiar el RIF a su ficha con la API nueva o dejarlo en el pedido.

## Cliente nuevo en la bandeja de Mango (2 dic 2026)
- Tarjeta de pedido/presupuesto a nombre de CLIENTE NUEVO: cuadro con el estado del RIF (✓ si lo mandó el vendedor o si Mango ya lo subió), botón **FOTO DEL RIF** (cámara, galería o PDF) y **Teléfono** (sale del pedido si el vendedor lo puso; editable, se guarda en el teléfono en `ntx-adm-nuevos`).
- La foto sube por POST `{a:"rif", cod, d, k:ADMIN, x:{id:"ADM"+docId, doc:docId, dt:"salesorder"|"estimate", cn}, tipo, b64}`. `pdRif` con `k` = ADMIN y `x.doc` válido la guarda en Drive y la adjunta en el acto al documento de Holded (propiedad `RIF_ADM<docId>`; se puede reemplazar), y responde `{estado:"ok", adjunto:true|false}`.
- La bandeja (V) trae además `tel` (de las notas «Tel: …») y `rif` (notas con «RIF adjunto» o subido desde ADMIN).
- «Copiar para Claude»: `convierte SO… en nota` + «Cliente nuevo: crea su ficha… con los datos del RIF» + RIF (foto adjunta o «(falta)»), Teléfono, Nombre en el pedido, Vendedor. Claude descarga la foto adjunta del documento en Holded, lee razón social, RIF y dirección fiscal, crea el contacto con la etiqueta del vendedor, pasa el pedido a ese contacto y hace la nota.

## Factura fiscal pedida con el pedido (2 dic 2026)
- Portal (`factura_pagina.js/.css` + `aplicar_factura.py`, después de `aplicar_rif.py`): en tarifa BCV, casilla «Pedir factura fiscal (AdriMan)» con instrucciones opcionales. El pedido (`?p=`) lleva `ff:1` y `fc`. Se guarda en el pedido en curso y en los de espera; si se cambia a USD no se envía.
- Receptor: notas del documento «… · FACTURA FISCAL SOLICITADA[: instrucciones] · Nota: … · Ref …» (siempre antes de «Nota:»); descripción empieza con «🧾 FACTURA FISCAL»; el correo lo dice. Al crear el documento queda la propiedad `FF_<docId>` {num, tag, cm, t}.
- `pdCiclo` → `pdFacturasPedidas`: cuando sale la nota de ese pedido (from o etiqueta so######), crea la fila en «Solicitudes factura» (como `?a=solfac`), con Comentarios «Pedida junto con el pedido SO…. instrucciones»; si la nota ya tiene `fac######`, la crea como «emitida». Se descarta a los 90 días si nunca hubo nota.
- Bandeja: V trae `ff` y `ffc`; la tarjeta muestra la etiqueta FACTURA FISCAL y 🧾 instrucciones; «Copiar para Claude» agrega «Factura fiscal: la pidió … después de la nota haz de una vez la factura fiscal (AdriMan)».

## Rutas nuevas del receptor (GET, mismo /exec)
- `?p=<pedido>` (sin `a`): lo de arriba. Devuelve HTML para el vendedor.
- `?a=bandeja&k=<ADMIN>[&f=1]` → JSON (caché 60 s; `f=1` la salta):
```
{ estado:"ok", ahora:<unix>, cfg:{hechosDias:7, presVence:15},
  ped: [V], pre: [V + vencido:bool], cola:[C], rev:[C], hechos:[H] }
V = { id, num:"SO260033", tipo:"pedido"|"presupuesto", fecha:<unix Holded>, dias:<entero, antigüedad>, cliente, clienteId, vend:"Elías"|"", total,
      tarifa:"usd"|"bcv"|"", contado:bool, desc:<% mayor>, vence:<días de crédito, 0 si no tiene>, nota:"texto del vendedor"|"", nuevo:bool (CLIENTE NUEVO),
      portal:bool, lineas:[[sku, unidades, precio, desc%]] }   // ordenados del más viejo al más nuevo
C = { id (id del portal), recibido:<unix real>, cliente, vend, tipo, lineas:"2 MT1, 8 C75A", nota, obs }   // cola = esperando a Holded; rev = no se creó (motivo en obs)
H = { notaId, nota:"NE4262", origen:"SO260032", tipo, cliente, vend, total, fecha:<unix Holded>, envio, venc, desc, notaV, avisos, visto:"" | <unix>, ok:bool, primera:<unix real> }
```
  Textos de H: `envio` = ok | n/a | «enviado solo: …» | «falta enviar» | «no se pudo enviar…»; `venc` = «ok (30 días)» | «corregido a 30 días» | «pagada (…)» | «corregir: …» | «revisar en Holded: …» | «vence a N días; debía ser M»;
  `desc` = ok | «falta: MT920 15% → 0%»; `notaV` = n/a | «ok: «…»» | «falta: 10 C251A · «…»» | «leer: «…»»; `avisos` = texto con « · »; los que empiezan con «STOCK:» son problemas de stock.
- `?a=bacc&k=<ADMIN>&h=<id de pedido/presupuesto o id del portal>&e=ocultar|mostrar` → oculta de la bandeja (no toca Holded). Devuelve la bandeja nueva.
- `?a=bacc&k=<ADMIN>&n=<notaId>&e=revisado|pendiente` → marca la revisión de una nota. Devuelve la bandeja nueva.
- Fechas de Holded (`fecha` de V y H): medianoche de España; día de calendario = UTC de (ts + 2 h), igual que `cbDia` en cobranzas_pagina.js.
- Las solicitudes de factura y retenciones siguen en `?a=adm` (cobranzas_apps_script.gs).

## Pantallas (pestaña ADMIN del portal, solo con el código de Mango) — hechas
Se pintan con `admRender` sobre `vCob` (sin recargar la página). Las acciones Ocultar / Revisado se ven al instante y el receptor confirma después; «Ocultar» ofrece «Deshacer» 6 s (`e=mostrar`). «Jalar para actualizar» también funciona en ADMIN (pide la bandeja con `f=1`). Flujo de armado: `portal.py abrir` → `aplicar_cobranzas.py` → `aplicar_jalar.py` → `portal.py armar`.
Diseño aprobado por Mango (21 nov 2026):
- Arriba, tres pestañas: **Pedidos (n) · Presupuestos (n) · Facturas (n)**. Retenciones pasa a ser un filtro (chip) dentro de Facturas.
- Fila de chips de vendedor: Todos · Elías · Gabriel · Natasha · Nersi · Randy · Yo (Yo = vend vacío o Mango).
- Pedidos: franja azul «En camino a Holded (n)» (cola) y franja ámbar «Revisar (n)» (rev, con el motivo y botón Descartar = ocultar). Luego tarjetas, **la más vieja arriba**. Antigüedad: normal el mismo día, ámbar desde el día siguiente, roja después de 2 días.
- Tarjeta cerrada: cliente (o «Cliente nuevo: …»), total, número · vendedor · antigüedad, chips tarifa (USD/BCV) · crédito (30 días / contado) · n líneas, y la nota 📝 si hay. Al tocar: las líneas. Botones: «Copiar para Claude» (texto «convierte SO260033 en nota») y «Ocultar».
- Presupuestos: igual; los de 15 días o más van a un grupo plegado «Vencidos (n)» al final.
- Al pie de cada pestaña: «Hechos · últimos 7 días (n)» plegado. Cada hecho: «SO260032 → NE4262 · $213,66 · fecha» con ✓ verde si `ok` o si `visto`; si no, ⚠ con lo que falta (envío, vencimiento, descuento, nota del vendedor, avisos) y botón «Revisado». Un `desc` «falta» solo se pinta en ámbar si `primera` tiene más de 60 min (antes, Mango todavía puede estar aplicando el descuento global).
- Insignia roja del botón ADMIN: pedidos abiertos + rev + facturas pendientes + hechos con ⚠ «STOCK:». Los presupuestos no cuentan.
- Refresco: al abrir y cada 3 min (igual que hoy), y al jalar hacia abajo.
- Mantener la estética del portal y los colores de día/noche (`--red-tx` para texto rojo).

## Para cuando se automatice la conversión pedido → nota (pendiente)
Hoy Mango convierte a mano y cumple a mano lo que piden las notas de los vendedores (p. ej. NE4256 trae los «10 C251A» de la nota de Elías; NE4262 trae la A612 que Gabriel pidió «agregar al pedido pendiente»). Cuando la conversión la haga Claude:
- Leer la nota del vendedor (📝 en la descripción del pedido, o «Nota:» en notes) y aplicarla: códigos y cantidades a agregar; «agregar al pedido pendiente» = unir con el pedido abierto del mismo cliente.
- Agregar esas piezas **al pedido antes de convertirlo** (o crear la nota por API con la etiqueta so######), nunca solo en la nota: lo agregado solo en la nota no baja del stock.
- Si la nota no se puede interpretar con seguridad, preguntar a Mango antes de emitir.
- Stock regularizado el 21 nov 2026 por esta causa: NE4262 (A612 −1, MT1 −2) y NE4256 (C251A −10, C128A −8), con la descripción «NEXXXX CLIENTE FECHA - Regularización: línea facturada no descontada», fechados el día de la nota.

## Anular un pedido desde la app (19 dic 2026, en prueba)
- `?a=pdanula&cod&d&id=<pid>` → `{estado:"ok", doc}` | `{estado:"nota"|"error"|"no", msg}`. Solo pedidos del propio vendedor, abiertos y sin nota; los presupuestos no. Cancela con API v2 (`sales-orders/<id>/cancel`), relee y anota «anulado» en la hoja. Avisa a administración (notificación y correo).
- `?a=misped` trae `anu:1`: sin eso (receptor viejo) la app no muestra el botón.
- Instalar: reemplazar el archivo «pedidos», ejecutar `probarAnular` (no cancela nada; dice si la clave HOLDED_KEY_V2 tiene permiso de pedidos de venta) y publicar versión nueva.
- Para pasarlo a todos: `const ANU_ON = true` en `fuente/app.js` y `armar.py` (con y sin `--beta`).
- Pruebas: `node herramientas/anular_pruebas.js` y `herramientas/pruebas_e2e/prueba_anular.py`.

### Desde ADMIN (20 dic 2026, para todos en cuanto el receptor esté instalado)
- Admin › Pedidos › ⋯ › «Anular pedido» → `?a=bacc&h=<id Holded>&e=anular` (`pdAnulaAdm`): cancela en Holded, relee, marca la fila «anulado por administración» (el vendedor ve «No se procesará»).
- Reemplaza a «Ocultar» en los pedidos: ocultar dejaba el pedido abierto y reservando en Holded. La bandeja trae `anu:1`; sin eso no sale el botón. Prueba: `pruebas_e2e/prueba_anular_admin.py`.
