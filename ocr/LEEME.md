# Lector de capturas (portal de ventas NTX)

Archivos de [Tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1 (licencia Apache 2.0), servidos desde aquí para que el teléfono del vendedor lea las capturas de pago sin depender de otros sitios:

- `tesseract.min.js`, `worker.min.js`: el lector.
- `tesseract-core-simd-lstm.wasm.js`, `tesseract-core-lstm.wasm.js`: el motor (el teléfono baja solo uno de los dos).
- `spa.traineddata.gz`: el modelo de español (tessdata 4.0.0_best_int).

La lógica que interpreta el texto (monto, fecha, referencia, cuenta destino) está en `fuente/app.js`, bloque `/*LECTOR*/`. Las cuentas de la empresa no están en este repositorio: llegan cifradas en `datos.json` (campo `ctas`).

`partes/`: los archivos grandes partidos en pedazos de 256 KB (`python3 herramientas/ocr_partes.py`). El teléfono los baja de a poco y guarda cada pedazo; con señal débil sigue desde el último que llegó.

El teléfono baja estos archivos una sola vez y los guarda (Cache Storage `ntx-ocr-<OCR_V>` e IndexedDB). Si se cambia cualquiera de ellos, hay que correr `herramientas/ocr_partes.py`, copiar su lista en `OCR_ARCH` y subir `OCR_V` en `fuente/app.js` para que los teléfonos bajen la versión nueva.
