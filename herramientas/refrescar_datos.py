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
# Extras de comisión por vendedor ({tag: {"nota": $ por nota, "mes": $ fijos al mes}}): privados, van solo en el paquete cifrado de 'rm' (campo "cx"). Igual que las
# cuentas: salen de "extras" de vendedores.json y, si no viene, se conservan los anteriores. Para cambiarlos: correr con --solo-cuentas y "extras" en vendedores.json.
# La misma regla está en el archivo «tareas» de Apps Script (TM.extra): si cambia, cambiar los dos.
EXTRAS = VJ.get('extras')
if EXTRAS is None: EXTRAS = (previos([v for v in VJ['v'] if v['tag'] == 'rm']).get('rm') or {}).get('cx')
if a.solo_cuentas:
    assert CTAS, 'vendedores.json no trae "cuentas"'
    P, D = previos(VJ['v']), json.load(open(a.salida, encoding='utf-8'))
    assert len(P) == len(VJ['v']), 'no pude abrir el paquete de: ' + ', '.join(v['tag'] for v in VJ['v'] if v['tag'] not in P)
    blobs = []
    for v in VJ['v']: d = P[v['tag']]; d['ctas'] = CTAS; d.update(cx=EXTRAS) if v['tag'] == 'rm' and EXTRAS else None; blobs.append(cierra(d, v))
    json.dump(dict(D, v=blobs), open(a.salida, 'w', encoding='utf-8'), separators=(',', ':'))
    print('cuentas puestas:', len(CTAS), '· vendedores', len(blobs)); raise SystemExit
h = {'Accept': 'application/json'}
if a.clave_archivo: h['key'] = max(re.findall(r'[A-Za-z0-9]{20,}', open(a.clave_archivo, encoding='utf-8-sig').read()), key=len)
API = [0]   # llamadas a Holded de este refresco (medidor, 5 dic 2026): va en datos.json › api y en la línea final
def todo(ruta):
    out, p = [], 1
    while p < 80:
        API[0] += 1
        d = json.loads(urllib.request.urlopen(urllib.request.Request(f'https://api.holded.com/api/invoicing/v1/{ruta}{"&" if "?" in ruta else "?"}page={p}', headers=h), timeout=90).read())
        if not d: break
        out += d; p += 1
        if ruta == 'contacts' and len(d) < 500: break
    return out
def seg(v):
    """fecha de Holded en segundos. Casi siempre es un número; desde el 21 dic 2026 algunos pagos (NE4345) la traen como texto «2026-12-20T23:00:00+00:00» y el refresco se caía."""
    if v is None or isinstance(v, (int, float)): return v
    try: return int(float(v))
    except ValueError: pass
    try: f = datetime.datetime.fromisoformat(str(v).strip().replace('Z', '+00:00')); return int((f if f.tzinfo else f.replace(tzinfo=datetime.timezone.utc)).timestamp())
    except ValueError: return None
# (2 ene 2027) Sin fechas, Holded solo devuelve las notas del año en curso: el 1 de enero vinieron 0 y el refresco se cayó. Se piden desde el 1 ene 2024 (hora de España): así entran los saldos viejos sin cobrar que vinieron de Manager (ND35, NE3034, NE3274, NE3480).
NOTAS_DESDE = 1704063600
prods, conts, notas = todo('products'), todo('contacts'), todo(f'documents/invoice?starttmp={NOTAS_DESDE}&endtmp={int(datetime.datetime.now().timestamp()) + 86400}')
for n in notas:
    for k in ('date', 'dueDate'): n[k] = seg(n.get(k))
    for y in n.get('paymentsDetail') or []: y['date'] = seg(y.get('date'))
try: presup = todo(f'documents/estimate?starttmp={int(datetime.datetime.now().timestamp()) - 125 * 86400}&endtmp={int(datetime.datetime.now().timestamp()) + 86400}')   # presupuestos recientes: solo para la carpeta digital; si falla, la carpeta va sin ellos
except Exception as e: presup = []; print('AVISO: no se leyeron los presupuestos:', e)
API[0] += 1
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
#   tarifa: 'u' USD, 'l' Lista, 'b' BCV, '?' no se pudo determinar (se deduce comparando los precios de la nota con las tarifas actuales; si no sale, por el «BCV» escrito en la nota).
#   saldoReal = lo que falta en dólares reales (lo que cuenta Holded una vez puesto el descuento BCV). En una nota BCV sin el descuento todavía: total x (1 - descuento_bcv) - pagado.
#   saldoBs   = solo notas BCV: lo que falta en dólares a tasa BCV (lo que ve y cobra el vendedor): pendiente / factor BCV de la nota (el desc% si es solo el ajuste; si pasa del % BCV, solo el ajuste BCV), o total - pagado / (1 - descuento_bcv) si aún no tiene descuento. En las demás va null.
#   Los pagos (id de Holded) permiten a la página confirmar los cobros anotados por el vendedor sin depender del saldo.
# Descuento BCV: un solo número para todo el sistema, en config.json (raíz del repositorio)
try: FBCV = 1 - float(json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'config.json'), encoding='utf-8'))['descuento_bcv']) / 100
except Exception: FBCV = 0.85
# (10 dic 2026, NE4279) parte del descuento global de una nota BCV que es ajuste interno: si pasa del % BCV, el resto es descuento real del cliente
fdn = lambda d: 1 if d <= 0 else FBCV if d > (1 - FBCV) * 100 + 0.01 else 1 - d / 100
tar = {}
for x in prods:
    sku = (x.get('sku') or '').strip(); r = {y['id']: y.get('subtotal') for y in (x.get('rates') or [])}
    if sku: tar[sku] = (float(x.get('price') or 0), float(r.get(LIS) or 0), float(r.get(BCV) or 0))
MARCA = {}   # {id de nota: 'b' | 'u' | '?'} lo que dice la nota misma (ver marcas_bcv); manda sobre lo que se deduce por los precios
def tarifa(n):
    return MARCA.get(n.get('id')) or tarifa_precios(n)
def tarifa_precios(n):
    v = dict(u=0, l=0, b=0); m = 0
    for l in n.get('products') or []:
        t, pr = tar.get((l.get('sku') or '').strip()), float(l.get('price') or 0)
        if not t or pr <= 0: continue
        m += 1; c = min(((abs(pr - ref) / ref, q) for ref, q in zip(t, 'ulb') if ref > 0), default=(9, ''))
        if c[0] <= 0.02: v[c[1]] += 1
    q = max(v, key=v.get)
    return q if m and v[q] * 2 > m else '?'
# (19 dic 2026, NE4235) Una nota con un precio fuera de tarifa quedaba en '?': el vendedor la veía sin «BCV», con el monto ya rebajado, y sin el botón
# para pedir la factura. El texto «BCV» de la nota no viene en la API V1, pero sí en su PDF: se lee para toda nota pendiente que por precios no salga BCV
# (si un precio sube, el BCV viejo puede coincidir con el USD de hoy). Con descuento y sin poder leerla, queda en '?' y la app NO le da un monto al vendedor
# (1 llamada por nota) y la respuesta se guarda en el paquete de 'rm' («mbcv») para no repetirla mientras la nota no cambie.
def texto_pdf(b):
    import io, subprocess
    try: return subprocess.run(['pdftotext', '-layout', '-', '-'], input=b, capture_output=True, timeout=60, check=True).stdout.decode('utf-8', 'replace')
    except Exception:
        from pypdf import PdfReader
        return '\n'.join(p.extract_text() or '' for p in PdfReader(io.BytesIO(b)).pages)
def marcas_bcv(notas, antes):
    out, nuevas = {}, 0
    for n in notas:
        if n.get('draft') or not n.get('docNumber') or float(n.get('paymentsPending') or 0) < 0.01 or tarifa_precios(n) == 'b': continue
        firma = [round(float(n.get('total') or 0), 2), float(n.get('discount') or 0)]; a = antes.get(n['id'])
        if a and a[1:] == firma: out[n['id']] = a; continue
        if nuevas >= 80: continue   # tope por corrida; las demás, en la siguiente
        nuevas += 1; API[0] += 1
        try:
            d = json.loads(urllib.request.urlopen(urllib.request.Request(f"https://api.holded.com/api/invoicing/v1/documents/invoice/{n['id']}/pdf", headers=h), timeout=90).read())
            t = texto_pdf(ub(d['data']))
            if n['docNumber'] not in t: raise ValueError('PDF sin texto legible')
            out[n['id']] = ['b' if re.search(r'^\s*(TARIFA |TASA )?BCV\s*$', t, re.M | re.I) else ''] + firma
        except Exception as e: print('AVISO: no se pudo leer la marca BCV de', n['docNumber'], '-', type(e).__name__)
    return out
# Precios fuera de tarifa (aviso solo para Mango, en ADMIN › Facturas): {id de nota: [[código, precio de la nota, precio de hoy en su tarifa], ...]}
def fuera_tarifa(n):
    k = 'ulb'.find(tarifa(n)); L = []
    for l in n.get('products') or []:
        sku, pr = (l.get('sku') or '').strip(), float(l.get('price') or 0); t = tar.get(sku)
        if k >= 0 and t and pr > 0 and t[k] > 0 and abs(pr - t[k]) / t[k] > 0.02: L.append([sku, round(pr, 2), round(t[k], 2)])
    return L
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
MB = marcas_bcv(notas, (previos(VJ['v']).get('rm') or {}).get('mbcv') or {}); 
for n in notas:
    i, q = n.get('id'), tarifa_precios(n)
    if i in MB:
        if MB[i][0] == 'b': MARCA[i] = 'b'
        elif q == '?': MARCA[i] = 'u'   # se leyó y no dice BCV
    elif q != 'b' and not n.get('draft') and float(n.get('paymentsPending') or 0) >= 0.01 and float(n.get('discount') or 0) > 0: MARCA[i] = '?'
corte = datetime.datetime.now().timestamp() - 90 * 86400; nt = {}   # todas las notas con pagos de los últimos 90 días: alimentan «Mis recibos» (archivo de 3 meses)
corteFac = datetime.datetime.now().timestamp() - 90 * 86400   # notas con factura AdriMan: el IVA puede llegar después del neto (la app las deja abiertas hasta resolverlo)
for n in notas:
    if n.get('draft') or not n.get('docNumber'): continue
    pen, pag = round(float(n.get('paymentsPending') or 0), 2), [[y.get('id'), round(float(y.get('amount') or 0), 2), y.get('date')] + (ctas[y['bankId']] if y.get('bankId') in ctas else []) for y in (n.get('paymentsDetail') or [])]
    if pen < 0.01 and not (pag and max(y[2] or 0 for y in pag) >= (corteFac if factura(n.get('tags')) else corte)): continue
    t, d = tarifa(n), float(n.get('discount') or 0)
    tot, pgd = float(n.get('total') or 0), float(n.get('paymentsTotal') or 0)
    cero = lambda v: 0 if v < 0.02 else round(v, 2)   # (17 dic 2026, NE4263) BCV sin el ajuste en Holded: lo pagado está en dólares reales y vale 1/FBCV en dólares BCV
    real = cero(tot * FBCV - pgd) if t == 'b' and d == 0 else pen
    bcv = (round(pen / fdn(d), 2) if d > 0 else cero(tot - pgd / FBCV)) if t == 'b' else None   # lo que falta en dólares a tasa BCV
    fila = ([n['id'], n['docNumber'], n.get('contact'), n.get('date'), n.get('dueDate') or None,
        round(float(n.get('total') or 0), 2), round(float(n.get('paymentsTotal') or 0), 2), pen, t, d, real, bcv, pag, factura(n.get('tags')), nomcl.get(n.get('contact'), '')])
    for tg in tagcl.get(n.get('contact'), set()) | tagsde(n.get('tags')): nt.setdefault(tg, []).append(fila)
corte150 = datetime.datetime.now().timestamp() - 150 * 86400
ntar = {n['id']: tarifa(n) for n in notas if not n.get('draft') and n.get('docNumber') and (float(n.get('paymentsPending') or 0) >= 0.01 or any((y.get('date') or 0) >= corte150 for y in (n.get('paymentsDetail') or [])))}
assert len(notas) > 100, 'Holded devolvió muy pocas notas; no se toca datos.json'
# --- Últimas compras de cada cliente (pestaña Clientes: «Repetir pedido» y «Lo que más compra»). Notas de los últimos 120 días, sin borradores.
#   uc = {idCliente: [notas, top]}   notas = hasta 3, la más reciente primero: [número, fecha, tarifa, [[código, cantidad], ...]]
#                                    top   = hasta 8 códigos: [código, unidades, veces que lo compró]
#   Cada línea lleva en la tercera posición lo que el cliente pagó por unidad, en dólares del sistema (con el descuento de la línea y el de la nota): así el vendedor ve
#   por una pieza devuelta el mismo valor que descuenta administración (dvNeto en devoluciones_apps_script.gs). En una nota BCV aún sin el ajuste se le quita el % BCV.
#   En el paquete de cada vendedor va solo lo de su cartera, comprimido (deflate sin cabecera) y en base64, en el campo "uz":
#   así datos.json crece poco. La app lo abre con DecompressionStream("deflate-raw"). Si falta (datos viejos), la app lo dice y sigue.
#   Las demás notas del último año van aparte, en «uy» = {idCliente: [notas]} (25 dic 2026): con ellas el vendedor encuentra de cuál nota es una pieza devuelta. «uz» no cambia.
def compras(notas, dias=120, resto=False):
    corte, por = datetime.datetime.now().timestamp() - dias * 86400, {}
    for n in notas:
        if n.get('draft') or not n.get('docNumber') or float(n.get('date') or 0) < corte: continue
        L, pg, tf, dn = {}, {}, tarifa(n), float(n.get('discount') or 0)
        fn = 1 - dn / 100 if dn > 0 else FBCV if tf == 'b' else 1
        for l in n.get('products') or []:
            sku, u = (l.get('sku') or '').strip(), float(l.get('units') or 0)
            if sku and u > 0:
                L[sku] = L.get(sku, 0) + u
                pg.setdefault(sku, round(float(l.get('price') or 0) * (1 - float(l.get('discount') or 0) / 100) * fn, 4))   # la primera línea del código, como el receptor
        if L: por.setdefault(n.get('contact'), []).append([n['docNumber'], int(float(n.get('date') or 0)), tf, [[k, int(v) if v == int(v) else v, pg[k]] for k, v in L.items()]])
    out = {}
    for cid, N in por.items():
        N.sort(key=lambda r: -r[1]); ag = {}
        if resto:
            out[cid] = N; continue
        for r in N:
            for k, u, _ in r[3]: x = ag.setdefault(k, [k, 0, 0]); x[1] += u; x[2] += 1
        out[cid] = [N[:3], sorted(ag.values(), key=lambda x: (-x[2], -x[1], x[0]))[:8]]
    return out
# --- Carpeta digital de cada cliente (pestaña Clientes): los PDF de sus últimas notas (5) y presupuestos (3), de los últimos 120 días, sin borradores.
#   cd = {idCliente: [[t, idDocumento, número, fecha, total, sinPdf], ...]}   t = 'n' nota · 'p' presupuesto; la más reciente primero (notas y luego presupuestos).
#   Va comprimido (igual que «uz») en el campo "cdz" del paquete de cada vendedor, solo con su cartera. El PDF se pide al receptor (?a=f4pdf) al tocarlo.
#   Las notas BCV con ajuste llevan además, en la posición 6, sus líneas [código, nombre, unidades, precio, desc. línea %]: la app arma su propia copia en PDF (sin llamadas a Holded).
#   NOTAS BCV (regla de Mango, 5 dic 2026): el descuento global de una nota BCV es el ajuste interno del diferencial cambiario, no un descuento al cliente.
#   El PDF de Holded lo mostraría como descuento, así que esas notas van con sinPdf = 1 (la app no ofrece el PDF y el receptor lo niega) y con el total
#   que vio el cliente (sin el ajuste). Si no se sabe la tarifa ('?') y hay descuento, también sinPdf: ante la duda, no se entrega.
def carpeta(notas, presup):
    corte, por = datetime.datetime.now().timestamp() - 120 * 86400, {}
    for t, L, tope in (('n', notas, 5), ('p', presup, 3)):
        for d in L:
            if d.get('draft') or not d.get('docNumber') or not d.get('id') or float(d.get('date') or 0) < corte: continue
            tot, dc, tf = float(d.get('total') or 0), float(d.get('discount') or 0), tarifa(d) if t == 'n' else 'u'
            sin = 1 if t == 'n' and dc > 0 and tf in ('b', '?') else 0
            if sin and tf == 'b' and dc < 90: tot = tot / fdn(dc)
            fila = [t, d['id'], d['docNumber'], int(float(d.get('date') or 0)), round(tot, 2), sin]
            if sin and tf == 'b' and dc < 90:   # copia propia de la nota (sin el ajuste interno): líneas [código, nombre, unidades, precio, desc. de línea %]
                L = [[(l.get('sku') or '').strip(), (l.get('name') or '').strip()[:80], float(l.get('units') or 0), float(l.get('price') or 0), float(l.get('discount') or 0)] for l in d.get('products') or [] if float(l.get('units') or 0) > 0]
                if L: fila.append(L)
            por.setdefault(d.get('contact'), {}).setdefault(t, []).append(fila)
    out = {}
    for cid, g in por.items():
        fila = []
        for t, tope in (('n', 5), ('p', 3)): fila += sorted(g.get(t, []), key=lambda r: -r[3])[:tope]
        if fila: out[cid] = fila
    return out
def comprime(o):
    z = zlib.compressobj(9, zlib.DEFLATED, -15); return b64(z.compress(json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode()) + z.flush())
try: CD = carpeta(notas, presup)
except Exception as e: CD = {}; print('AVISO: no se armó la carpeta digital:', e)
try: UC = compras(notas)   # si algo falla aquí, el refresco de precios, stock y cobranzas sigue igual (solo sin últimas compras)
except Exception as e: UC = {}; print('AVISO: no se armaron las últimas compras:', e)
try: UY = {c: [r for r in N if r[0] not in {q[0] for q in (UC.get(c) or [[]])[0]}] for c, N in compras(notas, 365, True).items()}; UY = {c: N for c, N in UY.items() if N}
except Exception as e: UY = {}; print('AVISO: no se armaron las notas anteriores:', e)

# --- Pantalla «Hoy» de ADMIN (solo en el paquete de Mango, 'rm'): vendido, cobrado, por cobrar y vencido por tramos, por vendedor; y comisiones.
#   hoy = {d: 'AAAA-MM-DD' (día de corte en Caracas), v: [[tag, nombre, vd, nn, cb, pc, vc, np, com, ns], ...]}
#     vd = vendido [hoy, 7 días, mes, mes anterior] en dólares reales (nota BCV sin el descuento todavía: total x factor BCV); nn = notas emitidas, mismos periodos
#     cb = cobrado (pagos registrados en Holded), mismos periodos; pc = por cobrar (real); vc = vencido [1-30, 31-60, 61-90, más de 90 días]; np = notas por cobrar
#     com = comisiones [mes, del cual retrasadas, mes anterior, del cual retrasadas]: % del vendedor (config.json › comisiones; va al final de la fila) sobre la base (total de la nota, que no lleva IVA) de las notas pagadas POR COMPLETO,
#           en el mes del pago que las completa; «retrasada» = nota emitida en un mes anterior al del pago. Clientes con etiqueta 'sincomision' no cuentan.
#           Misma regla que la tarea «Reporte comisiones vendedores» (el Excel del día 1 sigue siendo el oficial).
#     ns = notas del mes y del anterior del vendedor (comisión sobre la base del mes, regla de Mango 4 dic 2026):
#          [número, cliente, día, base real, por cobrar real, 0 este mes / 1 mes anterior, 1 si el cliente es 'sincomision']
#   El vendedor de una nota es la primera etiqueta de vendedor de su cliente o, si no tiene, de la propia nota; si no hay, va a 'sin' (sin vendedor).
def panel_hoy(notas, V):
    from zoneinfo import ZoneInfo
    hoy = datetime.datetime.now(ZoneInfo('America/Caracas')).date(); m0 = hoy.replace(day=1); m1 = (m0 - datetime.timedelta(days=1)).replace(day=1)
    dia = lambda ts: datetime.datetime.fromtimestamp(float(ts) + 7200, datetime.timezone.utc).date()   # fechas de Holded: medianoche de España
    per = lambda d: [d == hoy, hoy - datetime.timedelta(days=6) <= d <= hoy, d >= m0 and d <= hoy, m1 <= d < m0]
    try: cfg = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'config.json'), encoding='utf-8'))
    except Exception: cfg = {}
    grupos, COM = cfg.get('grupos_sin_acceso') or {}, cfg.get('comisiones') or {}
    pct = lambda t: 0 if t in ('sin', 'rm') else float(COM.get(t, COM.get('_base', 5)))
    tags = [v['tag'] for v in V] + list(grupos); nom = {v['tag']: v['nombre'] for v in V}; nom.update(grupos); nom.setdefault('rm', 'Reinhard')
    def vendedor(L):   # primera etiqueta de vendedor; 'rm' solo si no hay otra
        c = [x for x in L if x in tags]; return next((x for x in c if x != 'rm'), c[0] if c else None)
    ctag = {x['id']: [str(t).strip().lower() for t in (x.get('tags') or [])] for x in conts}
    R = {}
    def fila(t):
        if t not in R: R[t] = [t, nom.get(t, 'Sin vendedor' if t == 'sin' else t), [0.0] * 4, [0] * 4, [0.0] * 4, 0.0, [0.0] * 4, 0, [0.0] * 4, []]
        return R[t]
    for n in notas:
        if n.get('draft') or not n.get('docNumber') or not n.get('date'): continue
        ct = ctag.get(n.get('contact'), []); t = vendedor(ct) or vendedor([str(x).strip().lower() for x in (n.get('tags') or [])]) or 'sin'
        if t == 'rm': t = next((x for x in (str(y).strip().lower() for y in (n.get('tags') or [])) if x in tags and x != 'rm'), t)
        r = fila(t); tf, d = tarifa(n), float(n.get('discount') or 0); fac = FBCV if tf == 'b' and d == 0 else 1
        dn = dia(n['date']); tot = round(float(n.get('total') or 0) * fac, 2)
        if dn >= m1 and dn <= hoy and pct(t) > 0:   # notas del mes y del anterior, para las comisiones sobre la base del mes
            r[9].append([n['docNumber'], nomcl.get(n.get('contact'), ''), dn.day, tot, round(float(n.get('paymentsPending') or 0) * fac, 2), 0 if dn >= m0 else 1, 1 if 'sincomision' in ct else 0])
        for i, ok in enumerate(per(dn)):
            if ok: r[2][i] += tot; r[3][i] += 1
        pag = n.get('paymentsDetail') or []
        for p in pag:
            if not p.get('date'): continue
            for i, ok in enumerate(per(dia(p['date']))):
                if ok: r[4][i] += float(p.get('amount') or 0)
        pen = float(n.get('paymentsPending') or 0)
        if pen >= 0.01:
            real = pen * fac; r[5] += real; r[7] += 1
            atraso = (hoy - dia(n.get('dueDate') or n['date'])).days
            if atraso > 0: r[6][0 if atraso <= 30 else 1 if atraso <= 60 else 2 if atraso <= 90 else 3] += real
        elif pag and pct(t) > 0 and 'sincomision' not in ct:
            fin = dia(max(float(p.get('date') or 0) for p in pag)); base = float(n.get('total') or 0) * pct(t) / 100; tarde = (dn.year, dn.month) < (fin.year, fin.month)
            # (las notas no llevan IVA: el total es la base)
            if m0 <= fin <= hoy: r[8][0] += base; r[8][1] += base if tarde else 0
            elif m1 <= fin < m0: r[8][2] += base; r[8][3] += base if tarde else 0
    rd = lambda L: [round(x, 2) for x in L]
    filas = [[r[0], r[1], rd(r[2]), r[3], rd(r[4]), round(r[5], 2), rd(r[6]), r[7], rd(r[8]), sorted(r[9], key=lambda x: (x[5], x[2], x[0])), pct(r[0])] for r in R.values()]
    filas.sort(key=lambda r: (r[0] == 'sin', r[0] == 'rm', -r[2][2], r[1]))
    return dict(d=hoy.isoformat(), v=filas)
try: HOY = panel_hoy(notas, VJ['v'])
except Exception as e: HOY = None; print('AVISO: no se armó el panel «Hoy»:', e)
# --- Garantías por modelo: piezas vendidas por código desde el 1 de julio de 2026 y costo unitario (solo para el paquete de administración)
def garantias(notas, prods, desde='2026-07-01'):
    from zoneinfo import ZoneInfo
    d0 = datetime.datetime.fromisoformat(desde).replace(tzinfo=ZoneInfo('America/Caracas')).timestamp() - 7200
    vend = {}
    for n in notas:
        if n.get('draft') or not n.get('docNumber') or not n.get('date') or float(n['date']) < d0: continue
        for l in (n.get('products') or []):
            sku = (l.get('sku') or '').strip()
            if sku: vend[sku] = vend.get(sku, 0) + float(l.get('units') or 0)
    costo = {(x.get('sku') or '').strip(): round(float(x.get('cost') or 0), 2) for x in prods if (x.get('sku') or '').strip() and float(x.get('cost') or 0) > 0}
    return dict(d=desde, v={k: round(u) for k, u in vend.items() if u > 0}, c=costo)
try: GAR = garantias(notas, prods)
except Exception as e: GAR = None; print('AVISO: no se armó la base de garantías por modelo:', e)
ahora = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'); blobs = []
ADM = VJ.get('admin') or os.environ.get('NTX_ADMIN') or ''   # llave de administración (receptor): solo entra, cifrada, en los datos del vendedor 'rm' (Mango)
for v in VJ['v']:
    data = dict(v=dict(k=v['k'], nombre=v['nombre'], tag=v['tag']), fecha=ahora, p=precios, nuevo=NUEVO, cl=[r for r in cl if r[2] == v['tag']], nt=sorted(nt.get(v['tag'].strip().lower(), []), key=lambda r: r[3] or 0))
    if v['tag'] == 'rm' and ADM: data['adm'] = ADM; data['ntar'] = ntar
    if v['tag'] == 'rm': data['mbcv'] = MB; data['prx'] = {n['id']: f for n in notas if n['id'] in ntar for f in [fuera_tarifa(n)] if f}
    if v['tag'] == 'rm' and HOY: data['hoy'] = HOY   # tarifa de las notas de todos: ADMIN › Cobros (equivalente BCV en la carpeta y cobro de administración)
    if v['tag'] == 'rm' and GAR: data['gar'] = GAR   # piezas vendidas y costo por código: reporte «Garantías por modelo»
    if CTAS: data['ctas'] = CTAS
    if v['tag'] == 'rm' and EXTRAS: data['cx'] = EXTRAS
    ucv = {r[0]: UC[r[0]] for r in data['cl'] if r[0] in UC}
    if ucv: data['uz'] = comprime(ucv)
    uyv = {r[0]: UY[r[0]] for r in data['cl'] if r[0] in UY}
    if uyv: data['uy'] = comprime(uyv)
    cdv = {r[0]: CD[r[0]] for r in data['cl'] if r[0] in CD}
    if cdv: data['cdz'] = comprime(cdv)
    blobs.append(cierra(data, v))
    print(v['tag'], len(data['cl']), 'clientes ·', sum(1 for r in data['nt'] if r[7] >= 0.01), 'notas pendientes ·', len(ucv), 'con compras recientes')
json.dump(dict(fecha=ahora, api=API[0], v=blobs), open(a.salida, 'w', encoding='utf-8'), separators=(',', ':'))
print(len(precios), 'códigos con precio ·', API[0], 'llamadas a Holded ·', ahora, '' if CTAS else '· AVISO: sin cuentas de la empresa (el lector de capturas no las reconocerá)')
