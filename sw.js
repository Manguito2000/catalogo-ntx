/* Avisos de administración del portal de ventas NTX (2 dic 2026). Desde el 15 dic 2026 también los avisos al equipo (vendedores).
   No toca la carga de la página (no hay manejador de fetch). El push llega sin contenido: aquí se pide el texto al receptor.
   Registro: sw.js?u=<url /exec del receptor, codificada>. Ver herramientas/AVISOS.md. */
const SRV = new URL(self.location.href).searchParams.get("u") || "";
const ICONO = new URL("icono-192.png", self.registration.scope).href;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

async function huella(txt){
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
async function pendientes(){
  const sub = await self.registration.pushManager.getSubscription(); if(!sub || !SRV) return null;
  const r = await fetch(SRV + "?a=avlist&e=" + await huella(sub.endpoint), { cache:"no-store", redirect:"follow" });
  const o = JSON.parse(await r.text()); return o && o.estado === "ok" ? o.av || [] : null;
}
/* (23 dic 2026) A qué pantalla de ADMIN lleva cada aviso. Copia exacta de avDest en app.js. */
function avDest(ti){ ti = String(ti || "");
  return /^Cobro de |^Descuento de contado|avisa una diferencia$|(te entregó|te recuerda) una pieza$/.test(ti) ? "cob" : /^Presupuesto /.test(ti) ? "pre" : /^Pedido |^Stock por corregir/.test(ti) ? "ped"
    : /^Factura fiscal/.test(ti) ? "fac" : /^Comprobante de retención/.test(ti) ? "ret" : /^(Garantía|Devolución) por aprobar/.test(ti) ? "dev" : /^(No alcanza|Nota corregida|No pude corregir) · /.test(ti) ? "cam" : /^Tu pedido está listo/.test(ti) ? "desp"
    : /^Diferencia de inventario/.test(ti) ? "dif" : /pide entrar desde otro dispositivo$|^Aviso al equipo: /.test(ti) ? "eq" : "hoy"; }
self.addEventListener("push", e => e.waitUntil((async () => {
  const ios = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent);
  const vent = await self.clients.matchAll({ type:"window", includeUncontrolled:true });
  const vista = vent.some(c => c.visibilityState === "visible" && c.focused);
  let av = null; try{ av = await pendientes(); }catch(_){}
  vent.forEach(c => c.postMessage({ ntxAviso:1, av }));          // con la app abierta: la página suena y refresca ADMIN
  if(vista && !ios) return;                                        // ya lo vio en pantalla (iPhone exige mostrar siempre)
  let titulo = "NTX Central", cuerpo = "Hay una novedad. Toca para verla.";          // si no se pudo leer el texto: sirve para administración y para vendedores
  /* aviso de acceso a un vendedor (acceso_apps_script.gs): «Ya puedes entrar» o el rechazo; al tocarlo abre la portada */
  /* y los avisos al equipo (avEquipo), que pueden venir varios juntos: cada uno es su propia notificación */
  if(av && av.length && av.every(a => typeof a.ir === "string" && a.ir !== "admin")){
    return Promise.all(av.map(a => self.registration.showNotification(a.ti, { body:a.tx, icon:ICONO, tag:a.id ? "ntx-eq-" + a.id : "ntx-acceso", renotify:true, silent:false, data:{ ir:a.ir } })));
  }
  if(av && av.length){                                             // una notificación por pantalla de destino (cobros, pedidos…): cada una abre la suya
    const G = {}; av.forEach(a => { const d = avDest(a.ti); (G[d] = G[d] || []).push(a); });
    return Promise.all(Object.keys(G).map(d => { const L = G[d], u = L[L.length - 1], uno = L.length === 1;
      return self.registration.showNotification(uno ? u.ti : L.length + " novedades · " + u.ti, { body:uno ? u.tx : L.slice(-4).reverse().map(a => "• " + a.ti + (a.tx ? " · " + a.tx : "")).join("\n"), icon:ICONO, tag:"ntx-admin-" + d, renotify:true, silent:false,
        data:{ ir:"admin", va:{ t:d, ti:uno ? u.ti : "", tx:uno ? u.tx : "" } } }); }));
  }
  if(av && !ios) return;                                           // otro teléfono ya lo leyó todo
  await self.registration.showNotification(titulo, { body:cuerpo, icon:ICONO, tag:"ntx-admin", renotify:true, silent:false, data:{ ir:"admin" } });
})()));
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil((async () => {
  const d = e.notification.data || {}, ir = typeof d.ir === "string" ? d.ir : "admin";
  const va = ir === "admin" ? Object.assign({ t:"hoy" }, d.va, { id:Date.now() }) : null;
  if(va) try{ await (await caches.open("ntx-ir")).put("ir", new Response(JSON.stringify(va))); }catch(_){}      // por si la app está cerrada o dormida: lo lee al abrir
  const vent = await self.clients.matchAll({ type:"window", includeUncontrolled:true });
  const c = vent.find(x => x.url.indexOf(self.registration.scope) === 0);
  if(c){ c.postMessage({ ntxIr:ir, va }); return c.focus(); }
  return self.clients.openWindow(self.registration.scope + (ir ? "#" + ir : ""));
})()); });
/* Sin señal (Fase 1, 3 dic 2026; código separado de los datos, 4 dic 2026): la app y los últimos datos quedan guardados en el teléfono
   para abrir sin conexión. Solo guarda archivos del propio sitio; lo del servidor de Google pasa directo. La portada también los guarda
   al entrar con señal (mismo NTX_CACHE), así abre sin señal desde la primera vez.
   - Código de la app con versión (app/app.js?v=…, app/app.html?v=…): primero lo guardado; la versión cambia con cada publicación.
   - Página, datos.json y config.json: primero la red (siempre lo último); sin red, lo guardado.
   - Fotos, letras, íconos y el lector de capturas: primero lo guardado (no cambian), y se guardan al usarse. */
const NTX_CACHE = "ntx-app-v2";
const ntxViejas = (c, ruta, actual) => c.keys().then(k => Promise.all(k.filter(q => new URL(q.url).pathname === ruta && q.url !== actual).map(q => c.delete(q)))).catch(() => {});
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.indexOf("ntx-app-") === 0 && n !== NTX_CACHE).map(n => caches.delete(n))))));
/* (22 dic 2026) Arranque rápido: la página abre con la copia guardada (sin esperar a la red) y se renueva por detrás. La copia nueva
   solo reemplaza a la anterior cuando su código ya está guardado, así nunca queda una página sin su app. */
const ntxVersion = t => { const m = /const APP = (\{[^}]*\})/.exec(t); return m ? m[1] : ""; };
async function ntxRenueva(llave){
  const res = await fetch(llave, { cache:"no-cache" });
  if(!res.ok || res.redirected) return { res, nueva:false };
  const t = await res.clone().text(), v = ntxVersion(t);
  if(!v || t.indexOf("NTX_PORTADA") < 0) return { res, nueva:false };          // p. ej. la página de un wifi con portal de acceso: no se guarda
  const c = await caches.open(NTX_CACHE), antes = await c.match(llave), va = antes ? ntxVersion(await antes.text()) : "";
  const b = /<base href="([^"]+)"/.exec(t), base = new URL(b ? b[1] : llave, llave);
  const rutas = s => s ? Object.values(JSON.parse(s)).map(x => new URL(x, base).href) : [];
  for(const u of rutas(v)) if(!(await c.match(u))){ const r = await fetch(u); if(!r.ok) return { res, nueva:false }; await c.put(u, r); }
  await c.put(llave, res.clone());
  const usan = new Set([...rutas(va), ...rutas(v)]), mios = new Set([...usan].map(u => new URL(u).pathname));
  for(const q of await c.keys()) if(mios.has(new URL(q.url).pathname) && !usan.has(q.url)) await c.delete(q);   // quedan la versión nueva y la anterior
  return { res, nueva:!!va && va !== v };
}
self.addEventListener("fetch", e => {
  const r = e.request; if(r.method !== "GET") return;
  const u = new URL(r.url); if(u.origin !== self.location.origin) return;
  if(r.headers.has("range") || u.pathname.indexOf("/ocr/partes/") >= 0 || u.pathname.indexOf("/catalogos/") >= 0) return;     // pedazos del lector: los guarda la página (Cache «ntx-ocr-…»)
  if(/\/app\/[^/]+$/.test(u.pathname) && u.searchParams.get("v")){
    e.respondWith(caches.open(NTX_CACHE).then(c => c.match(r.url).then(m => m || fetch(r).then(res => { if(res.ok){ c.put(r.url, res.clone()); ntxViejas(c, u.pathname, r.url); } return res; }))));
    return;
  }
  const fijo = /\/(img|fonts|ocr)\/|\.(png|jpg|jpeg|webp|woff2?|ttf|wasm|traineddata(\.gz)?)$/i.test(u.pathname);
  const llave = u.origin + u.pathname;                                             // sin ?…: datos.json?123 y datos.json son lo mismo
  if(fijo){
    e.respondWith(caches.open(NTX_CACHE).then(c => c.match(llave).then(m => m || fetch(r).then(res => { if(res.ok) c.put(llave, res.clone()); return res; }))));
    return;
  }
  if(r.mode === "navigate" || /\/(index\.html)?$/.test(u.pathname)){
    const pag = llave.replace(/index\.html$/, "");
    const guardada = () => caches.open(NTX_CACHE).then(c => c.match(pag));
    const sinRed = () => new Response("", { status:503, statusText:"Sin señal" });
    if(r.mode === "navigate"){
      const nueva = guardada().then(m => ({ m, red:ntxRenueva(pag) }));
      e.respondWith(nueva.then(x => x.m || x.red.then(y => y.res).catch(sinRed)));
      e.waitUntil(nueva.then(x => x.red.then(async y => { if(x.m && y.nueva) (await self.clients.matchAll({ type:"window", includeUncontrolled:true })).forEach(w => w.postMessage({ ntxVersion:1 })); })).catch(() => {}));
    }else e.respondWith(ntxRenueva(pag).then(y => y.res).catch(() => guardada().then(m => m || sinRed())));
    return;
  }
  const red = fetch(r).then(res => {
    if(res.ok){ const cp = res.clone(); caches.open(NTX_CACHE).then(c => c.put(llave, cp)); }
    return res;
  });
  const copia = () => caches.open(NTX_CACHE).then(c => c.match(llave));
  /* datos.json y config.json: la red manda, pero si en 6 s no responde y hay copia, se abre con la copia */
  const espera = new Promise(ok => setTimeout(ok, 6000)).then(copia).then(m => m || red);
  e.respondWith(Promise.race([red, espera]).catch(() => copia().then(m => m || new Response("", { status:503, statusText:"Sin señal" }))));
  e.waitUntil(red.catch(() => {}));
});
