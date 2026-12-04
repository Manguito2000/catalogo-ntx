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
def falso(req, timeout=0):
    u = req.full_url; p = int(re.search(r'page=(\d+)', u).group(1)) if 'page=' in u else 1
    ruta = re.search(r'/v1/([a-z/]+)', u).group(1)
    datos = {'products': prods, 'contacts': conts, 'documents/invoice': notas, 'treasury': []}[ruta]
    return io.BytesIO(json.dumps(datos[(p - 1) * 500:p * 500] if ruta != 'treasury' else datos).encode())
urllib.request.urlopen = falso
t = tempfile.mkdtemp(); V = [dict(tag='elias', nombre='Elías', codigo='PRUEBA-ELIAS', k='k1', s='S1'), dict(tag='gabriel', nombre='Gabriel', codigo='PRUEBA-GABO', k='k2', s='S2')]
json.dump(dict(v=V, admin=''), open(t + '/v.json', 'w'))
sys.argv = ['refrescar_datos.py', '--vendedores', t + '/v.json', '--salida', t + '/datos.json']
runpy.run_path(os.path.join(AQUI, 'refrescar_datos.py'), run_name='__main__')
D = json.load(open(t + '/datos.json')); malos = 0
def ok(c, m):
    global malos; print(('   ✔ ' if c else '   ✘ ') + m); malos += not c
for v, w in zip(V, D['v']):
    pase = re.sub(r'[^A-Z0-9]', '', (v['codigo'] + v['s']).upper()); ub = base64.b64decode
    d = json.loads(AESGCM(hashlib.pbkdf2_hmac('sha256', pase.encode(), ub(w['s']), 150000, 32)).decrypt(ub(w['i']), ub(w['d']), None))
    uc = json.loads(zlib.decompress(ub(d['uz']), -15)); mios = {r[0] for r in d['cl']}
    print(v['tag'], len(d['cl']), 'clientes ·', len(uc), 'con compras · paquete', len(w['d']) // 1024, 'KB · compras', len(d['uz']) // 1024, 'KB')
    ok(set(uc) <= mios, 'solo trae clientes de su cartera')
    ok(all(len(x[0]) <= 3 and len(x[1]) <= 8 for x in uc.values()), 'hasta 3 notas y 8 códigos por cliente')
    ok(all(x[0][i][1] >= x[0][i + 1][1] for x in uc.values() for i in range(len(x[0]) - 1)), 'las notas van de la más reciente a la más vieja')
    ok(all(ahora - r[1] <= 121 * 86400 for x in uc.values() for r in x[0]), 'solo notas de los últimos 120 días')
    ok(not any(l[0] in ('', 'Flete') for x in uc.values() for r in x[0] for l in r[3]), 'las líneas sin código (flete) no entran')
    if v['tag'] == 'elias':
        ok('NE9999' not in json.dumps(uc), 'los borradores no cuentan')
        ok(uc['c1'][0][0][0] == 'NE9998' and uc['c1'][0][0][3] == [['MT2', 3]], 'una nota con el mismo código dos veces lo suma: ' + json.dumps(uc['c1'][0][0]))
print('RESULTADO:', 'todo bien' if not malos else f'{malos} fallas'); sys.exit(1 if malos else 0)
