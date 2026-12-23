# -*- coding: utf-8 -*-
"""Sello de versión de los archivos de Apps Script, para que la app avise cuando falta pegar alguno.

Cada archivo que cambia recibe una línea  var VER_<nombre> = "<huella>";  y su huella queda en versiones.json (raíz, lo lee ADMIN).
La app le pregunta al receptor sus sellos (?a=version) y muestra cuáles no coinciden. armar.py llama a esto solo; a mano: python3 herramientas/sellos.py
Los que no han cambiado desde el 23 dic 2026 (herramientas/sellos_base.json) no se sellan: no hay que volver a pegarlos.
El receptor queda fuera (tiene las claves y no se pega de nuevo)."""
import hashlib, json, os, re
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H)
NOMBRES = ['acceso', 'avisos', 'cobranzas', 'devoluciones', 'fase3', 'fase4', 'medidor', 'pedidos']
LINEA = re.compile(r'^var VER_\w+ = "[0-9a-f]*";.*\n', re.M)

def huella(t):
    return hashlib.sha256(LINEA.sub('', t).encode('utf-8')).hexdigest()[:8]

def sellar(escribe=True):
    """Devuelve (versiones, archivos que estaban sin el sello al día)."""
    base = json.load(open(os.path.join(H, 'sellos_base.json'), encoding='utf-8'))
    vers, viejos = {}, []
    for n in NOMBRES:
        p = os.path.join(H, n + '_apps_script.gs')
        t = open(p, encoding='utf-8').read()
        v = huella(t)
        if v == base.get(n) and not LINEA.search(t):
            continue
        vers[n] = v
        linea = 'var VER_%s = "%s";   // sello de versión: lo pone herramientas/sellos.py, no se edita a mano\n' % (n, v)
        if linea not in t:
            viejos.append(n)
            if escribe:
                sin = LINEA.sub('', t)
                i = sin.index('\n') + 1
                open(p, 'w', encoding='utf-8').write(sin[:i] + linea + sin[i:])
    d = os.path.join(R, 'versiones.json')
    txt = json.dumps(vers, sort_keys=True) + '\n'
    if escribe and (not os.path.exists(d) or open(d).read() != txt):
        open(d, 'w').write(txt)
    return vers, viejos

if __name__ == '__main__':
    vers, viejos = sellar()
    print('sellos:', vers, '· actualizados:', viejos or 'ninguno')
