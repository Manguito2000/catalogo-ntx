"""«Anular pedido» del vendedor (19 dic 2026). Datos inventados; enciende el servidor de nuevo antes de correrla."""
import sys, json, time, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; M = 'http://localhost:8702/exec?'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
def srv(**q): return json.loads(urllib.request.urlopen(M + urllib.parse.urlencode(q)).read())
def abre(pw, ruta='', w=390):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True).new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(12000)
    pg.goto(BASE + ruta); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500); pg.evaluate("document.getElementById('bienvOk').click()")
    pg.evaluate("go('enviados')"); pg.evaluate('pedEstados()'); pg.wait_for_timeout(900); return b, pg, errs
def det(pg, i): pg.tap(f'.p2o[data-id="{i}"]'); pg.wait_for_timeout(500)
B = '[data-p2="anu"]'
with sync_playwright() as pw:
    srv(a='_v2', v=1); b, pg, errs = abre(pw)
    ok(pg.locator('#vEnv ' + B).count() == 0, 'en la lista no hay botón de anular')
    for i, t in (('v2', 'con nota y listo'), ('v3', 'con nota'), ('v6', 'presupuesto'), ('v7', 'anulado en administración')):
        det(pg, i); ok(pg.locator(B).count() == 0, 'sin botón: ' + t); pg.evaluate("P2.det=null;renderEnv()"); pg.wait_for_timeout(400)
    det(pg, 'v1'); ok(pg.is_visible(B), 'el pedido sin nota sí tiene «Anular pedido»'); pg.screenshot(path=OUT + 'anular1.png')
    pg.tap(B); pg.wait_for_timeout(300); t = pg.inner_text('#vEnv .adcf'); ok('SO260101' in t and 'No se puede deshacer' in t, 'pide confirmar con el número'); pg.screenshot(path=OUT + 'anular2.png')
    pg.tap('[data-p2="anuno"]'); pg.wait_for_timeout(300); ok(pg.is_visible(B) and not pg.locator('#vEnv .adcf').count(), '«No» lo deja como estaba')
    srv(a='_anumal', m='Este pedido ya es la nota NE9999. Para anularla, avísale a administración.'); pg.tap(B); pg.tap('[data-p2="anusi"]'); pg.wait_for_timeout(150)
    ok('Anulando' in pg.inner_text('#vEnv .adcf'), 'mientras trabaja, el botón queda ocupado'); pg.evaluate('renderEnv()'); ok(pg.is_disabled('[data-p2="anusi"]'), 'sigue ocupado aunque la pantalla se refresque')
    pg.wait_for_timeout(1500); ok('NE9999' in pg.inner_text('#vEnv .adcf'), 'si ya es nota, lo dice y no lo quita'); srv(a='_anumal', m='')
    pg.tap('[data-p2="anusi"]'); pg.wait_for_timeout(1000); pg.screenshot(path=OUT + 'anular3.png'); ok('SO260101 anulado' in pg.inner_text('#admToast'), 'avisa que quedó anulado')
    pg.wait_for_timeout(1200); ok(not pg.locator('.p2o[data-id="v1"]').count(), 'sale de la lista'); pg.evaluate('pedEstados()'); pg.wait_for_timeout(900); ok(not pg.locator('.p2o[data-id="v1"]').count() and pg.locator('.p2o[data-id="v2"]').count() == 1, 'y no vuelve al refrescar')
    ok(not errs, 'sin errores: ' + str(errs)); b.close()
    b, pg, errs = abre(pw, w=340); pg.evaluate("S.misSrv=[{id:'z',ts:Date.now()/1000,est:'holded',doc:'SO260999',total:5,cliente:'X',tipo:'pedido',tarifa:'USD',lin:'2 MT1',obs:'',nota:'',bor:0,sal:0}];P2.det='z';P2.anu='z';renderEnv()"); pg.wait_for_timeout(400)
    ok(pg.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth') == 0, 'cabe en un teléfono angosto'); b.close()
    srv(a='_v2', v=2); b, pg, errs = abre(pw); det(pg, 'v1') if pg.locator('.p2o[data-id="v1"]').count() else pg.evaluate("S.misSrv.push({id:'q',ts:Date.now()/1000,est:'holded',doc:'SO1',total:5,cliente:'X',tipo:'pedido',tarifa:'USD',lin:'2 MT1',obs:'',nota:'',bor:0});P2.det='q';renderEnv()")
    ok(pg.locator(B).count() == 0, 'con el receptor sin instalar, no hay botón'); b.close()
    srv(a='_v2', v=1); b, pg, errs = abre(pw, 'beta/'); pg.evaluate("S.misSrv.push({id:'q',ts:Date.now()/1000,est:'holded',doc:'SO1',total:5,cliente:'X',tipo:'pedido',tarifa:'USD',lin:'2 MT1',obs:'',nota:'',bor:0});P2.det='q';renderEnv()"); pg.wait_for_timeout(300)
    ok('SO1' in pg.inner_text('#vEnv') and pg.locator(B).count() == 1, 'la versión de prueba también lo muestra'); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
