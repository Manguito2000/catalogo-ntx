"""Sitio de prueba completo con la estructura nueva (código en claro + datos cifrados), vendedores y datos INVENTADOS.
Copia fuente/ y herramientas/armar.py del repositorio a una carpeta aparte, cambia el servidor por el de mentira (localhost:8702)
y arma la versión /beta/ con el mismo armar.py que se usa en producción."""
import json, os, re, shutil, subprocess, base64, hashlib, datetime, zlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import sys
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); E = '/tmp/ntx-e2e'
S = E + '/sitio/catalogo-ntx'
if os.path.exists(E + '/sitio'): shutil.rmtree(E + '/sitio')
os.makedirs(E + '/capturas', exist_ok=True)
os.makedirs(S + '/herramientas'); shutil.copytree(R + '/fuente', S + '/fuente'); shutil.copy(R + '/herramientas/armar.py', S + '/herramientas/')
for d in ['img', 'fonts', 'ocr', 'catalogos']: os.symlink(f'{R}/{d}', f'{S}/{d}')
for f in ['icono-180.png', 'icono-192.png', 'manifest.webmanifest', 'config.json', 'listas.json']: shutil.copy(f'{R}/{f}', S)
import json as _j; _c = _j.load(open(f'{S}/config.json', encoding='utf-8')); _c['avisos_equipo'] = []; _j.dump(_c, open(f'{S}/config.json', 'w', encoding='utf-8'), ensure_ascii=False)   # sin avisos reales: el cartel taparía botones de la prueba
MOCK = 'http://localhost:8702/exec'
for n in ['portada_script.html', 'app.js']:
    p = f'{S}/fuente/{n}'; t = open(p, encoding='utf-8').read()
    t, k = re.subn(r'https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec', MOCK, t); assert k >= 1, n
    open(p, 'w', encoding='utf-8').write(t)
subprocess.run(['python3', S + '/herramientas/armar.py', '--beta'], check=True)
subprocess.run(['python3', S + '/herramientas/armar.py'], check=True)
# datos.json de mentira: dos vendedores; el de prueba va en la posición 1 (así se prueba que busca su paquete)
V = [dict(tag='otro', nombre='Otro Vendedor', codigo='OTRO-ZZZZ-YYYY-XXXX', k='KOTRO1', s='SOTRO000000000000000000000000001'),
     dict(tag='prueba', nombre='Vendedor Prueba', codigo='PRUEBA-AAAA-BBBB-CCCC', k='KPRUEBA1', s='SPRUEBA00000000000000000000000001')]
j = open(f'{S}/fuente/app.js', encoding='utf-8').read()
items = re.findall(r'"c":"([A-Z0-9-]+)","l"', j)
pre = {c: [8.5 + k % 7, 9.5 + k % 7, 10 + k % 7, (k % 5) * 6] for k, c in enumerate(items)}
ts = int(datetime.datetime.now().timestamp()); fecha = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
CTAS = [dict(id='zelle', met='ze', nombre='Zelle · Cuenta de prueba', claves=['cuentaprueba1'])]
b64 = lambda b: base64.b64encode(b).decode(); blobs = []
for v in V:
    cod = re.sub(r'[^A-Z0-9]', '', (v['codigo'] + v['s']).upper()); salt, iv = os.urandom(16), os.urandom(12)
    data = dict(v=dict(k=v['k'], nombre=v['nombre'], tag=v['tag']), fecha=fecha, p=pre, nuevo=dict(id='6af59ce1fe2e564cd90b25b4', nombre='CLIENTE NUEVO'), ctas=CTAS,
      cl=[['a' * 24, 'ELECTRIASIA', v['tag'], ''], ['b' * 24, 'REPUESTOS LA 5', v['tag'], '']] if v['tag'] == 'prueba' else [['c' * 24, 'OTRO CLIENTE', 'otro', '']],
      nt=[['n1', 'NE4180', 'a' * 24, ts - 5 * 86400, ts + 25 * 86400, 120.5, 0, 120.5, 'u', 0, 120.5, None, [], None, 'ELECTRIASIA']] if v['tag'] == 'prueba' else [])
    if v['tag'] == 'prueba':   # últimas compras (refrescar_datos.py: campo uz, comprimido): ELECTRIASIA con dos notas; la más reciente trae un código sin stock, uno que pasa del stock y uno que ya no está en el catálogo
        uc = {'a' * 24: [[['NE4180', ts - 5 * 86400, 'b', [[items[0], 2], [items[1], 4], [items[2], 20], ['NOEXISTE-1', 3]]], ['NE4101', ts - 40 * 86400, 'u', [[items[1], 2]]]],
                         [[items[1], 6, 2], [items[0], 2, 1], [items[2], 20, 1]]]}
        z = zlib.compressobj(9, zlib.DEFLATED, -15); data['uz'] = b64(z.compress(json.dumps(uc).encode()) + z.flush())
        uy = {'a' * 24: [[f'NE39{k}0', ts - d * 86400, 'u', [[items[1], k], [items[8], 1]]] for k, d in ((9, 70), (6, 110), (2, 190))]}   # las demás notas del último año (campo uy)
        z = zlib.compressobj(9, zlib.DEFLATED, -15); data['uy'] = b64(z.compress(json.dumps(uy).encode()) + z.flush())
        cd = {'a' * 24: [['n', 'd' * 24, 'NE4180', ts - 5 * 86400, 120.5, 0], ['n', 'e' * 24, 'NE4101', ts - 40 * 86400, 80, 0], ['n', '9' * 24, 'NE4099', ts - 50 * 86400, 200, 1, [['MT608', 'Motor E/V 12V eje corto con soporte reforzado y conector', 4, 30, 0], ['CAR12', 'Carbonera', 8, 10, 10], ['S919', 'Sensor árbol de levas (ñandú)', 2, 24, 0]]], ['p', 'f' * 24, 'PE2601', ts - 2 * 86400, 55.25, 0]]}   # carpeta digital (campo cdz)
        z = zlib.compressobj(9, zlib.DEFLATED, -15); data['cdz'] = b64(z.compress(json.dumps(cd).encode()) + z.flush())
    key = hashlib.pbkdf2_hmac('sha256', cod.encode(), salt, 150000, 32)
    blobs.append(dict(s=b64(salt), i=b64(iv), d=b64(AESGCM(key).encrypt(iv, json.dumps(data).encode(), None))))
json.dump(dict(fecha=fecha, v=blobs), open(S + '/datos.json', 'w'))
print('sitio de prueba listo', len(items), 'códigos')
