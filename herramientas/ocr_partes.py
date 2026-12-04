"""Parte los archivos grandes del lector de capturas (ocr/) en pedazos de 256 KB (ocr/partes/), para que el teléfono los baje
de a poco: cada pedazo que llega se guarda, y si la señal se cae se sigue desde ahí (fuente/app.js, ocrArchivo).
Imprime la lista OCR_ARCH para fuente/app.js (tamaño, número de pedazos y huella SHA-256 de cada archivo).
Uso: python3 herramientas/ocr_partes.py   (después de cambiar cualquier archivo de ocr/; subir también OCR_V en fuente/app.js)"""
import hashlib, os, shutil
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); O = os.path.join(R, 'ocr'); P = os.path.join(O, 'partes')
TROZO = 262144
if os.path.isdir(P): shutil.rmtree(P)
os.makedirs(P)
for f in ['tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js', 'spa.traineddata.gz']:
    b = open(os.path.join(O, f), 'rb').read(); n = (len(b) + TROZO - 1) // TROZO
    if n > 1:
        for i in range(n):
            open(os.path.join(P, f'{f}.{i:02d}' + ('.js' if f.endswith('.js') else '.bin')), 'wb').write(b[i * TROZO:(i + 1) * TROZO])
    print(f'"{f}", {len(b)}, {n}, "{hashlib.sha256(b).hexdigest()}"')
