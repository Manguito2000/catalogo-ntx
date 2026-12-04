# -*- coding: utf-8 -*-
"""Fase 1 del dictamen de diseño (3 dic 2026): una sola navegación, búsqueda en todo el catálogo, rojo solo para lo principal,
envío del pedido dentro de la app (con cola sin señal) y estado de cada pedido. Se aplica DESPUÉS de aplicar_fase0.py.
Uso:  python3 herramientas/aplicar_fase1.py plano.json     (se puede repetir)
El código vive en fase1_pagina.js/.css; aquí solo se cambian las marcas del HTML y se inyectan los bloques."""
import json, os, re, sys
AQUI = os.path.dirname(os.path.abspath(__file__)); lee = lambda n: open(os.path.join(AQUI, n), encoding='utf-8').read()
p = sys.argv[1]; P = json.load(open(p, encoding='utf-8')); h, j = P['h'], P['j']
css, js = lee('fase1_pagina.css').strip(), lee('fase1_pagina.js').strip()
quita = lambda s: re.sub(r'/\*FASE1\*/.*?/\*FIN-FASE1\*/\n?', '', s, flags=re.S)
h, j = quita(h), quita(j)
def cambia(s, viejo, nuevo, que, n=1):
    if (nuevo and nuevo in s) or (not nuevo and viejo not in s): return s     # ya aplicado
    assert s.count(viejo) == n, 'no encontré (%d esperadas, %d halladas): %s' % (n, s.count(viejo), que)
    return s.replace(viejo, nuevo)
CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'
SVG = lambda d: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'
BOLSA, REJILLA = '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'
# cabecera: regreso a la izquierda y perfil a la derecha
h = cambia(h, '    <img src="img/logo.png" alt="NTX Original Parts">\n', '    <button class="hback" id="hBack" hidden>' + CHEV + '<span id="hBackT">Catálogo</span></button>\n    <img src="img/logo.png" alt="NTX Original Parts">\n', 'logo')
h = cambia(h, '<span>Salir</span></button>\n  </div>', '<span>Salir</span></button>\n    <button class="perfil" id="btnPerfil" hidden aria-label="Perfil y sesión"><span id="pfI">·</span></button>\n  </div>', 'perfil')
h = cambia(h, 'placeholder="Busca código, marca o modelo"', 'placeholder="Busca en todo: código, marca o modelo"', 'buscador')
# barra inferior: Catálogo · Pedidos · Cobros · Admin
h = cambia(h, SVG(BOLSA) + '<span>PEDIDOS</span></button>', SVG(REJILLA) + '<span>Catálogo</span></button><button id="navMis" data-nav="mis">' + SVG(BOLSA) + '<span>Pedidos</span><span class="bdg" id="misN" hidden></span></button>', 'pestaña catálogo')
h = cambia(h, '<span>COBRANZAS</span>', '<span>Cobros</span>', 'pestaña cobros')
h = cambia(h, '<span>ADMIN</span>', '<span>Admin</span>', 'pestaña admin')
# hoja del perfil
h = cambia(h, '<div class="zoom" id="zoom" hidden>', '<div class="hoja" id="pfH" hidden><div role="dialog" aria-modal="true" aria-labelledby="pfT"><h3 id="pfT" class="bs">Sesión</h3><p>Sesión abierta en este dispositivo.</p><div id="pfF"></div><button class="salirB" id="pfSalir">Cerrar sesión</button><button class="cerrarB" id="pfX">Cerrar</button></div></div>\n<div class="zoom" id="zoom" hidden>', 'hoja perfil')
h = cambia(h, '</style>', css + '\n</style>', 'estilos')
# un solo título por pantalla y nombres claros
j = cambia(j, '<h2 class="bs">Tu pedido</h2>', '', 'título doble del pedido', n=2)
j = cambia(j, '["rc", "Recibos", "recibo", 0]', '["rc", "Mis recibos", "recibo", 0]', 'Mis recibos')
# sin señal: el catálogo abre sus datos con la llave que le pasa la portada (no exportable), también cuando no hay código en texto
j = cambia(j, '  if(!c) return false;\n  if(!(window.crypto', '  if(!c && !(window.NTX_KM && code === window.NTX_PASE)) return false;\n  if(!(window.crypto', 'unlock sin código')
j = cambia(j, 'const km = await crypto.subtle.importKey("raw", new TextEncoder().encode(c), "PBKDF2", false, ["deriveKey"]);', 'const km = window.NTX_KM && code === window.NTX_PASE ? window.NTX_KM : await crypto.subtle.importKey("raw", new TextEncoder().encode(c), "PBKDF2", false, ["deriveKey"]);', 'unlock llave')
FIN = 'renderLin(); renderBrands(); renderSeg(); renderGrid(); route(); if(EXT) bootVend(); else boot();'
j = cambia(j, FIN, js + '\n' + FIN, 'bloque js')
P['h'], P['j'] = h, j; json.dump(P, open(p, 'w', encoding='utf-8'), ensure_ascii=False); print('Fase 1 aplicada:', len(h), len(j))
