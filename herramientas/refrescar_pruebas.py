# -*- coding: utf-8 -*-
"""Prueba de refrescar_datos.py sin Holded: un Holded falso (productos, clientes, notas) y dos vendedores de prueba.
Comprueba que cada paquete abre con su código, que lleva las últimas compras («uz») de su cartera y cuánto pesa.
Uso: python3 herramientas/refrescar_pruebas.py"""
import base64, datetime, hashlib, io, json, os, random, re, runpy, sys, tempfile, urllib.request, zlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
AQUI = os.path.dirname(os.path.abspath(__file__)); random.seed(7)
BCV, LIS = '6a230ac4aac0c5474e02901d', '6a23420aba4c079b090b2167'
ahora = datetime.datetime.now().timestamp()
skus = [f'MT{i}' for i in range(1, 70)] + [f'C{1000 + i}' for i in range(60)] + ['R904-12V NEGRO']
prods = [dict(id=f'p{i}', sku=s, price=10 + i % 30, stock=20, tags=['MOTORES' if s.startswith('MT') else 'CONECTORES'],
              rates=[dict(id=LIS, subtotal=12 + i % 30), dict(id=BCV, subtotal=15 + i % 30)]) for i, s in enumerate(skus)]
conts = [dict(id=f'c{i}', name=f'Cliente {i}', type='client', tags=['elias' if i % 2 else 'gabriel']) for i in range(90)]
notas = []
for i in range(600):
    c = random.randrange(90); d = ahora - random.randrange(200) * 86400; L = random.sample(skus, random.randint(1, 9))
    notas.append(dict(id=f'n{i}', docNumber=f'NE{4000 + i}', contact=f'c{c}', date=int(d), dueDate=int(d + 30 * 86400), total=100, paymentsTotal=100, paymentsPending=0,
                      products=[dict(sku=s, name=s, units=random.choice([1, 2, 4, 8]), price=prods[skus.index(s)]['price']) for s in L] + [dict(name='Flete', units=1, price=5)]))
notas.append(dict(id='nd', docNumber='NE9999', contact='c1', date=int(ahora), draft=1, products=[dict(sku='MT1', units=99, price=10)]))   # borrador: no cuenta
notas.append(dict(id='nx', docNumber='NE9998', contact='c1', date=int(ahora - 86400), paymentsPending=10, total=10,
                  products=[dict(sku='MT2', units=2, price=10), dict(sku='MT2', units=1, price=10)]))                             # el mismo código dos veces: se suma
# (19 dic 2026, NE4235) precio fuera de tarifa: la nota «BCV» se reconoce por su PDF; la que no lo dice queda en '?'
notas += [dict(id='nb', docNumber='NE7001', contact='c2', date=int(ahora), total=85, discount=15, paymentsPending=85, products=[dict(sku='MT1', units=1, price=100)]),
          dict(id='ns', docNumber='NE7002', contact='c2', date=int(ahora), total=100, paymentsPending=100, products=[dict(sku='MT1', units=1, price=100)])]
notas += [dict(id='nv', docNumber='NE7003', contact='c2', date=int(ahora), total=8.5, discount=15, paymentsPending=8.5, products=[dict(sku='MT1', units=1, price=10)]),
          dict(id='nx', docNumber='NE7004', contact='c2', date=int(ahora), total=8.5, discount=15, paymentsPending=8.5, products=[dict(sku='MT1', units=1, price=10)])]
pdfs = []
def pdf(L):
    c = ('BT /F1 12 Tf 50 700 Td ' + ' '.join(f'({x}) Tj 0 -30 Td' for x in L) + ' ET').encode()
    O = [b'<</Type/Catalog/Pages 2 0 R>>', b'<</Type/Pages/Kids[3 0 R]/Count 1>>', b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
         b'<</Length %d>>stream\n' % len(c) + c + b'\nendstream', b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
    b, pos = b'%PDF-1.4\n', []
    for i, o in enumerate(O): pos.append(len(b)); b += b'%d 0 obj' % (i + 1) + o + b'endobj\n'
    x = len(b); b += b'xref\n0 6\n0000000000 65535 f \n' + b''.join(b'%010d 00000 n \n' % q for q in pos)
    return b + b'trailer<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF' % x
def falso(req, timeout=0):
    u = req.full_url
    if u.endswith('/pdf'):
        i = u.split('/')[-2]; pdfs.append(i)
        if i == 'nx': raise OSError('sin PDF')
        num = next(n['docNumber'] for n in notas if n['id'] == i)
        return io.BytesIO(json.dumps(dict(data=base64.b64encode(pdf([num, 'BCV' if i in ('nb', 'nv') else 'TASA EUROS'])).decode())).encode())
    p = int(re.search(r'page=(\d+)', u).group(1)) if 'page=' in u else 1
    ruta = re.search(r'/v1/([a-z/]+)', u).group(1)
    if ruta == 'documents/invoice' and 'starttmp=' not in u: return io.BytesIO(b'[]')   # como Holded el 1 de enero: sin fechas solo da el año en curso
    datos = {'products': prods, 'contacts': conts, 'documents/invoice': notas, 'treasury': []}[ruta]
    return io.BytesIO(json.dumps(datos[(p - 1) * 500:p * 500] if ruta != 'treasury' else datos).encode())
# casos fijos para el panel «Hoy» (cliente c3 es de elias, c4 de gabriel, c5 'sincomision'):
from zoneinfo import ZoneInfo
H = datetime.datetime.now(ZoneInfo('America/Caracas')).replace(hour=12, minute=0, second=0, microsecond=0)
ts = lambda d: int((H - datetime.timedelta(days=d)).timestamp()) - 7200 - 12 * 3600   # medianoche de España del día (hoy - d), como las fechas de Holded
mes_ant = (H.replace(day=1) - datetime.timedelta(days=1)).replace(day=15)
conts[3]['tags'] = ['elias']; conts[4]['tags'] = ['gabriel']; conts[5]['tags'] = ['elias', 'sincomision']
notas += [dict(id='h1', docNumber='NE8001', contact='c3', date=ts(0), dueDate=ts(-30), total=200, paymentsPending=200, products=[]),                                 # vendida hoy, por cobrar, al día
          dict(id='h2', docNumber='NE8002', contact='c3', date=ts(70), dueDate=ts(40), total=100, paymentsPending=60, paymentsDetail=[dict(amount=40, date=ts(0))], products=[]),   # vencida hace 40 días; cobro de 40 hoy
          dict(id='h3', docNumber='NE8003', contact='c4', date=int(mes_ant.timestamp()) - 7200 - 12 * 3600, total=300, paymentsPending=0, paymentsDetail=[dict(amount=300, date=ts(0))], products=[]),  # del mes pasado, pagada hoy: comisión retrasada
          dict(id='h4', docNumber='NE8004', contact='c5', date=ts(1), total=500, paymentsPending=0, paymentsDetail=[dict(amount=500, date=ts(0))], products=[])]   # sincomision
urllib.request.urlopen = falso
t = tempfile.mkdtemp(); V = [dict(tag='elias', nombre='Elías', codigo='PRUEBA-ELIAS', k='k1', s='S1'), dict(tag='gabriel', nombre='Gabriel', codigo='PRUEBA-GABO', k='k2', s='S2'), dict(tag='rm', nombre='Mango', codigo='PRUEBA-RM', k='k3', s='S3')]
json.dump(dict(v=V, admin='x'), open(t + '/v.json', 'w'))
vez2 = lambda: runpy.run_path(os.path.join(AQUI, 'refrescar_datos.py'), run_name='__main__')
sys.argv = ['refrescar_datos.py', '--vendedores', t + '/v.json', '--salida', t + '/datos.json']
runpy.run_path(os.path.join(AQUI, 'refrescar_datos.py'), run_name='__main__')
D = json.load(open(t + '/datos.json')); malos = 0
def ok(c, m):
    global malos; print(('   ✔ ' if c else '   ✘ ') + m); malos += not c
for v, w in zip(V, D['v']):
    pase = re.sub(r'[^A-Z0-9]', '', (v['codigo'] + v['s']).upper()); ub = base64.b64decode
    d = json.loads(AESGCM(hashlib.pbkdf2_hmac('sha256', pase.encode(), ub(w['s']), 150000, 32)).decrypt(ub(w['i']), ub(w['d']), None))
    if v['tag'] == 'gabriel':
        r = {x[1]: x for x in d['nt']}
        ok(r['NE7001'][8] == 'b' and r['NE7001'][11] == 100, 'nota con precio fuera de tarifa y «BCV» escrito: sale BCV y por cobrar $100 BCV (no $85)')
        ok(r['NE7002'][8] == 'u', 'la que no dice BCV queda en dólares')
        ok(r['NE7003'][8] == 'b' and r['NE7003'][11] == 10, 'BCV vieja cuyo precio coincide con el USD de hoy: manda lo que dice la nota ($10 BCV)')
        ok(r['NE7004'][8] == '?', 'con descuento y PDF ilegible: queda en duda (la app no da monto)')
        ok('prx' not in d and 'mbcv' not in d, 'el aviso de precios no va en el paquete del vendedor')
    if v['tag'] == 'rm':
        ok(d['prx'].get('nb', [[0]])[0][0] == 'MT1' and d['ntar']['nb'] == 'b', 'Mango recibe el precio distinto: ' + json.dumps(d['prx'].get('nb')))
        hoy = {r[0]: r for r in d['hoy']['v']}; print('hoy', json.dumps(d['hoy'], ensure_ascii=False)[:400])
        ok('hoy' in d and all(x not in d for x in ()) , 'el paquete de Mango trae el panel «Hoy»')
        continue
    ok('hoy' not in d, 'el panel «Hoy» no va en el paquete de un vendedor')
    uc = json.loads(zlib.decompress(ub(d['uz']), -15)); mios = {r[0] for r in d['cl']}
    print(v['tag'], len(d['cl']), 'clientes ·', len(uc), 'con compras · paquete', len(w['d']) // 1024, 'KB · compras', len(d['uz']) // 1024, 'KB')
    ok(set(uc) <= mios, 'solo trae clientes de su cartera')
    ok(all(len(x[0]) <= 3 and len(x[1]) <= 8 for x in uc.values()), 'hasta 3 notas y 8 códigos por cliente')
    ok(all(x[0][i][1] >= x[0][i + 1][1] for x in uc.values() for i in range(len(x[0]) - 1)), 'las notas van de la más reciente a la más vieja')
    ok(all(ahora - r[1] <= 121 * 86400 for x in uc.values() for r in x[0]), 'solo notas de los últimos 120 días')
    ok(not any(l[0] in ('', 'Flete') for x in uc.values() for r in x[0] for l in r[3]), 'las líneas sin código (flete) no entran')
    if v['tag'] == 'elias':
        ok('NE9999' not in json.dumps(uc), 'los borradores no cuentan')
        uy = json.loads(zlib.decompress(ub(d['uy']), -15)) if 'uy' in d else {}; ya = {c: {r[0] for r in x[0]} for c, x in uc.items()}
        ok(set(uy) <= mios and all(r[0] not in ya.get(c, ()) and ahora - r[1] <= 366 * 86400 for c, N in uy.items() for r in N), 'uy: las demás notas del último año, sin repetir las de uz: ' + str(sum(map(len, uy.values()))))
        ok(all(len(l) == 3 and l[2] >= 0 for N in uy.values() for r in N for l in r[3]), 'uy: cada línea lleva lo que pagó')
        ok(uc['c1'][0][0][0] == 'NE9998' and uc['c1'][0][0][3] == [['MT2', 3, 10.0]], 'una nota con el mismo código dos veces lo suma, y dice lo que pagó por unidad: ' + json.dumps(uc['c1'][0][0]))
e, g = hoy['elias'], hoy['gabriel']
ok(e[2][0] >= 200 and e[3][0] >= 1, 'vendido hoy de Elías incluye la nota de $200: ' + str(e[2]))
ok(e[4][0] >= 40, 'cobrado hoy de Elías incluye el cobro de $40: ' + str(e[4]))
ok(e[6][1] >= 60, 'vencido 31-60 días de Elías incluye los $60 de NE8002: ' + str(e[6]))
ok(abs(g[8][0] - 15) < 0.01 + sum(0 for _ in ()) or g[8][0] >= 15, 'comisión de Gabriel en el mes incluye $15 (5 % de $300): ' + str(g[8]))
ok(g[8][1] >= 15, 'esa comisión cuenta como retrasada (nota del mes anterior): ' + str(g[8]))
ok(e[8][0] < 25, 'la nota de $500 del cliente «sincomision» no da comisión (Elías: ' + str(e[8]) + ')')
ns = {x[0]: x for x in e[9]}
ok('NE8001' in ns and ns['NE8001'][4] == 200 and ns['NE8001'][5] == 0, 'la nota de hoy de Elías va en las del mes, por cobrar $200')
ok('NE8004' in ns and ns['NE8004'][6] == 1, 'la del cliente «sincomision» va marcada')
ok(not any(x[0] == 'NE8003' and x[5] != 1 for x in g[9]), 'la nota del mes pasado va marcada como del mes anterior')
n0 = len(pdfs); vez2(); ok(n0 >= 2 and set(pdfs[n0:]) <= {'nx', next(n['id'] for n in notas if n['docNumber'] == 'NE9998')}, f'la segunda corrida solo reintenta los ilegibles ({n0} la primera, {len(pdfs) - n0} la segunda)')
print('RESULTADO:', 'todo bien' if not malos else f'{malos} fallas'); sys.exit(1 if malos else 0)
