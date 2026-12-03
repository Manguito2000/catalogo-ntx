# -*- coding: utf-8 -*-
"""Fase 0 del dictamen de diseño (3 dic 2026): arreglos rápidos del portal. Se aplica DESPUÉS de aplicar_avisos.py y antes de portal.py armar.
Uso:  python3 herramientas/aplicar_fase0.py plano.json     (se puede repetir: reemplaza su bloque y no duplica nada)
Hace: números en formato venezolano (1.234,56), total del pedido calculado línea por línea como Holded (adiós a los 2 centavos),
campos y chips con borde visible, zona táctil de 44 px en botones de texto, «Enviado» en gris, íconos de línea en vez de emoji,
fuente Inter local (sin Google), hora de los datos en el catálogo, aviso «Actualizando…» debajo del título, etiqueta del método
de cobro en ADMIN sin azul, y número en el ícono de la app (Badging API)."""
import json, os, re, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); lee = lambda n: open(os.path.join(AQUI, n), encoding='utf-8').read()
p = sys.argv[1]; P = json.load(open(p, encoding='utf-8')); h, j = P['h'], P['j']
css, js = lee('fase0_pagina.css').strip(), lee('fase0_pagina.js').strip()
quita = lambda s: re.sub(r'/\*FASE0\*/.*?/\*FIN-FASE0\*/\n?', '', s, flags=re.S)
h, j = quita(h), quita(j)
def cambia(s, viejo, nuevo, que, n=1):
    if not nuevo and s.count(viejo) == 0: return s
    if nuevo and nuevo in s and nuevo != viejo: return s          # ya aplicado antes
    assert s.count(viejo) == n, 'no encontré (%d veces esperadas, %d halladas): %s' % (n, s.count(viejo), que)
    return s.replace(viejo, nuevo)
# --- CSS / head
h = cambia(h, '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap">\n', '', 'Google Fonts')
h = cambia(h, '</style>', css + '\n</style>', 'cierre de style')
h = cambia(h, '<div class="msg" id="dataMsg" hidden></div>', '<div class="msg" id="dataMsg" hidden></div>\n    <p class="dfe" id="dfe" hidden></p>', 'dataMsg')
# --- JS
M = 'const money = n => "$" + nVE(n);'
if 'const money = n => "$" + (Math.round' in j: j = cambia(j, 'const money = n => "$" + (Math.round(n*100)/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});', M, 'money')
j = cambia(j, M, js + '\n' + M, 'bloque js')
j, k = re.subn(r'(?:Number\((\w+(?:\.\w+)?)\)|(r\.monto))\.toLocaleString\("es-VE", \{ minimumFractionDigits:2, maximumFractionDigits:2 \}\)', lambda m: 'nVE(' + (m.group(1) or m.group(2)) + ')', j); assert k in (0, 3), k
# total como Holded: descuento por línea, cada línea redondeada a centavos
j = cambia(j, 'const neto = () => Math.round(cartTotal() * (100 - descPct())) / 100;',
  'const neto = () => { const d = descPct(); return Math.round(cartLines().reduce((a, l) => a + Math.round((l.p || 0) * l.q * (100 - d)) / 100, 0) * 100) / 100; };', 'neto')
j = cambia(j, '<span class="st ok">Enviado</span>', '<span class="st env">Enviado</span>', 'Enviado')
j = cambia(j, '<span class="rct pc">${esc(admMetTab(', '<span class="rct mtd">${esc(admMetTab(', 'etiqueta método', n=2)
# emoji -> íconos
for a, b, q in [('📌 ${esc(i.n)}', '${NI.pin} ${esc(i.n)}', 'pin'), ('✓ RIF adjunto', '${NI.ok} RIF adjunto', 'ok')]:
    j = cambia(j, a, b, q, n=2 if q == 'pin' else 1)
j = cambia(j, '📝 ${esc(', '${NI.nota} ${esc(', 'nota', n=3)
j = cambia(j, '🧾 ${esc(v.ffc)}', '${NI.recibo} ${esc(v.ffc)}', 'recibo')
j = cambia(j, 'aria-hidden="true">💬</span>', 'aria-hidden="true">${NI.chat}</span>', 'chat')
j = cambia(j, 'aria-hidden="true">🔔</span>', 'aria-hidden="true">${NI.campana}</span>', 'campana')
# «Actualizando…» debajo del título, no encima
j = cambia(j, '  const e = ptrEl(); e.style.transition = suave ?', '  const e = ptrEl(); { const t = document.querySelector("header.top"); e.style.top = Math.max(6, t ? t.getBoundingClientRect().bottom + 8 : 6) + "px"; } e.style.transition = suave ?', 'ptr')
# hora de los datos
j = cambia(j, '$("cnt").title = "Precios y stock de Holded al " + d.toLocaleString("es-VE"); }',
  '$("cnt").title = "Precios y stock de Holded al " + d.toLocaleString("es-VE"); const f = $("dfe"); if(f){ f.hidden = false; f.className = "dfe" + (Date.now() - d > 20 * 3600e3 ? " vieja" : ""); f.textContent = "Precios y stock al " + d.toLocaleString("es-VE", { weekday:"short", day:"numeric", month:"short", hour:"numeric", minute:"2-digit" }); } }', 'fecha de datos')
j = cambia(j, '  else m.hidden = true;\n}', '  else { m.hidden = true; const f = $("dfe"); if(f) f.hidden = true; }\n}', 'dataMsg else')
# número en el ícono de la app
j = cambia(j, '  b.hidden = !v; b.textContent = v; cobNav(VISTA || "catalogo");', '  b.hidden = !v; b.textContent = v; cobNav(VISTA || "catalogo"); if(!S.adm) ntxBadge(v);', 'cobBadge')
j = cambia(j, '  b.hidden = !n; b.textContent = n;\n}\nfunction admAplica(r)', '  b.hidden = !n; b.textContent = n; ntxBadge(n);\n}\nfunction admAplica(r)', 'admBadge')
P['h'], P['j'] = h, j; json.dump(P, open(p, 'w', encoding='utf-8'), ensure_ascii=False); print('Fase 0 aplicada:', len(h), len(j))
