/* Avisos de administración del portal de ventas NTX (2 dic 2026). Solo los usa el teléfono de Mango.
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
self.addEventListener("push", e => e.waitUntil((async () => {
  const ios = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent);
  const vent = await self.clients.matchAll({ type:"window", includeUncontrolled:true });
  const vista = vent.some(c => c.visibilityState === "visible" && c.focused);
  let av = null; try{ av = await pendientes(); }catch(_){}
  vent.forEach(c => c.postMessage({ ntxAviso:1, av }));          // con la app abierta: la página suena y refresca ADMIN
  if(vista && !ios) return;                                        // ya lo vio en pantalla (iPhone exige mostrar siempre)
  let titulo = "Novedades en ADMIN", cuerpo = "Toca para ver la bandeja.";
  if(av && av.length === 1){ titulo = av[0].ti; cuerpo = av[0].tx; }
  else if(av && av.length > 1){ titulo = av.length + " novedades en ADMIN"; cuerpo = av.slice(-4).reverse().map(a => "• " + a.ti).join("\n"); }
  else if(av && !av.length && !ios) return;                        // otro teléfono ya lo leyó todo
  await self.registration.showNotification(titulo, { body:cuerpo, icon:ICONO, tag:"ntx-admin", renotify:true, silent:false, data:{ ir:"admin" } });
})()));
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil((async () => {
  const vent = await self.clients.matchAll({ type:"window", includeUncontrolled:true });
  const c = vent.find(x => x.url.indexOf(self.registration.scope) === 0);
  if(c){ c.postMessage({ ntxIr:"admin" }); return c.focus(); }
  return self.clients.openWindow(self.registration.scope + "#admin");
})()); });
