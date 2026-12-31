"""Admin › Devoluciones (31 dic 2026): En trámite | Terminadas | Garantías por modelo, sin mezclar. Cada caso sale una sola vez, con lo que le falta. Datos inventados. /beta/; con --todos, la versión para todos."""
import sys
from playwright.sync_api import sync_playwright
fallas = []; OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/' + ('' if '--todos' in sys.argv else 'beta/')
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + str(t))
    if not c: fallas.append(t)
SIM = """n => { S.adm = 'X'; const f = Math.floor(Date.now() / 1000), C = (id, o) => Object.assign({ id, ven:'Elías', tag:'elias', t:f - 9e4, tsr:f - 8e4, cli:'REPUESTOS ' + id.toUpperCase(), nota:'NE4338', tipo:'e', l:[['MT1001', 1]], mot:'Pidió otro', prop:'d', est:'a', com:'', res:'d', nf:0, hol:0, rec:0, ok:[], hdoc:'', ent:0, ea:'' }, o);
  window.CASOS = n ? { pend:[C('dec', { est:'p', tipo:'g', mot:'No gira', nf:2 })], res:[C('pie'), C('ent', { ent:f, ea:'reinhard' }), C('gar', { tipo:'g', res:'c' }), C('reg', { rec:1 }), C('hol', { hol:1, tipo:'g' }), C('rec', { est:'r', com:'Fuera de plazo' })].concat([...Array(n)].map((_, i) => C('fin' + i, { rec:1, hol:1, hdoc:'NE4338', tsr:f - i * 9e4 }))) } : { pend:[], res:[] };
  window.VA = []; admSrv = async a => { VA.push(a); return a === 'dvadm' ? Object.assign({ estado:'ok', rep:[{ c:'MT1203', casos:2, pzs:2, pend:0 }] }, CASOS) : a === 'bandeja' ? { estado:'ok', ped:[], pre:[], cola:[], rev:[], hechos:[], cfg:{} } : a === 'adm' ? { estado:'ok', sol:[], ret:[] } : a === 'adcob' ? { estado:'ok', cob:[], car:[], arch:[], ivp:[] } : { estado:'no' }; };
  f5Srv = async (a, x) => { const c = CASOS.res.find(k => k.id === x.id); if(a === 'dvrec') c.rec = Number(x.v); return admSrv('dvadm'); }; F5.adm = null; F5.ult = 0; AD.tab = 'hoy'; go('admin'); return f5AdmCarga(true); }"""
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w, tema, n in ((402, 'dark', 25), (320, 'light', 3), (390, 'light', 0)):
        print(f'{w} · {tema} · {n} terminadas'); pg = b.new_page(viewport={'width': w, 'height': 874}, is_mobile=True, has_touch=True, color_scheme=tema, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(9000); ev = pg.evaluate
        pg.goto(BASE); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500); ev("localStorage.setItem('ntx-bienv','1')"); ev(SIM, n); pg.wait_for_timeout(1200)
        num = ev("(() => { const e = document.querySelector('.esf[data-f5=dev] em'); return e ? Number(e.textContent) : 0; })()"); ev("document.querySelector('.esf[data-f5=dev]').click()"); pg.wait_for_selector('.f5sw'); pg.wait_for_timeout(1200); pg.screenshot(path=OUT + f'dev-tra-{w}.png')
        T = ev("[...document.querySelectorAll('.f5c')].map(e => e.querySelector('.h').innerText.replace(/\\s+/g, ' '))"); print('    ', T)
        if n:
            ok(num == len(T) == 6 and ev("document.querySelector('.f5sw em').textContent") == '6', f'el número de Hoy, el del interruptor y las tarjetas dicen lo mismo: {num}'); ok(T[0].endswith('Falta tu decisión') and 'REG' in T[1] and T[1].endswith('Falta registrarla') and all(t.endswith('Falta la pieza') for t in T[2:]), 'primero lo que decide él; cada una dice qué le falta')
            ok(pg.locator('.f5rec').count() == 0 and 'FIN0' not in pg.inner_text('#vCob') and pg.locator('#vCob h2').count() == 1, 'un solo título, ninguna repetida y ninguna terminada'); ok(ev("[...document.querySelectorAll('.f5c')].every(e => e.querySelectorAll('.send').length === 1)"), 'un solo botón principal por tarjeta')
            pg.click('.f5c [data-f5="rec"][data-id="hol"]'); pg.wait_for_timeout(200); pg.click('.f5c [data-f5="rec"][data-id="hol"]'); pg.wait_for_timeout(3500); ok(pg.locator('.f5c').count() == 5, 'con la pieza en la mano y ya registrada, sale de En trámite')
        else: ok('Nada en trámite' in pg.inner_text('#vCob') and pg.locator('.f5sw em').count() == 0, 'vacío se entiende')
        q = ev("VA.length"); pg.click('.f5sw [data-k="fin"]'); pg.wait_for_timeout(900); ok(ev("VA.length") == q, 'cambiar de parte no gasta consultas'); ok(pg.locator('.f5fi').count() == (n + 2 if n else 0) and pg.locator('.f5c').count() == 0, f'terminadas: {pg.locator(".f5fi").count()} renglones')
        if n: pg.click('.f5fi [data-id="fin0"]'); pg.wait_for_timeout(300); ok('Pieza confirmada' in pg.inner_text('.f5fd'), 'el detalle se abre al tocar')
        pg.screenshot(path=OUT + f'dev-fin-{w}.png'); pg.click('.f5sw [data-f5="gar"]'); pg.wait_for_timeout(900); ok(pg.locator('.f5g').count() == 1 and ev("document.querySelector('.f5sw [data-f5=gar]').getAttribute('aria-pressed')") == 'true', 'garantías por modelo, sin perder el interruptor'); pg.screenshot(path=OUT + f'dev-gar-{w}.png')
        ok(ev("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.f5sw button')].every(e => e.scrollWidth <= e.clientWidth + 1 && e.offsetHeight >= 44)"), 'nada se sale ni se corta'); ok(not errs, 'sin errores: ' + str(errs[:3])); pg.close()
    b.close()
print('\nRESULTADO: ' + ('todo bien' if not fallas else f'{len(fallas)} FALLAS: ' + ' | '.join(fallas))); sys.exit(1 if fallas else 0)
