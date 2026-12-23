"""Equipo: último uso, avisos activos, versión y alcance del último aviso (23 dic 2026). Datos inventados."""
import sys
from playwright.sync_api import sync_playwright
OUT = '/tmp/ntx-e2e/capturas/'; fallas = []
def ok(c, t):
    print(('   ✔ ' if c else '   ✘ ') + t)
    if not c: fallas.append(t)
with sync_playwright() as pw:
    b = pw.chromium.launch(**({'executable_path': '/usr/bin/google-chrome'} if '--chrome' in sys.argv else {}))
    cx = b.new_context(viewport={'width': 393, 'height': 852}, is_mobile=True, has_touch=True, color_scheme='dark', timezone_id='Europe/Madrid'); pg = cx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.set_default_timeout(15000); ped = []
    pg.on('request', lambda r: ped.append(r.url) if 'a=avvisto' in r.url else None)
    pg.goto('http://localhost:8701/catalogo-ntx/'); pg.fill('#accCod', 'PRUEBA-AAAA-BBBB-CCCC'); pg.click('#accBtn'); pg.wait_for_selector('#grid .cd'); ver = pg.evaluate('NTX_VER')
    pg.wait_for_timeout(11000); ok(len(ped) == 1 and ver and 'v=' + ver in ped[0], 'al abrir manda una vez la versión: ' + str(ver))
    pg.evaluate("""() => { window.PV = []; const s0 = cbSrv; cbSrv = async (a, ex) => { if(a === 'avvisto'){ PV.push(ex); return { estado:'ok' }; } return s0(a, ex); };
      EQ.L = [{ id:'x1', titulo:'Prueba', texto:'t', desde:'2020-01-01T00:00:00Z', hasta:'2099-01-01T00:00:00Z', una_vez:true }]; eqMira(); }"""); pg.click('#eqAv button'); pg.wait_for_timeout(500)
    ok(pg.evaluate("PV.length === 1 && PV[0].i === 'x1'"), '«Entendido» manda el aviso leído'); pg.evaluate("eqLeido('x1')"); pg.wait_for_timeout(200); ok(pg.evaluate("PV.length") == 1, 'y no lo repite')
    pg.evaluate("""() => { S.adm = 'X'; const D = (h, o) => Object.assign({ d:'D' + Math.random(), c:'AB12', et:'Android · Chrome', visto:h == null ? '' : new Date(Date.parse('2026-12-23T19:40:00Z') - h * 36e5).toISOString(), ver:'', av:0 }, o), V = (tag, n, disp, x) => Object.assign({ tag, n, bloq:false, usado:disp.length > 0, disp, pend:[], rech:[] }, x);
      window.EQR = { estado:'ok', nv:1, reg:[{ id:'x1', ti:'Listas de precios USD y BCV', t:1798042845, si:['elias'], no:{ nersi:'nunca', adriana:'apag' }, vis:{ elias:1 } }], v:[V('elias', 'Elías', [D(2, { av:1, ver:NTX_VER })]), V('rm', 'Reinhard', [D(900)]), V('adriana', 'Adriana', [D(98, { ver:'000aaa' })]), V('nersi', 'Nersi', []), V('gabriel', 'Gabriel', [D(3)], { pend:[{ r:'q', et:'iPhone', c:'ZZ11' }] })] };
      const a0 = admSrv; admSrv = async (a, ex) => a === 'f3eq' ? EQR : a0(a, ex); avVa({ t:'eq' }); }"""); pg.wait_for_timeout(3500)
    t = pg.inner_text('#vCob'); n = pg.eval_on_selector_all('#vCob .f3eq .h b', 'L => L.map(x => x.textContent)'); ok(n == ['Gabriel', 'Nersi', 'Adriana', 'Elías', 'Reinhard'], 'orden: pide entrar, nunca, más tiempo sin entrar, él al final: ' + str(n))
    ok('Nersi (nunca ha entrado), Adriana (avisos sin activar)' in t and 'Enviado a: Elías' in t, 'alcance del último aviso'); ok('Avisos activos · App al día' in t and 'Avisos sin activar · App sin actualizar' in t, 'avisos y versión por teléfono')
    ok('1:40' in t and '18:40' not in t and '6:40' not in t, 'horas de Caracas aunque el teléfono esté en Madrid'); ok(pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0, 'no ensancha la pantalla'); pg.screenshot(path=OUT + 'equipo.png')
    pg.evaluate("() => { delete EQR.nv; delete EQR.reg; return f3EqCarga(); }"); pg.wait_for_timeout(500); t = pg.inner_text('#vCob'); ok('Último aviso al equipo' not in t and 'Avisos sin activar' not in t and 'último uso' in t, 'con el receptor sin instalar se ve como antes')
    ok(not errs, 'sin errores: ' + str(errs[:2])); b.close()
print('RESULTADO:', 'todo bien' if not fallas else fallas); sys.exit(bool(fallas))
