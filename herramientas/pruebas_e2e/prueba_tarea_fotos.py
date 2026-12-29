"""Formulario de tareas: «Que adjunte fotos» (29 dic 2026). Datos inventados; enciende el servidor de nuevo antes de correrla."""
import sys
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; fallas = []
RUTA = '' if '--todos' in sys.argv else 'beta/'
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
with sync_playwright() as pw:
    for w in (390, 320):
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(12000)
        pg.goto(BASE + RUTA); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500); pg.evaluate("document.getElementById('bienvOk').click()")
        pg.evaluate("(() => { S.adm = 'LLAVE-PRUEBA'; F4.ult = 0; AD.tab = 'tar'; window.__env = []; const o = admSrv; admSrv = async (a, x) => { if(a === 'f4tarnew'){ window.__env.push(x); return { estado:'ok' }; } return o(a, x); }; go('admin'); taCarga().then(() => admRender()); })()")
        pg.wait_for_selector('[data-tafo]'); pg.wait_for_timeout(700)
        env = lambda: pg.evaluate('window.__env')
        ok(pg.locator('[data-tanew="fa"]').count() == 0, f'{w}: sin marcar no pide más datos')
        pg.fill('[data-tanew="ti"]', 'Tomar foto RN11'); pg.tap('[data-ta="nueva"]'); pg.wait_for_selector('[data-tanew="fa"]')
        ok(len(env()) == 0 and pg.is_checked('[data-tafo]') and 'activé' in pg.inner_text('#vAdm' if pg.locator('#vAdm').count() else 'body'), f'{w}: si el título dice «foto», activa la casilla y avisa antes de guardar')
        pg.fill('[data-tanew="fa"]', 'RN11, RT09'); pg.fill('[data-tanew="fn"]', 'Frente, Patas'); pg.locator('[data-tafo]').scroll_into_view_if_needed(); pg.screenshot(path=OUT + f'tf{w}.png')
        ok(pg.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth') == 0, f'{w}: cabe en el teléfono')
        pg.tap('[data-ta="nueva"]'); pg.wait_for_function('window.__env.length === 1'); ok(env()[0]['it'] == 'RN11 | Frente, Patas\nRT09 | Frente, Patas', f'{w}: guarda una línea por código con sus fotos')
        pg.wait_for_function("!document.querySelector('[data-tafo]').checked"); pg.wait_for_timeout(1500)
        pg.fill('[data-tanew="ti"]', 'Estante de relays'); pg.locator('[data-tafo]').tap(); pg.wait_for_selector('[data-tanew="fa"]'); pg.tap('[data-ta="nueva"]'); pg.wait_for_function('window.__env.length === 2'); ok(env()[1]['it'] == 'Fotos | General', f'{w}: sin códigos ni nombres pide una foto')
        pg.wait_for_function("!document.querySelector('[data-tafo]').checked"); pg.wait_for_timeout(1500)
        pg.fill('[data-tanew="ti"]', 'Ordena los relays'); pg.tap('[data-ta="nueva"]'); pg.wait_for_function('window.__env.length === 3'); ok(env()[2]['it'] == '', f'{w}: la tarea simple sigue igual')
        pg.wait_for_timeout(1500); pg.fill('[data-tanew="ti"]', 'Borra la foto vieja'); pg.locator('[data-tafo]').tap(); pg.locator('[data-tafo]').tap(); pg.tap('[data-ta="nueva"]'); pg.wait_for_function('window.__env.length === 4'); ok(env()[3]['it'] == '', f'{w}: si él quita la marca, se respeta')
        ok(not errs, f'{w}: sin errores: ' + str(errs)); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
