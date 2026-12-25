"""«Pago, devolución o ambos» (PD, 25 dic 2026): el vendedor trae el pago de una nota y la pieza de otra, entre por donde entre.
Datos inventados. Corre sobre la versión para todos (con --beta, la de prueba) y comprueba que se puede apagar en un teléfono.
Enciende el servidor de nuevo antes de correrla (guarda casos en memoria)."""
import sys, urllib.request
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8701/catalogo-ntx/'; COD = 'PRUEBA-AAAA-BBBB-CCCC'; fallas = []
DAT = open(__file__.replace('prueba_pago_devolucion.py', 'prueba_pedidos_cobros.py')).read().split("DAT = '''")[1].split("'''")[0]
# NE4180 y NE0102 por pagar; NE4101 cobrada; NE3990 y NE3920 solo en «uy» (las demás notas del último año)
UC = """(() => { const a = 'a'.repeat(24), t = Math.floor(Date.now() / 1000), D = 86400; F2.uc[a][0] = [["NE0102", t - D, "u", [["MT55", 2], ["MT17", 1]]], ["NE4180", t - 5 * D, "u", [["MT1", 2], ["MT3", 4], ["MT7", 2], ["MT10", 3]]], ["NE4101", t - 40 * D, "u", [["MT503", 2], ["MT608", 1]]]];
  F2.uy = { [a]:[["NE3990", t - 70 * D, "u", [["MT503", 1], ["MT3", 2]]], ["NE3920", t - 190 * D, "u", [["MT3", 6]]]] }; })()"""
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + str(t))
    if not c: fallas.append(t)
def abre(pw, w=402, h=760, url='beta/' if '--beta' in sys.argv else '', off=False):
    urllib.request.urlopen('http://localhost:8702/exec?a=_v2&v=1').read()
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=True, has_touch=True); ctx.add_init_script("localStorage.setItem('ntx-bienv','1')" + (";localStorage.setItem('ntx-pd','0')" if off else ''))
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(9000)
    pg.goto(BASE + url); pg.fill('#accCod', COD); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1300)
    pg.evaluate("CB.t0 = Date.now() + 9e9"); pg.evaluate(DAT); pg.evaluate("f2Compras()"); pg.wait_for_timeout(500); pg.evaluate(UC); pg.evaluate("pedEstados()"); pg.wait_for_timeout(500)
    pg.evaluate("(() => { const s = document.createElement('style'); s.textContent = '#eqAct{display:none!important}'; document.head.append(s); })()"); return b, pg, errs
def toca(pg, s, ms=700): pg.locator(s).first.scroll_into_view_if_needed(); pg.locator(s).first.tap(); pg.wait_for_timeout(ms)
def nota(pg, i): pg.evaluate("i => { P2.det = i; go('enviados'); renderEnv(); }", i); pg.wait_for_timeout(700)
def cobros(pg): pg.evaluate("CB.multi = null; CB.dev = null; CB.nota = null; CB.ok = null; CB.dv = null; go('cobros'); cobRender(); window.scrollTo(0, 0)"); pg.wait_for_timeout(600)
def busca(pg, c): toca(pg, '[data-pd=src][data-k="1"]'); pg.fill('#pdQ', c); pg.wait_for_timeout(250)
def paga(pg, m): toca(pg, '.cbsinc'); pg.fill('#cb_ef', m); pg.evaluate("document.activeElement.blur()"); pg.wait_for_timeout(350)
tx = lambda pg, s: pg.inner_text(s)
VE = "s => { const e = document.querySelector(s); if(!e) return false; const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && e.contains(t); }"
with sync_playwright() as pw:
    print('EMPIEZA POR LA NOTA DE LA PIEZA'); b, pg, errs = abre(pw); ev = pg.evaluate
    toca(pg, '#navCob'); ok(ev(VE, '[data-dv=abre]') and 'Pago, devolución o ambos' in tx(pg, '[data-dv=abre]') and pg.locator('[data-dv=abre]').count() == 1, 'Cobros: la entrada se ve sin bajar y es una sola')
    toca(pg, '[data-dv=abre]'); ok('¿Qué nota paga?' in tx(pg, '#vCob'), 'el buscador pregunta qué nota paga'); toca(pg, '[data-dv=nota][data-n=NE4101]'); toca(pg, '[data-cb=devadd]')
    ev("document.querySelector('.dvo[data-nd=n1]').click()"); pg.wait_for_timeout(500); toca(pg, '[data-pd=junto]')
    ok(ev("CB.nota === 'n1' && CB.devPago && CB.dev.l.length === 1 && CB.dev.l[0].src === 'NE4101' && CB.dev.l[0].mn === 'n1'"), '«¿Te pagó también la NE4180?»: pasa a esa nota con la pieza puesta y su nota correcta')
    print('REGISTRÓ LA PIEZA Y VUELVE A COBRAR'); cobros(pg); toca(pg, '[data-dv=abre]'); toca(pg, '[data-dv=nota][data-n=NE4101]'); toca(pg, '[data-cb=devadd]'); ev("document.querySelector('.dvo[data-nd=n2]').click()"); pg.wait_for_timeout(400); toca(pg, '#cbGo', 2300)   # se descuenta de la NE0102: los casos de abajo usan la NE4180
    v = ev("price('MT503', 'usd')"); r = f'{310 - v:.2f}'.replace('.', ','); ev("document.querySelector('[data-cb=open][data-id=n2]').click()"); pg.wait_for_timeout(700)
    ok('Ya hay una devolución' in tx(pg, '.pdya') and '$' + r in tx(pg, '.pdya'), 'avisa que ya hay una y dice lo que falta: $' + r); paga(pg, f'{310 - v:.2f}')
    ok(pg.locator('#cbDevB [data-cb=devon]').count() == 0 and 'Devolución ya registrada' in tx(pg, '#cbSum') and '$0,00' in tx(pg, '#cbSum'), 'no invita a registrarla otra vez y la cuenta cierra'); paga2 = tx(pg, '#cbGo'); ok(paga2 == 'Guardar cobro', 'se guarda solo el cobro')
    ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
    print('DESDE EL PEDIDO: paga la NE4180, devuelve de otra'); b, pg, errs = abre(pw); ev = pg.evaluate; nota(pg, 'v4')
    ok('La pieza puede ser de otra nota' in tx(pg, '[data-pd=nota]') and pg.locator('#vEnv [data-p2=cob]').count() == 0, 'un solo botón, y dice que la pieza puede ser de otra nota'); toca(pg, '[data-pd=nota]', 1100)
    ok(ev("[...document.querySelectorAll('.cbck')].every(e => e.getAttribute('aria-checked') === 'false')") and pg.locator('.cbp3w').count() == 0, 'llega sin nada marcado'); toca(pg, '[data-cb=devchkp]'); toca(pg, '[data-cb=devchkd]'); ok(ev("!!CB.dev && CB.devPago"), 'se marcan las dos'); ok(ev(VE, '.pdseg'), '«De esta nota | De otra nota» queda a la vista')
    busca(pg, 'mt3'); t = tx(pg, '#pdL'); ok('Está en 3 notas' in t and all(n in t for n in ('NE4180', 'NE3990', 'NE3920')) and 'esta nota' in t and 'cobrada' in t and 'No sé de cuál es' in t, 'salen todas las notas que la llevaron, también las viejas')
    toca(pg, '#pdL [data-s=NE3920]'); ok(ev("CB.dev.l[0].src") == 'NE3920' and ev(VE, '.cbdl .seg'), 'la escogida queda con su nota, y «Está buena | Falló» a la vista'); v = ev("price('MT3', 'usd')"); r = f'{120.5 - v:.2f}'
    ok('le falta pagar $' + r.replace('.', ',') in tx(pg, '.cbdv'), 'dice cuánto cobrar'); paga(pg, r); toca(pg, '#cbGo', 2300); ok('no queda nada por cobrar' in tx(pg, '.okb') and 'Saldo $0,00' in ev("cbReciboTxt(CB.ok.cobro)") and 'Devuelve 1 MT3 de la NE3920' in ev("cbReciboTxt(CB.ok.cobro)"), 'el recibo no le cobra la pieza que devolvió')
    ok(ev("F5.lista.concat(F5.cola.map(q => q.x)).some(c => c.nota === 'NE3920' && c.nd === 'n1' && c.rb)"), 'administración la ve con su nota, su recibo y dónde se descuenta')
    print('NO SABE DE CUÁL, O NO ESTÁ'); cobros(pg); ev("document.querySelector('[data-cb=open][data-id=n2]').click()"); pg.wait_for_timeout(600); ok(ev("!CB.dev && !CB.neu") and pg.locator('.cbp3w').count() == 1, 'tocar la nota en la lista sigue entrando con «Un pago»'); toca(pg, '[data-cb=devchkd]')
    busca(pg, 'MT3'); toca(pg, '#pdL [data-sn="2"]'); ok(ev("CB.dev.l[0].src === '' && CB.dev.l[0].sn === 2") and 'nota por ubicar' in tx(pg, '.cbdls'), '«No sé de cuál es» viaja sin nota'); toca(pg, '[data-pd=otra]'); busca(pg, 'MT622'); ok('no aparece en las notas' in tx(pg, '#pdL') and 'Está en' not in tx(pg, '#pdL'), 'un código que nunca llevó lo dice'); toca(pg, '#pdL [data-sn="1"]')
    paga(pg, '100'); toca(pg, '#cbGo', 2300); L = ev("F5.lista.concat(F5.cola.map(q => q.x)).filter(c => c.nd === 'n2' && c.rb).map(c => [c.nota, c.mot])"); ok(len(L) >= 1 and all(n == '' and 'falta ubicarla' in m for n, m in L), 'nunca queda anotada a la nota que se está pagando')
    ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
    print('LO DEMÁS'); b, pg, errs = abre(pw); ev = pg.evaluate; nota(pg, 'v5'); ok('Devolución o garantía' in tx(pg, '[data-pd=nota]') and 'Pago' not in tx(pg, '[data-pd=nota]'), 'pedido ya cobrado: solo devolver'); toca(pg, '[data-pd=nota]', 1000); ok('¿Qué devuelve?' in tx(pg, '#vCob') and 'Registrar cobro' not in tx(pg, '#vCob'), 'y abre directo la devolución')
    cobros(pg); ev("document.querySelector('[data-cb=multi][data-cid^=aaa]').click()"); pg.wait_for_timeout(500)
    for i in ('n1', 'n2'): ev("i => document.querySelector('[data-cb-m=' + i + ']').click()", i); pg.wait_for_timeout(150)
    toca(pg, '[data-cb=multiseg]'); toca(pg, '[data-cb=devchkd]'); busca(pg, 'MT608'); toca(pg, '#pdL [data-cb=devadd]'); ok('¿A cuál nota se le descuenta?' in tx(pg, '.cbdl'), 'un pago para varias: la pieza de otra nota pregunta a cuál se descuenta')
    ev("CB.multi = null; CB.dev = null; CB.nota = null; F2.det = 'b'.repeat(24); go('clientes')"); pg.wait_for_timeout(700); t = tx(pg, '.mrqa'); ok('WhatsApp' not in t and 'Devolución o garantía' in t and 'Estado de cuenta' in t, 'ficha: dos botones, sin WhatsApp')
    ev("F2.det = 'a'.repeat(24); f2Render()"); pg.wait_for_timeout(500); c = ev("(() => { const g = s => { const e = document.querySelector('#vCli ' + s), k = getComputedStyle(e), r = e.getBoundingClientRect(); return { f:k.backgroundColor, b:k.borderTopWidth, y:r.top, h:r.height } }; return { co:g('[data-f2=cobrar]'), dv:g('[data-f2=devol]'), re:g('[data-f2=repetir]') } })()")
    ok(c['co']['f'] == 'rgb(22, 22, 26)' or c['co']['f'] not in (c['dv']['f'], 'rgba(0, 0, 0, 0)'), 'Cobrar va lleno'); ok(c['co']['h'] >= 44 and c['co']['h'] > c['re']['h'] and c['dv']['b'] != '0px' and c['re']['b'] == '0px' and c['re']['f'] == 'rgba(0, 0, 0, 0)', 'jerarquía: Cobrar lleno; devolución con borde; Repetir solo texto')
    ev("(() => { const b = S.nt.find(r => r[0] === 'n1'); for(let k = 0; k < 20; k++){ const r = b.slice(); r[0] = 'q' + k; r[1] = 'NE46' + (10 + k); S.nt.push(r); } f2Render(); window.scrollTo(0, 0); })()"); pg.wait_for_timeout(500); ok(ev(VE, '[data-f2=devol]') and ev(VE, '[data-f2=eimg]') and pg.locator('#vCli [data-f2=cobrar]').count() >= 20, 'con más de 20 notas por cobrar, Estado de cuenta y Devolución siguen a la vista')
    ev("S.nt = S.nt.filter(r => !/^q/.test(r[0]))")
    ev("F2.det = 'b'.repeat(24); f2Render()"); pg.wait_for_timeout(400); toca(pg, '[data-f2=eimg]', 1600); ok(pg.locator('[data-pv=txt]').count() == 1, '«como texto» está en la vista previa')
    ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
    for w, h in ((320, 568), (360, 640), (430, 932)):
        b, pg, errs = abre(pw, w, h); ev = pg.evaluate; ev("document.documentElement.dataset.theme = 'dark'"); a = lambda: ev("[...document.querySelectorAll('#vCob *, #vCli *')].filter(e => e.offsetWidth && !e.closest('.mtx') && e.getBoundingClientRect().right > innerWidth + 1).length")
        toca(pg, '#navCob'); m = [a()]; ev("v2Cobros(() => { dvNota('n1', false); pdNeutra(); })"); pg.wait_for_timeout(900); m.append(a()); toca(pg, '[data-cb=devchkp]'); toca(pg, '[data-cb=devchkd]'); m.append(a()); busca(pg, 'MT3'); m.append(a()); toca(pg, '#pdL [data-cb=devadd]'); m.append(a()); ok(not any(m) and not errs, f'{w}x{h}: nada se sale de la pantalla {m}'); b.close()
    print('CUÁNTO VALE LA PIEZA: lo que pagó, no la lista de hoy'); b, pg, errs = abre(pw); ev = pg.evaluate
    V = ev('''(() => { const a = 'a'.repeat(24), t = Math.floor(Date.now() / 1000), r = S.nt.find(q => q[0] === 'n1'); F2.uc[a][0] = [["U1", t, "u", [["MT503", 1, 10]]], ["U2", t, "u", [["MT503", 1, 8.5]]], ["B1", t, "b", [["MT503", 1, 10.2]]], ["V1", t, "b", [["MT503", 1]]], ["V2", t, "u", [["MT503", 1]]]];
      const usd = NT(r), b0 = NT(Object.assign(r.slice(), { 8:'b', 9:0 })), b15 = NT(Object.assign(r.slice(), { 8:'b', 9:15 })), b28 = NT(Object.assign(r.slice(), { 8:'b', 9:27.75 })), v = (s, n) => cbDevV({ c:'MT503', q:1, src:s }, n);
      return { u1:v('U1', usd), u2:v('U2', usd), bu:v('B1', usd), bb:[v('B1', b0), v('B1', b15), v('B1', b28)], ub:v('U2', b15), v1:v('V1', usd), v2:v('V2', b15), lb:price('MT503', 'bcv'), lu:price('MT503', 'usd') }; })()''')
    ok(V['u1'] == 10 and V['u2'] == 8.5, f"nota USD: sin descuento $10, con 15 % $8,50 ({V['u1']}, {V['u2']})"); ok(V['bu'] == 10.2, f"pieza de una nota BCV ($12 BCV) en una nota USD: ${V['bu']}"); ok(V['bb'] == [12, 12, 12], f"BCV en BCV: vuelve a sus dólares BCV, con el ajuste puesto o no: {V['bb']}")
    ok(V['ub'] == 10, f"pieza USD de $8,50 en una nota BCV: ${V['ub']} BCV"); ok(abs(V['v1'] - round(V['lb'] * .85, 2)) < .011 and abs(V['v2'] - round(V['lu'] / .85, 2)) < .011, 'con datos viejos, sin lo que pagó: lista de su tarifa, convertida'); ok(not errs, 'sin errores: ' + '; '.join(errs)); b.close()
    print('SE PUEDE APAGAR EN UN TELÉFONO'); b, pg, errs = abre(pw, off=True); ev = pg.evaluate; toca(pg, '#navCob'); ok(not ev("PD()") and 'Registrar una devolución' in tx(pg, '[data-dv=abre]') and pg.locator('.pdi').count() == 0 and not errs, 'con ntx-pd = 0 vuelve lo anterior'); b.close()
print('RESULTADO:', 'todo bien' if not fallas else f'{len(fallas)} fallas: ' + ' | '.join(fallas))
