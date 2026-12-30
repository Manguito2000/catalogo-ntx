import http.server, json, threading, urllib.parse, os, functools, base64, time
SITIO = '/tmp/ntx-e2e/sitio'
S_PRUEBA = 'SPRUEBA00000000000000000000000001'
PEND = {'v': 0}
F3 = {'conv': 0, 'ent': [], 'pend': [{'r': 'abc123', 'et': 'iPhone · Safari', 'c': 'CD34', 'f': ''}]}   # con ?a=_pend&v=1 el código de prueba queda «esperando aprobación» (para probar la pantalla de espera)
F4 = {'av': {}, 'desp': [], 'log': []}
F5 = {'casos': [], 'fotos': [], 'bor': 0}
ADC = {'cob': []}   # Admin › Cobros de mentira   # devoluciones: el receptor de mentira guarda los casos y cuenta las fotos
V2 = {'on': 0, 'sal': {}}   # rediseño de Pedidos (18 dic 2026): ?a=_v2&v=1 enciende pedidos en todos los estados; v=2 además simula el receptor viejo (sin «Ya lo retiré»)
LS = {'n': 0, 'mal': 0, 'edad': 0, 'p': None}
def lsp():
    C = [c[0].upper() for s in json.load(open(SITIO + '/catalogo-ntx/listas.json', encoding='utf-8'))['s'] for c in s[2]]
    return {c: [round(2 + i * .13, 2), round((2 + i * .13) * 1.2, 2), (i % 4) * 7] for i, c in enumerate(C)}
def v2ped():
    t = int(time.time()); P = lambda i, h, est, doc, tot, cli, lin, nota='', sal=0, **k: dict({'id': i, 'ts': t - h * 3600, 'est': est, 'doc': doc, 'total': tot, 'cliente': cli, 'tipo': 'pedido', 'tarifa': 'USD', 'lin': lin, 'obs': '', 'nota': nota, 'bor': 0, 'sal': 2 if nota in V2['sal'] else sal}, **k)
    return [P('v1', 2, 'holded', 'SO260101', 150, 'REPUESTOS LA 5', '12 C251A, 3 MT1'), P('v2', 20, 'holded', 'SO260098', 310, 'ELECTRIASIA', '6 MT1004, 12 C251A', 'NE0102', 1), P('v3', 26, 'holded', 'SO260095', 88, 'REPUESTOS LA 5', '8 MT608', 'NE0103', 1),
            P('v4', 110, 'holded', 'SO260080', 120.5, 'ELECTRIASIA', '2 MT1, 4 MT3', 'NE4180', 1), P('v5', 240, 'holded', 'SO260061', 80, 'ELECTRIASIA', '2 MT3', 'NE4101', 1), P('v6', 30, 'holded', 'PE260012', 60, 'ELECTRIASIA', '4 MT1', tipo='presupuesto'),
            P('v7', 50, 'holded', 'SO260070', 40, 'CLIENTE BORRADO', '2 MT1', bor=1)]
def f5caso(c):
    return dict(id=c['id'], ven='Vendedor Prueba', tag='prueba', t=c.get('t0', 0) or int(time.time()), cli=c['cli'], nota=c.get('nota', ''), tipo=c.get('t', 'g'), l=c['l'], mot=c['mot'], prop=c.get('prop', 'a'),
                est=c.get('est', 'p'), com=c.get('com', ''), res=c.get('res', ''), nf=sum(1 for f in F5['fotos'] if f == c['id']), hol=c.get('hol', 0), tsr=c.get('tsr', 0), rec=c.get('rec', 0), ok=c.get('ok', []), cid=c.get('cid', ''), hdoc=c.get('hdoc', ''), ent=c.get('ent', 0), ea=c.get('ea', ''), en=c.get('en', 0), rm=c.get('rm', 0), rp=c.get('rp', ''), gu=c.get('gu', 0), rb=c.get('rb', ''), nd=c.get('nd', ''), ndn=c.get('ndn', ''))
def f5adm():
    L = [f5caso(c) for c in F5['casos']]; rep = {}
    for c in L:
        if c['tipo'] != 'g': continue
        for k, n in c['l']:
            r = rep.setdefault(k, dict(c=k, casos=set(), pzs=0, pend=0, hist=0))
            if c['est'] == 'a': r['casos'].add(c['nota'] or c['id']); r['pzs'] += n
            elif c['est'] == 'p': r['pend'] += n
    r0 = rep.setdefault('MT1203', dict(c='MT1203', casos=set(), pzs=0, pend=0, hist=0)); r0['casos'].add('NE3942'); r0['pzs'] += 1; r0['hist'] += 1
    return {'estado': 'ok', 'pend': [c for c in L if c['est'] == 'p'], 'res': [c for c in L if c['est'] != 'p'], 'rep': sorted([dict(r, casos=len(r['casos'])) for r in rep.values()], key=lambda r: (-r['casos'], -r['pzs']))}
def f4dem():
    return [{'c': c, 'n': 1, 'u': v['q'], 'v': ['Vendedor Prueba'], 'cl': [v['cli']] if v['cli'] else [], 't': int(time.time()), 'st': 0, 'hay': False} for c, v in F4['av'].items()]
def cnt_():
    H = F4.get('cnt', {}); return {'estado': 'ok', 'v': 2, 'conteo': {'id': '2026-12-17', 'codigos': F4.get('ext', []) + ['MT608', 'C154A'], 'pend': [], 'ext': F4.get('ext', []), 'pq': {'MT608': 'Se vende mucho y queda poco', 'C154A': 'Queda poco', 'MT1004': 'Se vende mucho'}},
        'hechos': {k: v for k, v in H.items() if v['est'] != 'recontar'}, 'difs': [v for v in H.values() if v['est'] in ('diferencia', 'corregido', 'sin corregir')]}


# tareas con respuestas (20 dic 2026): una con fotos nombradas y otra con resultado a elegir
TI = {'it': [{'c': 'RT09', 'f': ['Cuerpo', 'Pines'], 'r': [], 'fo': [False, False], 'v': '', 'cm': ''}, {'c': 'RN11', 'f': [], 'r': ['Se abre', 'Sigue en 0', 'Ningún par marca 0'], 'fo': [], 'v': '', 'cm': ''}], 'on': 0}
def ti_ok(x): return all(x['fo']) and (not x['r'] or x['v'] in x['r'])
def ti_():
    if not TI['on']: return []
    it = [dict(x, ok=ti_ok(x)) for x in TI['it']]; n = sum(1 for x in it if x['ok'])
    return [{'id': 't2', 'ti': 'Relays: fotos y prueba', 'no': 'Una foto por lado.', 'hecha': n == len(it), 'para': '', 't': 2, 'it': it, 'listos': n}]
def f4lista():
    return {'estado': 'ok', 'fija': {'on': True, 'hecha': bool(F4.get('arch'))}, 'libres': [{'id': 't1', 'ti': 'Ordenar estante de relays', 'no': 'Pasillo 2', 'hecha': bool(F4.get('t1')), 'para': '', 't': 1}] + ti_(), 'conteo': None, 'v': 2, 'hoy': '2026-12-16', 'admin': False}

class Mock(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query)); a = q.get('a')
        if 'c' in dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query, keep_blank_values=True)):   # como Google: «c» es un nombre reservado y la petición falla
            self.send_response(400); self.end_headers(); return
        if a == '_pend': PEND['v'] = int(q.get('v', 0)); r = {'estado': 'ok'}
        elif a == 'espera': r = {'estado': 'ok'}
        elif a == '_ls': LS.update({k: json.loads(v) for k, v in q.items() if k != 'a'}); r = {'estado': 'ok', 'n': LS['n']}
        elif a == 'f4listas':   # listas de precios: precios inventados para los artículos reales del índice; edad y fallas a pedido (?a=_ls)
            LS['n'] += 1
            if LS['mal']: self.send_response(500); self.end_headers(); return
            r = {'estado': 'ok', 't': int(time.time()) - LS['edad'], 'p': LS['p'] or lsp()}
        elif a == 'avvclave': r = {'estado': 'ok', 'clave': 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'}
        elif a in ('avvsub', 'avvbaja'): r = {'estado': 'ok'}
        elif a == 'f4tars': r = {'estado': 'ok', 'fija': {'on': True, 'hecha': bool(F4.get('arch'))}, 'libres': [{'id': 't1', 'ti': 'Ordenar estante de relays', 'no': 'Pasillo 2', 'hecha': bool(F4.get('t1')), 'para': '', 't': 1}] + ti_(), 'conteo': cnt_()['conteo'], 'v': 2, 'hoy': '2026-12-16', 'admin': False}
        elif a == 'f4tarok':
            k_ = 'arch' if q.get('id') == 'archivar' else q.get('id'); F4[k_] = not F4.get(k_)
            r = {'estado': 'ok', 'fija': {'on': True, 'hecha': bool(F4.get('arch'))}, 'libres': [{'id': 't1', 'ti': 'Ordenar estante de relays', 'no': 'Pasillo 2', 'hecha': bool(F4.get('t1')), 'para': '', 't': 1}] + ti_(), 'conteo': None, 'hoy': '2026-12-16'}
        elif a == 'f4cont':   # el sistema dice 10 de cada uno y hay 2 de MT608 sin despachar
            c_, n_ = q['art'], int(q['n']); H_ = F4.setdefault('cnt', {}); v_ = H_.get(c_); des = 2 if c_ == 'MT608' else 0; dif = n_ - 10 - des
            e_ = 'cuadra' if not dif else 'diferencia' if v_ and v_['est'] != 'cuadra' else 'confirmar'
            H_[c_] = {'id': 'i' + c_, 'c': c_, 'n': n_, 'n1': v_['n1'] if v_ else n_, 'sis': 10, 'des': des, 'dif': dif, 'est': e_, 'ex': '', 'quien': 'Emerson', 'dia': '2026-12-17', 't': int(time.time()), 'tr': 0, 'imp': True}; r = cnt_()
        elif a == 'f4contmas': F4['ext'] = ['MT1004', 'C183A']; r = cnt_()
        elif a == 'f4contadd': F4.setdefault('ext', []).extend(['MT1200'] if q['pc'] == 'auto' else [q['pc'].upper()]); r = cnt_()
        elif a == 'f4contx': F4['ext'].remove(q['pc']); r = cnt_()
        elif a == 'f4difres':
            x_ = [v for v in F4['cnt'].values() if v['id'] == q['id']][0]; x_['est'] = {'ok': 'corregido', 'no': 'sin corregir', 'rec': 'recontar'}[q['r']]; x_['ex'] = 'Conteo físico del 17/12/2026 (Emerson). ' + q.get('mo', ''); r = cnt_()
        elif a == '_ti': TI['on'] = int(q.get('v', 1)); r = {'estado': 'ok'}
        elif a == 'f4tarresp':
            x_ = TI['it'][int(q['i'])]
            if 'v' in q: x_['v'] = q['v']
            if 'cm' in q: x_['cm'] = q['cm']
            r = f4lista()
        elif a == 'f4tarfotov': r = {'estado': 'ok', 'n': 1, 'tipo': 'image/png', 'b64': 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='}
        elif a == 'f4conts': r = cnt_()
        elif a == 'avalm':
            m = q.get('m', 'estado'); G = 4   # gracia corta para la prueba
            if m == 'aqui': F4['alm'] = int(time.time()); F4['almav'] = 0
            if m == 'fuera': F4['alm'] = 0
            if F4.get('alm') and not F4.get('almav') and time.time() - F4['alm'] >= G: F4['almav'] = 1
            pend = bool(F4.get('alm')) and not F4.get('almav'); r = {'estado': 'ok', 'aqui': bool(F4.get('alm')) and (m == 'aqui' or bool(F4.get('almav'))), 't': F4.get('alm', 0), 'nom': 'Emerson', 'pend': pend, 'falta': max(0, G - int(time.time() - F4.get('alm', 0))) if pend else 0, 'gracia': G, 'deshecho': m == 'fuera'}
        elif a == 'entrar':
            c = q.get('cod')
            if c == 'PRUEBAAAAABBBBCCCC' and PEND['v']: r = {'estado': 'pendiente', 'nombre': 'Vendedor Prueba', 'push': 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'}
            elif c == 'PRUEBAAAAABBBBCCCC': r = {'estado': 'ok', 's': S_PRUEBA, 'nombre': 'Vendedor Prueba', 'disp': 'Prueba'}
            elif c == 'NUEVOAAAABBBBCCCC': r = {'estado': 'ok', 's': 'SNUEVO0000000000000000000000001', 'nombre': 'Nuevo', 'disp': 'Prueba'}   # aún sin paquete en datos.json
            elif c == 'BLOQAAAABBBBCCCC': r = {'estado': 'bloqueado'}
            else: r = {'estado': 'codigo'}
        elif a == 'cobro':
            x = q.get('x', ''); d = json.loads(base64.urlsafe_b64decode(x + '=' * (-len(x) % 4)).decode()); d.update({'est': 'cobrado', 't': int(time.time()), 'nom': round(float(d.get('ef', 0)) + float(d.get('us', 0)) + float(d.get('ze', 0)) + float(d.get('mp', 0)) + float(d.get('bs', 0)), 2)}); r = {'estado': 'ok', 'cobro': d}
        elif a == 'ciclo': r = {'estado': 'ok', 'msg': 'Revisión hecha: cola vacía · notas al día · cobros al día'}
        elif a == 'bandeja': r = {'estado': 'ok', 'ahora': int(time.time()), 'ped': [] if F3['conv'] else [{'id': 'so1' * 8, 'num': 'SO260200', 'tipo': 'pedido', 'fecha': int(time.time()) - 3600, 'cliente': 'ELECTRIASIA', 'clienteId': 'a' * 24, 'vend': 'Vendedor Prueba', 'total': 100, 'tarifa': 'bcv', 'contado': False, 'desc': 0, 'vence': 30, 'nota': '', 'nuevo': False, 'ff': False, 'ffc': '', 'lineas': [['MT1', 2, 50, 0]], 'dias': 0, 'portal': True}],
                                  'pre': [], 'cola': [], 'rev': [], 'hechos': [{'notaId': 'nt1' * 8, 'nota': 'NE4300', 'origen': 'SO260200', 'tipo': 'pedido', 'cliente': 'ELECTRIASIA', 'vend': 'Vendedor Prueba', 'total': 100, 'fecha': int(time.time()), 'envio': 'ok', 'venc': 'ok', 'desc': 'ok', 'notaV': 'n/a', 'avisos': '', 'visto': '', 'ok': True, 'primera': 0, 'bcv': True, 'dg': 0}] if F3['conv'] else [], 'cfg': {'hechosDias': 7, 'presVence': 15}}
        elif a == 'f3conv': F3['conv'] = 1; F4['desp'].insert(0, {'id': 'nt1' * 8, 'num': 'NE4300', 'cli': 'ELECTRIASIA', 'ven': 'Vendedor Prueba', 'tag': 'prueba', 'l': [['MT608', 2], ['EV1500', 4]], 'tot': 100, 'est': 'por despachar', 't': int(time.time()), 'ts': 0, 'ret': '', 'quien': ''}); r = {'estado': 'ok', 'nota': 'NE4300', 'notaId': 'nt1' * 8, 'total': 100, 'dias': 30, 'bcv': True, 'cliente': 'ELECTRIASIA', 'avisos': []}
        elif a == 'f4dem': F4['av'][q['pc']] = {'q': int(q.get('q', 1)), 'cli': q.get('cli', '')}; F4['log'].append(['dem', q['pc']]); r = {'estado': 'ok', 'dem': [{'c': c, 'q': v['q'], 'cli': v['cli'], 't': 0} for c, v in F4['av'].items()]}
        elif a == 'f4demx': F4['av'].pop(q['pc'], None); F4['log'].append(['demx', q['pc']]); r = {'estado': 'ok', 'dem': []}
        elif a == 'f4pdf': r = {'estado': 'ok', 'pdf': base64.b64encode(b'%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF').decode()} if q.get('id', '').strip('d') or q.get('t') else {'estado': 'error', 'msg': 'x'}; F4['log'].append(['pdf', q.get('t'), q.get('id')])
        elif a == 'f4dems': r = {'estado': 'ok', 'dem': [{'c': c, 'q': v['q'], 'cli': v['cli'], 't': 0} for c, v in F4['av'].items()]}
        elif a == 'f4dema': r = {'estado': 'ok', 'dem': f4dem()}
        elif a == 'f4demok': F4['av'].pop(q['pc'], None); r = {'estado': 'ok', 'dem': f4dem()}
        elif a == 'f4desplisto':
            for d_ in F4['desp']:
                if d_['id'] == q['id']: d_['listo'] = int(time.time()) if q.get('m') != '0' else 0
            F4['lis'] = [d_ for d_ in F4['desp'] if d_.get('listo')]; r = {'estado': 'ok', 'desp': F4['desp'], 'avisados': 1}
        elif a == 'f4listos' and V2['on']: r = {'estado': 'ok', 'listos': [] if 'NE0102' in V2['sal'] else [{'id': 'x2', 'num': 'NE0102', 'cli': 'ELECTRIASIA', 'l': [['MT1004', 6]], 'listo': int(time.time()) - 5400}], 'sal': V2['sal']}
        elif a == 'f4listos': r = {'estado': 'ok', 'listos': [{'id': d_['id'], 'num': d_['num'], 'cli': d_['cli'], 'l': d_['l'], 'listo': d_['listo']} for d_ in F4['desp'] if d_.get('listo') and d_['est'] == 'por despachar']}
        elif a == 'f4camnew':
            import json as _j
            d_ = [x for x in F4['desp'] if x['id'] == q['id']][0]; ped_ = {x[0]: x[1] for x in d_['l']}
            F4.setdefault('cams', []).append({'id': q['id'], 'num': d_['num'], 'cli': d_['cli'], 'ven': 'Vendedor Prueba', 'tag': 'x', 'l': [{'c': c_, 'ped': ped_[c_], 'hay': n_} for c_, n_ in _j.loads(q['l'])], 'mo': q.get('mo', ''), 'co': q.get('co', ''), 'est': 'pendiente', 't': int(time.time()), 'res': 0, 'quien': 'Emerson', 'inv': False, 'fis': 'pedida'})
            r = {'estado': 'ok', 'cams': F4['cams']}
        elif a == 'f4cams': r = {'estado': 'ok', 'cams': F4.get('cams', [])}
        elif a == 'f4camres':
            for c_ in F4.get('cams', []):
                if c_['id'] == q['id'] and c_['est'] == 'pendiente': c_['est'] = 'aprobada' if q['r'] == 'ok' else 'rechazada'; c_['res'] = int(time.time()); c_['inv'] = q.get('inv') == '1'
            r = {'estado': 'ok', 'cams': F4.get('cams', [])}
        elif a == 'f4desps': r = {'estado': 'ok', 'desp': F4['desp']}
        elif a == 'f4despok':
            for d in F4['desp']:
                if d['id'] == q.get('id') and d['est'] == 'por despachar': d.update({'est': 'salió', 'ts': int(time.time()), 'ret': q.get('n', ''), 'quien': 'prueba'})
            r = {'estado': 'ok', 'desp': F4['desp']}
        elif a == 'f4despno':
            for d in F4['desp']:
                if d['id'] == q.get('id'): d.update({'est': 'por despachar', 'ts': 0, 'ret': '', 'quien': ''})
            r = {'estado': 'ok', 'desp': F4['desp']}
        elif a == 'f4despx': F4['desp'] = [d for d in F4['desp'] if d['id'] != q.get('id')]; r = {'estado': 'ok', 'desp': F4['desp']}
        elif a == 'f4despadd': F4['desp'].append({'id': 'x' + q['num'], 'num': q['num'], 'cli': 'CLIENTE MANUAL', 'ven': '', 'tag': '', 'l': __import__('json').loads(q['lj']) if 'lj' in q else [['EV1500', 1]], 'tot': 50, 'est': 'por despachar', 't': int(time.time()), 'ts': 0, 'ret': '', 'quien': ''}); r = {'estado': 'ok', 'desp': F4['desp']}
        elif a == 'dvnueva':
            x = q.get('x', ''); d = json.loads(base64.urlsafe_b64decode(x + '=' * (-len(x) % 4)).decode())
            if not any(c['id'] == d['id'] for c in F5['casos']): F5['casos'].append(d)
            r = {'estado': 'ok', 'dev': [f5caso(c) for c in F5['casos']]}
        elif a == 'dvmias': r = {'estado': 'ok', 'dev': [f5caso(c) for c in F5['casos']]}
        elif a == 'dvadm': r = f5adm()
        elif a == 'dvres':
            for c in F5['casos']:
                if c['id'] == q.get('id'): c.update(est=q['e'], com=q.get('cm', ''), res=q.get('r', ''), tsr=int(time.time()))
            r = f5adm()
        elif a == 'dvrec':
            for c in F5['casos']:
                if c['id'] == q.get('id'): c['rec'] = int(time.time()) if q.get('v', '1') == '1' else 0
            r = f5adm()
        elif a in ('dvent', 'dvrecordar', 'dvpor', 'dvrecibe', 'dvnodada'):
            c = next((x for x in F5['casos'] if x['id'] == q.get('id')), None); now = int(time.time())
            if a == 'dvent': c.update(ent=now, ea=q['a2'], en=0, rm=0)
            elif a == 'dvrecordar': c['rm'] = now; F5['recordados'] = F5.get('recordados', 0) + 1
            elif a == 'dvrecibe': c.update(rec=now, rp='Emerson')
            elif a == 'dvnodada': c.update(ent=0, ea='', en=now)
            if a in ('dvpor', 'dvrecibe', 'dvnodada'):
                L = [f5caso(x) for x in F5['casos'] if x.get('est', 'p') != 'r' and not x.get('rec', 0)]
                r = {'estado': 'ok', 'dadas': [x for x in L if x['ent']], 'otras': [x for x in L if not x['ent']]}
            else: r = {'estado': 'ok', 'dev': [f5caso(x) for x in F5['casos']], 'llego': 1}
        elif a == '_adset': ADC['cob'] = json.loads(q['j']); r = {'estado': 'ok'}
        elif a == '_bor': F5['bor'] = int(q.get('v', 1)); r = {'estado': 'ok'}
        elif a == 'misq': F5['bor'] = 0; r = {'estado': 'ok'}
        elif a == 'adcob': r = {'estado': 'ok', 'cob': ADC['cob'], 'car': [], 'arch': [], 'ivp': []}
        elif a == 'adreg':
            for c in ADC['cob']:
                if c['id'] == q.get('id'): c['est'] = 'confirmado'; ADC['reg'] = ADC.get('reg', 0) + 1
            r = {'estado': 'ok', 'reg': {'ok': True}}
        elif a == 'dvplan' and next((x for x in F5['casos'] if x['id'] == q.get('id')), {}).get('nd'):
            c = next(x for x in F5['casos'] if x['id'] == q.get('id')); v = 9.5 * c['l'][0][1] if len(c['l']) == 1 else 9.5 * sum(n for _, n in c['l'])
            r = {'estado': 'ok', 'modo': 'linea', 'ops': [{'acc': 'editar', 'doc': 'invoice', 'id': c['nd'], 'num': c.get('ndn', ''), 'tot0': 120.5, 'tot1': round(120.5 - v, 2)}], 'falta': [] if c.get('est', 'p') == 'a' else ['La devolución no está aprobada.'], 'avisos': [], 'abiertas': [], 'nd': c['nd'], 'pago': {}, 'tipo': c.get('t', 'g'), 'res': 'd'}
        elif a == 'dvplan':
            c = next(x for x in F5['casos'] if x['id'] == q.get('id')); k = c['l'][0][0]; n = c['l'][0][1]
            r = {'estado': 'ok', 'modo': 'nueva', 'ops': [{'acc': 'crear', 'doc': 'invoice', 'num': 'nota nueva', 'despues': [[k, n, 10], ['GARANTÍA ' + k, n, -10]], 'tot0': 0, 'tot1': 0}],
                 'falta': [], 'avisos': [], 'abiertas': [], 'nd': '', 'pago': {k: 10}, 'tipo': c.get('t', 'g'), 'res': c.get('res', '')}
        elif a == 'dvhacer':
            for c in F5['casos']:
                if c['id'] == q.get('id'): c['hol'] = 1; c['hdoc'] = 'nota NE4999 creada (0)'
            r = f5adm(); r['msg'] = 'Registrado en Holded: nota NE4999 creada (0)'; r['ok'] = True
        elif a == 'dvhol':
            for c in F5['casos']:
                if c['id'] == q.get('id'): c['hol'] = int(q.get('v', 1))
            r = f5adm()
        elif a == 'dvfotov': r = {'estado': 'ok', 'n': 1, 'tipo': 'image/png', 'b64': 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='}
        elif a == '_f5': r = {'casos': F5['casos'], 'fotos': F5['fotos']}
        elif a == '_f4': r = {'av': F4['av'], 'log': F4['log'], 'desp': F4['desp']}
        elif a == 'f3pdf': r = {'estado': 'ok', 'pdf': base64.b64encode(b'%PDF-1.4 prueba').decode()}
        elif a == 'f3bcv': r = {'estado': 'ok', 'nota': 'NE4300', 'antes': 100, 'total': 85, 'pct': 15}
        elif a in ('f3eq', 'f3eqa'):
            if a == 'f3eqa' and q.get('acc') == 'agregar': F3['pend'] = []
            r = {'estado': 'ok', 'msg': 'Aprobado. Vendedor Prueba puede entrar también desde ese dispositivo.' if a == 'f3eqa' else '', 'v': [{'tag': 'prueba', 'n': 'Vendedor Prueba', 'bloq': False, 'usado': True, 'disp': [{'d': 'D' * 24, 'c': 'AB12', 'et': 'iPhone · Safari · ícono', 'alta': '', 'visto': ''}], 'pend': F3['pend'], 'rech': []}]}
        elif a == 'f3ent':
            x = q.get('x', ''); d = json.loads(base64.urlsafe_b64decode(x + '=' * (-len(x) % 4)).decode())
            e = {'id': d['id'], 't': int(time.time()), 'tag': 'prueba', 'ven': 'Vendedor Prueba', 'total': d['total'], 'items': d['items'], 'est': 'pendiente', 'rec': None, 'tr': 0, 'nota': ''}; F3['ent'] = [e] + F3['ent']; r = {'estado': 'ok', 'ent': e}
        elif a in ('f3ents', 'f3enta'): r = {'estado': 'ok', 'ent': F3['ent']}
        elif a == 'f3entok':
            for e in F3['ent']:
                if e['id'] == q.get('id'): m = float(q.get('m', 0)); e.update({'est': 'recibida' if abs(m - e['total']) < 0.01 else 'diferencia', 'rec': m, 'tr': int(time.time()), 'nota': q.get('n', '')})
            r = {'estado': 'ok', 'ent': F3['ent']}
        elif a == '_v2': V2['on'] = int(q.get('v', 1)); V2['sal'] = {'NE4180': int(time.time()) - 4 * 86400, 'NE4101': int(time.time()) - 9 * 86400}; r = {'estado': 'ok'}
        elif a == 'misped' and V2['on']: r = {'estado': 'ok', 'ped': [dict(p, est='anulado', bor=1) if p['id'] in V2.get('anu', []) else p for p in v2ped()], **({'anu': 1} if V2['on'] != 2 else {})}
        elif a == '_anumal': V2['mal'] = q.get('m', ''); r = {'estado': 'ok'}
        elif a == 'pdanula':
            time.sleep(.6)
            if V2.get('mal'): r = {'estado': 'nota', 'msg': V2['mal']}
            else: V2.setdefault('anu', []).append(q['id']); r = {'estado': 'ok', 'doc': 'SO260101'}
        elif a == 'f4retira' and V2['on'] == 2: self.send_response(200); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers(); self.wfile.write(b'<html>receptor viejo</html>'); return
        elif a == 'f4retira':
            if q.get('m') == '0': V2['sal'].pop(q['num'], None); r = {'estado': 'ok', 'ret': 0}
            else: V2['sal'][q['num']] = int(time.time()); r = {'estado': 'ok', 'ret': V2['sal'][q['num']]}
        elif a == 'misped': r = {'estado': 'ok', 'ped': [{'id': 'borrado1', 'ts': int(time.time()) - 3600, 'est': 'holded', 'doc': 'SO260150', 'total': 50, 'cliente': 'CLIENTE BORRADO', 'tipo': 'pedido', 'tarifa': 'USD', 'lin': '4 MT1', 'obs': '', 'nota': '', 'bor': 1}] if F5['bor'] else []}
        elif q.get('p'): r = {'estado': 'holded', 'doc': 'SO260100', 'total': 34, 'obs': ''}
        else: r = {'estado': 'ok', 'cobros': [], 'sol': [], 'ret': [], 'tasas': []}
        b = json.dumps(r).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0)); d = json.loads(self.rfile.read(n) or b'{}')
        if d.get('a') == 'dvfoto': F5['fotos'].append(d['x']['id'])
        out = {'estado': 'ok'}
        if d.get('a') == 'tafoto': TI['it'][int(d['x']['i'])]['fo'][int(d['x']['s'])] = True; out = f4lista()
        b = json.dumps(out).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self):
        self.send_response(204); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', '*'); self.end_headers()
class Sitio(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.allow_reuse_address = True
threading.Thread(target=http.server.ThreadingHTTPServer(('localhost', 8702), Mock).serve_forever, daemon=True).start()
http.server.ThreadingHTTPServer(('localhost', 8701), functools.partial(Sitio, directory=SITIO)).serve_forever()
