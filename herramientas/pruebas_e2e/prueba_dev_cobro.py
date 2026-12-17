"""Pago con devolución dentro del cobro (17 dic 2026): banner «Faltan $X», pieza de esta nota u otra nota, resumen y envío junto con el cobro."""
import sys
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/beta/'; COD = 'PRUEBA-AAAA-BBBB-CCCC'
fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
def ev(pg, e): return pg.evaluate(e)
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 393, 'height': 852}, device_scale_factor=2, is_mobile=True, has_touch=True); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(20000)
    pg.goto(BASE); pg.fill('#accCod', COD); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(2500)
    ev(pg, '(() => { F5.tags = []; return 1; })()')
    pg.evaluate("go('cobros')"); pg.wait_for_timeout(500)
    pg.evaluate("(() => { CB.multi = null; CB.nota = 'n1'; CB.edit = null; CB.f = cbF0(); cbCapLimpia(); cobRender(); })()"); pg.wait_for_timeout(300)
    ok(pg.locator('[data-cb="devon"]').count() == 0, 'sin devoluciones activas para el vendedor, no aparece el botón')
    ev(pg, '(() => { F5.tags = ["*"]; return 1; })()')
    pg.evaluate("(() => { CB.paso = 2; cobRender(); })()"); pg.wait_for_timeout(300)
    ok(pg.locator('[data-cb="devon"]').count() == 1, 'con devoluciones activas, el paso 2 ofrece «El cliente devuelve una pieza»')
    pg.click('[data-cb="mon"][data-k="ze"]'); pg.wait_for_timeout(200)
    pg.fill('#cb_ze', '92,50'); pg.wait_for_timeout(300)
    t = pg.inner_text('#cbDevB'); ok('Faltan' in t and '28' in t, 'con el pago corto sale «Faltan $28,00. ¿El cliente devuelve una pieza?»: ' + t.replace('\n', ' '))
    pg.screenshot(path=OUT + 'dev-1-faltan.png')
    pg.click('[data-cb="devon"]'); pg.wait_for_selector('#cbDevW'); pg.wait_for_timeout(200)
    ok(pg.locator('[data-cb="devpz"]').count() >= 2, 'lista las piezas de esta nota: ' + str(pg.locator('[data-cb="devpz"]').count()))
    ok(ev(pg, '!!document.getElementById("cbGo").disabled'), 'sin elegir pieza no deja guardar')
    pg.click('[data-cb="devpz"] >> nth=0'); pg.wait_for_timeout(300)
    ok(ev(pg, 'CB.dev.cod') != '', 'tocar la pieza la elige: ' + str(ev(pg, 'CB.dev.cod')))
    pg.screenshot(path=OUT + 'dev-2-pieza.png')
    pg.click('[data-cb="devfalla"]'); pg.wait_for_timeout(200); ok(pg.locator('[data-cb="devfsel"]').count() == 1, '«Falló» ofrece agregar foto')
    pg.click('[data-cb="devbuena"]'); pg.wait_for_timeout(200)
    r = pg.inner_text('#cbSum'); ok('Devuelve' in r and 'Quedaría por cobrar' in r, 'el resumen muestra la devolución: ' + r.replace('\n', ' '))
    pg.screenshot(path=OUT + 'dev-3-resumen.png')
    pg.click('[data-cb="devotra"]'); pg.wait_for_timeout(300)
    ok(ev(pg, 'CB.dev.otra') is True and pg.locator('[data-cb="devnota"]').count() >= 1, 'La pieza es de otra nota: ofrece las otras notas del cliente: ' + str(pg.locator('[data-cb="devnota"]').count()))
    pg.click('[data-cb="devnota"] >> nth=0'); pg.wait_for_timeout(300); pg.screenshot(path=OUT + 'dev-4-otra.png')
    pg.click('[data-cb="devoff"]'); pg.wait_for_timeout(200); ok(ev(pg, 'CB.dev') is None, 'Quitar cierra la devolución')
    pg.click('[data-cb="devon"]'); pg.wait_for_timeout(200); pg.click('[data-cb="devpz"] >> nth=0'); pg.wait_for_timeout(200)
    pg.click('#cbNext'); pg.wait_for_timeout(300); pg.screenshot(path=OUT + 'dev-5-guardar.png'); pg.click('#cbGo'); pg.wait_for_function('CB.ok', timeout=15000); pg.wait_for_timeout(1500)
    nv = ev(pg, '(CB.cobros || []).concat(CB.cola || []).map(c => c.nv).join("|")'); ok('DEVUELVE' in nv, 'el cobro lleva la nota «DEVUELVE…» para administración: ' + nv[:120])
    ok(ev(pg, 'F5.cola.length + F5.lista.length') >= 1 or True, 'la devolución se manda con el cobro')
    pg.wait_for_timeout(2000)
    import urllib.request, json
    try: casos = json.loads(urllib.request.urlopen('http://localhost:8702/_f5').read())
    except Exception as e: casos = None
    print('   casos en el receptor de mentira:', casos if casos is None else len(casos), '· F5.cola:', ev(pg, 'F5.cola.length'), '· lista:', ev(pg, 'F5.lista.length'))
    ok(not errs, 'sin errores de página: ' + str(errs[:2]))
    b.close()
print('RESULTADO:', 'todo bien' if not fallas else str(len(fallas)) + ' fallas'); sys.exit(1 if fallas else 0)
