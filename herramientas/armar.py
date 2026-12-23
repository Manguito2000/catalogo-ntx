# -*- coding: utf-8 -*-
"""Arma el portal de ventas NTX desde fuente/ (código en claro; no hace falta ningún secreto).

  Versión de prueba:   python3 herramientas/armar.py --beta   →  beta/index.html, beta/app/app.html, beta/app/app.js, beta/sw.js
  Para todos:          python3 herramientas/armar.py          →  index.html, app/app.html, app/app.js, sw.js

Fuente (lo que se edita):
  fuente/app.html            pantallas y estilos del catálogo (se insertan después de entrar)
  fuente/app.js              lógica del catálogo, pedidos, cobros, administración y avisos
  fuente/portada_cabeza.html + fuente/portada_script.html   portada de acceso (código del vendedor + dispositivo aprobado)
  fuente/sw.js               service worker: avisos push de Mango y abrir sin señal
Lo privado (precios, stock, clientes, notas, cuentas de la empresa, llave de administración) NO está aquí: va cifrado por vendedor
en datos.json (herramientas/refrescar_datos.py). Cada publicación cambia la versión (?v=…) del código, así los teléfonos bajan la nueva.
La versión de prueba vive en /catalogo-ntx/beta/ y usa los mismos datos.json, config.json, fotos y letras que la de todos."""
import argparse, hashlib, json, os, re, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = os.path.join(R, 'fuente')
if os.path.exists(os.path.join(R, "herramientas", "sellos.py")):   # sellos de los archivos de Apps Script (versiones.json)
    import sys; sys.path.insert(0, os.path.join(R, "herramientas")); sys.dont_write_bytecode = True; import sellos; sellos.sellar()
ap = argparse.ArgumentParser(); ap.add_argument('--beta', action='store_true'); a = ap.parse_args()
dest, pre = (os.path.join(R, 'beta'), 'beta/') if a.beta else (R, '')
lee = lambda n: open(os.path.join(F, n), encoding='utf-8').read()
h, j, sw = lee('app.html'), lee('app.js'), lee('sw.js')
for n, t in (('app.js', j), ('sw.js', sw)):
    r = subprocess.run(['node', '--check', os.path.join(F, n)], capture_output=True, text=True)
    assert r.returncode == 0, n + ' tiene un error de sintaxis:\n' + r.stderr
# nada privado en el código (por si alguien lo pega aquí por error)
for t in (h, j):
    assert not re.search(r'"(claves|codigo)"\s*:', t) and 'VEND = []' in j, 'el código trae datos privados o datos incrustados'
ver = lambda t: hashlib.sha256(t.encode('utf-8')).hexdigest()[:10]
APP = dict(h=pre + 'app/app.html?v=' + ver(h), j=pre + 'app/app.js?v=' + ver(j))
cab, scr = lee('portada_cabeza.html'), lee('portada_script.html').replace('__APP__', json.dumps(APP))
if a.beta: cab = cab.replace('<head>', '<head><base href="/catalogo-ntx/"><script>window.NTX_SWU="beta/sw.js"</script>', 1)
assert '__APP__' not in scr
os.makedirs(os.path.join(dest, 'app'), exist_ok=True)
for n, t in (('app/app.html', h), ('app/app.js', j), ('sw.js', sw), ('index.html', cab + scr)):
    open(os.path.join(dest, n), 'w', encoding='utf-8').write(t)
print('listo' + (' (prueba, /beta/)' if a.beta else ' (para todos)') + ':', APP['h'], APP['j'], '· index', len(cab + scr), 'bytes')
