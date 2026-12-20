"""Tareas con respuestas dentro de la app (20 dic 2026). Datos inventados; enciende el servidor de nuevo antes de correrla."""
import sys, json, urllib.request, urllib.parse, base64
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; M = 'http://localhost:8702/exec?'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
def srv(**q): return json.loads(urllib.request.urlopen(M + urllib.parse.urlencode(q)).read())
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
def abre(pw, ruta='beta/', w=390):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True).new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(12000)
    pg.goto(BASE + ruta); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500); pg.evaluate("document.getElementById('bienvOk').click()")
    pg.evaluate('(() => { S.adm = ""; F4.almacen = ["prueba"]; F4.desp = null; F4.dflt = true; return 1; })()'); pg.evaluate('location.hash = "despachos"'); pg.wait_for_selector('#vDes', state='visible'); return b, pg, errs
with sync_playwright() as pw:
    srv(a='_ti', v=1); b, pg, errs = abre(pw); pg.wait_for_selector('.ta2h', timeout=8000)
    t = pg.inner_text('#vDes'); ok('Relays: fotos y prueba' in t and '0 de 2' in t, 'la tarea con respuestas muestra su avance «0 de 2»')
    ok(pg.locator('[data-ta="foto"]').count() == 0 and pg.get_attribute('.ta2h', 'aria-expanded') == 'false', 'las tareas con respuestas llegan plegadas')
    pg.tap('.ta2h'); pg.wait_for_selector('[data-ta="foto"]'); t = pg.inner_text('#vDes')
    ok(pg.locator('[data-ta="ok"][data-id="t2"]').count() == 0, 'no tiene casilla de «hecha»: se marca sola')
    ok(pg.locator('[data-ta="foto"]').count() == 2 and pg.locator('[data-ta="res"]').count() == 3, 'pide dos fotos con nombre (Cuerpo, Pines) y tres opciones de resultado')
    ok('Foto: Cuerpo' in t and 'Foto: Pines' in t, 'cada foto lleva su nombre'); pg.screenshot(path=OUT + 'tar1.png', full_page=True)
    with pg.expect_file_chooser() as fc: pg.tap('[data-ta="foto"][data-s="0"]')
    fc.value.set_files(files=[{'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_function("document.querySelector('[data-ta=\"foto\"][data-s=\"0\"]').innerText.includes('cambiar')", timeout=8000)
    ok('1 de 2' not in pg.inner_text('#vDes') and '✓ Cuerpo' in pg.inner_text('#vDes'), 'la foto subida queda marcada con ✓ y «cambiar»')
    pg.tap('[data-ta="res"][data-v="Sigue en 0"]'); pg.wait_for_function("document.querySelector('[data-ta=\"res\"][data-v=\"Sigue en 0\"]').getAttribute('aria-pressed') === 'true'", timeout=6000)
    ok(pg.get_attribute('[data-ta="res"][data-v="Sigue en 0"]', 'aria-pressed') == 'true' and '1 de 2' in pg.inner_text('#vDes'), 'elegir un resultado lo marca y el artículo queda listo (1 de 2)')
    pg.fill('[data-tacm]', 'Pin flojo'); pg.evaluate("document.querySelector('[data-tacm]').blur()"); pg.wait_for_timeout(500)
    ok(srv(a='f4tars')['libres'][1]['it'][0]['cm'] == 'Pin flojo', 'el comentario se guarda al salir del campo')
    with pg.expect_file_chooser() as fc: pg.tap('[data-ta="foto"][data-s="1"]')
    fc.value.set_files(files=[{'name': 'b.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_function("document.body.innerText.includes('Reinhard ya fue avisado')", timeout=8000)
    ok('Reinhard ya fue avisado' in pg.inner_text('#vDes') and 'Lista' in pg.inner_text('#vDes'), 'al completar todo, la tarea se marca sola, se pliega y dice que Reinhard ya fue avisado'); pg.screenshot(path=OUT + 'tar2.png', full_page=True)
    ok(pg.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth') == 0, 'cabe en el teléfono'); ok(not errs, 'sin errores: ' + str(errs)); b.close()
    # administración: ve el avance y puede abrir cada foto
    b, pg, errs = abre(pw); pg.evaluate("(() => { S.adm = 'LLAVE-PRUEBA'; F4.ult = 0; AD.tab = 'tar'; go('admin'); })()"); pg.wait_for_selector('.ta2h', timeout=8000); pg.wait_for_timeout(500)
    pg.tap('.ta2h'); pg.wait_for_selector('[data-ta="vfoto"]', timeout=5000); ok('Pin flojo' in pg.inner_text('body'), 'administración ve el comentario y el resultado'); pg.screenshot(path=OUT + 'tar3.png', full_page=True)
    pg.tap('[data-ta="vfoto"]'); pg.wait_for_selector('#rcOv img', timeout=6000); ok(pg.locator('#rcOv img').count() == 1, '«Ver foto» abre la imagen'); ok(not errs, 'sin errores admin: ' + str(errs)); b.close()
    b, pg, errs = abre(pw); pg.evaluate("(() => { S.adm = 'LLAVE-PRUEBA'; F4.ult = 0; go('despachos'); })()"); pg.wait_for_selector('.ta2h', timeout=8000); pg.tap('.ta2h'); pg.wait_for_selector('[data-ta="foto"]'); pg.tap('[data-ta="foto"]'); pg.wait_for_timeout(400)
    ok('Vista de prueba: aquí no se abre la cámara' in pg.inner_text('#vDes'), 'en la vista de prueba el botón de foto lo explica junto a la tarea'); b.close()
    srv(a='_ti', v=0); b, pg, errs = abre(pw); pg.wait_for_timeout(500); ok(pg.locator('.ta2h').count() == 0 and pg.locator('[data-ta="ok"][data-id="t1"]').count() == 1, 'las tareas simples siguen con su casilla'); b.close()
    b, pg, errs = abre(pw, '', 340); ok(pg.locator('.ta2h').count() == 0, 'ok en versión para todos (sin cambios todavía)'); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
