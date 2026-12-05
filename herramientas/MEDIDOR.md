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
