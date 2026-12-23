# -*- coding: utf-8 -*-
"""Publica en NTX Central un catálogo PDF YA APROBADO (Pedidos/Clientes › «Catálogos para compartir»). Un solo paso, sin escribir datos a mano.

  python3 herramientas/publicar_catalogo.py relays "/ruta/Catalogo Relays NTX 18DIC2026.pdf"
  python3 herramientas/publicar_catalogo.py --verificar          (compara lo que dice la app con los PDF publicados)

La fecha sale del nombre del archivo (DDMMMAAAA = día de aprobación); páginas y peso se leen del PDF. Copia el PDF a catalogos/<línea>.pdf,
actualiza F2_CAT en fuente/app.js y arma beta y la versión de todos. Una línea nueva necesita --titulo "Carboneras".
Las líneas reservadas (RESERVADOS, hoy motores) se publican cifradas como catalogos/<línea>.bin y piden --llave-archivo (un archivo con la
llave ADMIN; nunca en el repositorio). Si se cambia la llave ADMIN hay que volver a publicarlas.
Rechaza nombres con PROPUESTA, MUESTRA o SUPERADO: solo se publica lo que está en «Catálogos HP › Teléfono». Necesita pdfinfo (poppler)."""
import argparse, hashlib, json, os, re, shutil, subprocess, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); J = os.path.join(R, 'fuente', 'app.js')
ap = argparse.ArgumentParser(); ap.add_argument('linea', nargs='?'); ap.add_argument('pdf', nargs='?')
ap.add_argument('--titulo'); ap.add_argument('--llave-archivo'); ap.add_argument('--verificar', action='store_true'); a = ap.parse_args()
t = open(J, encoding='utf-8').read(); m = re.search(r'const F2_CAT = (\[\[.*?\]\]);', t); assert m, 'no encuentro F2_CAT en fuente/app.js'
cat = json.loads(m.group(1))
RESERVADOS = {'motores'}   # igual que F2_CONF en fuente/app.js
def datos(p):
    s = subprocess.run(['pdfinfo', p], capture_output=True, text=True, check=True).stdout
    mb = f'{os.path.getsize(p) / 1e6:.1f}'.replace('.0', '').replace('.', ',')
    return f'{re.search(r"Pages:\s+(\d+)", s).group(1)} páginas · {mb} MB'
if a.verificar:
    mal = [c[0] for c in cat if c[0] not in RESERVADOS and not c[2].startswith(datos(os.path.join(R, 'catalogos', c[0] + '.pdf')) + ' · ')]
    print('NO coinciden: ' + ', '.join(mal) if mal else 'todo coincide: ' + '; '.join(c[1] + ' ' + c[2] for c in cat)); sys.exit(bool(mal))
assert a.linea and a.pdf and re.fullmatch('[a-z]+', a.linea), 'faltan la línea y el PDF'
n = os.path.basename(a.pdf).upper(); assert not re.search('PROPUESTA|MUESTRA|SUPERADO|BORRADOR', n), 'no es un catálogo aprobado: ' + n
f = re.search(r'(\d{1,2})(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)(20\d\d)', n); assert f, 'el nombre no trae la fecha de aprobación'
d = f'{datos(a.pdf)} · {int(f[1])} {f[2].lower()} {f[3]}'; c = next((x for x in cat if x[0] == a.linea), None)
if c: c[2] = d; c[1] = a.titulo or c[1]
else: assert a.titulo, 'línea nueva: falta --titulo'; cat.append([a.linea, a.titulo, d])
if a.linea in RESERVADOS:
    assert a.llave_archivo, 'línea reservada: falta --llave-archivo'
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    k = hashlib.sha256(open(a.llave_archivo).read().strip().encode()).digest(); iv = os.urandom(12)
    open(os.path.join(R, 'catalogos', a.linea + '.bin'), 'wb').write(iv + AESGCM(k).encrypt(iv, open(a.pdf, 'rb').read(), None))
else: shutil.copyfile(a.pdf, os.path.join(R, 'catalogos', a.linea + '.pdf'))
cat.sort(key=lambda x: x[1])
t = t[:m.start(1)] + json.dumps(cat, ensure_ascii=False) + t[m.end(1):]; open(J, 'w', encoding='utf-8').write(t)
for x in (['--beta'], []): subprocess.run([sys.executable, os.path.join(R, 'herramientas', 'armar.py')] + x, check=True)
print('publicado:', a.linea, d)
