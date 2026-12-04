/* Sin señal (Fase 1, 3 dic 2026): la app y los últimos datos quedan guardados en el teléfono para abrir sin conexión.
   Se agrega al final de sw.js (ver herramientas/aplicar_fase1.py). Solo guarda archivos del propio sitio; lo del servidor de Google pasa directo.
   - Página, datos.json y config.json: primero la red (siempre lo último); sin red, lo guardado.
   - Fotos, letras, íconos y el lector de capturas: primero lo guardado (no cambian), y se guardan al usarse. */
const NTX_CACHE = "ntx-app-v1";
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.indexOf("ntx-app-") === 0 && n !== NTX_CACHE).map(n => caches.delete(n))))));
self.addEventListener("fetch", e => {
  const r = e.request; if(r.method !== "GET") return;
  const u = new URL(r.url); if(u.origin !== self.location.origin) return;
  const fijo = /\/(img|fonts|ocr)\/|\.(png|jpg|jpeg|webp|woff2?|ttf|wasm|traineddata(\.gz)?)$/i.test(u.pathname);
  const llave = u.origin + u.pathname;                                             // sin ?…: datos.json?123 y datos.json son lo mismo
  if(fijo){
    e.respondWith(caches.open(NTX_CACHE).then(c => c.match(llave).then(m => m || fetch(r).then(res => { if(res.ok) c.put(llave, res.clone()); return res; }))));
    return;
  }
  e.respondWith(fetch(r).then(res => {
    if(res.ok){ const cp = res.clone(); caches.open(NTX_CACHE).then(c => c.put(llave, cp)); }
    return res;
  }).catch(() => caches.open(NTX_CACHE).then(c => c.match(llave)).then(m => m || (r.mode === "navigate" ? caches.open(NTX_CACHE).then(c => c.match(self.registration.scope)) : null))
    .then(m => m || new Response("", { status:503, statusText:"Sin señal" }))));
});
