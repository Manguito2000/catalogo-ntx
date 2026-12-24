"""Administrar y Vender (MO, 24 dic 2026): dos ambientes que se distinguen por color, marco, nombre y palabras; la puerta va en la esquina, y cada aviso sigue llegando a su pantalla. Datos inventados."""
import sys, os
from playwright.sync_api import sync_playwright
fallas = []; OUT = '/tmp/ntx-e2e/capturas/'; TODOS = '--todos' in sys.argv; BASE = 'http://localhost:8701/catalogo-ntx/' + ('' if TODOS else 'beta/')
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + str(t))
    if not c: fallas.append(t)
SIM = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'prueba_aviso_destino.py'), encoding='utf-8').read().split('SIM = """')[1].split('"""')[0]
BARRA = "[...document.querySelectorAll('#nav button')].filter(b => b.offsetWidth).map(b => b.querySelector('span:not(.bdg)').textContent)"
AQUI = "(() => { const b = document.querySelector('#nav button[aria-current=page]'); return b && b.offsetWidth ? b.querySelector('span:not(.bdg)').textContent : ''; })()"
NUM = "s => { const b = document.querySelector(s); return b && !b.hidden && b.offsetWidth ? Number(b.textContent) || 0 : 0; }"
def abre(pw, w=402, h=800, ini='', adm=True, **k):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=True, has_touch=True, **k); ctx.add_init_script("localStorage.setItem('ntx-bienv','1');" + ini)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(9000)
    pg.goto(BASE); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500)
    if adm: pg.evaluate("CB.t0 = Date.now() + 9e9"); pg.evaluate(SIM); pg.evaluate("(() => { cobNav(VISTA || 'catalogo'); return admCarga(true); })()"); pg.wait_for_timeout(1200)
    return b, pg, errs
with sync_playwright() as pw:
    print('LOS DOS MODOS'); b, pg, errs = abre(pw); ev = pg.evaluate
    ok(ev(BARRA) == ['Pedidos', 'Cobros', 'Clientes', 'Admin'] and ev(AQUI) == 'Pedidos', 'Vender: sus tres secciones y la puerta a Administrar: ' + str(ev(BARRA)))
    ok(ev("document.querySelector('#navAdm i svg') && document.querySelector('#navAdm i svg').getBoundingClientRect().width > 10"), 'la puerta lleva su dibujo desde el principio')
    n = ev(NUM, '#admN'); ok(n > 0, f'la puerta dice cuánto espera del otro lado: {n}')
    pg.tap('#navAdm'); pg.wait_for_timeout(1300)
    ok(ev(BARRA) == ['Hoy', 'Ventas', 'Facturas', 'Ingresos', 'Ir a vender'] and ev(AQUI) == 'Hoy' and pg.inner_text('#ttl') == 'Admin', 'Administrar: cuatro secciones, la puerta a Vender y el modo escrito arriba')
    s = [ev(NUM, f'[data-moa={k}] .bdg') for k in ('hoy', 'ped', 'fac', 'cob')]; ok(sum(s) == n, f'los números de abajo suman lo que decía la puerta: {s} = {n}')
    ok(pg.is_hidden('#sub2'), 'ya no hay segunda fila de pestañas arriba'); pg.screenshot(path=OUT + 'modo-hoy.png')
    ok(ev("[...document.querySelectorAll('#nav button')].filter(b => b.offsetWidth).map(b => b.querySelector('span:not(.bdg)').textContent).filter((t, i, a) => a.indexOf(t) !== i).length") == 0, 'ningún nombre sale dos veces')
    print('SE NOTA EN QUÉ LADO ESTÁ')
    AMB = "(() => { const c = e => getComputedStyle(e), h = document.querySelector('header.top'); return { cab: c(h).backgroundColor, barra: c(document.querySelector('#nav')).backgroundColor, fondo: c(document.body).backgroundColor, marco: c(document.querySelector('#moMarco')).display, puerta: c(document.querySelector('#navAdm')).backgroundColor, tema: document.querySelector('meta[name=theme-color]').content, emb: document.querySelector('#moEmb').offsetWidth, logo: h.querySelector('.t1>img').offsetWidth, cort: document.querySelector('#moCort').hidden }; })()"
    A = ev(AMB); ba = ev(BARRA); ev("go('catalogo')"); pg.wait_for_timeout(600); V = ev(AMB); bv = ev(BARRA); ev("go('admin')"); pg.wait_for_timeout(700)
    ok(all(A[k] != V[k] for k in ('cab', 'barra', 'fondo', 'puerta', 'tema')), f"cabecera, barra, fondo, puerta y borde del teléfono cambian de color: {V['cab']} → {A['cab']}"); ok(A['marco'] == 'block' and V['marco'] == 'none', 'el marco solo existe en Administrar'); ok(A['emb'] and not A['logo'] and V['logo'] and not V['emb'], 'arriba, el maletín en un lado y el logo NTX en el otro'); ok(A['cort'] and V['cort'], 'la cortina no se queda puesta')
    ok(not set(ba[:-1]) & set(bv[:-1]), f'ningún nombre se repite entre los dos lados: {bv[:-1]} / {ba[:-1]}'); ok(ev(NUM, '#admN') == 0, 'la puerta a Vender no lleva número')
    ct = ev("""(() => { const l = c => { const v = c.match(/[\\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, r = (a, b) => { const x = l(a), y = l(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }, c = e => getComputedStyle(e), n = c(document.querySelector('#nav')).backgroundColor, d = c(document.querySelector('#navAdm')), m = document.querySelector('.moa[aria-current=false]'); return [r(c(m).color, n), r(d.color, d.backgroundColor)]; })()"""); ok(min(ct) >= 4.5, 'se lee bien (contraste mínimo 4,5): ' + str([round(x, 1) for x in ct]))
    pg.tap('[data-moa="ped"]'); pg.wait_for_timeout(700); t = ev("[...document.querySelectorAll('#sub2 button')].filter(b => b.offsetWidth).map(b => b.querySelector('span').textContent)")
    ok(t == ['Pedidos', 'Presupuestos'] and 'SO2600' in pg.inner_text('#vCob'), 'Ventas: el interruptor Pedidos | Presupuestos'); pg.screenshot(path=OUT + 'modo-ped.png')
    pg.tap('#sub2 [data-i="2"]'); pg.wait_for_timeout(700); ok(ev('AD.tab') == 'pre' and ev(AQUI) == 'Ventas' and ev("document.querySelector('#sub2 [data-i=\"2\"]').getAttribute('aria-pressed')") == 'true', 'Presupuestos sigue dentro de Ventas')
    pg.tap('[data-moa="cob"]'); pg.wait_for_timeout(900); ok(pg.locator('.mrmenu button:visible').count() == 5 and pg.is_hidden('#sub2') and ev(AQUI) == 'Ingresos', 'Ingresos abre en su lista de cinco')
    pg.tap('.mrmenu [data-k="reg"]'); pg.wait_for_timeout(700); ok('Ingresos' in pg.inner_text('#hBack'), 'dentro, el «‹» de arriba dice Ingresos'); pg.tap('[data-moa="cob"]'); pg.wait_for_timeout(700); ok(pg.locator('.mrmenu button:visible').count() == 5, 'tocar Ingresos otra vez vuelve a la lista')
    pg.tap('[data-moa="hoy"]'); pg.wait_for_timeout(700); pg.tap('.esf[data-f3="eq"]'); pg.wait_for_timeout(700); ok(ev('AD.tab') == 'eq' and ev(AQUI) == 'Hoy' and pg.is_visible('#hBack'), 'Equipo cuelga de Hoy')
    pg.go_back(); pg.wait_for_timeout(800); ok(ev('AD.tab') == 'hoy' and ev('VISTA') == 'admin', '«atrás» del teléfono vuelve a Hoy')
    print('LA PUERTA VUELVE A DONDE ESTABA')
    pg.tap('#navAdm'); pg.wait_for_timeout(1200); ok(ev('VISTA') == 'catalogo', 'Vender: la pantalla donde se quedó'); pg.tap('#navCli'); pg.wait_for_timeout(700)
    pg.tap('#navAdm'); pg.wait_for_timeout(1200); ok(ev('VISTA') == 'admin' and ev('AD.tab') == 'hoy', 'Administrar: también'); pg.tap('#navAdm'); pg.wait_for_timeout(1200); ok(ev('VISTA') == 'clientes' and ev(AQUI) == 'Clientes', 'y de vuelta a Clientes')
    ok(ev("document.querySelector('main.wrap').getAnimations().length") == 0, 'el giro no deja restos')
    ev("(() => { const t = document.querySelector('#navAdm'); t.click(); t.click(); t.click(); return 1; })()"); pg.wait_for_timeout(1300); ok(ev('VISTA') == 'admin' and ev(AQUI) == 'Hoy', 'tres toques seguidos no la confunden')
    print('CADA AVISO, DESDE VENDER')
    for ti, tab, sec in [('Cobro de Gabriel', 'cob', 'Ingresos'), ('Descuento de contado · G-0010', 'cob', 'Ingresos'), ('Emerson avisa una diferencia', 'cob', 'Ingresos'), ('Gabriel te entregó una pieza', 'cob', 'Ingresos'), ('Gabriel te recuerda una pieza', 'cob', 'Ingresos'),
                         ('Pedido nuevo · Gabriel', 'ped', 'Ventas'), ('Stock por corregir · NE4310', 'ped', 'Ventas'), ('Presupuesto nuevo · Gabriel', 'pre', 'Ventas'), ('Factura fiscal · Gabriel', 'fac', 'Facturas'), ('Comprobante de retención · Gabriel', 'fac', 'Facturas'),
                         ('Garantía por aprobar · Gabriel', 'dev', 'Hoy'), ('Devolución por aprobar · Gabriel', 'dev', 'Hoy'), ('No alcanza · NE4310', 'cam', 'Hoy'), ('Nota corregida · NE4310', 'cam', 'Hoy'), ('No pude corregir · NE4310', 'cam', 'Hoy'), ('Diferencia de inventario · MT1', 'dif', 'Hoy'),
                         ('Gabriel pide entrar desde otro dispositivo', 'eq', 'Hoy'), ('Aviso al equipo: hola', 'eq', 'Hoy'), ('Revisión de la mañana', 'hoy', 'Hoy')]:
        ev("go('cobros')"); pg.wait_for_timeout(350); ev("t => { avBanner([{ ti:t, tx:'x' }]); document.getElementById('avBan').click(); }", ti); pg.wait_for_timeout(1000)
        r = ev("[VISTA, AD.tab]"); ok(r == ['admin', tab] and ev(AQUI) == sec and ev(BARRA)[0] == 'Hoy', f'«{ti}» → {sec}' + ('' if sec == tab else f' ({tab})') + ('' if r == ['admin', tab] else f' ✘ {r}'))
    ok(ev('AD.sub') is not None and not errs, 'sin errores de página: ' + str(errs[:3]))
    print('UN COBRO A MEDIO LLENAR'); ev("(() => { AD.tab = 'cob'; go('admin'); return 1; })()"); pg.wait_for_timeout(700); ev("(() => { CB.nota = 'zz'; CB.f = cbF0(); CB.f.ze = '50'; return 1; })()"); dl = []; pg.on('dialog', lambda d: (dl.append(d.message), d.dismiss()))
    ev("document.querySelector('#navAdm').click()"); pg.wait_for_timeout(700); ok(len(dl) == 1 and ev('VISTA') == 'admin' and ev('CB.f.ze') == '50', 'la puerta pregunta antes de salir y no borra nada'); ev("document.querySelector('[data-moa=ped]').click()"); pg.wait_for_timeout(400); ok(len(dl) == 2 and ev('AD.tab') == 'cob', 'las secciones, igual')
    ev("(() => { CB.nota = null; CB.f = cbF0(); return 1; })()"); b.close()
    print('TODOS LOS ANCHOS')
    for w in (320, 344, 360, 375, 390, 430, 800):
        b, pg, errs = abre(pw, w, 700); r = []
        for lado in ('ven', 'adm'):
            r.append(pg.evaluate("[...document.querySelectorAll('#nav button')].filter(b => b.offsetWidth).filter(b => { const s = b.querySelector('span:not(.bdg)').getBoundingClientRect(), r = b.getBoundingClientRect(); return s.left < r.left - .5 || s.right > r.right + .5 || r.width < 44 || r.height < 44; }).map(b => b.textContent).join()") or pg.evaluate('document.documentElement.scrollWidth - innerWidth'))
            if lado == 'ven': pg.tap('#navAdm'); pg.wait_for_timeout(1200); pg.tap('[data-moa="ped"]'); pg.wait_for_timeout(500)
        ok(r == [0, 0] and not errs, f'{w} px: los nombres caben y nada se desborda {r}'); b.close()
    b, pg, errs = abre(pw, reduced_motion='reduce'); pg.tap('#navAdm'); pg.wait_for_timeout(300); ok(pg.evaluate('VISTA') == 'admin' and pg.evaluate(AQUI) == 'Hoy' and not errs, 'con «reducir movimiento» cambia sin girar'); b.close()
    print('QUIEN NO ES ADMINISTRACIÓN'); b, pg, errs = abre(pw, adm=False); ok(pg.evaluate(BARRA) == ['Pedidos', 'Cobros', 'Clientes'] and not errs, 'el vendedor ve lo de siempre: ' + str(pg.evaluate(BARRA))); b.close()
    print('APAGADA (ntx-mo = 0)'); b, pg, errs = abre(pw, ini="localStorage.setItem('ntx-mo','0');"); pg.tap('#navAdm'); pg.wait_for_timeout(900); ok(pg.evaluate(BARRA) == ['Pedidos', 'Cobros', 'Clientes', 'Admin'] and pg.locator('#sub2 button:visible').count() == 5 and not errs, 'vuelve a la versión anterior'); b.close()
print('RESULTADO:', 'todo bien' if not fallas else str(len(fallas)) + ' fallas: ' + ' | '.join(str(f) for f in fallas)); sys.exit(1 if fallas else 0)
