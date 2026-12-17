"""Pago con devolución dentro del cobro (17 dic 2026): pista en la lista, pregunta «¿Qué pasó con esta nota?» al abrir la nota, aviso «Faltan $X»,
pieza de esta nota u otra nota (o por código si la nota es vieja), resumen, envío junto con el cobro y devolución sin pago."""
import sys, json, urllib.request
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
    ok('Pagos y devoluciones' not in pg.inner_text('#vCob'), 'sin devoluciones activas, la lista de cobros no menciona devoluciones')
    ev(pg, '(() => { F5.tags = ["*"]; cobRender(); return 1; })()'); pg.wait_for_timeout(300)
    ok('Pagos y devoluciones' in pg.inner_text('#vCob') and pg.locator('[data-cb="opendev"]').count() == 0, 'LISTA DE COBROS: título «Pagos y devoluciones», sin botones extra en las notas')
    pg.screenshot(path=OUT + 'dev-0-lista.png')
    pg.click('[data-cb="open"][data-id="n1"]'); pg.wait_for_timeout(400)
    ok('¿Qué deseas registrar en esta nota?' in pg.inner_text('#vCob') and pg.locator('.cbcks [role="checkbox"]').count() == 2 and ev(pg, 'document.querySelector("[data-cb=devchkp]").getAttribute("aria-checked")') == 'true' and pg.locator('.cbq ~ * .mrlink, .cbq .mrlink').count() == 0, 'AL ABRIR LA NOTA (paso 1) la primera pregunta es «¿Qué deseas registrar en esta nota?» con dos casillas «Un pago» (marcada) y «Una devolución de pieza»')
    pg.screenshot(path=OUT + 'dev-1-pregunta.png')
    pg.click('[data-cb="devchkd"]'); pg.wait_for_selector('#cbDevW'); pg.wait_for_timeout(300)
    ok(ev(pg, 'CB.devPago') is True and pg.locator('.cbpasos').count() == 1, 'marcar la devolución deja las dos casillas marcadas: pieza arriba y cobro abajo')
    pg.click('[data-cb="devchkp"]'); pg.wait_for_timeout(300)
    ok(pg.locator('[data-cb="devpz"]').count() >= 2, 'la devolución se abre ahí mismo, con las piezas de la nota: ' + str(pg.locator('[data-cb="devpz"]').count()))
    pg.click('[data-cb="devpz"] >> nth=0'); pg.wait_for_timeout(300); ok(ev(pg, 'CB.dev.cod') != '', 'tocar la pieza la elige: ' + str(ev(pg, 'CB.dev.cod')))
    pg.screenshot(path=OUT + 'dev-2-pieza.png')
    pg.click('[data-cb="devfalla"]'); pg.wait_for_timeout(200); ok(pg.locator('[data-cb="devfsel"]').count() == 1, '«Falló» ofrece agregar foto')
    pg.click('[data-cb="devbuena"]'); pg.wait_for_timeout(200)
    ok(pg.locator('#cbGo').count() == 1 and not ev(pg, 'document.getElementById("cbGo").disabled') and 'Guardar devolución' in ev(pg, 'document.getElementById("cbGo").textContent') and pg.locator('.cbpasos').count() == 0, 'solo devolución (pago desmarcado): sin pasos de pago y «Guardar devolución»')
    pg.click('[data-cb="devotra"]'); pg.wait_for_timeout(300)
    ok(ev(pg, 'CB.dev.otra') is True and pg.locator('[data-cb="devnota"]').count() >= 1, 'La pieza es de otra nota: ofrece las otras notas: ' + str(pg.locator('[data-cb="devnota"]').count()))
    pg.click('[data-cb="devnota"] >> nth=0'); pg.wait_for_timeout(300); pg.screenshot(path=OUT + 'dev-4-otra.png')
    pg.click('[data-cb="devchkd"]'); pg.wait_for_timeout(200); ok(ev(pg, 'CB.dev') is not None, 'no se pueden desmarcar las dos')
    pg.click('[data-cb="devchkp"]'); pg.wait_for_timeout(200); pg.click('[data-cb="devchkd"]'); pg.wait_for_timeout(200); ok(ev(pg, 'CB.dev') is None and pg.locator('.cbpasos').count() == 1, 'desmarcar la devolución deja solo el pago')
    # pago corto → aviso «Faltan $X» con botón que lleva a la devolución
    pg.evaluate("(() => { CB.paso = 2; cobRender(); })()"); pg.wait_for_timeout(300)
    pg.click('[data-cb="mon"][data-k="ze"]'); pg.wait_for_timeout(200); pg.fill('#cb_ze', '92,50'); pg.wait_for_timeout(300)
    t = pg.inner_text('#cbDevB'); ok('Faltan' in t and 'devuelve una pieza' in t, 'con el pago corto sale «Faltan $28,00. ¿El cliente devuelve una pieza?»: ' + t.replace('\n', ' '))
    pg.screenshot(path=OUT + 'dev-3-faltan.png')
    pg.click('#cbDevB [data-cb="devon"]'); pg.wait_for_selector('#cbDevW'); pg.wait_for_timeout(300)
    ok(ev(pg, 'CB.devPago') is True and pg.is_visible('#cb_ze'), 'el botón del aviso abre la devolución sin perder el pago escrito')
    # nota sin lista de piezas → piezas frecuentes + código escrito
    ev(pg, '(() => { const k = "a".repeat(24); F2.uc[k][0] = []; cobRender(); return 1; })()'); pg.wait_for_timeout(300)
    ok(pg.locator('#cbDevCod').count() == 1 and pg.locator('[data-cb="devcod"]').count() == 0 and pg.locator('[data-cb="devpz"]').count() >= 1, 'nota sin lista de piezas: sugiere las frecuentes y deja escribir el código (sin botón USAR)')
    pg.fill('#cbDevCod', 'MT608'); pg.wait_for_timeout(400); ok(ev(pg, 'CB.dev.cod') == 'MT608', 'al escribir un código del catálogo se elige solo')
    ev(pg, '(() => { CB.paso = 2; cobRender(); return 1; })()'); pg.wait_for_timeout(300)
    r = pg.inner_text('#cbSum'); ok('Devuelve' in r and 'Quedaría por cobrar' in r, 'el resumen muestra la devolución: ' + r.replace('\n', ' '))
    pg.screenshot(path=OUT + 'dev-5-resumen.png')
    ok('Guardar cobro y devolución' in ev(pg, 'document.getElementById("cbGo").textContent'), 'con las dos: el botón dice «Guardar cobro y devolución»')
    pg.click('#cbGo'); pg.wait_for_function('CB.ok', timeout=15000); pg.wait_for_timeout(1500)
    nv = ev(pg, '(CB.cobros || []).concat(CB.cola || []).map(c => c.nv).join("|")'); ok('DEVUELVE' in nv, 'el cobro lleva la nota «DEVUELVE…»: ' + nv[:100])
    ok(ev(pg, 'F5.cola.length + F5.lista.length') >= 1, 'la devolución se manda con el cobro')
    # devolución sola, sin pago
    n0 = ev(pg, 'F5.cola.length + F5.lista.length')
    ev(pg, '(() => { CB.ok = null; CB.nota = "n1"; CB.f = cbF0(); cbCapLimpia(); CB.dev = cbDev0(); CB.dev.cod = "MT608"; CB.paso = 1; cobRender(); return 1; })()'); pg.wait_for_timeout(300)
    pg.click('#cbGo'); pg.wait_for_timeout(2500)
    ok(ev(pg, 'F5.cola.length + F5.lista.length') == n0 + 1 and 'Devolución enviada' in pg.inner_text('#vCob'), 'devolución sin pago: se envía sola y confirma «Devolución enviada a administración»')
    ok(not errs, 'sin errores de página: ' + str(errs[:2]))
    b.close()
print('RESULTADO:', 'todo bien' if not fallas else str(len(fallas)) + ' fallas'); sys.exit(1 if fallas else 0)
