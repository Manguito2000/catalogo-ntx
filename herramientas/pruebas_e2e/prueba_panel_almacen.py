"""Panel del almacén por tipo (31 dic 2026): piezas devueltas, tareas, conteo y despachos, cada uno en su módulo, con índice arriba. Emerson de verdad y «Ver la app como Emerson» muestran lo mismo. Datos inventados. /beta/; con --todos, la versión para todos."""
import sys
from playwright.sync_api import sync_playwright
fallas = []; OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/' + ('' if '--todos' in sys.argv else 'beta/')
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + str(t))
    if not c: fallas.append(t)
SIM = """([adm, n, vacio]) => { const f = Math.floor(Date.now() / 1000), P = (id, o) => Object.assign({ id, ven:'Elías', cli:'ELÍAS ISTANBOULIE', nota:'NE4338', tipo:'e', l:[['MT1001', 1]], t:f, ent:0, ea:'', est:'a' }, o); window.PID = [];
  const D = [...Array(n)].map((_, i) => ({ id:'n' + i, num:'NE44' + (10 + i), cli:'CLIENTE ' + i, ven:'Gabriel', tag:'gabriel', l:[['MT608', 2]], tot:50, est:i === n - 1 ? 'salió' : 'por despachar', t:f - 3600, ts:f }));
  const R = async (a, x) => { PID.push(a); return a === 'dvpor' ? { estado:'ok', dadas:vacio ? [] : [P('g', { tipo:'g', ent:f, ea:'emerson', l:[['MT605', 1]] })].concat(adm ? [P('r', { ent:f, ea:'reinhard', cli:'DE REINHARD' })] : []), otras:vacio ? [] : [P('e', {})] } : a === 'f4desps' ? { estado:'ok', desp:vacio ? [] : D } : a === 'f4cams' ? { estado:'ok', cams:[] }
    : a === 'f4tars' ? { estado:'ok', v:2, fija:{ on:!vacio, hecha:false }, libres:vacio ? [] : [{ id:'t1', ti:'Ordenar el pasillo 2', no:'', hecha:false }, { id:'t2', ti:'Barrer', no:'', hecha:true }], conteo:vacio ? null : { id:'x', codigos:['MT608', 'C154A', 'MT1'], pend:[] } } : a === 'f4conts' ? { estado:'ok', hechos:{} } : { estado:'no' }; };
  cbSrv = R; admSrv = R; F5.tags = ['*']; F5.por = null; F4.desp = null; TA.d = null; F4.dflt = true; S.adm = adm ? 'X' : ''; F4.almacen = adm ? [] : [S.yo.tag]; if(adm) FA.prueba = true; go('despachos'); }"""
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w, tema, adm, n, va in ((402, 'light', False, 21, False), (402, 'dark', True, 4, False), (320, 'light', False, 3, False), (390, 'light', False, 0, True)):
        print(w, tema, 'vista de administración' if adm else 'Emerson', 'vacío' if va else ''); pg = b.new_page(viewport={'width': w, 'height': 874}, is_mobile=True, has_touch=True, color_scheme=tema, device_scale_factor=2); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(9000); ev = pg.evaluate
        pg.goto(BASE); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500); ev("localStorage.setItem('ntx-bienv','1')"); ev(SIM, [adm, n, va]); pg.wait_for_timeout(2200)
        pg.screenshot(path=OUT + f'alm-{w}{"-adm" if adm else ""}{"-va" if va else ""}.png'); pg.screenshot(path=OUT + f'alm-{w}{"-adm" if adm else ""}{"-va" if va else ""}-todo.png', full_page=True)
        M = ev("[...document.querySelectorAll('.alM')].map(e => e.id)"); I = ev("Object.fromEntries([...document.querySelectorAll('.alI button')].map(e => [e.dataset.al, Number(e.querySelector('b').textContent)]))"); print('    ', M, I)
        if va: ok(M == ['al-tar', 'al-con', 'al-des'] and set(I.values()) == {0}, 'sin nada: tres módulos al día y sin piezas')
        else:
            ok(M == ['al-pie', 'al-tar', 'al-con', 'al-des'], 'un módulo por tipo'); ok(I == {'pie': 1, 'tar': 2, 'con': 3, 'des': n - 1}, 'el índice cuenta lo que falta de cada tipo')
            t = pg.inner_text('#al-pie'); ok('MT1001' in t and 'La tiene Elías' in t and 'va al estante' in t and 'apártala' in t and 'DE REINHARD' not in t, 'las piezas: la de garantía se aparta, la otra va al estante, y las que dieron a Reinhard no salen')
            ok(ev("new Set([...document.querySelectorAll('.alM > header')].map(e => getComputedStyle(e).backgroundColor)).size") == 4, 'cuatro colores distintos'); ok(ev("(() => { const y = document.querySelector('.f4ya'), d = document.querySelector('#al-des'); return !!y && !d.contains(y) && y.getBoundingClientRect().top > d.getBoundingClientRect().bottom; })()"), 'lo que ya salió va al final, fuera de los despachos')
            pg.click('.alI [data-al="des"]'); pg.wait_for_timeout(900); y = ev("document.querySelector('#al-des').getBoundingClientRect().top - document.querySelector('header.top').getBoundingClientRect().bottom"); ok(0 <= y < 200, f'tocar el índice lleva al módulo ({y:.0f})')
            pg.click('[data-f5e="tengo"] >> nth=0'); pg.wait_for_timeout(200); pg.click('[data-f5e="tengo"] >> nth=0'); pg.wait_for_timeout(600); q = ev("PID.includes('dvrecibe')"); ok(q != adm and ('no se guarda nada' in pg.inner_text('#al-pie')) == adm, 'en la vista de prueba no se guarda; Emerson sí')
        ok(ev("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.alI button, .alI small, .alI span')].every(e => e.scrollWidth <= e.clientWidth + 1)"), 'nada se sale ni se corta'); ok(not errs, 'sin errores: ' + str(errs[:3])); pg.close()
    b.close()
print('\nRESULTADO: ' + ('todo bien' if not fallas else f'{len(fallas)} FALLAS: ' + ' | '.join(fallas))); sys.exit(1 if fallas else 0)
