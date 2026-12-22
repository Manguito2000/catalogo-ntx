# Medidor de llamadas a la API de Holded (5 dic 2026)

Mango paga un plan de Holded con límite de llamadas al mes (30.000 en diciembre 2026; antes 10.000). El 5 dic iban 6.165 en 4,4 días.

- **Receptor (Apps Script)**: archivo `medidor` (`medidor_apps_script.gs`). Cada llamada a Holded (`pdHttp`, `holded`, `cobHttp`, `f3V2`, adjuntar RIF) se cuenta;
  al terminar cada ejecución se guarda una fila en la hoja «Medidor API» (origen, llamadas, detalle por tipo). Orígenes: `web:<acción de la app>`, `post`,
  `auto:ciclo …` (revisión de cada 10 min, por paso) y `auto:conciliar cobros (cada hora)`.
  Cada noche después de las 21:00 manda el correo «Medidor API Holded · AAAA-MM-DD» (al final, línea `#MED1 {json}`). `medProbar()` lo manda ya.
- **Refresco de datos** (`refrescar_datos.py`): cuenta sus llamadas, las imprime y las deja en `datos.json › api` (se ve en el historial de git).
- **Total real**: herramienta del conector de Holded `get_usage` (secondary_usages: `api_v1_legacy_1` = clave V1, el resto = conector de Claude).
- Para quitar el medidor: borrar el archivo `medidor` en Apps Script (los demás solo lo usan si existe).
- Regla nueva: **nunca uses `c` ni `sid` como nombre de parámetro** en las peticiones al receptor (Apps Script los reserva).

## Ahorro de llamadas (21 dic 2026)
Antes: ADMIN recargaba cada 3 min y el receptor guardaba la bandeja 60 s y las notas 45 s → casi cada recarga iba a Holded (~370 de 514 llamadas el domingo 20).
Ahora (pruebas en `cache_pruebas.js`):
- `cgPon / cgLee / cgBorra` (en `cobranzas_apps_script.gs`): copia en trozos de 90 KB (una clave de CacheService admite 100 KB; si no cabía, fallaba en silencio).
- Bandeja (`PD_BANDEJA`) y lista de notas (`COB_TODAS`): 7 min. Las acciones de Mango y un pedido nuevo borran la copia; «Revisar ahora» y los avisos la fuerzan (`f=1`, también en `adcob`).
- `pdProductos()`: copia de 30 min; `pdProductos(true)` (pedido nuevo, conversión a nota, devolución) lee fresco.
- `conciliarCobros0`: con más de 3 notas por conciliar lee la lista una vez en vez de una llamada por nota.
- ADMIN (`fuente/app.js`): recarga automática cada 5 min (antes 3) y al volver a la app solo si pasaron 3 min (antes 1).
Meta: ~150–250 llamadas al día del receptor. Mirar el correo «Medidor API Holded» de los días siguientes para confirmarlo.

## Ahorro, segunda parte (22 dic 2026)
- `lectorNotas`: conciliar, cuentas reales y facturas emitidas comparten una lectura (lista de 200 días) en vez de una llamada por nota.
- Ciclo de notas: el mapa número→pedido (2 llamadas) solo si hay una nota por revisar que lo necesite, con copia de 30 min. Antes se pedía en cada corrida de 10 min.
