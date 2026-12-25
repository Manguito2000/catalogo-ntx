"""Menos repetición (MR, 24 dic 2026): Cobros, ficha del cliente, Clientes, Revisar pedido, Perfil y Admin › Cobros.
Datos inventados. Corre sobre /beta/ y comprueba que la versión para todos tiene lo mismo (y que la bandera lo puede apagar)."""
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
LLENA = """n => { const L = ITEMS.filter(i => price(i.c) != null && !sinStock(i.c) && i.c.startsWith('MT')).slice(0, n); S.cart = {}; L.forEach((i, k) => S.cart[i.c] = Math.min(tope(i.c), k % 3 + 1)); S.cliente = { id:S.clientes[0].id, nombre:S.clientes[0].n, tag:'prueba' };
  S.tipo = 'pedido'; S.tarifa = 'usd'; S.quit = ['MT55']; save(); renderGrid(); go('pedido'); renderPed(); window.scrollTo(0, 0); }"""
def baja(pg, d, k=12):
    pg.mouse.move(150, 250)
    for _ in range(k): pg.mouse.wheel(0, d); pg.wait_for_timeout(40)
    pg.wait_for_timeout(1300)
def revisar(pw):
    print('REVISAR PEDIDO'); b, pg, errs = abre(pw, 402, 718); ev = pg.evaluate; pg.wait_for_timeout(1500); ev(LLENA, 10); pg.wait_for_timeout(900)
    enteras = lambda: ev("(() => { const t = document.querySelector('.mrpie').getBoundingClientRect().top, h = Math.max(0, document.querySelector('header.top').getBoundingClientRect().bottom); return [...document.querySelectorAll('#vPed .ln')].filter(e => { const r = e.getBoundingClientRect(); return r.bottom <= t + 1 && r.top >= h - 1; }).length })()")
    pos = lambda: ev("[document.querySelector('header.top').getBoundingClientRect().bottom, document.getElementById('nav').getBoundingClientRect().top, document.querySelector('.mrpie').getBoundingClientRect().bottom, innerHeight]")
    ok(ev("document.querySelector('#vPed .msg').getBoundingClientRect().top < document.querySelector('#vPed .box').getBoundingClientRect().top"), 'el aviso de piezas quitadas por stock va arriba, antes de poder enviar')
    ev("S.quit = []; renderPed()"); pg.wait_for_timeout(300); n = enteras(); ok(n >= 3, f'al abrir se ven {n} piezas enteras (antes 1)'); p = pos(); ok(abs(p[2] - p[1]) <= 2, 'la barra apoya justo sobre el menú')
    baja(pg, 40); p = pos(); n = enteras(); ok(p[0] <= 0 and p[1] >= p[3] and abs(p[2] - p[3]) <= 2, 'al bajar se van la cabecera y el menú; el total y Enviar quedan en el borde'); ok(n >= 6, f'bajando caben {n} piezas enteras')
    y = ev("scrollY"); t0 = pg.inner_text('.mrpie .sum b'); i = ev("[...document.querySelectorAll('#vPed [data-act=dec]')].findIndex(e => { const r = e.getBoundingClientRect(); return r.top > 200; })"); c = ev("i => document.querySelectorAll('#vPed [data-act=inc]')[i].dataset.c", i); q0 = ev("c => S.cart[c]", c)
    ev("i => document.querySelectorAll('#vPed [data-act=inc]')[i].click()", i); pg.wait_for_timeout(600); p = pos(); ok(ev("c => S.cart[c]", c) == q0 + 1 and pg.inner_text('.mrpie .sum b') != t0 and abs(ev("scrollY") - y) < 3 and abs(p[2] - p[3]) <= 2, 'subir una cantidad cambia el total sin mover la página ni la barra')
    k = pg.locator('#vPed .ln').count(); ev("i => document.querySelectorAll('#vPed [data-act=del]')[i].click()", i); pg.wait_for_timeout(900); ok(pg.locator('#vPed .ln').count() == k - 1 and pg.locator('.mrpie').count() == 1, 'quitar una pieza')
    baja(pg, -40, 6); p = pos(); ok(p[0] > 50 and p[1] < p[3] and abs(p[2] - p[1]) <= 2, 'al subir vuelven las dos')
    baja(pg, 40); pg.go_back(); pg.wait_for_timeout(2000); ok(pg.is_visible('#grid') and ev("document.querySelector('header.top').getBoundingClientRect().top") >= -1 and pg.locator('.mvf').count() == 0, 'salir con las barras retiradas: la otra pantalla llega completa')
    ev(LLENA, 1); pg.wait_for_timeout(500); ev("S.quit = []; renderPed()"); baja(pg, 40); ok(pos()[0] > 50, 'con un pedido corto no se esconde nada')
    pg.fill('#nota', 'uno\ndos\ntres\ncuatro'); ok(60 < ev("document.getElementById('nota').offsetHeight") <= 180 and ev("S.nota").startswith('uno'), 'la nota crece al escribir'); pg.evaluate("document.activeElement.blur()"); pg.wait_for_timeout(500)
    va(pg, '[data-tipo="presupuesto"]'); ok(pg.locator('.mrpie [data-f2="cotimg"].send').count() == 1 and pg.locator('.mrpie #sendA').count() == 0 and pg.is_visible('#sendA'), 'presupuesto: la barra lleva la cotización; pedirlo a administración queda en la página'); va(pg, '[data-tipo="pedido"]')
    va(pg, '[data-act="clx"]'); ok(pg.locator('.mrpie #sendA:disabled').count() == 1 and 'Elige el cliente' in pg.inner_text('.mrpie'), 'sin cliente, la barra dice qué falta')
    va(pg, '[data-act="clnew"]'); ok(ev("[...document.querySelectorAll('#vPed .box *')].every(e => e.getBoundingClientRect().right <= innerWidth)"), 'cliente nuevo: nada se sale de la pantalla'); va(pg, '[data-act="clx"]')
    ev(LLENA, 10); pg.wait_for_timeout(500); baja(pg, 40); ev("document.getElementById('sendA').click()"); pg.wait_for_timeout(1500); ok('Pedido recibido' in pg.inner_text('#vPed') and pg.locator('.mrpie').count() == 0 and ev("document.querySelector('header.top').getBoundingClientRect().top") >= 0, 'enviar con las barras retiradas: llega y todo vuelve a su sitio')
    ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
MAS = """(() => { const base = S.nt.slice(); for(let k = 0; k < 8; k++) base.forEach((n, i) => { const m = n.slice(); m[0] = n[0] + 'x' + k; m[1] = 'NE5' + k + i; S.nt.push(m); }); })()"""
def asentadas(pw, url='beta/'):
    print('LAS BARRAS NO QUEDAN A MEDIAS'); b, pg, errs = abre(pw, 402, 718, url); ev = pg.evaluate; pg.wait_for_timeout(1500)
    for n in (3, 4, 5, 6):
        ev(LLENA, n); pg.wait_for_timeout(500); ev("S.quit = []; renderPed()"); baja(pg, 45, 14); v = ev("SOL.v"); ok(v in (0, 1), f'pedido de {n} piezas: {"retiradas" if v else "a la vista"}')
    ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
def otras(pw):
    """FQ: cada pantalla según lo que se hace en ella"""
    for w, h in [(402, 718), (320, 568)]:
        print(f'CADA PANTALLA A LO SUYO {w}x{h}'); b, pg, errs = abre(pw, w, h); ev = pg.evaluate; pg.wait_for_timeout(1500); ev(MAS)
        R = lambda s: ev(f"(() => {{ const r = document.querySelector('{s}').getBoundingClientRect(); return [r.top, r.bottom] }})()")
        menu = lambda: ev("getComputedStyle(document.getElementById('nav')).visibility === 'visible' && document.getElementById('nav').getBoundingClientRect().bottom <= innerHeight + 1")
        fuera = lambda: R('header.top')[1] <= 1 and R('#nav')[0] >= h - 1
        quieta = lambda: abs(R('header.top')[0]) <= 1
        va(pg, '#navCob'); baja(pg, 45); ok(fuera(), 'Pendientes (lista larga): cabecera y menú se retiran'); baja(pg, -45, 6); ok(quieta() and menu(), 'y vuelven al subir')
        baja(pg, 45); ev("[...document.querySelectorAll('[data-cb=open]')].find(e => e.getBoundingClientRect().top > 200).click()"); pg.wait_for_timeout(1500)
        ok(quieta() and not menu() and pg.is_visible('#hBack'), 'abrir una nota desde la lista bajada: cabecera completa con ‹ y sin menú'); ok(not pg.is_visible('.cbpie'), 'Capturas, sin foto todavía: sin franja vacía abajo')
        va(pg, '.cbsinc'); pg.fill('#cb_ef', '999'); ev("document.activeElement.blur()"); pg.wait_for_timeout(600); ev("y => window.scrollTo(0, y)", 0 if h > 600 else 240); pg.wait_for_timeout(500)   # en un teléfono muy bajo la caja de los montos empieza más abajo
        def firme(t): p = R('.cbpie'); ok(quieta() and not menu() and p[1] <= h + 1 and p[1] >= h - 2 and ev("(() => { const g = document.getElementById('cbGo').getBoundingClientRect(); return g.bottom <= innerHeight })()"), t)
        firme('Montos: Guardar en el borde y sin menú'); e = R('#cbErr'); ok(ev("document.getElementById('cbGo').disabled") and 'más de lo que falta' in pg.inner_text('.cbpie #cbErr') and e[0] > 0 and e[1] <= h, 'con Guardar gris se lee el motivo')
        ok(pg.locator('.cbtl .mas').count() == 1 and pg.locator('.cbtl .ok').count() == 0, '«Pagó de más» no va en verde')
        baja(pg, 30, 8); ok(quieta() and not menu(), 'al bajar no se mueve nada')
        for k in ev("[...document.querySelectorAll('#vCob .cbf input.fld.num')].filter(e => e.offsetHeight).map(e => e.id)"):
            ev("k => { const e = document.getElementById(k), r = e.getBoundingClientRect(); window.scrollBy(0, r.top - innerHeight * .55); }", k); pg.wait_for_timeout(500); pg.tap('#' + k); pg.wait_for_timeout(700)
            ok(R('#' + k)[0] >= R('#cbTop')[1] - 1, f'tocar «{k}» no lo esconde'); ev("document.activeElement.blur()"); pg.wait_for_timeout(300)
        n0 = ev("CB.nota"); va(pg, '#hBack'); ok(ev("CB.nota") == n0 or pg.locator('text=Salir sin guardar').count() or not menu(), 'con montos escritos, ‹ pregunta antes de salir')
        ev("CB.f = cbF0(); cobRender()"); pg.wait_for_timeout(400)
        if ev("!!CB.nota"): va(pg, '#hBack')
        pg.wait_for_timeout(700); ok(menu() and quieta() and ev("!document.getElementById('nav').inert"), 'al salir, el menú vuelve')
        ev("window.scrollTo(0, 0)"); va(pg, '[data-cb="multi"] >> nth=0'); ok(not menu() and pg.is_visible('.mrpie') and abs(R('.mrpie')[1] - h) <= 2 and 'Marca las notas' in pg.inner_text('.mrpie'), 'Un pago para varias: la barra dice qué falta')
        for i in range(3):
            ev(f"document.querySelectorAll('#vCob [data-cb-m]')[{i}].click()"); pg.wait_for_timeout(300)
            if i == 0: ok('Marca otra nota' in pg.inner_text('.mrpie') and pg.locator('.mrpie .send:disabled').count() == 1, 'con una, pide otra')
        t = pg.inner_text('.mrpie').lower(); ok('3 notas' in t and '$' in t and 'continuar' in t and abs(R('.mrpie')[1] - h) <= 2, 'con tres: cuántas, cuánto suman y Continuar, siempre a la vista'); baja(pg, 45); ok(quieta() and abs(R('.mrpie')[1] - h) <= 2 or R('.mrpie')[1] <= h, 'también al bajar')
        ok(ev("document.documentElement.scrollWidth - innerWidth") <= 0, 'sin desbordes'); va(pg, '.mrpie [data-cb="multiseg"]'); ok(ev("CB.multi.paso") == 'pago' and not menu() and pg.is_visible('.cbpie #cbGo'), 'paso 2: Continuar en el borde')
        pg.fill('#cb_ef', '200'); ev("document.activeElement.blur()"); pg.wait_for_timeout(600); va(pg, '#cbGo'); ok(ev("CB.multi.paso") == 'reparto' and not menu() and pg.locator('.cbpie').count() == 0 and pg.locator('#mrGo').count() == 1, 'reparto: Guardar al final, después de leerlo')
        ev("cbMultiCierra(); CB.f = cbF0(); cobRender()"); pg.wait_for_timeout(900); ok(menu(), 'y el menú vuelve'); va(pg, '[data-dv="abre"]'); ok(not menu() and pg.is_visible('#hBack'), 'Devolución: sin menú y con ‹'); va(pg, '#hBack'); ok(menu(), 'y al volver, menú')
        va(pg, '#navCli'); va(pg, '[data-f2="det"] >> nth=0'); baja(pg, 45); ok(quieta() and menu(), 'ficha del cliente: todo fijo'); ev("window.scrollTo(0, 0)")
        ev("go('enviados')"); pg.wait_for_timeout(700); baja(pg, 45); ok(quieta() and menu(), 'Mis pedidos: todo fijo')
        ev("S.adm = 'LLAVE-PRUEBA'; AD.tab = 'dif'; go('admin')"); pg.wait_for_timeout(1500)
        ev("""(() => { TA.difs = Array.from({ length:8 }, (_, i) => ({ id:'d' + i, c:'MT' + (i + 1), est:'diferencia', dif:i % 2 ? 1 : -2, quien:'Prueba', dia:'2026-12-20', n1:5, n2:5, hay:5 })); AD.tab = 'dif'; admRender(); window.scrollTo(0, 0); })()"""); pg.wait_for_timeout(700)
        ok(pg.locator('.dmul').count() == 0 and 'Marcar las 8' in pg.inner_text('#vCob'), 'Inventario contado: sin barra mientras no haya marcas'); va(pg, '[data-ta="mtodas"]'); ok('CORREGIR 8' in pg.inner_text('.dmul') and ev("document.querySelector('.dmul').offsetHeight") <= 72, 'con marcas, un solo botón'); baja(pg, 45); ok(quieta() and menu(), 'y administración queda quieta')
        ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
    print('EL INTERRUPTOR DE COBROS NO TAPA EL PERFIL')
    for w in (320, 360, 375, 390, 402, 430):
        b, pg, errs = abre(pw, w, 700, ''); va(pg, '#navCob'); pg.evaluate("(() => { const b = document.querySelectorAll('#sub2 button')[1]; if(!b.querySelector('.pill')) b.insertAdjacentHTML('beforeend', '<b class=\"pill\">2</b>'); })()"); pg.wait_for_timeout(200)
        d = pg.evaluate("document.getElementById('btnPerfil').getBoundingClientRect().left - Math.max(...[...document.querySelectorAll('#sub2 button span')].map(e => e.getBoundingClientRect().right))"); ok(d >= 4, f'a {w} px quedan {d:.0f} px de aire'); b.close()
with sync_playwright() as pw:
    revisar(pw)
    asentadas(pw)
    otras(pw)
    for w, h in [(402, 874), (320, 640), (800, 1180)]:
        print(f'{w}x{h}'); b, pg, errs = abre(pw, w, h); ev = pg.evaluate; ancho = lambda: ev("document.documentElement.scrollWidth - innerWidth") <= 0
        va(pg, '#navCob'); t = pg.inner_text('#vCob')
        ok(ev("document.getElementById('sub2').parentElement.classList.contains('t1')") and not pg.is_visible('#ttl') and ancho(), 'Cobros: el interruptor va en la primera fila')
        ok('Toca una nota' not in t and '¿Un solo pago' not in t and '..' not in t.replace('…', ''), 'sin las frases repetidas')
        ok(t.count('Un pago para varias') == 2 and ev("!!document.querySelector('#vCob [data-dv=abre]') && (document.querySelector('#vCob .cbg').getBoundingClientRect().top < document.querySelector('#vCob [data-dv=abre]').getBoundingClientRect().top) !== PD()"), 'un enlace por cliente y la devolución en su sitio (arriba con PD; si no, después de las notas)')
        va(pg, '[data-cb="multi"] >> nth=0'); ok(ev("!!CB.multi"), 'el enlace abre «un pago para varias»')
        va(pg, '#hBack'); ok(ev("document.getElementById('sub2').parentElement.classList.contains('t1')") and pg.is_visible('#sub2'), 'al volver, el interruptor sigue arriba')
        va(pg, '#sub2 [data-i="2"]'); ok(ev("[...document.querySelectorAll('.achips .achip')].every(a => a.getBoundingClientRect().right <= innerWidth)") and ev("[...document.querySelectorAll('.achips .cpill')].every(p => p.textContent.trim() !== '0')"), 'Historial: todos los filtros a la vista y sin ceros')
        va(pg, '#navCli'); ok(not pg.is_visible('#sub2') and ev("!document.getElementById('sub2').parentElement.classList.contains('t1')") and pg.is_visible('#sw3'), 'fuera de Cobros la cabecera queda normal')
        ok(pg.locator('#vCli .clsum').count() == 0 and pg.is_visible('#f2q'), 'Clientes: buscador primero, sin totales'); pg.fill('#f2q', 'elec'); pg.wait_for_timeout(300); ok(pg.locator('#vCli .clr').count() == 1, 'y sigue buscando'); pg.fill('#f2q', '')
        va(pg, '[data-f2="det"] >> nth=0'); y = ev("(PD() ? ['#vCli .clsum', '#vCli [data-f2=pedido]', '#vCli .clnt', '#vCli .mrqa'] : ['#vCli .clsum', '#vCli [data-f2=pedido]', '#vCli .mrqa', '#vCli .clnt']).map(s => document.querySelector(s).getBoundingClientRect().top)")
        ok(y == sorted(y) and pg.locator('.mrqa button').count() == (2 if ev("PD()") else 3) and ancho(), 'ficha: totales, Hacer un pedido, y botones y notas en su orden (con PD, primero cobrar)')
        ok('Sin compras en los últimos' not in pg.inner_text('#vCli'), 'sin cajas vacías')
        va(pg, '[data-f2="devol"]'); ok('¿De qué nota es la pieza?' in pg.inner_text('#vCob'), 'Devolución abre la devolución')
        va(pg, '#hBack')
        va(pg, '#navCli'); ev("F2.det || (F2.det = 'b'); F2.det = document.querySelector('[data-f2=det]') ? null : F2.det; f2Render()"); pg.wait_for_timeout(300)
        if pg.locator('[data-f2="det"]').count(): va(pg, '[data-f2="det"] >> nth=0')
        va(pg, '[data-f2="pedido"]'); ok(ev("!!(S.cliente && S.cliente.id)"), 'Hacer un pedido deja el cliente puesto')
        ev("go('catalogo')"); pg.wait_for_timeout(600); va(pg, '#grid .add:not(.f4av):not([disabled]) >> nth=0'); va(pg, '#btnCart'); pg.wait_for_timeout(300)
        r = ev("(() => { const b = document.getElementById('sendA').getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect(); return [b.bottom, n.top] })()")
        ok(r[0] <= r[1] + 1 and ancho(), 'Revisar: Enviar siempre a la vista, sobre la barra de abajo'); ok(pg.locator('#vPed .mrpie .sum').count() == 1 and pg.locator('#vPed .sel small', has_text='#').count() == 0, 'con el total al lado y sin la etiqueta interna')
        alto = ev("document.querySelector('.mrpie').offsetHeight"); ok(alto <= 80 and ev("getComputedStyle(document.querySelector('#sendA')).display") == 'flex', f'la barra fija es baja: {alto} px')
        va(pg, '#vPed [data-act="inc"] >> nth=0'); ok(pg.locator('#vPed .mrpie').count() == 1 and pg.locator('#vPed .sum').count() == 1 and '2 piezas' in pg.inner_text('.mrpie').lower(), 'al cambiar cantidades la barra se actualiza y no se duplica')
        va(pg, '[data-act="vaciar"]'); ok('Toca otra vez' in pg.inner_text('[data-act="vaciar"]'), 'vaciar pide un segundo toque'); va(pg, '[data-act="vaciar"]'); ok(ev("Object.keys(S.cart).length") == 0, 'y vacía')
        va(pg, '#btnPerfil'); ok(pg.inner_text('#pfX') == '✕' and pg.locator('#pfX').bounding_box()['height'] >= 44, 'Perfil: la ✕ en la esquina'); va(pg, '#pfX'); ok(not pg.is_visible('#pfH'), 'y cierra')
        ev("(() => { S.adm = 'LLAVE-PRUEBA'; AD.tab = 'hoy'; go('admin'); })()"); pg.wait_for_timeout(1500); ok('jala hacia' not in pg.inner_text('#vCob'), 'Admin: al pie solo la hora')
        va(pg, '[data-moa="cob"]' if pg.is_visible('[data-moa="cob"]') else '#sub2 [data-i="4"]'); pg.wait_for_timeout(600); ok(pg.locator('.mrmenu button').count() == 5 and not pg.is_visible('.cbsubs') and ancho(), 'Admin › Cobros abre en lista de cinco')
        for k in ['ef', 'reg', 'dif', 'car', 'iva']:
            va(pg, f'.mrmenu [data-k="{k}"]'); c = ev("AD.cb.sub") == k and pg.locator('.mrmenu').count() == 0
            va(pg, '#hBack'); ok(c and pg.locator('.mrmenu button').count() == 5, f'entra a «{k}» y vuelve con atrás')
        ev("go('catalogo')"); pg.wait_for_timeout(500); ev("avVa({ t:'cob' })"); pg.wait_for_timeout(1800); ok(ev("AD.cb.sub") == 'reg' and pg.locator('.mrmenu').count() == 0, 'un aviso de cobro abre directo, sin pasar por la lista')
        ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
    print('LA DE TODOS'); b, pg, errs = abre(pw, url=''); va(pg, '#navCob'); t = pg.inner_text('#vCob')
    ok(pg.evaluate("document.body.classList.contains('mr')") and '¿Un solo pago cubre varias notas?' not in t and not errs, 'los vendedores ya tienen lo mismo'); va(pg, '[data-cb="open"] >> nth=0'); ok(pg.evaluate("document.body.classList.contains('fq') && document.body.classList.contains('sinnav')"), 'y cada pantalla según lo que se hace en ella (FQ)'); b.close()
    print('APAGADA (ntx-mr = 0)'); b, pg, errs = abre(pw, url=''); pg.evaluate("localStorage.setItem('ntx-mr', '0')"); pg.reload(); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1200)
    ok(not pg.evaluate("document.body.classList.contains('mr')") and not errs, 'se puede volver a lo de antes en un teléfono'); b.close()
print('RESULTADO: ' + ('todo bien' if not fallas else 'FALLAS: ' + '; '.join(fallas)))
