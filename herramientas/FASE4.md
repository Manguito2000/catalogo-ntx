# Fase 4 (operación) — 4 dic 2026: «Avísame» y «Por despachar»

Solo en `/beta/` hasta que Mango la pruebe. No escribe en Holded: todo queda en la hoja de control («Demanda» y «Despachos»).

## 4.1 Demanda sin stock y «Avísame»
- En un producto sin stock, el vendedor ve **AVÍSAME** (en vez de un «AGREGAR» apagado). Es un botón con borde (no rojo, para no confundirlo con AGREGAR). Al tocarlo, el vendedor pone la cantidad que le pidieron (en conectores se ajusta al múltiplo de 4) y toca AVISAR; el aviso queda con esa cantidad y el cliente que tenga elegido. Si lo vuelve a tocar puede cambiar la cantidad o «Quitar aviso». Si no hay señal queda en cola en el teléfono y se envía solo.
- Cuando el stock de ese código pasa a ser positivo (en el refresco de las 12:40 / 18:40), el catálogo muestra arriba «Ya hay stock de lo que pediste que te avisáramos»; «Entendido» lo quita.
- ADMIN › Hoy › **Demanda sin stock**: por código, cuántas solicitudes, unidades, vendedores, clientes y el stock de hoy (Holded). Arriba los que ya tienen stock. «Quitar de la lista» las da por atendidas.
- Receptor: `?a=f4dem | f4demx | f4dems` (vendedor), `f4dema | f4demok` (administración).

## 4.3 Por despachar (almacén)
- Cada nota que administración convierte desde el portal entra sola a la cola (hoja «Despachos»). Administración también puede agregar una nota por su número (NE####) o sacarla de la cola.
- Pantalla `#despachos`: las notas por despachar (cliente, vendedor, códigos y cantidades), un campo opcional «Quién retira» y **YA SALIÓ** (con segundo toque). Abajo, lo que salió en los últimos 10 días.
- Quién la ve: administración (ADMIN › Hoy › Por despachar) y los vendedores cuya etiqueta esté en `config.json › almacen` (Emerson). Para ellos la app abre directo en esa pantalla y el catálogo tiene un botón POR DESPACHAR.
- Receptor: `?a=f4desps | f4despok` (almacén o administración), `f4despadd | f4despx` (administración).

## 4.4 Carpeta digital (5 dic 2026)
- En el detalle de cada cliente (pestaña Clientes), debajo de «Últimas compras», el cuadro **Carpeta digital**: sus últimas 5 notas y 3 presupuestos de los últimos 4 meses, con número, fecha y total.
- Primer toque en **Bajar PDF** (lo pide al receptor y lo guarda en el teléfono, hasta 40, en Cache Storage «ntx-carpeta»); segundo toque en **Compartir o imprimir** (hoja de compartir del iPhone; así se manda por WhatsApp). Lo ya guardado dice «Abrir (guardado)» y funciona sin señal. Al cerrar sesión se borra lo guardado.
- Datos: `refrescar_datos.py` → `carpeta()`; campo `cdz` del paquete (comprimido igual que `uz`), solo la cartera del vendedor. Lee también los presupuestos de los últimos 125 días (una consulta más a Holded por refresco).
- Receptor: `?a=f4pdf&t=n|p&id=<documento>` (vendedor, no almacén, o administración). Para el vendedor solo da el PDF si el documento es de un cliente suyo (misma regla que los cobros).
- Ojo: los botones usan `data-f4cd` y `data-dt`; `data-t` lo usa el selector de tarifa.
- **Notas BCV sin PDF** (regla de Mango, 5 dic 2026): su descuento es el ajuste interno del diferencial cambiario, y el PDF de Holded lo mostraría como descuento al cliente. Van marcadas (`sinPdf`), la app no ofrece el botón, muestra el total que vio el cliente, y el receptor niega el PDF al vendedor (nota con descuento que `f3EsBcv` reconoce como BCV, o si no se puede saber). **Copia propia (hecha 5 dic):** el refresco guarda las líneas de esas notas (posición 6 de la fila: código, nombre, unidades, precio, descuento de línea) y la app arma en el teléfono un PDF sencillo (`cdCopia`/`cdPdf`, sin Holded ni llamadas a la API) con el total que vio el cliente, sin el ajuste. Botón «Preparar copia» → «Compartir o imprimir»; funciona sin señal. Solo para BCV con tarifa reconocida; las de tarifa dudosa siguen «Sin PDF». Las demás notas y presupuestos siguen con el PDF de Holded (3 llamadas cada uno); pasarlas también a la copia propia ahorraría esas llamadas.

## Instalación (Mango, en script.google.com)
1. Archivo nuevo «fase4» → pegar `fase4_apps_script.gs`.
2. Reemplazar los archivos «pedidos» y «fase3» por los nuevos (`pedidos_apps_script.gs`, `fase3_apps_script.gs`).
3. Implementar › Gestionar implementaciones › editar › Versión nueva › Implementar.
4. Dar de alta a Emerson como vendedor (código y etiqueta, p. ej. `emerson`) y poner esa etiqueta en `config.json › almacen` (lo hace Claude).

Pruebas: `python3 herramientas/pruebas_e2e/prueba_e2e.py` (paso 2i).

## Horario de las revisiones automáticas (9 dic 2026)
Decisión de Mango para ahorrar llamadas a Holded: `pdCiclo` (cada 10 min) y `conciliarCobros` (cada hora) solo trabajan de lunes a viernes, 7:00–19:00 hora de Caracas (lunes desde las 5:30). Fuera de ese horario no llaman a Holded; el correo nocturno del medidor sigue saliendo. Admin tiene el botón «Revisar ahora» (`?a=ciclo&k=ADMIN`) que las corre a mano a cualquier hora. Función `pdEnHorario()` en pedidos_apps_script.gs.

## Tandas de pulido 10 dic 2026 (botones, navegación, ayudas visuales)
- `btOcupa(boton, verbo, hecho)` en app.js: componente único de botón con tres estados (trabajando con círculo → ✓ hecho → «no se pudo» con el motivo debajo). Lo usan Despachos, Devoluciones, Equipo, entregas de efectivo, cancelar solicitud de factura. Las bandejas (ocultar/revisado) avisan por qué volvió el elemento.
- Línea fina `#ntxLoad` arriba: se ve cuando la app consulta al receptor más de 0,35 s.
- Regreso común (`f1BackEl`): la ficha de Clientes y Devoluciones usan la flecha de la cabecera y el botón atrás del teléfono; cambiar de pestaña por la barra de abajo ya no cierra la ficha abierta.
- Admin › Hoy: «Te esperan» (pedidos, presupuestos, cobros, facturas, devoluciones, por despachar); aviso de avisos solo en Hoy y con «Ahora no»; selector «Vendedor: Todos ▾».
- Por despachar: franja y píldora por antigüedad (verde < 24 h, ámbar < 48 h, rojo más); «Quitar de la cola» aparte.
- Mis pedidos: paso «Salió» (el receptor `pedidos` devuelve `sal`: 1 por despachar, 2 salió; si no hay dato no se muestra).

## Avisos de devoluciones (11 dic 2026)
`avisos_apps_script.gs` suma una fuente: devolución o garantía nueva en estado «pendiente» (no las del propio Mango ni las ya resueltas) llega como aviso al teléfono de administración («Garantía por aprobar · Elías», con cliente, nota y motivo). Antes solo llegaba por correo. Para activarlo basta pegar el archivo `avisos` nuevo y hacer versión nueva; lo que ya estaba pendiente no se avisa dos veces.

## Descuento BCV: estado visible (11 dic 2026)
El descuento BCV sigue en dos pasos a propósito (primero se imprime la nota, después se aplica). La bandeja de Admin ahora devuelve el descuento real de cada nota (`dg`) y la app muestra en cada nota BCV «Descuento BCV puesto» (verde) o «Falta el descuento BCV» (ámbar) con el botón «Aplicar descuento BCV». Pasada la hora de gracia, la tarjeta de la nota se marca pendiente y «Te esperan» cuenta «Notas BCV sin descuento». Requiere pegar el script `pedidos` nuevo.

## Cliente nuevo desde ADMIN (11 dic 2026)
La tarjeta «Cliente nuevo» de Admin tiene ahora: ver la foto del RIF (`f3rif`), razón social, RIF, dirección y teléfono, y el botón «Crear cliente en el sistema» (`f3ccli`). El receptor crea el contacto en Holded (API v2, cliente, etiqueta del vendedor primero, teléfono, RIF con guiones), lo relee, cambia el contacto del pedido o presupuesto y relee: si se movió algo más (notas, etiquetas, descuento, líneas, total) lo devuelve a como estaba; si Holded no acepta cambiar el contacto, la ficha queda creada y se avisa para cambiarla a mano. El vendedor ya está obligado a mandar teléfono y foto del RIF (salvo «El cliente ya existe»). Pegar `fase3` y `pedidos` nuevos. PRIMER USO: probarlo con un cliente de ensayo.

## 11 dic 2026 (noche): «Corregir» en pagos de varias notas y «Convertir sin lo que falta»
- **Corregir un pago de varias notas** (mientras administración no lo haya registrado): se reabre el formulario compartido con las mismas notas y los montos puestos; la captura anterior se vuelve a traer. Al guardar se anula el recibo viejo (todas sus notas) y sale uno nuevo. Prueba: `pruebas_pagina/prueba_corregir_multi.js`.
- **Convertir sin lo que falta** (`f3conv` con `sin:"1"`, o `sin:"ens"` para ensayo): si un pedido tiene líneas sin stock, ADMIN ofrece convertir lo que sí hay. Se convierte el pedido completo y se le quitan a la nota las líneas sin stock con un PUT que lleva fecha, vencimiento, descripción, etiquetas y descuento; se relee y se compara cada línea que queda, cliente, etiquetas, descuento y total; si algo no cuadra se vuelven a poner las líneas originales. Lo que faltó se anota en la hoja Demanda («Avísame») del vendedor del pedido. El ensayo hace lo mismo con un BORRADOR y lo borra, sin anotar nada. Pruebas con Holded simulado en `fase3_pruebas.js` (51). NO verificado contra Holded real.

## 4.5 Tareas del almacén y conteo del día (16 dic 2026)
- Solo hojas de Google (`Tareas`, `Conteos`, que el receptor crea solas) y la propiedad `F4_ARCH`: **no llama a Holded**.
- **Tareas libres:** las pone administración (ADMIN › Hoy › «Tareas de Emerson»), con día opcional. Salen en «Tareas de hoy» del almacén; las hechas se ven solo el día en que se hicieron.
- **Tarea fija «Archivar las notas cobradas»:** interruptor en esa misma pantalla; informativa, él solo la marca como hecha (se reinicia cada día).
- **Conteo del día:** `config.json › conteo = { "id": "2026-12-17", "codigos": ["MT608", "C154A", …] }` (5 a 10 códigos). El almacén cuenta a ciegas (no ve el stock del sistema); administración ve lo contado contra el stock con la diferencia. Claude arma el conteo para cada visita; lo que Emerson no alcanza a contar queda **pendiente** y se suma solo al conteo siguiente (el receptor guarda los últimos 8 conteos en `F4_CONT_HIST`). Usar el día como `id` (aaaa-mm-dd).
- Rutas (almacén y admin): `f4tars`, `f4tarok`, `f4cont`, `f4conts`; solo admin: `f4tarnew`, `f4tarx`, `f4tarfija`. Pegar `fase4_apps_script.gs` en Apps Script y publicar versión nueva.
- En la vista de prueba de ADMIN («Ver como Emerson») marcar tareas o guardar conteos no escribe nada.

## 4.6 «Lista para retirar» (16 dic 2026)
- El almacén toca **LISTO PARA RETIRAR** (pide tocar dos veces) en una nota por despachar: se guarda la hora en la columna `listo` de la hoja `Despachos` (el receptor agrega el encabezado si falta) y el **vendedor de esa nota** recibe una notificación («Tu pedido está listo para retirar», con número de nota y cliente). Solo sale la primera vez; «Deshacer» la desmarca sin avisar.
- Al vendedor le sale además, en el catálogo, la lista «Listo para retirar en el almacén» (rutas `f4listos`, solo sus notas) hasta que el almacén marque YA SALIÓ. Los vendedores la consultan cada 5 min con la app abierta (solo hojas, sin Holded).
- El push reutiliza `avEnviaEquipo` (archivo «avisos») excluyendo a todos menos al vendedor de la nota. Requiere tener pegada la versión de «avisos» con `avEnviaEquipo`.
- En la vista de prueba de ADMIN («Ver como Emerson») estos botones no avisan a nadie.

## 4.7 «No alcanza» (16 dic 2026) — parte 1: pedido de cambio y aprobación
- En cada nota por despachar el almacén tiene **NO ALCANZA**: baja la cantidad de lo que no alcanza (los conectores de 4 en 4), elige un motivo, comenta y **ENVIAR A REINHARD**. La nota queda «Esperando a Reinhard» (sin YA SALIÓ).
- Administración recibe la alerta (campana/push de ADMIN) y en **ADMIN › Hoy › «Cambios por aprobar»** ve la comparación pedida → hay, la advertencia roja si la nota tiene factura fiscal pedida o emitida desde el portal («Solicitudes factura»), y el interruptor «Ajustar también el inventario» (apagado por defecto). **Aprobar** o **No aprobar**.
- Hoja `Cambios` (la crea el receptor): Estado `pendiente → aprobada / rechazada`. Rutas: `f4camnew`, `f4cams` (almacén y admin), `f4camres` (solo admin). Solo hojas: **no llama a Holded**.
- **Parte 2 (16 dic 2026, `f4Corrige`):** al aprobar, el receptor lee la nota, comprueba que cada línea todavía tiene la cantidad pedida, manda todas las líneas con la cantidad nueva (las de 0 se quitan; nunca deja la nota vacía) más fecha/vencimiento/descripción/etiquetas/descuento, relee y compara; si algo no cuadra vuelve a poner las originales. Si `ajusteInv = 1` resta del inventario lo que no salió (API v2 `products/{id}/stock`, variación relativa, almacén por defecto guardado en `F4_ALMACEN_ID`). Actualiza la cola (líneas, total, `corr`), avisa al vendedor («Tu nota … cambió») y al almacén («Ya puedes imprimir la nota …»), y a administración con el resultado. La factura fiscal no se toca: queda el aviso para corregirla. Si falla, en ADMIN sale «Reintentar la corrección». Holded: 3 llamadas por corrección + 1 por código ajustado.

## La cola sigue a la nota (16 dic 2026)
Si una nota se edita después de convertirla, «Por despachar» toma los renglones y el total actuales (`f4DespSinc`, al pedir `f4desps`): una llamada a Holded como mucho cada 5 minutos y solo si hay notas por despachar. Marca «Corregida · a imprimir» y, si entró mercancía de más, quita «lista para retirar». Prueba: `node herramientas/fase4_pruebas.js`.

## ADMIN › Hoy sin repetidos (16 dic 2026)
- «Te toca a ti» (`admPend`): solo lo que espera a administración; su suma = número rojo de la pestaña Admin. «Almacén» y «Equipo y demanda»: secciones sin pestaña propia. Cada cosa sale una sola vez: «Cambios» y «Devoluciones» suben arriba mientras tengan algo por resolver. Presupuestos solo en su pestaña. «Ver la app como Emerson» está dentro de «Tareas de Emerson».
- **Almacén | Ventas** (`mdSync`, `mdCambia`): interruptor en el encabezado, igual en los dos módulos; la pantalla gira al cambiar (sin giro si el teléfono pide menos movimiento). Reemplaza «Salir a vender» y el botón POR DESPACHAR del catálogo; la cantidad por despachar sale junto a «Almacén» cuando se está en Ventas.

## Conteo que corrige el inventario (16 dic 2026)
- Criterio: negativo en el sistema, mucha venta (notas de 60 días, 25 % más alto) y/o existencia para 30 días o menos. `config.json › conteo` = `{ id, codigos, porque }` o `{ id, auto:8 }` (los elige el receptor).
- El almacén cuenta sin ver el sistema; al guardar se compara con el stock de «NTX Almacén» + notas por despachar. Si no cuadra, segundo conteo. Confirmada: «Te toca a ti › Diferencias de inventario»; avisa al teléfono solo si es importante (≥ $20, o ≥ 2 unidades y ≥ 20 %, o stock negativo).
- Administración: corregir (variación relativa en Holded con explicación y fecha), que lo cuente otra vez, o dejarlo. Agrega códigos en «Tareas de Emerson». El almacén pide lotes de 5 al terminar.
- Historial: hoja «Inventario contado». Detalle en `fase4_apps_script.gs` (4.5b). Prueba: `node herramientas/conteo_pruebas.js`.
- **Tareas de Emerson (19 dic 2026):** se cargan en cuanto surgen y SIN fecha en «Para» (con fecha futura quedan ocultas hasta ese día): Emerson debe ver desde ya lo que le espera.
- Cuando administración diga «mañana va Emerson»: además del aviso, `conteo = { "id": "<fecha>", "auto": 8 }`.

## 4.5 Listas de precios digitales USD y BCV (23 dic 2026)
**No se guarda ningún PDF.** El teléfono lo arma al tocar «Compartir», así que no puede quedar uno viejo publicado. Tampoco se sube nunca un PDF con precios aquí: el repositorio es público.
- **Precios y stock**: receptor `?a=f4listas` (bloque 4.5 de `fase4_apps_script.gs`). Lee Holded como mucho cada 2 h y solo si alguien abre Clientes › Listas y catálogos (3 llamadas). Guarda la última lectura buena en las propiedades `LS_*`.
- **Qué artículos, orden, secciones, descripción y mínimos**: `listas.json`, que sale del Excel maestro con `python3 herramientas/listas_indice.py <excel>`. Sin precios. Correrlo cuando se agregue, quite o renombre un artículo en el Excel; por un cambio de precio o stock, no.
- **Frenos**: lectura incompleta o tarifas a medio cambiar no reemplazan la copia buena; un artículo cuyo BCV no cuadra con el USD queda fuera y se avisa por correo.
- **Antigüedad**: más de 24 h avisa; más de 7 días no deja compartir. La copia del teléfono va cifrada con la llave de la sesión.
- **Pruebas**: `node herramientas/pruebas_pagina/receptor_listas.js` y `python3 herramientas/pruebas_e2e/prueba_listas.py`.
- **Para todos** desde el 23 dic 2026 (`LP_ON = true`).

## 24 dic 2026: las notas creadas fuera del portal entran solas a «Por despachar»
- Caso: la NE4347 (hecha por API desde el chat) no le salía a Emerson, y la NE4344 (21 dic, también de fuera) tampoco está en la cola. Solo «Convertir en nota» y las reposiciones de garantía anotaban la nota.
- `f4DespDeFuera(notas)`: la llama `pdCiclo` (cada 10 min en horario, o «Revisar ahora») con la lista que `pdRevisarNotas` ya leyó (`PD_LEIDAS`), y `f4DespSinc` al abrir la cola. **No gasta llamadas.** No se llama desde `pdRevisarNotas`, porque «Convertir» la usa con el candado tomado.
- Entra lo creado desde el 24 dic 2026 y con más de 7 minutos (una ejecución dura 6 como mucho: así no se adelanta a «Convertir sin lo que falta»). No entran borradores ni notas sin mercancía. No se repiten las que ya están, las que el vendedor marcó retiradas ni las que administración sacó (propiedad `F4_FUERA_NO`).
- Los ajustes (garantía, redondeo) ya no salen como artículos por despachar (`f4DespCant`).
- Límite: el ciclo solo mira notas con fecha de los últimos 4 días; una nota con fecha más atrasada entra cuando se abre la cola habiendo algo pendiente, o a mano.
- Pegar: `fase4` y `pedidos`. Pruebas: `node herramientas/fase4_pruebas.js`. No probado contra el receptor real.
