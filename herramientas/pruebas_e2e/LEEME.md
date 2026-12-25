# Prueba de extremo a extremo del portal (sin secretos)

Arma un sitio de prueba con la estructura real (portada + `app/` + `sw.js` hechos con `herramientas/armar.py`) y datos **inventados**
(dos vendedores, uno de ellos «PRUEBA-AAAA-BBBB-CCCC»), con un receptor de mentira en `localhost:8702`. No usa Holded ni el receptor real.

    pip install playwright --break-system-packages && python3 -m playwright install chromium   # si hace falta
    python3 herramientas/pruebas_e2e/armar_sitio.py
    python3 herramientas/pruebas_e2e/servidores.py &        # (vuelve a correr armar_sitio.py después de cada cambio en fuente/) sitio en localhost:8701, receptor de mentira en :8702
    python3 herramientas/pruebas_e2e/prueba_e2e.py          # versión de prueba (/beta/); con --todos, la versión para todos

Revisa: entrar con señal, que cada vendedor abra solo su paquete, cuentas de la empresa dentro de los datos, refresco de datos,
abrir sin señal desde la primera vez, pedido en cola sin señal y envío al volver la señal, cerrar sesión, teléfono nuevo sin señal,
vendedor aún sin datos, código bloqueado y código malo. Las capturas quedan en `/tmp/ntx-e2e/capturas/`.
Debe terminar con «RESULTADO: todo bien». Córrela antes de pasar una versión de prueba a todos.

## Versión nueva de Pedidos y Cobros (V2, 18 dic 2026)
    python3 herramientas/pruebas_e2e/prueba_pedidos_cobros.py   # la lista única, «Ya lo retiré», devoluciones de notas cobradas, transiciones y teléfonos angostos (/beta/)

`prueba_dev_multi.py`, `prueba_entrega.py` y `prueba_cobro_dev_admin.py` corren sobre la versión para todos. Enciende el servidor de nuevo antes de cada una: guardan casos en memoria.

## Cabecera por niveles de «Pedido nuevo» (CAB4, 24 dic 2026)
    python3 herramientas/pruebas_e2e/prueba_cabecera.py   # niveles, marcas, búsqueda que se acota, vacíos, gesto atrás y siete anchos (/beta/)

## Menos repetición (MR, 24 dic 2026)

    python3 herramientas/pruebas_e2e/prueba_menos.py      # Cobros, ficha, Clientes, Revisar pedido, Perfil, Admin › Cobros y «cada pantalla según lo que se hace» (FQ)

## Administrar | Vender (MO, 24 dic 2026)
    python3 herramientas/pruebas_e2e/prueba_modo.py       # los dos modos, la puerta, los números, los 19 avisos uno por uno y siete anchos (/beta/; con --todos, la versión para todos)

## Pago, devolución o ambos (PD, 25 dic 2026)
    python3 herramientas/pruebas_e2e/prueba_pago_devolucion.py   # paga una nota y devuelve de otra, por cada entrada; varias notas con la misma pieza, «No sé de cuál es», recibo, valor de la pieza y tres anchos (versión para todos; con --beta, la de prueba)
