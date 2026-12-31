"""Entrega y recibo de la pieza devuelta (17 dic 2026): lista «Piezas por entregar» del vendedor, marcar a quién se la dio, recordatorio, y «Piezas por confirmar» del almacén."""
import sys
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; COD = 'PRUEBA-AAAA-BBBB-CCCC'
fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
def ev(pg, e): return pg.evaluate(e)
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 393, 'height': 852}, device_scale_factor=2, is_mobile=True, has_touch=True); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(20000)
    pg.goto(BASE); pg.fill('#accCod', COD); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(2500)
    ev(pg, '(() => { F5.tags = ["*"]; return 1; })()')
    ev(pg, '''(async () => { const c = { id:"ent0001x", cli:"ELECTRIASIA", nota:"NE3975", t:"g", mot:"No enciende nada", l:[["MT1203", 1]], prop:"d" }; const r = await cbSrv("dvnueva", { x:cbB64(c) }); F5.lista = r.dev; return 1; })()''')
    pg.evaluate("go('cobros')"); pg.wait_for_timeout(700); ev(pg, '(() => { CB.tab = "ent"; cobRender(); return 1; })()'); pg.wait_for_timeout(300)
    t = pg.inner_text('#vCob')
    ok('1 pieza' in t and 'MT1203' in t and '¿A quién se la diste?' in t, 'Cobros › Por entregar muestra la pieza y la pregunta')
    ok('Holded' not in t and 'Claude' not in t, 'el texto no nombra el sistema contable')
    pg.screenshot(path=OUT + 'ent-1-lista.png')
    ok(pg.locator('[data-f5e="ent"]').count() == 2 and pg.locator('[data-f5g]').count() == 1, 'tres destinos: Emerson, Reinhard y encomienda')
    pg.click('[data-f5e="ent"][data-a="emerson"]'); pg.wait_for_timeout(1200)
    t = pg.inner_text('#vCob'); ok('Se la diste a Emerson' in t and 'Pendiente de que la confirme' in t, 'queda «Se la diste a Emerson… esperando»')
    ok(pg.locator('[data-f5e="recordar"]').count() == 1, 'ofrece «Recordarle»')
    pg.screenshot(path=OUT + 'ent-2-esperando.png')
    pg.click('[data-f5e="recordar"]'); pg.wait_for_timeout(1200)
    t = pg.inner_text('#vCob'); ok('Le llegó un aviso' in t, 'recordar confirma que llegó el aviso')
    ok('Ya se lo recordaste hoy' in t and pg.locator('[data-f5e="recordar"]').count() == 0, 'no deja recordar otra vez el mismo día')
    pg.click('[data-f5e="cambia"]'); pg.wait_for_timeout(300); ok(pg.locator('[data-f5e="ent"]').count() == 2, '«Me equivoqué de persona» vuelve a ofrecer los destinos')
    pg.click('[data-f5e="ent"][data-a="emerson"]'); pg.wait_for_timeout(1000)
    # almacén
    ev(pg, '(() => { S.adm = ""; F4.almacen = ["prueba"]; F4.desp = null; F4.dflt = true; F5.tags = ["*"]; return 1; })()')
    pg.evaluate("go('despachos')"); pg.wait_for_selector('#vDes:not([hidden])'); pg.wait_for_timeout(1500)
    t = pg.inner_text('#vDes'); ok('Piezas devueltas' in t and 'Por confirmar (1)' in t and 'ELECTRIASIA' in t and 'te la entregó' in t, 'el almacén ve la pieza que le entregaron')
    ok('Garantía' in t and 'apártala' in t, 'dice qué hacer con la pieza (garantía: apartarla)')
    pg.screenshot(path=OUT + 'ent-3-almacen.png', full_page=True)
    pg.click('[data-f5e="nodada"]'); pg.click('[data-f5e="nodada"]'); pg.wait_for_timeout(1200)
    t = pg.inner_text('#vDes'); ok('Ninguna entregada todavía' in t or 'sin entregar' in t, '«No me la han dado» la saca de las entregadas')
    ev(pg, '(() => { S.adm = ""; F4.almacen = []; return 1; })()'); pg.evaluate("go('cobros')"); pg.wait_for_timeout(500); ev(pg, 'F5.entUlt = 0; f5Trae().then(cobRender)'); pg.wait_for_timeout(1200)
    t = pg.inner_text('#vCob'); ok('Dicen que aún no la tienen' in t, 'el vendedor ve que dicen que aún no la tienen')
    pg.click('[data-f5e="ent"][data-a="emerson"]'); pg.wait_for_timeout(1000)
    ev(pg, '(() => { F4.almacen = ["prueba"]; return 1; })()'); pg.evaluate("go('despachos')"); pg.wait_for_timeout(1500)
    pg.click('[data-f5e="tengo"]'); pg.click('[data-f5e="tengo"]'); pg.wait_for_timeout(1200)
    ok('Piezas devueltas' not in pg.inner_text('#vDes'), '«La tengo» cierra la pieza en el almacén')
    ev(pg, '(() => { F4.almacen = []; return 1; })()'); pg.evaluate("go('cobros')"); pg.wait_for_timeout(500); ev(pg, 'F5.entUlt = 0; f5Trae().then(cobRender)'); pg.wait_for_timeout(1200)
    pg.wait_for_timeout(2600)   # la tarjeta se cierra diciendo «Pieza confirmada»
    ok('¿A quién se la diste?' not in pg.inner_text('#vCob') and 'Se la diste' not in pg.inner_text('#vCob'), 'al recibirla desaparece de la lista del vendedor')
    ok(not errs, 'sin errores de página: ' + str(errs[:2]))
    b.close()
print('RESULTADO:', 'todo bien' if not fallas else str(len(fallas)) + ' fallas'); sys.exit(1 if fallas else 0)
