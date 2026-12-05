# Devoluciones y garantías (parte 1, 5 dic 2026)

El vendedor registra una devolución; administración (Reinhard) la aprueba o la rechaza; el reporte «Garantías por modelo» cuenta las piezas por código.
**Esta parte no escribe en Holded**: todo queda en la hoja «Devoluciones» del receptor. El registro contable (receta ya probada: línea negativa en la nota,
línea `GARANTÍA <código>` a la cuenta 41990001, nota de crédito si se devuelve dinero) es la parte 2.

## Reglas
- Tipo **g = garantía**: la pieza con falla NO vuelve a la venta. Tipo **e = error del pedido**: la pieza vuelve al stock.
- Resolución al aprobar: **d** descontar de una nota abierta del cliente · **c** cambiar (reemplazo) · **m** devolver el dinero. El vendedor además puede proponer «a» (que decida administración).
- Emerson (almacén, config.json › almacen) queda fuera: no ve ni usa esta sección (también lo bloquea el receptor).
- Fotos: hasta 3 por caso, reducidas por el teléfono, a Drive («Devoluciones NTX»). Sin señal, el caso y las fotos quedan en el teléfono y salen solos.

## Receptor (herramientas/devoluciones_apps_script.gs, mismo proyecto de Apps Script)
Del vendedor: `dvnueva` (x = caso en base64: id, cli, nota, t, l [[código, cant]], mot, prop), `dvmias`, `dvfotov`; POST `dvfoto` (doPost en cobranzas_apps_script.gs).
De administración (k): `dvadm` (pendientes, resueltas 60 días, reporte), `dvres` (e=a|r, c comentario, r resolución), `dvhol` (marca «ya registrada en Holded»), `dvfotov`.
Enganche: pedidos_apps_script.gs llama a `dvRuta` antes de `f4Ruta`. Aviso por correo a administración con cada caso nuevo.
`DV_HIST` trae los casos de garantía previos al portal (NE3942, NE3996, NE4078, NE4089, CN260003) para que el reporte los cuente.

## Página
Bloque `/*FASE5*/…/*FIN-FASE5*/` de fuente/app.js. Vendedor: botón en «Pedidos» → #devol (formulario sin teclado automático, cola sin señal). Administración: Hoy › «Devoluciones y garantías (n por aprobar)» y «Garantías por modelo».
Reporte: casos = notas distintas, piezas, % de lo vendido desde el 1 de julio de 2026, costo de ficha. En rojo: 2 casos o más, o 3 % o más.
`refrescar_datos.py` agrega `gar` (piezas vendidas por código y costo) al paquete cifrado de administración (`rm`); sin ese refresco el reporte sale sin porcentaje.

## Pruebas
`pruebas_e2e/prueba_e2e.py` paso 2j (receptor de mentira con dv*). Lógica del receptor probada con mocks (8 comprobaciones).

## Piezas por recibir (5 dic 2026)
Una devolución aprobada deja la pieza «pendiente»: el vendedor la lleva a administración y **administración** (no el almacén) la marca recibida en mano (`dvrec`).
El recordatorio «Piezas por recibir (n)», agrupado por vendedor, sale en Admin › Hoy, Cobros y Devoluciones (donde se atiende al vendedor en persona) y suma a la insignia de Admin.
El vendedor ve «Pendiente: lleva la pieza a administración» y luego «Pieza recibida». Lo de si la pieza vuelve al stock es interno: solo lo ve administración.
Parte 2: el registro en Holded puede apoyarse en «pieza recibida» (en errores del pedido, el stock sube cuando la pieza de verdad llegó).

## Pedido borrado en Holded (5 dic 2026)
`?a=misped` marca `bor:1` en un pedido/presupuesto del portal que ya no existe en Holded (lista de últimos 60 días, guardada 5 min; si Holded no responde no marca nada), que nunca fue nota y tiene más de 20 min.
El portal lo muestra «No se procesará» (chip y recorrido en rojo) y el vendedor lo quita con «Quitar de mi lista» (`?a=misq&id=`, el receptor lo pasa a estado «quitado» y vuelve a verificar que de verdad no está).
