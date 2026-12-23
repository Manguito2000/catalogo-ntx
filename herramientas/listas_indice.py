# -*- coding: utf-8 -*-
"""Índice de las listas de precios digitales (USD y BCV): qué artículos van, en qué sección, en qué orden y con qué descripción.

  python3 herramientas/listas_indice.py "/ruta/Análisis Precios….xlsx"      →  listas.json (raíz del repositorio)

Sale del Excel maestro (hoja «Lista 2026»: secciones, orden, descripción y Estado = Activo; hoja «Parámetros»: mínimos por sección, nota y texto de
portada). NO lleva precios ni existencias: este repositorio es público. Los precios los da el receptor (?a=f4listas, fase4_apps_script.gs) y el PDF
lo arma el teléfono (bloque /*LISTAS*/ de fuente/app.js). Correrlo cuando en el Excel se agregue, quite o renombre un artículo; un cambio de precio o de
stock NO lo necesita. Solo lee el Excel. No se guarda si el resultado cambia demasiado (--forzar para aceptarlo)."""
import argparse, json, os, sys
import openpyxl
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = os.path.join(R, 'listas.json')
FUERA = {'C19A', 'BOB420'}   # regla de Mango (12 nov 2026)
ap = argparse.ArgumentParser(); ap.add_argument('excel'); ap.add_argument('--forzar', action='store_true'); a = ap.parse_args()
wb = openpyxl.load_workbook(a.excel, data_only=True, read_only=True); P = wb['Parámetros']; L = wb['Lista 2026']
txt = lambda v: ' '.join(str(v if v is not None else '').replace('\xa0', ' ').split())
mins = {txt(r[0]): r[1] or 0 for r in P.iter_rows(min_row=12, max_row=30, max_col=2, values_only=True) if r[0]}
enc = next(L.iter_rows(min_row=14, max_row=14, max_col=17, values_only=True))
assert txt(enc[11]) == 'USD' and txt(enc[14]) == 'BCV' and txt(enc[16]) == 'Estado', 'cambiaron las columnas de «Lista 2026»'
sec, orden = '', {}
for r in L.iter_rows(min_row=15, max_row=1200, max_col=17, values_only=True):
    c, d, q = txt(r[0]), txt(r[2]), txt(r[16])
    if c and not d and not q: sec = c; continue
    if q == 'Activo' and c and d and c.upper() not in FUERA: orden.setdefault(sec, []).append([c, d])
out = dict(nota=txt(P['B32'].value), desc=txt(P['B33'].value), s=[[s, mins.get(s, 0), x] for s, x in orden.items()])
n = sum(len(x) for x in orden.values()); assert n > 300 and '' not in orden, 'el Excel salió incompleto'
if os.path.exists(S) and not a.forzar:
    v = sum(len(x[2]) for x in json.load(open(S, encoding='utf-8'))['s']); assert abs(n - v) <= max(40, v * .1), f'pasaría de {v} a {n} artículos: revisa el Excel o usa --forzar'
json.dump(out, open(S, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(n, 'artículos activos en', len(orden), 'secciones ·', os.path.getsize(S), 'bytes')
