"""Devolución estándar (Pedidos › Devoluciones) con varias piezas de dos notas (17 dic 2026)."""
import sys
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8701/catalogo-ntx/beta/'; COD = 'PRUEBA-AAAA-BBBB-CCCC'; OUT = '/tmp/ntx-e2e/capturas/'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.fill('#accCod', COD); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(2500)
    pg.evaluate('(() => { F5.tags = ["*"]; F4.almacen = []; location.hash = "devol"; return 1; })()'); pg.wait_for_timeout(800)
    pg.click('[data-f5="nueva"]'); pg.wait_for_timeout(800)
    pg.fill('#f5cli', 'ELECTRIASIA'); pg.wait_for_timeout(400); pg.evaluate('f5Render()'); pg.wait_for_timeout(300)
    pg.click('[data-f5="nota"][data-n="NE4180"]'); pg.wait_for_timeout(300)
    pg.click('[data-f5="addn"] >> nth=0'); pg.click('[data-f5="addn"] >> nth=1'); pg.wait_for_timeout(300)
    pg.click('[data-f5="nota"][data-n="NE4101"]'); pg.wait_for_timeout(300)
    pg.click('[data-f5="addn"] >> nth=0'); pg.wait_for_timeout(300)
    L = pg.evaluate('F5.form.l'); ok(len(L) == 3 and {x[2] for x in L} == {'NE4180', 'NE4101'}, 'tres piezas de dos notas: ' + str(L))
    ok('NE4101' in pg.inner_text('#vDev') and 'NE4180' in pg.inner_text('#vDev'), 'cada pieza muestra su nota')
    pg.screenshot(path=OUT + 'dvf-1.png', full_page=True)
    pg.fill('#f5mot', 'El cliente devuelve varias piezas'); n0 = pg.evaluate('F5.cola.length + F5.lista.length')
    pg.click('[data-f5="envia"]'); pg.wait_for_timeout(2500)
    ok(pg.evaluate('F5.cola.length + F5.lista.length') == n0 + 2, 'salen dos casos, uno por nota')
    ok(not errs, 'sin errores: ' + str(errs[:2])); b.close()
print('RESULTADO:', 'todo bien' if not fallas else str(len(fallas)) + ' fallas'); sys.exit(1 if fallas else 0)
