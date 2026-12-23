"""Listas de precios USD y BCV para compartir (23 dic 2026). Precios inventados. Enciende el servidor de nuevo antes de correrla.
Con dos argumentos (respuesta real del receptor en JSON y carpeta) deja además los dos PDF con esos precios para compararlos con el Excel."""
import sys, json, time, base64, subprocess, urllib.request, urllib.parse
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; BASE = 'http://localhost:8701/catalogo-ntx/'; M = 'http://localhost:8702/exec?'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
def srv(**q): return json.loads(urllib.request.urlopen(M + urllib.parse.urlencode(q)).read())
def abre(pw, ruta='beta/', w=390):
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome'); cx = b.new_context(viewport={'width': w, 'height': 844}, is_mobile=True, has_touch=True); pg = cx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(15000); entra(pg, ruta); return b, cx, pg, errs
def entra(pg, ruta='beta/'):
    pg.goto(BASE + ruta); pg.wait_for_timeout(800)
    if pg.locator('#accCod').count() and pg.is_visible('#accCod'): pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn')
    pg.wait_for_selector('#grid .cd'); pg.wait_for_timeout(1200); pg.evaluate("document.getElementById('bienvOk').click()")
def cli(pg):
    pg.evaluate("go('clientes')"); pg.wait_for_timeout(500)
    if pg.is_visible('#sw3 [data-v2="comp"]'): pg.tap('#sw3 [data-v2="comp"]')
    pg.wait_for_timeout(1000)
def pdf(pg, k, sale):
    b = pg.evaluate("k=>lpPdf(k).then(u=>{let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)})", k); open(sale, 'wb').write(base64.b64decode(b)); return subprocess.run(['pdftotext', '-layout', sale, '-'], capture_output=True, text=True).stdout
with sync_playwright() as pw:
    b, cx, pg, errs = abre(pw); pg.evaluate("S.clientes=[...Array(200)].map((_,i)=>({id:'k'+i,n:'CLIENTE '+i,t:'prueba',k:'cliente '+i}));go('clientes')"); pg.wait_for_timeout(900)
    ok(srv(a='_ls')['n'] == 0, 'al entrar y ver clientes no pide las listas'); ok(not pg.locator('#lpBox').count() and pg.is_visible('#f2q'), 'la lista de clientes va sola'); pg.screenshot(path=OUT + 'sec1.png')
    pg.evaluate('window.scrollTo(0,3000)'); pg.wait_for_timeout(700); vis = pg.is_visible('#sw3'); cli(pg); ok(vis and pg.is_visible('#lpBox') and not pg.locator('#f2q').count(), 'con 200 clientes, a un toque aunque se haya bajado'); pg.wait_for_timeout(500); pg.screenshot(path=OUT + 'sec2.png')
    pg.tap('#sw3 [data-v2="cli"]'); pg.wait_for_timeout(700); pg.tap('.clr'); pg.wait_for_timeout(700); ok(not pg.is_visible('#sw3') and pg.is_visible('#hBack'), 'dentro de un cliente: sin interruptor y con volver'); pg.tap('#hBack'); pg.wait_for_timeout(700); ok(pg.is_visible('#sw3') and not pg.is_visible('#ttl'), 'al volver, otra vez el interruptor'); cli(pg); t = pg.inner_text('#lpBox')
    ok('Lista BCV' in t and 'Lista USD' in t and 'existencias del' in t, 'Clientes muestra las dos listas con su fecha'); ok('Holded' not in t, 'no nombra el sistema'); pg.locator('#lpBox').scroll_into_view_if_needed(); pg.screenshot(path=OUT + 'listas1.png')
    for _ in range(4): pg.evaluate('f2Render()'); pg.wait_for_timeout(100)
    pg.evaluate("go('pedido')"); pg.wait_for_timeout(200); cli(pg); ok(srv(a='_ls')['n'] == 1, 'una sola petición aunque se entre varias veces')
    pg.tap('[data-lp="bcv"]'); pg.wait_for_selector('#prev'); ok('Lista de precios NTX BCV' in pg.inner_text('#prev'), 'vista previa antes de compartir'); pg.screenshot(path=OUT + 'listas2.png'); pg.tap('[data-pv="x"]'); pg.wait_for_timeout(300)
    x = pdf(pg, 'bcv', OUT + 'l_bcv.pdf'); y = pdf(pg, 'usd', OUT + 'l_usd.pdf'); ok('PRECIOS A TASA BCV' in x and 'PRECIOS EN USD' in y and 'PRECIO USD' not in x, 'cada lista dice su tarifa')
    t1 = pg.evaluate('LP.d.t'); g = pg.evaluate("localStorage.getItem('ntx-listas')"); ok('MT' not in g[:200] and '"p"' not in g, 'lo guardado en el teléfono va cifrado')
    srv(a='_ls', mal=1); pg.evaluate('LP.d.t-=3*3600;LP.t=0'); pg.tap('[data-lp="usd"]'); pg.wait_for_selector('#prev'); ok(True, 'con el servidor caído comparte la copia buena'); pg.tap('[data-pv="x"]')
    pg.evaluate('LP.d.t-=2*86400;lpPinta()'); ok('más de un día' in pg.inner_text('#lpBox'), 'más de 24 h: avisa')
    pg.evaluate('LP.d.t-=6*86400;lpPinta()'); pg.tap('[data-lp="usd"]'); pg.wait_for_timeout(900); ok('Conéctate para actualizarlos' in pg.inner_text('#lpBox') and not pg.locator('#prev').count(), 'más de 7 días: no deja compartir'); pg.screenshot(path=OUT + 'listas3.png')
    srv(a='_ls', mal=0); pg.tap('[data-lp="usd"]'); pg.wait_for_selector('#prev'); ok(pg.evaluate('LP.d.t') >= t1, 'al volver el servidor se pone al día sola'); pg.tap('[data-pv="x"]')
    pg.wait_for_timeout(800); cx.set_offline(True); pg.reload(); pg.wait_for_selector('#sw3 [data-v2="comp"]'); pg.wait_for_timeout(800); pg.tap('#sw3 [data-v2="comp"]'); pg.wait_for_selector('#lpBox'); pg.wait_for_timeout(1500); pg.wait_for_timeout(800); pg.tap('[data-lp="bcv"]'); pg.wait_for_selector('#prev'); ok(True, 'sin señal y recién abierta, arma la lista'); ok(b'DCTDecode' in base64.b64decode(pg.evaluate("lpPdf('usd').then(u=>{let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)})")), 'sin señal también lleva el logo'); cx.set_offline(False)
    pg.tap('[data-pv="x"]'); pg.wait_for_timeout(500); pg.evaluate("go('cobros')"); pg.wait_for_timeout(600); pg.tap('#nav [data-nav="cli"]'); pg.wait_for_timeout(700); ok(pg.is_visible('#f2q'), 'la pestaña de abajo siempre abre en los clientes')
    ok(not errs, 'sin errores: ' + str(errs)); b.close()
    srv(a='_ls', mal=1); b, cx, pg, errs = abre(pw); cli(pg); pg.tap('[data-lp="usd"]'); pg.wait_for_timeout(1500); ok('No se pudieron traer' in pg.inner_text('#lpBox'), 'primera vez sin servidor: mensaje claro, no se queda pegado'); srv(a='_ls', mal=0); b.close()
    b, cx, pg, errs = abre(pw, w=320); cli(pg); ok(pg.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth') == 0, 'cabe en un teléfono angosto')
    if len(sys.argv) > 2:
        pg.evaluate('o=>{LP.d={t:o.t,p:o.p}}', dict(json.load(open(sys.argv[1])), t=int(time.time())))
        for k in ('usd', 'bcv'): t0 = time.time(); pdf(pg, k, f'{sys.argv[2]}/real_{k}.pdf'); print('   PDF real', k, round(time.time() - t0, 2), 's')
    b.close()
    b, cx, pg, errs = abre(pw, ''); cli(pg); pg.click('#sw3 [data-v2="comp"]'); pg.wait_for_timeout(1500); ok((pg.is_visible('#lpBox [data-lp="usd"]') and pg.is_visible('#lpBox [data-lp="bcv"]') and 'listas de precios' in pg.inner_text('#vCli').lower()) == pg.evaluate('LP_ON'), 'la versión para todos muestra las listas solo si está encendida'); ok(not errs, 'sin errores en la versión para todos: ' + str(errs)); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
