"""Menú de abajo en el iPhone (31 dic 2026): la corrección de la «barra desprendida» no puede esconderlo. Un hueco chico (la franja de la hora, 62 puntos) puede ser falso:
la barra no se mueve, solo se rellena debajo. Un hueco grande (el del teclado) sí se corrige. Datos inventados; el iPhone se imita. /beta/; con --todos, la versión para todos."""
import sys, os
from playwright.sync_api import sync_playwright
fallas = []; OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/' + ('' if '--todos' in sys.argv else 'beta/')
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + str(t))
    if not c: fallas.append(t)
SIM = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'prueba_aviso_destino.py'), encoding='utf-8').read().split('SIM = """')[1].split('"""')[0]
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'
ABAJO = """s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return { base: Math.round(r.bottom), alto: innerHeight, pin: getComputedStyle(document.documentElement).getPropertyValue('--pin').trim() || '0px' }; }"""
TOCA = "document.dispatchEvent(new Event('touchend'))"
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx = b.new_context(viewport={'width': 402, 'height': 874}, is_mobile=True, has_touch=True, user_agent=UA)
    ctx.add_init_script("localStorage.setItem('ntx-bienv','1'); Object.defineProperty(navigator, 'standalone', { get: () => true });")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(9000); ev = pg.evaluate
    pg.goto(BASE); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500)
    ev("CB.t0 = Date.now() + 9e9"); ev(SIM); ev("(() => { document.activeElement.blur(); cobNav(VISTA || 'catalogo'); return admCarga(true); })()"); pg.wait_for_timeout(1000)
    for v in ('admin', 'cobros', 'clientes', 'catalogo'):
        pg.set_viewport_size({'width': 402, 'height': 874}); ev("v => { go(v); window.scrollTo(0, 0); }", v); ev(TOCA); pg.wait_for_timeout(1100); a = ev(ABAJO, '#nav')
        ok(a['base'] == a['alto'], f'{v}: normal, el menú termina en el borde {a}')
        pg.set_viewport_size({'width': 402, 'height': 812}); ev(TOCA); pg.wait_for_timeout(1100); a = ev(ABAJO, '#nav'); pg.screenshot(path=OUT + f'menu-iphone-{v}.png')
        ok(a['base'] <= a['alto'], f'{v}: la pantalla mide 62 menos y el menú se ve entero {a}')
    ok(ev("(() => { const n = document.querySelector('#nav'), f = getComputedStyle(n, '::after'); return f.content !== 'none' && parseFloat(f.height) >= 100 && f.backgroundColor === getComputedStyle(n).backgroundColor; })()"), 'si el hueco fuera de verdad, debajo del menú queda su mismo color')
    pg.set_viewport_size({'width': 402, 'height': 574}); ev(TOCA); pg.wait_for_timeout(1100); a = ev(ABAJO, '#nav'); ok(a['pin'] == '300px', f'el hueco grande que deja el teclado se sigue corrigiendo {a}')
    ev("go('admin')"); ev(TOCA); pg.set_viewport_size({'width': 402, 'height': 812}); pg.wait_for_timeout(1100); a = ev(ABAJO, '#nav'); ok(a['pin'] == '0px', f'y al arreglarse vuelve a su sitio {a}')
    ok(ev("document.documentElement.classList.contains('hueco')"), 'los botones fijos de pago y pedido también se rellenan, sin moverse')
    pg.set_viewport_size({'width': 402, 'height': 874}); ev(TOCA); pg.wait_for_timeout(900); ok(not ev("document.documentElement.classList.contains('hueco')"), 'con la pantalla completa no hay relleno'); ok(not errs, 'sin errores de página: ' + str(errs[:3])); b.close()
print('\nRESULTADO: ' + ('todo bien' if not fallas else f'{len(fallas)} FALLAS: ' + ' | '.join(fallas))); sys.exit(1 if fallas else 0)
