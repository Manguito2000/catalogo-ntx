"""Tocar una notificación lleva a su pantalla de ADMIN (23 dic 2026). Datos inventados; las respuestas del receptor se simulan en la página."""
import sys
from playwright.sync_api import sync_playwright
BETA = '--todos' not in sys.argv; OUT = '/tmp/ntx-e2e/capturas/'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
SIM = """() => { S.adm = 'X'; const f = Math.floor(Date.now() / 1000);
  const C = (i, k, o) => Object.assign({ id:'c' + i, rec:'G-00' + i, t:f - (90 - i) * 3600, cn:'CLIENTE ' + i, n:'n' + i, nn:'NE43' + i, ven:'Gabriel', tag:'gabriel', nom:100, est:'cobrado', partes:[{ k, m:100 }], reg:[] }, o);
  const P = i => ({ id:'s' + i, num:'SO2600' + i, tipo:'pedido', fecha:f - i * 3600, cliente:'TALLER ' + i, clienteId:'x', vend:'Gabriel', total:50, tarifa:'usd', contado:false, desc:0, vence:30, nota:'', nuevo:false, ff:false, ffc:'', lineas:[['MT605', 2, 25, 0]], dias:1, portal:true });
  window.COB = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map(i => C(i, 'ze')).concat(C(20, 'ef')); window.PED = []; for(let i = 10; i < 24; i++) PED.push(P(i)); window.PEDIDO = [];
  admSrv = async (a, ex) => { PEDIDO.push(a); await new Promise(r => setTimeout(r, 300)); return a === 'adcob' ? { estado:'ok', cob:COB, car:[], arch:[], ivp:[] } : a === 'bandeja' ? { estado:'ok', ped:PED, pre:[], cola:[], rev:[], hechos:[], cfg:{} } : a === 'adm' ? { estado:'ok', sol:[], ret:[] } : a === 'avlist' ? { estado:'ok', ahora:f, sec:0, av:[] } : { estado:'no' }; }; }"""
MSG = "v => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data:{ ntxIr:'admin', va:Object.assign({ id:Date.now() }, v) } }))"
with sync_playwright() as pw:
    b = pw.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if '--chrome' in sys.argv else {}))
    pg = b.new_page(viewport={'width': 393, 'height': 852}, is_mobile=True, has_touch=True, color_scheme='dark'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e) + str(e.stack)[:300])); pg.set_default_timeout(15000)
    pg.goto('http://localhost:8701/catalogo-ntx/' + ('beta/' if BETA else '')); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(2000)
    pg.evaluate(SIM); est = lambda: pg.evaluate("[VISTA, AD.tab, AD.cb.sub, AD.sub]"); ve = lambda x: pg.evaluate("k => { const e = [...document.querySelectorAll('#vCob article')].find(a => a.textContent.includes(k)); if(!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }", x)
    pg.evaluate("() => { AD.tab = 'fac'; AD.ven = 'Elías'; }")
    pg.evaluate(MSG, {'t': 'cob', 'ti': 'Cobro de Gabriel', 'tx': 'CLIENTE 19 · $100.00 · NE4319 (G-0019)'}); pg.wait_for_timeout(3000)
    ok(est()[:3] == ['admin', 'cob', 'reg'], 'desde el catálogo, un cobro abre Admin › Cobros › Por registrar: ' + str(est())); ok(ve('G-0019'), 'y deja a la vista ese cobro (era el último de la lista)'); ok(pg.evaluate("AD.ven") == '', 'sin el filtro de vendedor que lo escondería'); pg.screenshot(path=OUT + 'avd1.png')
    ok(pg.evaluate("PEDIDO.filter(a => a === 'bandeja').length") == 1, 'consulta la bandeja una sola vez: ' + str(pg.evaluate('PEDIDO')))
    pg.evaluate(MSG, {'t': 'ped', 'ti': 'Pedido nuevo · Gabriel', 'tx': 'TALLER 21 · $50.00 · SO260021'}); pg.wait_for_timeout(2500)
    ok(est()[:2] == ['admin', 'ped'], 'estando en Cobros, un pedido abre Pedidos'); ok(ve('SO260021'), 'y deja a la vista ese pedido'); pg.screenshot(path=OUT + 'avd2.png')
    pg.evaluate(MSG, {'t': 'cob', 'ti': 'Cobro de Gabriel', 'tx': 'CLIENTE 20 · $100.00 · NE4320 (G-0020)'}); pg.wait_for_timeout(2500); ok(est()[1:3] == ['cob', 'ef'], 'un cobro en efectivo abre Cobros › Efectivo')
    pg.evaluate(MSG, {'t': 'ret'}); pg.wait_for_timeout(1200); ok(est()[1] == 'fac' and est()[3] == 'ret', 'retención: Facturas › Retenciones')
    pg.evaluate(MSG, {'t': 'hoy'}); pg.wait_for_timeout(1200); ok(est()[1] == 'hoy', 'sin pantalla propia: Hoy')
    for t in ['eq', 'cam', 'dif', 'dev', 'pre', 'fac']: pg.evaluate(MSG, {'t': t}); pg.wait_for_timeout(900); ok(est()[1] == t, 'abre ' + t)
    # app cerrada o dormida: el destino quedó guardado
    pg.evaluate("async () => { go('catalogo'); await (await caches.open('ntx-ir')).put('ir', new Response(JSON.stringify({ t:'ped', id:Date.now() }))); }"); pg.wait_for_timeout(800); pg.evaluate("avIrPend()"); pg.wait_for_timeout(1500)
    ok(est()[:2] == ['admin', 'ped'], 'lo guardado se atiende al abrir'); ok(pg.evaluate("caches.open('ntx-ir').then(c => c.match('ir')).then(x => !x)"), 'una sola vez')
    pg.evaluate("async () => { go('catalogo'); await (await caches.open('ntx-ir')).put('ir', new Response(JSON.stringify({ t:'cob', id:Date.now() - 600000 }))); await avIrPend(); }"); pg.wait_for_timeout(900); ok(est()[0] == 'catalogo', 'un toque viejo no mueve la pantalla')
    # algo a medio llenar no se pierde
    pg.evaluate("() => { go('admin'); }"); pg.wait_for_timeout(800); pg.evaluate("() => { AD.tab = 'cob'; f1Sucio0 = CB.nota; CB.nota = 'zz'; CB.f.ze = '50'; }"); pg.evaluate(MSG, {'t': 'ped'}); pg.wait_for_timeout(700)
    ok(est()[1] == 'cob' and pg.evaluate("CB.f.ze") == '50' and 'a medio llenar' in pg.inner_text('#avBan'), 'con un cobro a medio llenar avisa y no lo borra')
    pg.evaluate("() => { CB.nota = null; CB.f = cbF0(); }"); pg.click('#avBan'); pg.wait_for_timeout(1500); ok(est()[1] == 'ped', 'al cerrarlo, el cartel sí lleva')
    pg.evaluate("avBanner([{ ti:'Cobro de Gabriel', tx:'x' }])"); pg.click('#avBan'); pg.wait_for_timeout(1200); ok(est()[1] == 'cob', 'el cartel de arriba también va a su pantalla')
    # arranque real con #admin y el destino guardado
    pg.evaluate("async () => { await (await caches.open('ntx-ir')).put('ir', new Response(JSON.stringify({ t:'cob', id:Date.now() }))); location.hash = 'admin'; }")
    pg.add_init_script("window.addEventListener('DOMContentLoaded', () => { const h = setInterval(() => { try{ if(typeof avIrPend === 'function' && typeof S !== 'undefined' && S.rol === 'vendedor'){ clearInterval(h); S.adm = 'X'; avIrPend(); } }catch(e){} }, 20); })"); pg.reload(); pg.wait_for_timeout(4000)
    ok(est()[:2] == ['admin', 'cob'], 'abriendo la app desde cero'); ok(not errs, 'sin errores: ' + str(errs[:3])); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
