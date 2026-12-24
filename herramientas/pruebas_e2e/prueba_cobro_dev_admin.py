"""Parte 3 (17 dic 2026): Admin › Cobros muestra el cobro y su devolución en una sola tarjeta y «Aprobar y registrar todo» registra el pago,
aprueba la devolución y la escribe en la nota del cobro."""
import sys, json, urllib.request, urllib.parse, time
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; COD = 'PRUEBA-AAAA-BBBB-CCCC'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
def ev(pg, e): return pg.evaluate(e)
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 393, 'height': 852}, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(20000)
    pg.goto(BASE); pg.fill('#accCod', COD); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(2500)
    SRV = ev(pg, 'SCRIPT_URL')
    # el vendedor manda un cobro de la NE4180 con devolución de 1 MT3 (buena: error del pedido) y 2 MT1 que fallaron (garantía)
    ev(pg, '''(async () => { F5.tags = ["*"]; const n = cbNotas().find(x => x.id === "n1"); CB.dev = cbDev0(); CB.dev.l = [{ c:"MT3", q:1, f:false, src:"NE4180", mn:"n1" }, { c:"MT1", q:2, f:true, src:"NE4180", mn:"n1" }];
      await cbDevCola(cbDevSnap(n), "E-0100"); await f5Flush(); return F5.lista.length; })()'''); pg.wait_for_timeout(1500)
    cas = ev(pg, 'F5.lista.filter(x => x.rb === "E-0100").map(x => [x.tipo, x.nd, x.ndn])'); ok(len(cas) == 2 and all(c[1] == 'n1' and c[2] == 'NE4180' for c in cas), 'los casos llevan el recibo y la nota donde se descuentan: ' + str(cas))
    pg.evaluate("go('cobros')"); pg.wait_for_timeout(1200)
    ok('DEVOLUCIÓN POR APROBAR' in pg.inner_text('#vCob'), 'el vendedor ve la nota con «DEVOLUCIÓN POR APROBAR»')
    cob = [{'id': 'cb1', 'rec': 'E-0100', 'est': 'cobrado', 'n': 'n1', 'nn': 'NE4180', 'cn': 'ELECTRIASIA', 'ven': 'Vendedor Prueba', 't': int(time.time()), 'nom': 92, 'ab': 92, 'bv': 92,
            'ze': 92, 'partes': [{'k': 'ze', 'm': 92, 'cta': 'Zelle'}], 'reg': [], 'npen': 120.5, 'cap': 0, 'tb': '', 'nv': 'DEVUELVE 1 MT3 buena, 2 MT1 falló, $28,50.'}]
    urllib.request.urlopen(SRV + '?a=_adset&j=' + urllib.parse.quote(json.dumps(cob))).read()
    ev(pg, "(() => { S.adm = 'LLAVE-PRUEBA'; AD.tab = 'cob'; AD.cb.sub = 'reg'; F5.ult = 0; go('admin'); return 1; })()"); pg.wait_for_timeout(2500)
    if pg.locator('.mrmenu').count(): pg.click('.mrmenu [data-k="reg"]'); pg.wait_for_timeout(500)   # Admin › Cobros abre en lista
    ev(pg, 'f5AdmCarga(true)'); pg.wait_for_timeout(2500)
    t = pg.inner_text('#vCob') if pg.is_visible('#vCob') else pg.inner_text('body')
    ok('con devolución' in t.lower(), 'la tarjeta del cobro trae la devolución')
    ok('APROBAR Y REGISTRAR TODO' in t and 'Registrar solo el pago' in t and 'Rechazar la devolución' in t, 'botones: aprobar y registrar todo · solo el pago · rechazar')
    ok('cuadra' in t, 'dice si cuadra: ' + (t[t.find('La nota debe'):t.find('La nota debe') + 90].replace('\n', ' ') if 'La nota debe' in t else '—'))
    ok('se escribe en Holded cuando se confirme la pieza' in t, 'avisa que la pieza buena se escribe al confirmarla')
    print("DVP", ev(pg, "JSON.stringify(AD.dvp).slice(0, 400)"))
    pg.screenshot(path=OUT + 'cda-1-tarjeta.png', full_page=True)
    pg.click('[data-ad="cbdevtodo"]'); pg.wait_for_timeout(400)
    t = pg.inner_text('body'); ok('y la devolución' in t, 'la confirmación incluye la devolución')
    pg.click('[data-ad="cbsi"]'); pg.wait_for_timeout(4000)
    est = ev(pg, 'F5.adm.pend.concat(F5.adm.res).filter(x => x.rb === "E-0100").map(x => [x.tipo, x.est, x.hol])')
    ok(all(e[1] == 'a' for e in est), 'las dos devoluciones quedan aprobadas: ' + str(est))
    ok(any(e[0] == 'g' and e[2] == 1 for e in est) and any(e[0] == 'e' and e[2] == 0 for e in est), 'la garantía se escribe en Holded; la buena espera la pieza')
    t = pg.inner_text('body'); ok('registrada' in t.lower() or 'Registrado en Holded' in t, 'avisa lo que quedó en Holded')
    pg.screenshot(path=OUT + 'cda-2-hecho.png', full_page=True)
    ok(not errs, 'sin errores: ' + str(errs[:2])); b.close()
print('RESULTADO:', 'todo bien' if not fallas else str(len(fallas)) + ' fallas'); sys.exit(1 if fallas else 0)
