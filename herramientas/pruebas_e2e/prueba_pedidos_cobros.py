"""Pedidos y Cobros en tándem + transiciones (18 dic 2026, V2): una sola lista en Mis pedidos, «Ya lo retiré», devolución de notas ya cobradas desde Cobros,
Por entregar con efectivo y piezas, Historial con devoluciones, la tarjeta que se cierra con letrero y las pantallas en teléfonos angostos. Datos inventados."""
import sys, json, time, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; COD = 'PRUEBA-AAAA-BBBB-CCCC'; M = 'http://localhost:8702/exec?'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + str(t))
    if not c: fallas.append(t)
def srv(**q): return json.loads(urllib.request.urlopen(M + urllib.parse.urlencode(q)).read())
DAT = '''(() => { const t = Math.floor(Date.now() / 1000), a = "a".repeat(24), b = "b".repeat(24); F5.tags = ["*"];
 const N = (id, num, c, d, v, tot, pag, cli) => [id, num, c, t - d * 86400, t + v * 86400, tot, pag, tot - pag, "u", 0, tot - pag, null, [], null, cli];
 S.nt = [N("n1", "NE4180", a, 5, 25, 120.5, 0, "ELECTRIASIA"), N("n2", "NE0102", a, 1, 20, 310, 0, "ELECTRIASIA"), N("n3", "NE4022", b, 38, -8, 90, 0, "REPUESTOS LA 5"), N("n4", "NE0103", b, 1, 20, 88, 0, "REPUESTOS LA 5"),
   N("n5", "NE4101", a, 9, 20, 80, 80, "ELECTRIASIA"), N("n6", "NE4088", b, 18, -2, 60, 60, "REPUESTOS LA 5")]; return 1; })()'''
def abre(pw, w=390, h=844, v2=True, **k):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=True, has_touch=True, **k)
    if not v2: ctx.add_init_script("localStorage.setItem('ntx-v2','0')")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(12000)
    pg.goto(BASE); pg.fill('#accCod', COD); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1500); pg.evaluate("document.getElementById('bienvOk').click()")
    pg.evaluate("CB.t0 = Date.now() + 9e9"); pg.evaluate(DAT); pg.evaluate('f2Compras()'); return b, pg, errs   # t0: que el refresco de datos no pise los inventados
tx = lambda pg, s: pg.inner_text(s)
def ancho(pg): return pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
with sync_playwright() as pw:
    print('PEDIDOS'); srv(a='_v2', v=1); b, pg, errs = abre(pw); ev = pg.evaluate
    ok(tx(pg, '#navPed').strip().startswith('Pedidos') and not pg.is_visible('#navMis') and pg.is_visible('#sw2') and not pg.is_visible('#ttl'), 'abajo: Pedidos · Cobros · Clientes; arriba el interruptor en lugar del título')
    ev("(() => { S.cart = {}; S.espera = [{ id:'d1', creado:new Date().toISOString(), cliente:{ id:'b'.repeat(24), nombre:'REPUESTOS LA 5' }, cart:{ MT3:2, MT7:1 }, tipo:'pedido', desc:{ modo:'no', pct:10 }, nota:'' }]; guardaEspera(); marcaEspera(); return pedEstados(); })()"); pg.wait_for_timeout(600)
    ok(tx(pg, '#sw2 .pill') == '3', 'el número rojo cuenta solo lo que le toca al vendedor (continuar, retirar, quitar): ' + tx(pg, '#sw2 .pill'))
    ok('Listo para retirar' not in tx(pg, '#vCat'), 'el cartel de «Listo para retirar» ya no se repite en el catálogo')
    pg.tap('[data-v2="mis"]'); pg.wait_for_timeout(500); t = tx(pg, '#vEnv')
    ok('En espera' not in t and 'Enviados' not in t and 'Devoluciones y garantías' not in t, 'una sola lista: sin pestañas «Enviados / En espera» ni el botón grande de devoluciones')
    c = ev("[...document.querySelectorAll('.p2c')].map(e => e.dataset.k + ':' + e.querySelectorAll('.p2b .si').length + ':' + ((e.querySelector('.p2a') || {}).textContent || ''))")
    ok(c == ['e:d1:0:Continuar', 'v2:3:Ya lo retiré', 'v7:0:Quitar', 'v1:1:', 'v3:2:', 'v6:0:'], 'orden, pasos verdes y botones: ' + str(c))
    ok(tx(pg, '.p2s').count('NE4') == 2 and 'Por cobrar' in tx(pg, '.p2s') and 'Cobrada' in tx(pg, '.p2s'), 'Ya salieron: dice si está por cobrar o cobrada, sin montos')
    ok('Regístrala en Cobros' not in t, 'la devolución ya no es un aviso al pie: está dentro de cada pedido'); ok(ancho(pg) <= 0, 'sin desborde lateral')
    pg.screenshot(path=OUT + 'v2-mis.png')
    pg.tap('[data-p2="det"][data-id="v3"]'); pg.wait_for_timeout(500); t = tx(pg, '#vEnv')
    ok('Pedido SO260095' in t and 'NE0103' in t and 'MT608' in t and 'Ya lo retiré' in t and 'Pago, devolución o ambos' in t, 'detalle: avance con fechas, qué lleva, «Ya lo retiré» y la puerta a Cobros')
    pg.tap('#hBack'); pg.wait_for_timeout(600); ok(pg.locator('.p2c').count() == 6 and pg.is_visible('#sw2'), 'la flecha de arriba vuelve a Mis pedidos')
    pg.tap('[data-p2="det"][data-id="v4"]'); pg.wait_for_timeout(400); pg.go_back(); pg.wait_for_timeout(600); ok(pg.locator('.p2c').count() == 6, 'el gesto «atrás» del teléfono también')
    pg.tap('.p2c [data-p2="ret"]'); pg.wait_for_selector('.mvg .mvl'); g = tx(pg, '.mvg .mvl'); ok('Ya salió' in g and 'NE0102' in g, 'al retirar, la tarjeta lo dice en su sitio antes de cerrarse: ' + g.replace('\n', ' · '))
    ok(pg.evaluate("document.querySelector('.mvg').nextElementSibling.dataset.k") == 'v7', 'queda en su lugar: las de abajo aún no subieron'); pg.wait_for_timeout(2200)
    ok(pg.locator('.mvg').count() == 0 and pg.locator('.p2c').count() == 5 and 'NE0102' in tx(pg, '.p2s'), 'se cerró y pasó a «Ya salieron»')
    pg.tap('#admToast [data-undo]'); pg.wait_for_timeout(1800); ok(ev("!!document.querySelector('.p2c[data-k=v2]')") and 'NE0102' not in srv(a='f4listos')['sal'], '«Deshacer» la devuelve a la lista')
    srv(a='_v2', v=2); pg.tap('.p2c [data-p2="ret"]'); pg.wait_for_timeout(900); ok('Todavía no se puede marcar' in tx(pg, '.p2c[data-k="v2"]'), 'con el receptor sin actualizar, lo dice en vez de fallar callado'); srv(a='_v2', v=1)
    pg.tap('.p2c [data-act="hret"]'); pg.wait_for_timeout(700); ok(pg.is_visible('#vPed') and 'MT3' in tx(pg, '#vPed') and tx(pg, '#ttl') == 'Revisar pedido', '«Continuar» abre el pedido guardado')
    ev("(() => { S.cart = {}; save(); renderGrid(); return 1; })()"); pg.tap('#navPed'); pg.wait_for_timeout(600)

    print('COBROS Y DEVOLUCIONES'); ev("F5.lista = [{ id:'r1', cli:'REPUESTOS LA 5', nota:'NE4088', tipo:'g', l:[['MT503', 1]], est:'r', com:'Se instaló mal', tsr:Date.now() / 1000, t:Date.now() / 1000 }]")
    pg.tap('#navCob'); pg.wait_for_timeout(900); ev(DAT); ev("F5.lista = [{ id:'r1', cli:'REPUESTOS LA 5', nota:'NE4088', tipo:'g', l:[['MT503', 1]], est:'r', com:'Se instaló mal', tsr:Date.now() / 1000, t:Date.now() / 1000 }]; cobRender()"); pg.wait_for_timeout(500); t = tx(pg, '#vCob')
    ok(tx(pg, '#ttl') == 'Cobros y devoluciones' and 'Pendientes' in tx(pg, '#sub2') and 'Historial' in tx(pg, '#sub2'), 'título y subpestañas en la banda negra')
    ok('Devolución rechazada · NE4088' in t and 'Se instaló mal' in t, 'una devolución rechazada se ve al entrar, con el motivo')
    pg.tap('[data-dv="visto"]'); pg.wait_for_timeout(700); ok('rechazada' not in tx(pg, '#vCob'), '«Entendido» la quita')
    pg.tap('.cbsb.v'); pg.wait_for_timeout(400); ok('NE4022' in tx(pg, '#vCob') and 'NE4180' not in tx(pg, '#vCob'), 'tocar «Vencido» filtra'); pg.tap('.cbsb >> nth=0'); pg.wait_for_timeout(400)
    pg.screenshot(path=OUT + 'v2-cobros.png')
    pg.tap('[data-dv="abre"]'); pg.wait_for_timeout(500); t = tx(pg, '#dvL'); ok(t.count('Cobrada') >= 2 and t.count('Debe') == 4 and 'NE4101' in t, 'buscador de notas: salen todas, también las cobradas')
    pg.fill('#dvQ', 'mt3'); pg.wait_for_timeout(200); t = tx(pg, '#dvL'); ok('NE4101' in t and 'NE4022' not in t, 'con el código encuentra en cuáles notas la llevó')
    pg.fill('#dvQ', 'electr cobr'); pg.wait_for_timeout(100); pg.fill('#dvQ', 'electriasia'); pg.wait_for_timeout(200); ok('Sin nota · ELECTRIASIA' in tx(pg, '#dvL'), 'si la nota no aparece, se puede registrar sin nota')
    pg.tap('[data-dv="nota"][data-n="NE4101"]'); pg.wait_for_timeout(600); t = tx(pg, '#vCob'); ok('Nota NE4101' in t and 'Cobrada' in t and 'Registrar cobro' not in t and pg.is_disabled('#cbGo'), 'NOTA YA COBRADA: solo ofrece devolver, no cobrar')
    pg.tap('[data-cb="devadd"] >> nth=0'); pg.wait_for_timeout(400); t = tx(pg, '#vCob'); ok('¿Qué espera el cliente?' in t and 'de la NE4180' in t and 'de la NE0102' in t, 'pregunta qué espera el cliente y ofrece sus notas por pagar')
    pg.tap('#cbGo'); pg.wait_for_timeout(200); ok('Elige qué espera' in tx(pg, '#cbErr'), 'no deja enviar sin elegir')
    pg.tap('[data-dv="op"][data-p="c"]'); pg.wait_for_timeout(300); pg.fill('#dvOk', 'mt7'); pg.tap('.dvp summary'); pg.fill('#dvMot', 'Hace ruido'); pg.screenshot(path=OUT + 'v2-devcobrada.png', full_page=True)
    pg.tap('#cbGo'); pg.wait_for_timeout(1500); x = srv(a='_f5')['casos'][-1]
    ok(x['nota'] == 'NE4101' and x['prop'] == 'c' and x['ok'] == [['MT7', 1]] and x['nd'] == '' and 'Hace ruido' in x['mot'] and 'MT7' in x['mot'] and 'Holded' not in x['mot'], 'a administración le llega el cambio pedido: ' + x['mot'])
    ok('Devolución enviada' in tx(pg, '#vCob') and 'Por entregar' in tx(pg, '#vCob'), 'confirma y recuerda llevar la pieza'); ok(tx(pg, '#sub2 [data-i="1"] .pill') == '1', 'la pieza suma en «Por entregar»')
    pg.tap('[data-cb="open"][data-id="n4"]'); pg.wait_for_timeout(500); pg.tap('[data-cb="devchkd"]'); pg.wait_for_timeout(300); pg.tap('[data-cb="devchkp"]'); pg.wait_for_timeout(300); pg.fill('#cbDevCod', 'MT608'); pg.tap('[data-cb="devtyp"]'); pg.wait_for_timeout(400)
    ok(pg.get_attribute('[data-dv="op"][data-p="d"]', 'aria-checked') == 'true' and 'de esta nota' in tx(pg, '.dvp'), 'nota por pagar sin pago: descontar de esta nota viene marcado')
    pg.tap('[data-dv="op"][data-p="d"]'); pg.wait_for_timeout(200); pg.tap('#cbGo'); pg.wait_for_timeout(1500); x = srv(a='_f5')['casos'][-1]; ok(x['prop'] == 'd' and x['nd'] == 'n4' and x['rb'] == '', 'llega como descuento de esa nota')
    pg.tap('#sub2 [data-i="1"]'); pg.wait_for_timeout(500); t = tx(pg, '#vCob'); ok('2 piezas' in t and 'Emerson' in t and 'Lo que tienes que llevar' in t, 'POR ENTREGAR: las piezas, con a quién se la diste'); pg.screenshot(path=OUT + 'v2-entregar.png')
    pg.tap('#sub2 [data-i="2"]'); pg.wait_for_timeout(500); pg.tap('[data-cb="rcf"][data-k="dev"]'); pg.wait_for_timeout(400); t = tx(pg, '#rcL'); ok(t.count('En revisión') == 2 and 'Holded' not in t, 'HISTORIAL › Devoluciones: todas con su estado'); pg.screenshot(path=OUT + 'v2-historial.png')
    ev("(() => { CB.cobros = [{ id:'k1', n:'n1', nn:'NE4180', cn:'ELECTRIASIA', rec:'P-0009', est:'cobrado', t:Math.floor(Date.now() / 1000), nom:50, ab:50, bv:50, ef:50, us:0, ze:0, mp:0, bs:0 }]; CB.tab = 'ent'; F3.ent = []; cobRender(); return 1; })()"); pg.wait_for_timeout(400)
    t = tx(pg, '#vCob'); ok('$50,00' in t and '1 cobro' in t and 'Entregar el efectivo' in t, 'el efectivo y las piezas, en la misma pantalla')
    pg.tap('[data-v2="hist"]'); pg.wait_for_timeout(500); t = tx(pg, '.rcf.ab'); ok('P-0009' in t and 'Corregir' in t and 'Anular' in t, 'tocar el cobro lo abre en el Historial, con Corregir y Anular')
    ev("location.hash = 'devol'"); pg.wait_for_timeout(700); ok('¿De qué nota es la pieza?' in tx(pg, '#vCob') and not pg.is_visible('#vDev'), 'el formulario viejo ya no existe: lleva al nuevo')
    if not pg.is_visible('#navCli'): pg.tap('#hBack'); pg.wait_for_timeout(600)   # dentro de un paso no sale la barra de abajo: se sale con ‹ (FQ)
    pg.tap('#navCli'); pg.wait_for_timeout(600); pg.tap('[data-f2="det"] >> nth=0'); pg.wait_for_timeout(500); pg.tap('[data-f2="devol"]'); pg.wait_for_timeout(800); ok('¿De qué nota es la pieza?' in tx(pg, '#vCob') and len(pg.input_value('#dvQ')) > 3, 'desde Clientes entra con el cliente puesto: ' + pg.input_value('#dvQ'))
    if not pg.is_visible('#navPed'): pg.tap('#hBack'); pg.wait_for_timeout(600)
    pg.tap('#navPed'); pg.wait_for_timeout(500); pg.tap('[data-v2="mis"]'); pg.wait_for_timeout(500); ev("P2.det = 'v5'; renderEnv()"); pg.wait_for_timeout(400); pg.tap('[data-pd="nota"]'); pg.wait_for_timeout(1000); ok('Nota NE4101' in tx(pg, '#vCob') and '¿Qué devuelve?' in tx(pg, '#vCob'), 'desde Pedidos, el mismo lugar, con la nota ya puesta')
    pg.tap('#hBack'); pg.wait_for_timeout(600); ok(pg.is_visible('#sub2') and 'Por cobrar' in tx(pg, '#vCob').replace('POR COBRAR', 'Por cobrar'), 'y atrás queda en Pendientes')

    print('ADMINISTRACIÓN'); C = lambda i, n, cl, m: {'id': i, 'rec': 'E-010' + i, 'est': 'cobrado', 'n': n, 'nn': 'NE41' + i, 'cn': cl, 'ven': 'Vendedor Prueba', 't': int(time.time()), 'nom': m, 'ab': m, 'bv': m, 'ze': m, 'partes': [{'k': 'ze', 'm': m, 'cta': 'Zelle'}], 'reg': [], 'npen': m, 'cap': 0, 'tb': '', 'nv': ''}
    srv(a='_adset', j=json.dumps([C('1', 'q1', 'ELECTRIASIA', 92), C('2', 'q2', 'REPUESTOS LA 5', 40), C('3', 'q3', 'TALLER DEMO', 75)]))
    ev("(() => { S.adm = 'LLAVE-PRUEBA'; AD.tab = 'cob'; AD.cb.sub = 'reg'; go('admin'); return 1; })()"); pg.wait_for_timeout(2500)
    if pg.locator('.mrmenu').count(): pg.tap('.mrmenu [data-k="reg"]'); pg.wait_for_timeout(700)   # Admin › Cobros abre en lista
    ok(not pg.is_visible('#sub2') and ancho(pg) <= 0, 'Admin: sin fila de pestañas arriba'); ok(pg.locator('.nav button:visible').count() == 5, 'abajo: Hoy · Ventas · Facturas · Ingresos y «Ir a vender»')
    n0 = pg.locator('.adw').count(); pg.tap('.adw [data-ad="cbreg"] >> nth=0'); pg.wait_for_timeout(300); q = ev("document.querySelector('[data-ad=cbsi]').dataset.id"); pg.tap('[data-ad="cbsi"]'); pg.wait_for_selector('.mvg .mvl', timeout=15000); g = tx(pg, '.mvg .mvl')
    nn = {'1': 'ELECTRIASIA', '2': 'REPUESTOS LA 5', '3': 'TALLER DEMO'}[q]; ok('Registrado en Holded' in g and nn in g and 'NE41' + q in g, 'al registrar un cobro, la tarjeta dice cuál se cerró: ' + g.replace('\n', ' · ')); pg.screenshot(path=OUT + 'v2-adm-cierre.png')
    ok(pg.locator('.adw').count() == n0, 'mientras tanto ocupa su sitio (la siguiente no salta a su lugar)'); pg.wait_for_timeout(2300); ok(pg.locator('.adw').count() == n0 - 1 and pg.locator('.mvg').count() == 0, 'después se cierra y las demás suben')
    ok(pg.locator('.mvf, .mvb, .mvo').count() == 0, 'no quedan restos de las animaciones en la pantalla')
    ev("(() => { F3.ult = { estado:'ok', nota:'NE4300', notaId:'nt1nt1nt1nt1nt1nt1nt1nt1', cliente:'ELECTRIASIA', total:100 }; AD.tab = 'ped'; admRender(); return 1; })()"); srv(a='f3conv'); pg.wait_for_timeout(300)
    pg.tap('[data-v2="salio"]'); pg.wait_for_timeout(250); pg.tap('[data-v2="salio"]'); pg.wait_for_timeout(1800); ok([d['est'] for d in srv(a='_f4')['desp'] if d['num'] == 'NE4300'][:1] == ['salió'] and 'NE4300 creada' not in tx(pg, '#vCob'), 'Reinhard convierte y marca «Ya salió» en el mismo aviso')
    ok(not errs, 'sin errores de página: ' + str(errs[:3])); b.close()

    print('TELÉFONOS ANGOSTOS Y SIN MOVIMIENTO')
    for w in (360, 375, 430):
        b, pg, errs = abre(pw, w, 700); r = []
        for v in ('catalogo', 'enviados', 'cobros', 'clientes'):
            pg.evaluate(f"go('{v}')"); pg.wait_for_timeout(500); r.append(ancho(pg)); r.append(pg.evaluate("[...document.querySelectorAll('#sw2:not([hidden]) button,#sub2:not([hidden]) button,#ttl:not([hidden])')].some(e => e.scrollWidth > e.clientWidth + 1)"))
        pg.screenshot(path=OUT + f'v2-{w}.png'); ok(not any(r) and not errs, f'{w} px: nada se corta ni se desborda {r}'); b.close()
    b, pg, errs = abre(pw, 390, 844, reduced_motion='reduce'); pg.evaluate("go('enviados')"); pg.wait_for_timeout(50); ok(pg.locator('.mvf').count() == 0, 'con «reducir movimiento» no hay animaciones'); pg.evaluate('pedEstados()'); pg.wait_for_timeout(600)
    pg.tap('.p2c [data-p2="ret"]'); pg.wait_for_timeout(1100); ok(pg.locator('.mvg').count() == 0 and not errs, 'y la tarjeta simplemente pasa a «Ya salieron»'); b.close()
    srv(a='_v2', v=1); b, pg, errs = abre(pw, v2=False); ok(pg.locator('#sw2').count() == 0 and 'Catálogo' in tx(pg, '#navPed') and pg.evaluate("document.body.classList.contains('v2')") is False, 'apagado, todo queda como lo ven hoy los vendedores')
    pg.evaluate("go('enviados')"); pg.wait_for_timeout(500); ok('Enviados' in tx(pg, '#vEnv') and not errs, 'con su lista de siempre'); b.close()
srv(a='_v2', v=0); srv(a='_adset', j='[]')
print('RESULTADO:', 'todo bien' if not fallas else str(len(fallas)) + ' fallas: ' + ' | '.join(str(f) for f in fallas)); sys.exit(1 if fallas else 0)
