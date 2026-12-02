# -*- coding: utf-8 -*-
"""Factura fiscal pedida junto con el pedido (2 dic 2026): casilla «Pedir factura fiscal» en la pantalla del pedido (solo tarifa BCV). Se puede repetir.
Flujo: portal.py abrir -> aplicar_cobranzas.py -> aplicar_jalar.py -> aplicar_rif.py -> aplicar_factura.py plano.json -> portal.py armar.
Necesita en el receptor: pedidos_apps_script.gs con ff/fc en pdOrden y pdFacturasPedidas en pdCiclo."""
import json, os, re, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); lee = lambda n: open(os.path.join(AQUI, n), encoding='utf-8').read().strip()
p = sys.argv[1]; P = json.load(open(p, encoding='utf-8')); h, j = P['h'], P['j']
def quita(s, ini, fin):
    i = s.find(ini)
    if i < 0: return s
    k = s.find(fin, i); assert k > 0; return (s[:i] + s[k + len(fin):]).replace('\n\n\n', '\n\n')
h = quita(h, '/*FF*/', '/*FIN-FF*/'); j = quita(j, '/*FF*/', '/*FIN-FF*/')
def rep(a, b, todas=False):
    global j
    if b in j: return                                   # ya aplicado
    assert j.count(a) >= 1, 'no encontré: ' + a[:80]
    if not todas: assert j.count(a) == 1, 'más de una vez: ' + a[:80]
    j = j.replace(a, b)
# 1) casilla en la pantalla del pedido, antes de las piezas
rep('<div class="box"><span class="lbl">Piezas</span>', '${ffHtml()}<div class="box"><span class="lbl">Piezas</span>')
# 2) se guarda con el pedido en curso
rep('cliente:S.cliente, nota:S.nota, tarifa:S.tarifa,', 'cliente:S.cliente, nota:S.nota, ff:S.ff, ffc:S.ffc, tarifa:S.tarifa,')
rep('for(const k of ["cliente","nota","tarifa","tipo","onlyStock"])', 'for(const k of ["cliente","nota","ff","ffc","tarifa","tipo","onlyStock"])')
# 3) el pedido lleva ff y fc
rep('cliente:S.cliente, nota:S.nota.trim(),', 'cliente:S.cliente, nota:S.nota.trim(), ff:ffOn() ? 1 : 0, ffc:ffOn() ? String(S.ffc || "").trim() : "",')
rep('n:o.nota || "", l:', 'n:o.nota || "", ff:o.ff ? 1 : 0, fc:o.ff ? (o.ffc || "") : "", l:')
rep('${o.total ? "\\nTotal: " + money(o.total) : ""}', '${o.total ? "\\nTotal: " + money(o.total) : ""}${o.ff ? "\\nFactura fiscal: sí" + (o.ffc ? " (" + o.ffc + ")" : "") : ""}')
# 4) pedido nuevo o enviado empieza sin la casilla; en espera se guarda y se retoma
rep('S.nota = "";', 'S.nota = ""; S.ff = false; S.ffc = "";', todas=True)
rep('nota:S.nota, linea:S.linea,', 'nota:S.nota, ff:S.ff, ffc:S.ffc, linea:S.linea,', todas=True)
rep('S.nota = o.nota || "";', 'S.nota = o.nota || ""; S.ff = !!o.ff; S.ffc = o.ffc || "";')
assert 'function ffHtml' not in j
m = re.search(r'\nrenderLin\(\); renderBrands\(\);', j); assert m, 'no encontré la línea de arranque del catálogo'
j = j[:m.start()] + '\n' + lee('factura_pagina.js') + j[m.start():]
h = h.replace('</style>', lee('factura_pagina.css') + '\n</style>', 1)
P['h'], P['j'] = h, j; json.dump(P, open(p, 'w', encoding='utf-8'), ensure_ascii=False); print('factura aplicado')
