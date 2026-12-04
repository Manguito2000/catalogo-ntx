import http.server, json, threading, urllib.parse, os, functools
SITIO = '/tmp/ntx-e2e/sitio'
S_PRUEBA = 'SPRUEBA00000000000000000000000001'
PEND = {'v': 0}   # con ?a=_pend&v=1 el código de prueba queda «esperando aprobación» (para probar la pantalla de espera)
class Mock(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query)); a = q.get('a')
        if a == '_pend': PEND['v'] = int(q.get('v', 0)); r = {'estado': 'ok'}
        elif a == 'espera': r = {'estado': 'ok'}
        elif a == 'entrar':
            c = q.get('cod')
            if c == 'PRUEBAAAAABBBBCCCC' and PEND['v']: r = {'estado': 'pendiente', 'nombre': 'Vendedor Prueba', 'push': 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'}
            elif c == 'PRUEBAAAAABBBBCCCC': r = {'estado': 'ok', 's': S_PRUEBA, 'nombre': 'Vendedor Prueba', 'disp': 'Prueba'}
            elif c == 'NUEVOAAAABBBBCCCC': r = {'estado': 'ok', 's': 'SNUEVO0000000000000000000000001', 'nombre': 'Nuevo', 'disp': 'Prueba'}   # aún sin paquete en datos.json
            elif c == 'BLOQAAAABBBBCCCC': r = {'estado': 'bloqueado'}
            else: r = {'estado': 'codigo'}
        elif a == 'misped': r = {'estado': 'ok', 'ped': []}
        elif q.get('p'): r = {'estado': 'holded', 'doc': 'SO260100', 'total': 34, 'obs': ''}
        else: r = {'estado': 'ok', 'cobros': [], 'sol': [], 'ret': {}, 'tasas': []}
        b = json.dumps(r).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
class Sitio(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.allow_reuse_address = True
threading.Thread(target=http.server.ThreadingHTTPServer(('localhost', 8702), Mock).serve_forever, daemon=True).start()
http.server.ThreadingHTTPServer(('localhost', 8701), functools.partial(Sitio, directory=SITIO)).serve_forever()
