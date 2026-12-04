# Acceso de dispositivos — versión 2 (4 dic 2026)

Pedido de Mango: el portal le mandaba correos de «equipo nuevo» que no lo eran, y quería que el vendedor se entere solo cuando le aprueban el acceso.

## Qué pasaba
- El servidor reconoce cada dispositivo por un número que la página guarda en el propio teléfono (`ntx-disp` en localStorage).
- En iPhone, Safari y el ícono de la pantalla de inicio guardan sus datos **por separado** (regla de Apple). Para el servidor son dos dispositivos. El iPhone no dice su modelo, así que tampoco se puede saber si es el mismo teléfono.
- La página de aprobación tenía como botón principal «Aprobar y quitar los anteriores»: al aprobar Safari se sacaba el ícono, y el ícono volvía a pedir permiso (y al revés).

## Qué cambia
- `acceso_apps_script.gs` (archivo «acceso» del proyecto del receptor; sin secretos). `pdRuta` lo llama primero y reemplaza a `entrar`, `paginaRevisar` y `decidir` del receptor, que quedan de respaldo.
  - El correo y la página avisan cuando el nuevo se parece a uno aprobado (mismo teléfono por otra puerta, o en iPhone, otro iPhone).
  - El botón principal es «Aprobar como dispositivo adicional». «Quitar los anteriores» queda como segunda opción, solo si cambió de teléfono o lo perdió.
  - Aviso al vendedor: el dispositivo que espera se suscribe (`?a=espera`). Al decidir (`acDecidir`) le llega un push sin contenido, y el service worker pide el texto con `?a=avlist&e=<huella>` («Ya puedes entrar al portal NTX» o el rechazo). Usa las llaves VAPID de `avisos_apps_script.gs`.
- Portada (`fuente/portada_script.html`):
  - La pantalla de espera pregunta sola cada 20 s mientras está a la vista, al volver a ella o cuando llega el aviso, y entra apenas la aprueban.
  - Tiene el botón «Avisarme cuando me aprueben» (en iPhone solo aparece en el ícono de la pantalla de inicio: Safari no recibe avisos).
  - En iPhone explica lo de Safari y el ícono.

## Instalación (Mango, en script.google.com, proyecto del receptor)
1. Archivo nuevo llamado «acceso» → pegar `herramientas/acceso_apps_script.gs`.
2. Archivo «pedidos» → reemplazar todo por `herramientas/pedidos_apps_script.gs`. Solo cambia la primera línea de `pdRuta`.
3. Implementar › Gestionar implementaciones › editar › Versión nueva › Implementar.

La página nueva también funciona con el receptor anterior: sin el archivo «acceso», no aparece el botón de aviso, pero la espera igual entra sola.

Prueba: `node herramientas/acceso_pruebas.js` (receptor real + servicios de Google simulados).
