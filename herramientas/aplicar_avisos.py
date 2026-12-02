# -*- coding: utf-8 -*-
"""Avisos de administración (2 dic 2026): tono suave + aviso en pantalla con la app abierta, y notificaciones push con la app cerrada
(solo con la llave ADMIN). Se puede repetir: reemplaza el bloque anterior.
Flujo: portal.py abrir -> aplicar_cobranzas.py -> aplicar_jalar.py -> aplicar_rif.py -> aplicar_factura.py -> aplicar_avisos.py plano.json -> portal.py armar.
Necesita en el receptor: avisos_apps_script.gs (rutas ?a=av…, que pdRuta le pasa) y sw.js en la raíz del sitio. Ver herramientas/AVISOS.md."""
import json, os, re, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); lee = lambda n: open(os.path.join(AQUI, n), encoding='utf-8').read().strip()
p = sys.argv[1]; P = json.load(open(p, encoding='utf-8')); h, j = P['h'], P['j']
def quita(s, ini, fin):
    i = s.find(ini)
    if i < 0: return s
    k = s.find(fin, i); assert k > 0; return (s[:i] + s[k + len(fin):]).replace('\n\n\n', '\n\n')
h = quita(h, '/*AVISOS*/', '/*FIN-AVISOS*/'); j = quita(j, '/*AVISOS*/', '/*FIN-AVISOS*/')
for x in ('function admRender', 'function admSrv', 'function admCarga', 'SCRIPT_URL'): assert x in j, 'falta ' + x + ': aplica antes aplicar_cobranzas.py'
m = re.search(r'\nrenderLin\(\); renderBrands\(\);', j); assert m, 'no encontré la línea de arranque del catálogo'
j = j[:m.start()] + '\n' + lee('avisos_pagina.js') + j[m.start():]
h = h.replace('</style>', lee('avisos_pagina.css') + '\n</style>', 1)
P['h'], P['j'] = h, j; json.dump(P, open(p, 'w', encoding='utf-8'), ensure_ascii=False); print('avisos aplicado')
