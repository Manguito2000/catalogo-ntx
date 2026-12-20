"""«Anular pedido» desde ADMIN (20 dic 2026). Datos inventados; las respuestas del receptor se simulan en la página."""
import sys
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme='dark'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(12000)
    pg.goto('http://localhost:8701/catalogo-ntx/'); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(2000)
    pg.evaluate("""() => { S.adm = 'X'; const f = Math.floor(Date.now() / 1000), P = (id, num, tot, d, x) => Object.assign({ id, num, tipo:'pedido', fecha:f - d * 86400, cliente:'INNOVACIONES ODASI 007, C.A.', clienteId:'od', vend:'Gabriel', total:tot, tarifa:'usd', contado:false, desc:0, vence:30, nota:'', nuevo:false, ff:false, ffc:'', lineas:[['MT605', 2, 56.98, 0]], dias:d, portal:true }, x);
      window.L0 = [P('s94', 'SO260094', 189.86, 3), P('s98', 'SO260098', 274.71, 1), P('s96', 'SO260096', 28.95, 3, { cliente:'CESAR', clienteId:'ce' })]; window.ANU = 1; window.MAL = 1; window.PED = [];
      const s0 = admSrv; admSrv = async (a, ex) => { if(a === 'bacc'){ PED.push(ex); await new Promise(r => setTimeout(r, 500)); if(MAL){ MAL = 0; return { estado:'nota', msg:'SO260094 ya es la nota NE9999: no se anuló.' }; } L0 = L0.filter(x => x.id !== ex.h); } else if(a !== 'bandeja') return s0(a, ex); return { estado:'ok', anu:ANU, ped:L0, pre:[], cola:[], rev:[], hechos:[], cfg:{} }; };
      AD.tab = 'ped'; go('admin'); admCarga(true); }"""); pg.wait_for_timeout(2500)
    card = pg.locator('article.od', has_text='SO260094'); card.locator('summary').click(); pg.wait_for_timeout(300)
    ok(card.locator('[data-ad="anup"]').count() == 1 and card.locator('[data-ad="ocu"]').count() == 0, 'en ⋯ sale «Anular pedido» y ya no «Ocultar»'); pg.screenshot(path=OUT + 'anad1.png')
    card.locator('[data-ad="anup"]').click(); pg.wait_for_timeout(300); t = card.inner_text(); ok('¿Anular SO260094?' in t and 'SO260098 ($274,71)' in t, 'pide confirmar y dice qué otro pedido queda'); card.scroll_into_view_if_needed(); pg.screenshot(path=OUT + 'anad2.png')
    card.locator('[data-ad="anupsi"]').click(); pg.wait_for_timeout(150); ok('Anulando' in card.inner_text(), 'botón ocupado'); pg.wait_for_timeout(900); ok('NE9999' in card.inner_text(), 'si ya es nota, lo dice y no lo quita')
    card.locator('[data-ad="anupno"]').click(); pg.wait_for_timeout(300); ok(card.count() == 1 and not card.locator('.adcf').count(), '«No» lo deja igual')
    card.locator('summary').click(); card.locator('[data-ad="anup"]').click(); card.locator('[data-ad="anupsi"]').click(); pg.wait_for_timeout(2800)
    ok(card.count() == 0 and pg.locator('article.od', has_text='SO260098').count() == 1, 'sale de la lista y el otro sigue'); ok(pg.evaluate("PED.every(x => x.h === 's94' && x.e === 'anular')"), 'solo pidió anular ese pedido')
    ok(pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0, 'no ensancha la pantalla')
    pg.evaluate("() => { ANU = 0; return admCarga(true); }"); pg.wait_for_timeout(1500); ok(pg.locator('[data-ad="anup"]').count() == 0 and 'sigue abierto' in pg.locator('article.od').first.inner_html(), 'con el receptor sin instalar no sale el botón')
    ok(not errs, 'sin errores: ' + str(errs[:2])); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
