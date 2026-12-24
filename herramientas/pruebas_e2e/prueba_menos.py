"""Menos repetición (MR, 24 dic 2026): Cobros, ficha del cliente, Clientes, Revisar pedido, Perfil y Admin › Cobros.
Datos inventados. Corre sobre /beta/ (con la bandera) y comprueba que la versión para todos sigue como estaba."""
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8701/catalogo-ntx/'; COD = 'PRUEBA-AAAA-BBBB-CCCC'; fallas = []
DAT = open(__file__.replace('prueba_menos.py', 'prueba_pedidos_cobros.py')).read().split("DAT = '''")[1].split("'''")[0]
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + str(t))
    if not c: fallas.append(t)
def abre(pw, w=402, h=874, url='beta/'):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True)
    ctx.add_init_script("localStorage.setItem('ntx-bienv','1')")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(9000)
    pg.goto(BASE + url); pg.fill('#accCod', COD); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1300)
    pg.evaluate("CB.t0 = Date.now() + 9e9"); pg.evaluate(DAT)
    pg.evaluate("(() => { const s = document.createElement('style'); s.textContent = '#eqAct{display:none!important}'; document.head.append(s); })()")
    return b, pg, errs
def va(pg, s): pg.tap(s); pg.wait_for_timeout(700)
with sync_playwright() as pw:
    for w, h in [(402, 874), (320, 640), (800, 1180)]:
        print(f'{w}x{h}'); b, pg, errs = abre(pw, w, h); ev = pg.evaluate; ancho = lambda: ev("document.documentElement.scrollWidth - innerWidth") <= 0
        va(pg, '#navCob'); t = pg.inner_text('#vCob')
        ok(ev("document.getElementById('sub2').parentElement.classList.contains('t1')") and not pg.is_visible('#ttl') and ancho(), 'Cobros: el interruptor va en la primera fila')
        ok('Toca una nota' not in t and '¿Un solo pago' not in t and '..' not in t.replace('…', ''), 'sin las frases repetidas')
        ok(t.count('Un pago para varias') == 2 and ev("!!document.querySelector('#vCob [data-dv=abre]') && document.querySelector('#vCob .cbg').getBoundingClientRect().top < document.querySelector('#vCob [data-dv=abre]').getBoundingClientRect().top"), 'un enlace por cliente y la devolución después de las notas')
        va(pg, '[data-cb="multi"] >> nth=0'); ok(ev("!!CB.multi"), 'el enlace abre «un pago para varias»')
        va(pg, '#hBack'); ok(ev("document.getElementById('sub2').parentElement.classList.contains('t1')") and pg.is_visible('#sub2'), 'al volver, el interruptor sigue arriba')
        va(pg, '#sub2 [data-i="2"]'); ok(ev("[...document.querySelectorAll('.achips .achip')].every(a => a.getBoundingClientRect().right <= innerWidth)") and ev("[...document.querySelectorAll('.achips .cpill')].every(p => p.textContent.trim() !== '0')"), 'Historial: todos los filtros a la vista y sin ceros')
        va(pg, '#navCli'); ok(not pg.is_visible('#sub2') and ev("!document.getElementById('sub2').parentElement.classList.contains('t1')") and pg.is_visible('#sw3'), 'fuera de Cobros la cabecera queda normal')
        ok(pg.locator('#vCli .clsum').count() == 0 and pg.is_visible('#f2q'), 'Clientes: buscador primero, sin totales'); pg.fill('#f2q', 'elec'); pg.wait_for_timeout(300); ok(pg.locator('#vCli .clr').count() == 1, 'y sigue buscando'); pg.fill('#f2q', '')
        va(pg, '[data-f2="det"] >> nth=0'); y = ev("['#vCli .clsum', '#vCli [data-f2=pedido]', '#vCli .mrqa', '#vCli .clnt'].map(s => document.querySelector(s).getBoundingClientRect().top)")
        ok(y == sorted(y) and pg.locator('.mrqa button').count() == 3 and ancho(), 'ficha: totales, Hacer un pedido, tres botones, notas')
        ok('Sin compras en los últimos' not in pg.inner_text('#vCli'), 'sin cajas vacías')
        va(pg, '[data-f2="devol"]'); ok('¿De qué nota es la pieza?' in pg.inner_text('#vCob'), 'Devolución abre la devolución')
        va(pg, '#navCli'); ev("F2.det || (F2.det = 'b'); F2.det = document.querySelector('[data-f2=det]') ? null : F2.det; f2Render()"); pg.wait_for_timeout(300)
        if pg.locator('[data-f2="det"]').count(): va(pg, '[data-f2="det"] >> nth=0')
        va(pg, '[data-f2="pedido"]'); ok(ev("!!(S.cliente && S.cliente.id)"), 'Hacer un pedido deja el cliente puesto')
        ev("go('catalogo')"); pg.wait_for_timeout(600); va(pg, '#grid .add:not(.f4av):not([disabled]) >> nth=0'); va(pg, '#btnCart')
        r = ev("(() => { const b = document.getElementById('sendA').getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect(); return [b.bottom, n.top] })()")
        ok(r[0] <= r[1] and ancho(), 'Revisar: Enviar siempre a la vista, sobre la barra de abajo'); ok(pg.locator('#vPed .mrpie .sum').count() == 1 and pg.locator('#vPed .sel small', has_text='#').count() == 0, 'con el total al lado y sin la etiqueta interna')
        alto = ev("document.querySelector('.mrpie').offsetHeight"); ok(alto <= 104 and ev("getComputedStyle(document.querySelector('#sendA')).display") == 'flex', f'la barra fija es baja: {alto} px')
        va(pg, '#vPed [data-act="inc"] >> nth=0'); ok(pg.locator('#vPed .mrpie').count() == 1 and pg.locator('#vPed .sum').count() == 1 and '2 piezas' in pg.inner_text('.mrpie').lower(), 'al cambiar cantidades la barra se actualiza y no se duplica')
        va(pg, '[data-act="vaciar"]'); ok('Toca otra vez' in pg.inner_text('[data-act="vaciar"]'), 'vaciar pide un segundo toque'); va(pg, '[data-act="vaciar"]'); ok(ev("Object.keys(S.cart).length") == 0, 'y vacía')
        va(pg, '#btnPerfil'); ok(pg.inner_text('#pfX') == '✕' and pg.locator('#pfX').bounding_box()['height'] >= 44, 'Perfil: la ✕ en la esquina'); va(pg, '#pfX'); ok(not pg.is_visible('#pfH'), 'y cierra')
        ev("(() => { S.adm = 'LLAVE-PRUEBA'; AD.tab = 'hoy'; go('admin'); })()"); pg.wait_for_timeout(1500); ok('jala hacia' not in pg.inner_text('#vCob'), 'Admin: al pie solo la hora')
        va(pg, '#sub2 [data-i="4"]'); pg.wait_for_timeout(600); ok(pg.locator('.mrmenu button').count() == 5 and not pg.is_visible('.cbsubs') and ancho(), 'Admin › Cobros abre en lista de cinco')
        for k in ['ef', 'reg', 'dif', 'car', 'iva']:
            va(pg, f'.mrmenu [data-k="{k}"]'); c = ev("AD.cb.sub") == k and pg.locator('.mrmenu').count() == 0
            va(pg, '#hBack'); ok(c and pg.locator('.mrmenu button').count() == 5, f'entra a «{k}» y vuelve con atrás')
        ev("go('catalogo')"); pg.wait_for_timeout(500); ev("avVa({ t:'cob' })"); pg.wait_for_timeout(1800); ok(ev("AD.cb.sub") == 'reg' and pg.locator('.mrmenu').count() == 0, 'un aviso de cobro abre directo, sin pasar por la lista')
        ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
    print('LA DE TODOS, como estaba'); b, pg, errs = abre(pw, url=''); va(pg, '#navCob'); t = pg.inner_text('#vCob')
    ok(not pg.evaluate("document.body.classList.contains('mr')") and '¿Un solo pago cubre varias notas?' in t and not errs, 'sin ningún cambio para los vendedores'); b.close()
print('RESULTADO: ' + ('todo bien' if not fallas else 'FALLAS: ' + '; '.join(fallas)))
