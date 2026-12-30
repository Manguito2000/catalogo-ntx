"""Deshacer «Ya salió» (30 dic 2026). Datos inventados; enciende el servidor de nuevo antes de correrla. Con --todos, la versión para todos."""
import sys
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; fallas = []
RUTA = '' if '--todos' in sys.argv else 'beta/'
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
with sync_playwright() as pw:
    for w, osc in ((390, 0), (320, 1)):
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True, color_scheme='dark' if osc else 'light').new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(12000)
        pg.goto(BASE + RUTA); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500); pg.evaluate("document.getElementById('bienvOk').click()")
        # 20 notas en la cola, como un día cargado
        pg.evaluate("""(() => { const t = Date.now() / 1000, D = [...Array(20)].map((_, i) => ({ id:'n' + i, num:'NE44' + String(10 + i), cli:'CLIENTE ' + i, ven:'Gabriel', tag:'gabriel', l:[['MT3', 1], ['MT510', 2]], tot:10, est:'por despachar', t:t - 3600 * (30 - i), ts:0, ret:'', quien:'', listo:i === 12 ? t - 900 : 0, corr:0 }));
          D.push({ id:'v1', num:'NE4390', cli:'DEL VENDEDOR', ven:'Gabriel', tag:'gabriel', l:[['MT3', 1]], tot:5, est:'salió', t, ts:t - 60, ret:'', quien:'Gabriel (al retirar)', listo:0, corr:0 });
          window.__p = []; const f = o => async (a, x) => { if(a === 'f4desps') return { estado:'ok', desp:D.map(d => ({ ...d })) }; if(a === 'f4despok' || a === 'f4despno'){ window.__p.push(a + ':' + x.id); const d = D.find(d => d.id === x.id); Object.assign(d, a === 'f4despok' ? { est:'salió', ts:t, quien:'Emerson' } : { est:'por despachar', ts:0, quien:'' }); return { estado:'ok', desp:D.map(d => ({ ...d })) }; } return o(a, x); };
          cbSrv = f(cbSrv); admSrv = f(admSrv); F4.almacen = ['prueba']; F4.dflt = true; location.hash = 'despachos'; })()""")
        pg.wait_for_selector('#vDes .f4p >> nth=19'); P = lambda: pg.evaluate('window.__p')
        c = '#vDes [data-f4k="n12"]'
        def sale():
            if pg.locator(c + ' [data-f4="sale"]').count() == 0: pg.locator(c + ' [data-f4="ve"]').tap()
            s = pg.locator(c + ' [data-f4="sale"]'); s.scroll_into_view_if_needed(); s.tap(); pg.wait_for_timeout(200); s.tap(); pg.wait_for_selector('.f4un')
        sale(); pg.wait_for_timeout(500); r = pg.locator('.f4un').bounding_box()
        ok(r['y'] + r['height'] <= 844 and r['y'] > 0 and r['x'] >= 0 and r['x'] + r['width'] <= w and 'NE4422' in pg.inner_text('.f4un'), f'{w}: tras «Ya salió», «Deshacer» queda a la vista aunque haya 20 notas'); pg.screenshot(path=OUT + f'ns{w}-barra.png')
        pg.wait_for_timeout(1800); pg.tap('.f4un [data-f4="nosale"]'); pg.wait_for_selector(c + '.f4p'); pg.wait_for_timeout(1500)
        ok(P() == ['f4despok:n12', 'f4despno:n12'] and 'Lista para retirar' in pg.inner_text(c) and pg.locator('.f4un').count() == 0, f'{w}: un toque la devuelve a la cola y sigue «Lista para retirar»')
        y = pg.locator(c).bounding_box(); ok(0 < y['y'] < 844, f'{w}: y se ve dónde quedó')
        sale(); pg.evaluate("F4.un = null; document.querySelectorAll('.f4un').forEach(x => x.remove()); f4DesRender()"); pg.wait_for_timeout(1800)
        pg.locator('#vDes .f4s[data-f4k="n12"] [data-f4="ve"]').tap(); n = pg.locator('#vDes .f4s[data-f4k="n12"] [data-f4="nosale"]'); n.scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path=OUT + f'ns{w}-lista.png')
        n.tap(); pg.wait_for_timeout(200); ok('Toca otra vez' in n.inner_text() and len(P()) == 3, f'{w}: más tarde, desde «Salieron hace poco», pide dos toques')
        n.tap(); pg.wait_for_selector(c + '.f4p'); pg.wait_for_timeout(1500); ok(P()[-1] == 'f4despno:n12', f'{w}: y también la devuelve')
        pg.locator('#vDes .f4s[data-f4k="v1"] [data-f4="ve"]').tap(); pg.wait_for_timeout(300); ok(pg.locator('#vDes [data-f4k="v1"] [data-f4="nosale"]').count() == 0 and 'avísale a Reinhard' in pg.inner_text('#vDes [data-f4k="v1"]'), f'{w}: lo que confirmó el vendedor no lo deshace el almacén')
        ok(pg.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth') == 0, f'{w}: cabe en el teléfono')
        pg.evaluate("(() => { S.adm = 'LLAVE-PRUEBA'; F4.ab = ''; go('admin'); avVa({ t:avDest('Tu pedido está listo para retirar'), ti:'Tu pedido está listo para retirar', tx:'NE4422 · CLIENTE 12' }); })()"); pg.wait_for_selector('#vCob .f4s[data-f4k="v1"]'); pg.wait_for_timeout(900)
        ok(pg.evaluate('AD.tab') == 'desp', f'{w}: el aviso de «lista» abre Por despachar en Admin')
        pg.locator('#vCob .f4s[data-f4k="v1"] [data-f4="ve"]').tap(); pg.wait_for_timeout(300); n = pg.locator('#vCob [data-f4k="v1"] [data-f4="nosale"]'); n.tap(); pg.wait_for_timeout(200); n.tap(); pg.wait_for_selector('#vCob .f4p[data-f4k="v1"]'); ok(P()[-1] == 'f4despno:v1', f'{w}: administración sí deshace la del vendedor')
        pg.wait_for_timeout(1500); s = pg.locator('#vCob [data-f4k="v1"] [data-f4="sale"]'); s.scroll_into_view_if_needed(); s.tap(); pg.wait_for_timeout(200); s.tap(); pg.wait_for_selector('.f4un'); pg.wait_for_timeout(500); r = pg.locator('.f4un').bounding_box(); nv = pg.locator('#nav').bounding_box()
        ok(not nv or r['y'] + r['height'] <= nv['y'], f'{w}: en Admin la barra no tapa el menú'); pg.screenshot(path=OUT + f'ns{w}-admin.png')
        ok(not errs, f'{w}: sin errores: ' + str(errs)); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
