# -*- coding: utf-8 -*-
"""Refresca datos.json del Catálogo NTX de vendedores: precios, stock y clientes de Holded, cifrados con el código de cada vendedor
más su llave del servidor (la que el Apps Script solo entrega a dispositivos aprobados).
Uso:  python3 herramientas/refrescar_datos.py --vendedores vendedores.json --salida datos.json [--clave-archivo "clave V1.txt"]
      python3 herramientas/refrescar_datos.py --vendedores vendedores.json --salida datos.json --solo-cuentas   (sin Holded: solo pone las cuentas)
  vendedores.json = {"v": [{"tag", "nombre", "codigo", "k", "s"}], "admin": "<llave del panel; opcional>", "cuentas": [...opcional]}
    (está en la base del artefacto "Pedidos NTX": datos/vendedores_ext; NO se guarda en este repositorio)
  Sin --clave-archivo se llama a Holded sin cabecera de clave (sirve cuando el entorno la inyecta).
Cuentas de la empresa (ctas: las que reconoce el lector de capturas de pago): van en los datos de cada vendedor, cifradas, nunca en el código.
  Salen de "cuentas" de vendedores.json; si no viene (la tarea automática solo copia "v" y "admin"), se conservan las del datos.json anterior.
  Si cambia una cuenta: actualizar vendedores_ext y correr con --solo-cuentas (no toca precios ni la fecha)."""
import argparse, base64, datetime, hashlib, json, os, re, urllib.request, zlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
BCV, LIS, NUEVO = '6a230ac4aac0c5474e02901d', '6a23420aba4c079b090b2167', dict(id='6af59ce1fe2e564cd90b25b4', nombre='CLIENTE NUEVO')
LINEAS = {'MOTORES', 'ASPAS', 'BOBINAS', 'CARBONERAS', 'CONECTORES', 'RELAYS', 'VÁLVULAS/SENSORES', 'ELECTROS', 'SOPLADORES', 'SOLPADORES', 'MAGNETOS', 'CAPTADORAS'}
a = argparse.ArgumentParser(); a.add_argument('--vendedores', required=True); a.add_argument('--salida', required=True); a.add_argument('--clave-archivo'); a.add_argument('--solo-cuentas', action='store_true'); a = a.parse_args()
b64, ub = (lambda b: base64.b64encode(b).decode()), base64.b64decode
pase = lambda v: re.sub(r'[^A-Z0-9]', '', (v['codigo'] + v['s']).upper())
def cierra(data, v):
    salt, iv = os.urandom(16), os.urandom(12); key = hashlib.pbkdf2_hmac('sha256', pase(v).encode(), salt, 150000, 32)
    return dict(s=b64(salt), i=b64(iv), d=b64(AESGCM(key).encrypt(iv, json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode(), None)))
def abre(w, v):
    key = hashlib.pbkdf2_hmac('sha256', pase(v).encode(), ub(w['s']), 150000, 32)
    return json.loads(AESGCM(key).decrypt(ub(w['i']), ub(w['d']), None))
def previos(V):
    """paquetes del datos.json actual, abiertos: {tag: datos} (cada vendedor se busca primero en su misma posición)"""
    try: L = json.load(open(a.salida, encoding='utf-8'))['v']
    except Exception: return {}
    out = {}
    for n, v in enumerate(V):
        for w in ([L[n]] if n < len(L) else []) + L:
            try: out[v['tag']] = abre(w, v); break
            except Exception: continue
    return out
VJ = json.load(open(a.vendedores, encoding='utf-8'))
CTAS = VJ.get('cuentas') or None
if not CTAS: CTAS = next((d['ctas'] for d in previos(VJ['v']).values() if d.get('ctas')), None)
if a.solo_cuentas:
    assert CTAS, 'vendedores.json no trae "cuentas"'
    P, D = previos(VJ['v']), json.load(open(a.salida, encoding='utf-8'))
    assert len(P) == len(VJ['v']), 'no pude abrir el paquete de: ' + ', '.join(v['tag'] for v in VJ['v'] if v['tag'] not in P)
    blobs = []
    for v in VJ['v']: d = P[v['tag']]; d['ctas'] = CTAS; blobs.append(cierra(d, v))
    json.dump(dict(fecha=D.get('fecha'), v=blobs), open(a.salida, 'w', encoding='utf-8'), separators=(',', ':'))
    print('cuentas puestas:', len(CTAS), '· vendedores', len(blobs)); raise SystemExit
h = {'Accept': 'application/json'}
if a.clave_archivo: h['key'] = max(re.findall(r'[A-Za-z0-9]{20,}', open(a.clave_archivo, encoding='utf-8-sig').read()), key=len)
def todo(ruta):
    out, p = [], 1
    while p < 80:
        d = json.loads(urllib.request.urlopen(urllib.request.Request(f'https://api.holded.com/api/invoicing/v1/{ruta}?page={p}', headers=h), timeout=90).read())
        if not d: break
        out += d; p += 1
        if ruta == 'contacts' and len(d) < 500: break
    return out
prods, conts, notas = todo('products'), todo('contacts'), todo('documents/invoice')
try:   # cuentas de tesorería: id -> [nombre, archivada]; cada pago de una nota dice en cuál cuenta quedó (el vendedor ve si coincide con su recibo)
    ctas = {x['id']: [x.get('name') or '', 1 if (x.get('archived') or re.search(r'\bOLD\b', x.get('name') or '', re.I)) else 0] for x in json.loads(urllib.request.urlopen(urllib.request.Request('https://api.holded.com/api/invoicing/v1/treasury', headers=h), timeout=90).read())}
except Exception: ctas = {}
precios = {}
for x in prods:
    sku = (x.get('sku') or '').strip()
    if sku and LINEAS & {str(t).upper() for t in (x.get('tags') or [])}:
        r = {y['id']: y.get('subtotal') for y in (x.get('rates') or [])}
        precios[sku] = [round(float(x.get('price') or 0), 2), round(float(r.get(LIS) or 0), 2), round(float(r.get(BCV) or 0), 2), float(x.get('stock') or 0)]
cl = sorted(([x['id'], ' '.join((x.get('name') or '').split()), ((x.get('tags') or [''])[0] or ''), x.get('tradeName') or ''] for x in conts
             if x.get('type') == 'client' and (x.get('name') or '').strip() and x['id'] != NUEVO['id']), key=lambda r: r[1].upper())
assert len(precios) > 50 and len(cl) > 50, 'Holded devolvió muy pocos datos; no se toca datos.json'
# --- Cobranzas: notas pendientes (y saldadas hace poco) por cliente. Solo lectura de Holded.
# Cada nota: [id, número, idCliente, fecha, vence, total, pagado, pendiente, tarifa, desc%, saldoReal, saldoBs, [[idPago, monto, fecha, cuenta, archivada]], factura, cliente]
#   cliente = nombre del cliente (la nota puede ser de un cliente que no está en la cartera del vendedor).
#   factura = [número, iva] si la nota ya tiene factura AdriMan (etiquetas fac###### e iva##### que pone Claude al emitirla; iva en centavos de
#   dólares de la nota, None si no vino), o None. El portal muestra la nota con su factura y el IVA aparte del neto.
#   tarifa: 'u' USD, 'l' Lista, 'b' BCV, '?' no se pudo determinar (se deduce comparando los precios de la nota con las tarifas actuales).
#   saldoReal = lo que falta en dólares reales (lo que cuenta Holded una vez puesto el descuento BCV). En una nota BCV sin el descuento todavía: pendiente x (1 - descuento_bcv).
#   saldoBs   = solo notas BCV: lo que falta en dólares a tasa BCV (lo que ve y cobra el vendedor): pendiente / (1 - desc% de la nota), o el pendiente si aún no tiene descuento. En las demás va null.
#   Los pagos (id de Holded) permiten a la página confirmar los cobros anotados por el vendedor sin depender del saldo.
# Descuento BCV: un solo número para todo el sistema, en config.json (raíz del repositorio)
try: FBCV = 1 - float(json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'config.json'), encoding='utf-8'))['descuento_bcv']) / 100
except Exception: FBCV = 0.85
tar = {}
for x in prods:
    sku = (x.get('sku') or '').strip(); r = {y['id']: y.get('subtotal') for y in (x.get('rates') or [])}
    if sku: tar[sku] = (float(x.get('price') or 0), float(r.get(LIS) or 0), float(r.get(BCV) or 0))
def tarifa(n):
    v = dict(u=0, l=0, b=0); m = 0
    for l in n.get('products') or []:
        t, pr = tar.get((l.get('sku') or '').strip()), float(l.get('price') or 0)
        if not t or pr <= 0: continue
        m += 1; c = min(((abs(pr - ref) / ref, q) for ref, q in zip(t, 'ulb') if ref > 0), default=(9, ''))
        if c[0] <= 0.02: v[c[1]] += 1
    q = max(v, key=v.get)
    return q if m and v[q] * 2 > m else '?'
def factura(tags):
    f = iva = None
    for t in tags or []:
        t = str(t).lower(); m = re.fullmatch(r'fac(\d{1,10})', t); v = re.fullmatch(r'iva(\d{1,12})', t)
        if m: f = m.group(1).zfill(6)
        if v: iva = int(v.group(1)) / 100
    return [f, iva] if f else None
# Cada nota va a la bandeja de TODOS los vendedores cuya etiqueta tenga el cliente (cualquiera, no solo la primera) o la propia nota
# (24 nov 2026, regla de Mango: NE4265 con #elias y #rm la ven los dos). El receptor acepta el cobro con la misma regla.
tagsde = lambda L: {str(t).strip().lower() for t in (L or []) if str(t).strip()}
tagcl = {x['id']: tagsde(x.get('tags')) for x in conts}
nomcl = {x['id']: ' '.join((x.get('name') or '').split()) for x in conts}
corte = datetime.datetime.now().timestamp() - 90 * 86400; nt = {}   # todas las notas con pagos de los últimos 90 días: alimentan «Mis recibos» (archivo de 3 meses)
corteFac = datetime.datetime.now().timestamp() - 90 * 86400   # notas con factura AdriMan: el IVA puede llegar después del neto (la app las deja abiertas hasta resolverlo)
for n in notas:
    if n.get('draft') or not n.get('docNumber'): continue
    pen, pag = round(float(n.get('paymentsPending') or 0), 2), [[y.get('id'), round(float(y.get('amount') or 0), 2), y.get('date')] + (ctas[y['bankId']] if y.get('bankId') in ctas else []) for y in (n.get('paymentsDetail') or [])]
    if pen < 0.01 and not (pag and max(y[2] or 0 for y in pag) >= (corteFac if factura(n.get('tags')) else corte)): continue
    t, d = tarifa(n), float(n.get('discount') or 0)
    real = round(pen * FBCV, 2) if t == 'b' and d == 0 else pen
    bcv = (round(pen / (1 - d / 100), 2) if d > 0 else pen) if t == 'b' else None   # lo que falta en dólares a tasa BCV
    fila = ([n['id'], n['docNumber'], n.get('contact'), n.get('date'), n.get('dueDate') or None,
        round(float(n.get('total') or 0), 2), round(float(n.get('paymentsTotal') or 0), 2), pen, t, d, real, bcv, pag, factura(n.get('tags')), nomcl.get(n.get('contact'), '')])
    for tg in tagcl.get(n.get('contact'), set()) | tagsde(n.get('tags')): nt.setdefault(tg, []).append(fila)
corte150 = datetime.datetime.now().timestamp() - 150 * 86400
ntar = {n['id']: tarifa(n) for n in notas if not n.get('draft') and n.get('docNumber') and (float(n.get('paymentsPending') or 0) >= 0.01 or any((y.get('date') or 0) >= corte150 for y in (n.get('paymentsDetail') or [])))}
assert len(notas) > 100, 'Holded devolvió muy pocas notas; no se toca datos.json'
# --- Últimas compras de cada cliente (pestaña Clientes: «Repetir pedido» y «Lo que más compra»). Notas de los últimos 120 días, sin borradores.
#   uc = {idCliente: [notas, top]}   notas = hasta 3, la más reciente primero: [número, fecha, tarifa, [[código, cantidad], ...]]
#                                    top   = hasta 8 códigos: [código, unidades, veces que lo compró]
#   En el paquete de cada vendedor va solo lo de su cartera, comprimido (deflate sin cabecera) y en base64, en el campo "uz":
#   así datos.json crece poco. La app lo abre con DecompressionStream("deflate-raw"). Si falta (datos viejos), la app lo dice y sigue.
def compras(notas):
    corte, por = datetime.datetime.now().timestamp() - 120 * 86400, {}
    for n in notas:
        if n.get('draft') or not n.get('docNumber') or float(n.get('date') or 0) < corte: continue
        L = {}
        for l in n.get('products') or []:
            sku, u = (l.get('sku') or '').strip(), float(l.get('units') or 0)
            if sku and u > 0: L[sku] = L.get(sku, 0) + u
        if L: por.setdefault(n.get('contact'), []).append([n['docNumber'], int(float(n.get('date') or 0)), tarifa(n), [[k, int(v) if v == int(v) else v] for k, v in L.items()]])
    out = {}
    for cid, N in por.items():
        N.sort(key=lambda r: -r[1]); ag = {}
        for r in N:
            for k, u in r[3]: x = ag.setdefault(k, [k, 0, 0]); x[1] += u; x[2] += 1
        out[cid] = [N[:3], sorted(ag.values(), key=lambda x: (-x[2], -x[1], x[0]))[:8]]
    return out
def comprime(o):
    z = zlib.compressobj(9, zlib.DEFLATED, -15); return b64(z.compress(json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode()) + z.flush())
try: UC = compras(notas)   # si algo falla aquí, el refresco de precios, stock y cobranzas sigue igual (solo sin últimas compras)
except Exception as e: UC = {}; print('AVISO: no se armaron las últimas compras:', e)

ahora = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'); blobs = []
ADM = VJ.get('admin') or os.environ.get('NTX_ADMIN') or ''   # llave de administración (receptor): solo entra, cifrada, en los datos del vendedor 'rm' (Mango)
for v in VJ['v']:
    data = dict(v=dict(k=v['k'], nombre=v['nombre'], tag=v['tag']), fecha=ahora, p=precios, nuevo=NUEVO, cl=[r for r in cl if r[2] == v['tag']], nt=sorted(nt.get(v['tag'].strip().lower(), []), key=lambda r: r[3] or 0))
    if v['tag'] == 'rm' and ADM: data['adm'] = ADM; data['ntar'] = ntar   # tarifa de las notas de todos: ADMIN › Cobros (equivalente BCV en la carpeta y cobro de administración)
    if CTAS: data['ctas'] = CTAS
    ucv = {r[0]: UC[r[0]] for r in data['cl'] if r[0] in UC}
    if ucv: data['uz'] = comprime(ucv)
    blobs.append(cierra(data, v))
    print(v['tag'], len(data['cl']), 'clientes ·', sum(1 for r in data['nt'] if r[7] >= 0.01), 'notas pendientes ·', len(ucv), 'con compras recientes')
json.dump(dict(fecha=ahora, v=blobs), open(a.salida, 'w', encoding='utf-8'), separators=(',', ':'))
print(len(precios), 'códigos con precio ·', ahora, '' if CTAS else '· AVISO: sin cuentas de la empresa (el lector de capturas no las reconocerá)')
