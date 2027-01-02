# Mapa de la app: qué hay en cada pestaña y desde dónde se llega

**Para qué sirve.** El 17 de diciembre de 2026 las devoluciones pasaron a Cobros, pero en Pedidos quedó el botón grande de antes, y en Clientes el formulario
viejo. Antes de mover, crear o quitar algo, busca aquí en qué otros sitios aparece y cambia **todos** en el mismo paso. Al terminar, actualiza esta tabla.

Estado: lo de abajo es la versión nueva (**V2**), que hoy solo se enciende en `/beta/`. Con V2 apagado sigue la versión de siempre.
Para pasarla a todos: en `fuente/app.js`, `const V2 = true` y publicar con `armar.py`; después se puede borrar lo que ya no se usa (lista al final).

## Reglas
1. **Una función, una puerta.** Las demás pestañas solo llevan hasta ella (un enlace), no la repiten.
2. **El símbolo o el botón lo dicen; sin títulos que repitan.** Si la barra verde ya dice «Listo», no hay sección «Listos».
3. **Solo hay botón donde le toca a quien mira.** El número rojo cuenta esos botones, nada más.
4. «Salió» siempre lo marca una persona (almacén, Reinhard o el vendedor). Nunca por fecha ni por pago (solo las notas sin registro de despacho se dan por entregadas a los 3 días).
5. Lo que ven vendedores y almacén: «el sistema» (no Holded), «Reinhard», y para piezas «confirmar» (no «recibir»).

6. **El número de la nota manda.** Los pedidos se ordenan por su SO, pero almacén, cobros y carpeta trabajan con la NE: en Pedidos va siempre en placa negra (`p2Ne`, clase `.ne`); el SO, en texto normal. Rojo queda para «vencido» o «toca aquí» y azul para «presupuesto».

7. **Una forma por nivel** (24 dic 2026). Interruptor con pieza blanca = parte de la sección · campo con lupa = buscar · dibujo y nombre con rayita roja = línea (y pestaña de abajo) · pastilla que se pone negra, en la franja clara = filtro de la lista · botón lleno = acción. No usar una forma para dos cosas. En la ficha de una pieza: AGREGAR en negro, y rojo solo lo que ya está en el pedido (cantidad y barra); AVÍSAME con campana y borde fino (24 dic 2026).

### Para no ir un paso atrás (25 dic 2026, pedido de Reinhard) — repasar ANTES de cambiar una pantalla y otra vez antes de enseñársela
8. **Lo que hay que encontrar no va después de una lista que puede crecer.** Pensar la pantalla con 20 notas, no con las que hay hoy. Pasó dos veces en dos días: la devolución al final de Cobros (24 dic) y los dos botones de la ficha debajo de las notas (25 dic).
9. **Quitar una repetición no es quitar un significado.** Antes de borrar o acortar un texto: ¿en qué otro sitio de esa misma pantalla se dice? Si en ninguno, se queda. (El 24 dic se fueron la frase de Cobros que hablaba de devoluciones, su título, y «Enviar solo el texto por WhatsApp» quedó en «WhatsApp», que ya no decía qué hacía.)
10. **El botón dice todo lo que se puede hacer al llegar.** El vendedor muchas veces trae el pago y la pieza a la vez, y la pieza puede ser de otra nota: no obligarlo a escoger entre dos botones ni decirle que es «de esta nota» si no lo es.
11. **La forma dice la importancia.** Rojo lleno (lo principal de la pantalla) → negro lleno (cobrar, agregar) → borde (lo demás importante) → texto subrayado (lo de vez en cuando). Dos botones con la misma forma dicen que valen lo mismo: «Cobrar» y «Repetir» no.
12. **El cobro manda.** La devolución se encuentra fácil, pero no pesa más que cobrar.
13. **El monto que la app le dicta al vendedor es el que va a registrar administración.** Misma cuenta en los dos lados (`cbDevV` = `dvNeto`): lo que el cliente pagó, con sus descuentos y en los dólares de esa nota. Nunca la lista de hoy.
14. **Antes de prometer algo, mirar cuánto dato baja de verdad al teléfono.** Los datos inventados de las pruebas traían más notas que los reales.
15. **Recorrerla como vendedor, tocando, antes de que la vea Reinhard.** Casos mínimos: solo paga · solo devuelve · paga una nota y devuelve de otra, empezando por cada una · la pieza está en varias notas, o en ninguna · cliente al día, con 1 nota y con 20 · nota con descuento, BCV y USD · teléfono de 320 y modo oscuro. Los de pago y devolución están en `prueba_pago_devolucion.py`: si aparece uno nuevo, se agrega ahí.

## Dónde vive cada cosa
| Función | Puerta única | Enlaces que llevan ahí |
|---|---|---|
| Armar un pedido (piezas, precios, stock) | Pedidos › Pedido nuevo | Clientes › «Hacer un pedido», «Repetir»; Mis pedidos › «Continuar» |
| Cómo va un pedido · guardados sin enviar · anulados | Pedidos › Mis pedidos (una sola lista) | «Ver mis pedidos» al enviar |
| Anular un pedido que aún no es nota (el vendedor) | Mis pedidos › el pedido › «Anular pedido» (`p2Anula`, receptor `?a=pdanula`). Para todos desde el 23 dic 2026 (`ANU_ON`) | — |
| Anular un pedido que ya no va (administración) | Admin › Pedidos › ⋯ › «Anular pedido» (`admAnula`, `?a=bacc&e=anular`) | — |
| «Ya lo retiré» | Mis pedidos (tarjeta con «Listo» y detalle) | — |
| «Ya salió» | Almacén › Por despachar | Admin › Hoy › Por despachar; Admin › Pedidos, en el aviso «Nota creada» |
| Deshacer «Ya salió» (almacén y administración, `?a=f4despno`, 30 dic 2026) | Por despachar: barra «Deshacer» 30 s al marcar; después, «Salieron hace poco» › la nota › «NO HA SALIDO». Lo que confirmó el vendedor («Ya lo retiré») solo lo deshace administración | — |
| Registrar un pago | Cobros › Pendientes › la nota, o «Pago, devolución o ambos» | Clientes › «Cobrar»; Mis pedidos › el pedido › «Pago, devolución o ambos» |
| Registrar una devolución (también de notas cobradas) | Cobros › «Pago, devolución o ambos» (arriba) o dentro de la nota | Mis pedidos › el pedido › «Pago, devolución o ambos» (o «Devolución o garantía» si ya está cobrado); Clientes › el cliente; `#devol` |
| Llevar efectivo y piezas a la oficina | Cobros › Por entregar | — |
| Recibos, corregir o anular un cobro, devoluciones y su decisión | Cobros › Historial | Por entregar › tocar un cobro |
| Devolución rechazada (aviso) | Cobros › Pendientes, arriba, hasta «Entendido» | — |
| Aprobar o rechazar devoluciones | Admin › Devoluciones › En trámite; con pago, en la tarjeta de Admin › Cobros | Admin › Hoy › «Te toca a ti» |
| Estado de cuenta, últimas compras, carpeta de PDF | Clientes | — |
| Catálogos PDF para compartir | Clientes › Listas y catálogos (`F2.sec = "comp"`, interruptor `#sw3`) | — |
| Listas de precios USD y BCV para compartir (`lpHtml`, receptor `?a=f4listas`). Para todos desde el 23 dic 2026 (`LP_ON`) | Clientes › Listas y catálogos | — |

## Código (todo en `fuente/app.js`, bloque `/*V2*/ … /*FIN-V2*/`; estilos en `fuente/app.html`, mismo nombre)
* Pedidos: `p2Lista`, `p2DetHtml`, `p2SalHtml`; los pasos salen de `p2X`. Cobros: `dvBuscaHtml` (buscar la nota), `cbFormHtml` (nota cobrada), `dvPregunta` (qué espera el cliente), `cbEntHtml`, `dvHistHtml`.
* Cabecera: `v2Cab` (interruptor `#sw2` y subpestañas `#sub2`, que tocan los botones de siempre, escondidos).
* Receptor: `?a=f4retira` y las fechas de salida en `?a=f4listos` (`fase4_apps_script.gs`). Con el receptor viejo la app funciona; solo «Ya lo retiré» responde que todavía no se puede.

## Cabecera por niveles de «Pedido nuevo» (CAB4, 24 dic 2026) — para todos
Bloques `/*CAB4*/ … /*FIN-CAB4*/` en `fuente/app.js` y `fuente/app.html`; todo cuelga de `body.c4`. localStorage `ntx-cab4` = 0 la apaga en ese teléfono (para comparar).
* Orden: interruptor → buscador (todo el catálogo) → líneas con dibujo (`C4_LIN`) → franja `.c4f`: Marca (hoja `#maH`), Con stock, USD | BCV. `#cnt` y `#dfe` comparten renglón.
* Al buscar, `#lin` muestra «Todo» y las líneas con resultados; `C4.sc` es la línea a la que se acotó (no cambia `S.linea`). La marca puesta antes de buscar se guarda en `C4.br0` y vuelve al borrar.
* `c4Lista({l,b,s})` es la única cuenta de piezas: lista, números de las líneas, números de las marcas y salidas de «sin resultados» salen de ahí.
* Línea nueva en `LINEAS`: agregar su dibujo en `C4_LIN` (sin dibujo sale la cuadrícula). El orden de `LINEAS` es el de la fila, los resultados y las piezas dentro de un pedido; Electroventiladores va junto a Aspas porque son de la misma familia.
* Prueba: `herramientas/pruebas_e2e/prueba_cabecera.py`.

## Transiciones (MV)
Cada función que pinta una pantalla está envuelta con `mvCon(...)`. El envoltorio compara dónde estaba y dónde quedó (`mvLugar`), y anima solo:
1. **Página o pestaña**: lo que se veía se retira y lo nuevo entra; de lado entre pestañas, hacia adentro al abrir, hacia afuera al cerrar. La banda negra crece o se encoge.
2. **Tarjeta resuelta**: queda 1,2 s en su sitio, en verde, diciendo qué pasó («✓ Registrado en Holded · NE4180 · cliente · monto»); luego se cierra y las demás suben. El texto sale de `MV_LAB`
   según el botón tocado: **si agregas un botón que resuelve una tarjeta, ponle su texto ahí**. Si otra tarjeta se va porque se refrescaron los datos, se cierra suave y sin letrero.
3. **Hojas y visores** (perfil, foto, recibo, vista previa): entran y salen suave.

Una pantalla nueva: envuélvela con `mvCon`, dale su lugar en `mvLugar` y, si tiene tarjetas, agrégalas a `MV_SEL` y `mvKey`. Con «reducir movimiento» del teléfono no hay animaciones.

## Para borrar cuando V2 sea la versión de todos
Formulario y lista `#devol` (`f5FormHtml`, `f5ListaHtml`, `#vDev`), `renderEnv` de las fases 1 y 5, `renderEspera` como pestaña, botón `#navMis`, aviso «Listo para retirar» de `f4Ban`, `.cbdevh`. (Las pruebas `prueba_dev_multi.py` y `prueba_entrega.py` ya miran la versión actual; `prueba_dev_form.py` se quitó con el formulario viejo.)

## Sellos de Apps Script (23 dic 2026)
Cada `.gs` que cambia lleva `var VER_<nombre>`; lo pone `herramientas/sellos.py` (armar.py lo llama). `versiones.json` dice lo que debería estar pegado y ADMIN avisa si no coincide. Antes de dar archivos para pegar: correr `sellos.py` y `node herramientas/vigila_pruebas.js`.

## Refresco automático (3B, 23 dic 2026)
`.github/workflows/refrescar.yml` + `herramientas/refrescar_auto.sh` refrescan datos.json en GitHub Actions (secretos HOLDED_KEY y NTX_VENDEDORES). Probado y en marcha desde el 23 dic; la tarea programada "Refrescar catálogo NTX vendedores" quedó apagada. Vendedor nuevo o llave ADMIN nueva: actualizar el secreto NTX_VENDEDORES. Los registros son públicos: no imprimir datos.

## Catálogos reservados (23 dic 2026)
Motores: solo administración. Va cifrado (catalogos/motores.bin) con la llave ADMIN; no volver a subir motores.pdf en claro. Publicar con publicar_catalogo.py --llave-archivo; si cambia la llave ADMIN, volver a publicar.

## Menos repetición (MR, 24 dic 2026) — para todos
- Bloque `/*MR*/` en `fuente/app.js` y `fuente/app.html`: envuelve cbPendHtml, rcHtml, v2Cab, f2Render, renderPed, lpHtml, admRender y avVa. No toca datos ni Apps Script.
- Cobros (enlace «Un pago para varias», devolución al final, interruptor en la primera fila), ficha del cliente, Clientes sin totales, barra fija en Revisar pedido, ✕ en Perfil, Admin › Cobros en lista.
- Para todos (`ntx-mr` = 0 en localStorage vuelve a lo anterior en un teléfono).
- Revisar pedido: cliente y condiciones en un cuadro, piezas en dos renglones, avisos de stock arriba, barra `.mrpie` (total + acción principal; en presupuesto lleva la cotización). `SOL.en` dice en qué pantallas se retiran cabecera y menú al bajar (`catalogo`; con MR también `pedido`) y el recorrido mínimo; fuera del catálogo nunca quedan a medias (se asientan al parar el scroll); `--navH` = alto real del menú, `--mrv` = cuánto se han retirado.

## Cada pantalla según lo que se hace en ella (FQ, 24 dic 2026) — para todos
- Bloque `/*FQ*/` en `fuente/app.js` y `fuente/app.html`; función `FQ()` (localStorage `ntx-fq` = 0 vuelve a lo anterior en un teléfono).
- Recorrer listas largas (Pedido nuevo, Revisar pedido, Pendientes, Historial, Clientes): las barras se retiran. Si la cabecera muestra ‹, no (salvo Revisar pedido).
- Anotar dinero o una devolución: nada se mueve y no hay menú (`body.sinnav`, solo si la cabecera ofrece ‹). Botón en el borde con el motivo (`#cbErr` dentro de `.cbpie`). En el reparto y en la devolución, el botón va al final a propósito.
- «Un pago para varias», paso 1: `.mrpie` con cuántas notas, cuánto suman y Continuar.
- Trabajar tarjetas o consultar (Mis pedidos, ficha, almacén, administración): todo fijo; `.dmul` y `.adsel` solo con algo marcado.
- `mvTapa()`: lámina que evita toques mientras una tarjeta se cierra (para todos). No volver a `pointer-events:none` en `main`: en Chrome dejaba la pantalla sin responder.

## Administrar y Vender (MO, 24 dic 2026) — para todos
- Son dos ambientes, no dos pestañas. La primera vuelta falló («todo sigue viéndose igual»): mismo negro, mismos nombres, puerta con forma de pestaña y un giro que tapaba el cambio. Regla que quedó: el lado se reconoce por varias cosas a la vez, nunca solo por el color.
- Bloque `/*MO*/` en `fuente/app.js` y `fuente/app.html`; todo cuelga de `body.mo` y, en Administrar, `body.moadm`. localStorage `ntx-mo` = 0 vuelve a lo anterior en un teléfono. Solo lo ve quien tiene administración.
- Color: Administrar cambia las variables (`--band`, `--bg`, `--surface`…) en `body.moadm`; no pintar nada de azul a mano. El azul de los estados (`--az`, «en manos de otro») sigue siendo solo de las etiquetas.
- Marco: `#moHoja` (fondo) y `#moMarco` (borde, encima del contenido y debajo de cabecera y barra). Usan `--cbTopH`, `--navH` y `--pin`; una barra fija nueva en administración debe tener z-index 8 o más.
- En pantalla ese lado se llama «Admin» (en el código y aquí, Administrar).
- Nombres: ninguno se repite. Vender = Pedidos · Cobros · Clientes; Administrar = Hoy · Ventas (pedidos y presupuestos; antes «Bandeja», que no se entendía) · Facturas · Ingresos (cobros). La puerta de vuelta dice «Ir a vender» para no confundirse con «Ventas». Las claves internas no cambiaron: `ped`, `pre`, `fac`, `cob`.
- Puerta: `#navAdm`, óvalo lleno del color del lado al que lleva, dibujo sólido. Hacia Administrar lleva número (`admPend()`); hacia Vender, no.
- Cruzar: `moCambia()` y `#moCort`. El color sale de la puerta, muestra el nombre y se recoge en la cabecera; con «reducir movimiento» cambia sin animación.
- El modo no se guarda aparte: es `VISTA === "admin"`. Por eso avisos (`avVa`), «atrás» y enlaces no cambiaron.
- Equipo, Tareas, Devoluciones, Cambios, Diferencias, Demanda y Por despachar cuelgan de Hoy (`secDe`): una pantalla nueva de administración cae en Hoy si no se agrega ahí.
- Prueba: `prueba_modo.py` (colores, marco, nombres, contraste, los 19 títulos de aviso uno por uno y siete anchos).

## Pago, devolución o ambos (PD, 25 dic 2026) — para todos
- Por qué: el 24 dic, al quitar repeticiones, la devolución bajó al final de la lista de Cobros y se fue la frase que la explicaba. Reinhard no la encontró. Además el vendedor muchas veces trae el pago y la pieza a la vez, y la pieza puede ser de otra nota.
- Bloque `/*PD*/` en `fuente/app.js` y `fuente/app.html`; función `PD()` (localStorage `ntx-pd` = 0 vuelve a lo anterior en un teléfono).
- Se entra por la nota que PAGAN; la pieza se agrega adentro. Mismo nombre y mismo dibujo (billete y flecha) en Cobros y en el pedido. Dos botones separados («Cobrar» y «Devolución») obligaban a escoger: no volver a eso.
- Desde esas dos entradas la nota llega sin nada marcado (`CB.neu`). Desde la lista de Cobros sigue con «Un pago». Desde la ficha, directo a la devolución.
- «De esta nota | De otra nota» (`pdOtrasHtml`): se busca por código y salen todas las notas que llevaron la pieza. «No sé de cuál es» (`sn:2`) y la que nunca llevó (`sn:1`) viajan sin nota; antes quedaban anotadas a la nota que se pagaba.
- `pdYa(n)`: devoluciones que ya se descuentan de la nota y aún no están en el sistema. Se restan de lo que falta, del recibo del cliente y de «cobro guardado», y no se vuelve a preguntar por la pieza.
- Si empezó por la nota (cobrada) de la pieza: «¿Te pagó también la NE…?» pasa a esa nota con la pieza puesta (`data-pd="junto"`).
- Valor de la pieza (`cbDevV`): lo que el cliente pagó por unidad viene en la tercera posición de cada línea de `uz` y `uy`, en dólares del sistema; se pasa a los dólares de la nota donde se descuenta (BCV ÷ su factor). Sin ese dato (nota «no sé de cuál es»), la lista de hoy, y la app dice «cerca de».
- Datos: `uy` = las demás notas del último año (refrescar_datos.py, `compras(notas, 365, True)`), aparte de `uz` (las 3 últimas), que no cambia. `ucT(cid)` junta las dos, solo con PD. En «Últimas compras» siguen saliendo 3.
- Ficha, por jerarquía (25 dic 2026, pedido de Reinhard: la devolución no debe quitarle protagonismo al cobro, y «Repetir» no es del mismo nivel que «Cobrar»): rojo lleno = Hacer un pedido · negro lleno = Cobrar, en cada nota · borde = Estado de cuenta y Devolución o garantía · texto subrayado = Repetir y Bajar PDF. Los dos de borde van arriba de las notas: debajo, con 20 notas por cobrar, quedarían fuera de la vista. Regla: nada que haya que encontrar va después de una lista que puede crecer.
- Ficha: sin el botón de WhatsApp; «Enviar como texto por WhatsApp» está en la vista previa del estado de cuenta (`F2.txt`).
- Prueba: `prueba_pago_devolucion.py`.

## Tareas: «Que adjunte fotos» (29 dic 2026) — solo en prueba
- Admin › Tareas de Emerson: casilla + códigos + nombres de las fotos (`data-tafo`, `taItems`). Arma las mismas líneas `CÓDIGO | fotos | resultados` que ya entendía el receptor: Apps Script no cambia. El formato de barras quedó en «Pedir un resultado a elegir».
- Por qué: «Tomar foto RN11» se guardó sin artículos y a Emerson no le salió el botón. Si el título o la nota dicen «foto» y no se pidió ninguna, la casilla se activa y avisa antes de guardar.
- Prueba: `prueba_tarea_fotos.py` (/beta/; con --todos, la versión para todos).

## Publicar un catálogo cuando hay algo solo en prueba (30 dic 2026)
`publicar_catalogo.py` arma también la versión para todos desde `fuente/`. Si `fuente/app.js` tiene cambios que todavía son solo de /beta/ (compararlo antes con `app/app.js`), saldrían para todos. En ese caso: copiar el repositorio a otra carpeta, poner allí `app/app.js`, `app/app.html` y `sw.js` como `fuente/`, publicar en esa copia y traer de vuelta `index.html`, `app/` y `sw.js`. Así se publicó Electroventiladores.

## Menú de abajo cortado en el iPhone (31 dic 2026)
- Pasó en Admin › Hoy tras una devolución: menú 62 puntos más abajo, sin nombres. La corrección `--pin` (barra desprendida, WebKit 297779) contó como hueco la franja de la hora.
- Publicado para todos el 31 dic 2026.
- Regla: `--pin` solo mueve las barras con huecos de 100 o más (los del teclado). Con menos, nada se mueve: `.nav::after` y `html.hueco` rellenan debajo. No volver a mover por un hueco chico.
- Prueba: `prueba_menu_iphone.py` (/beta/; con --todos, la versión para todos).

## Admin › Devoluciones en tres partes (31 dic 2026) — publicado para todos el 1 ene 2027
- Por qué: «Piezas por confirmar», «Devoluciones y garantías» y «Resueltas» salían una debajo de otra con el mismo título grande, y un caso aprobado sin pieza salía dos veces (arriba y en «Resueltas»).
- Interruptor `f5Sw`: En trámite (`f5TramHtml`) | Terminadas (`f5FinHtml`) | Garantías por modelo (`f5RepHtml`, `AD.tab = "gar"`). La parte está en `AD.f5s`; desde Hoy o un aviso se entra siempre a En trámite.
- Terminado (`f5Fin`) = rechazado, o aprobado con pieza confirmada y registrado en Holded. Lo demás está en trámite, una tarjeta por caso, con lo que falta arriba a la derecha.
- `f5Pend` (número de Hoy) = lo que se ve en En trámite; ahora también cuenta las que solo faltan por registrar.
- «Piezas por confirmar» ya no es un cuadro en Hoy ni en Ingresos (`f5RecHtml` se quitó): en Hoy lo dice el renglón de «Te toca a ti» (`f5Falta`) y en Ingresos hay un solo renglón (`f5Avi`) que lleva a En trámite.
- Sin registrar, la tarjeta dice siempre que la nota no ha cambiado (`f5Aun`). «Ver cómo va a quedar la nota» usa `dvplan` (solo lee) antes de tener la pieza: ahora → va a quedar y los renglones (`f5Comp`). No se pide solo: cada vista consulta Holded.
- Prueba: `prueba_dev_admin.py`.

## Panel del almacén por tipo (31 dic 2026) — publicado para todos el 1 ene 2027
- Por qué: Reinhard abrió «Ver la app como Emerson» y no salía la pieza por confirmar (esa vista no pedía `dvpor`; el teléfono de Emerson sí). Y tareas, conteo, piezas y despachos se veían iguales.
- `alHtml`: índice `.alI` (cuenta lo que falta y salta) + un módulo `alMod` por tipo, con color, dibujo y nombre fijos: piezas devueltas ámbar · tareas azul · conteo morado · despachos gris oscuro. Un tipo nuevo de trabajo necesita su módulo; no meterlo en otro. «Salieron hace poco» va al final.
- Piezas: garantía = se aparta; error del pedido = va al estante. Las que el vendedor marcó como entregadas a Reinhard no le salen a Emerson.
- Aviso al teléfono de Emerson cuando el vendedor marca que se la dio (o la mandó por encomienda): `dvEnt` en `devoluciones_apps_script.gs`. **Hay que pegar ese archivo.** Los avisos de pieza a administración abren Devoluciones.
- Prueba: `prueba_panel_almacen.py`.

## Listas de notas: siempre con fechas (2 ene 2027)
`documents/invoice` sin `starttmp`/`endtmp` devuelve solo el año en curso. El 1 ene 2027 vino vacía: el refresco se cayó y la app daba por cobradas las notas de 2026. Regla: toda lista de documentos de Holded lleva fechas, y una lista vacía es un error, nunca «todo pagado». Inicio fijo: 1 ene 2024, para que entren los saldos viejos sin cobrar que vinieron de Manager (`NOTAS_DESDE` en refrescar_datos.py, `COB_DESDE` en cobranzas_apps_script.gs; cambiar los dos juntos).
