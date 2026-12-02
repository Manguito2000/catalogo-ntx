/*AVISOS*/
/* Avisos de administración (2 dic 2026): solo con la llave ADMIN (S.adm). Ver herramientas/AVISOS.md.
   - Con la app abierta: cada minuto pregunta ?a=avlist; si hay algo nuevo suena un tono suave, sale un aviso arriba y se refresca ADMIN.
   - Con la app cerrada: notificación push del teléfono (sw.js). Se activa una vez por teléfono con el botón de la cabecera de ADMIN. */
const AVS = { ult:0, t:0, busy:false, msg:"", on:false, perm:"", ctx:null, tt:0 };
const LSAV = "ntx-av";   // { ult: número del último aviso visto, e: huella de la suscripción, alta }
function avLee(){ try{ return JSON.parse(localStorage.getItem(LSAV) || "{}"); }catch(e){ return {}; } }
function avGuarda(o){ try{ localStorage.setItem(LSAV, JSON.stringify(Object.assign(avLee(), o))); }catch(e){} }
const avPuedePush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const avIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const avInstalada = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

/* tono suave: dos notas tipo marimba, bajito (se puede sonar solo después de tocar la pantalla una vez) */
function avAudio(){ try{ if(!AVS.ctx) AVS.ctx = new (window.AudioContext || window.webkitAudioContext)(); if(AVS.ctx.state === "suspended") AVS.ctx.resume(); }catch(e){} return AVS.ctx; }
document.addEventListener("pointerdown", () => { if(S.adm) avAudio(); }, { once:true, capture:true });
function avTono(){
  const c = avAudio(); if(!c) return; const t0 = c.currentTime + 0.02;
  [[659.25, 0, 0.11], [987.77, 0.16, 0.08]].forEach(([f, d, v]) => {
    const o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
    o.type = "sine"; o.frequency.value = f; o2.type = "sine"; o2.frequency.value = f * 2; g2.gain.value = 0.18;
    g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(v, t0 + d + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.1);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(c.destination);
    o.start(t0 + d); o2.start(t0 + d); o.stop(t0 + d + 1.15); o2.stop(t0 + d + 1.15);
  });
  try{ if(navigator.vibrate && document.hidden) navigator.vibrate(60); }catch(e){}
}

/* aviso arriba de la pantalla (en cualquier pestaña del portal); al tocarlo va a ADMIN */
function avBanner(L){
  let b = $("avBan");
  if(!b){ b = document.createElement("button"); b.id = "avBan"; b.type = "button"; b.setAttribute("role", "status");
    b.addEventListener("click", () => { b.className = ""; if(location.hash !== "#admin") location.hash = "#admin"; else admCarga(true); });
    document.body.appendChild(b); }
  const u = L[L.length - 1];
  b.innerHTML = `<span class="avi" aria-hidden="true">🔔</span><span><b>${esc(L.length > 1 ? L.length + " novedades · " + u.ti : u.ti)}</b><small>${esc(L.length > 1 ? L.slice(0, -1).reverse().slice(0, 2).map(a => a.ti).join(" · ") : u.tx || "")}</small></span>`;
  b.className = "on"; clearTimeout(AVS.tt); AVS.tt = setTimeout(() => { b.className = ""; }, 9000);
}

/* ¿qué hay de nuevo? (con la app abierta) */
async function avPoll(){
  if(!S.adm || AVS.busy) return; AVS.busy = true; AVS.t = Date.now();
  try{
    const g = avLee().ult, ult = AVS.ini ? AVS.ult : g == null ? null : Number(g) || 0;
    const r = await admSrv("avlist", { d:ult || 0 });
    if(r && r.estado === "ok"){
      const L = (r.av || []).filter(a => a.n > ult); AVS.ini = true;
      if(ult == null || ult > (r.sec || 0)) AVS.ult = r.sec || 0;         // primera vez en este teléfono: no suena lo viejo
      else if(L.length){ AVS.ult = Math.max(...L.map(a => a.n)); if(L.some(a => r.ahora - a.t < 600)) avTono(); avBanner(L); admCarga(true); }   // lo de hace rato (app cerrada) solo se muestra
      else AVS.ult = ult;
      avGuarda({ ult:AVS.ult });
    }
  }catch(e){}
  AVS.busy = false;
}
setInterval(() => { if(S.adm && !document.hidden) avPoll(); }, 60000);
document.addEventListener("visibilitychange", () => { if(!document.hidden && S.adm && Date.now() - AVS.t > 20000) avPoll(); });
if("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => {
  const d = e.data || {};
  if(d.ntxAviso) avPoll();
  if(d.ntxIr === "admin"){ if(location.hash !== "#admin") location.hash = "#admin"; else admCarga(true); }
});

/* notificaciones push en este teléfono */
const avB64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while(s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const avAB64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const avReg = () => navigator.serviceWorker.register("sw.js?u=" + encodeURIComponent(SCRIPT_URL));
async function avEstado(){
  if(!avPuedePush()){ AVS.on = false; AVS.perm = "no"; return; }
  AVS.perm = Notification.permission;
  try{ const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); AVS.on = !!sub && AVS.perm === "granted"; }
  catch(e){ AVS.on = false; }
}
async function avActiva(){
  if(!avPuedePush()){ AVS.msg = avIos() && !avInstalada() ? "En iPhone primero agrega el portal a la pantalla de inicio (Compartir › Agregar a inicio) y ábrelo desde ese ícono." : "Este navegador no acepta notificaciones. Abre el portal en Chrome."; admRender(); return; }
  AVS.busy = true; AVS.msg = "Activando…"; admRender(); avAudio();
  try{
    const p = await Notification.requestPermission();
    if(p !== "granted"){ AVS.msg = p === "denied" ? "El teléfono tiene bloqueadas las notificaciones del portal: actívalas en los ajustes de la app (Notificaciones) y vuelve a tocar el botón." : "No se activó: hay que tocar «Permitir»."; return; }
    await avReg(); const reg = await navigator.serviceWorker.ready;
    let k = null; try{ k = await admSrv("avclave"); }catch(_){ throw new SyntaxError("sin receptor"); }   // sin la versión nueva del receptor, Google responde una página y Safari dice «Load failed» if(!k || k.estado !== "ok") throw new Error((k && k.msg) || "El receptor todavía no tiene los avisos instalados.");
    let sub = await reg.pushManager.getSubscription();
    const clave = avB64u(k.clave), igual = sub && sub.options && sub.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).join() === clave.join();
    if(sub && !igual){ try{ await sub.unsubscribe(); }catch(_){ } sub = null; }
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:clave });
    const r = await admSrv("avsub", { s:avAB64u(JSON.stringify({ endpoint:sub.endpoint, ua:(navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "" })) });
    if(!r || r.estado !== "ok") throw new Error((r && r.msg) || "El receptor no guardó este teléfono.");
    avGuarda({ e:r.e, alta:Date.now() }); AVS.msg = "Listo: este teléfono recibe los avisos. Toca «Probar» para oír cómo suenan.";
  }catch(e){ AVS.msg = e instanceof SyntaxError ? "Falta instalar los avisos en Apps Script (archivo «avisos» y versión nueva)." : "No se pudo activar: " + (e && e.message || e); }
  finally{ AVS.busy = false; await avEstado(); admRender(); }
}
async function avApaga(){
  AVS.busy = true; admRender();
  try{ const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription();
    if(sub){ await sub.unsubscribe(); } const e = avLee().e; if(e) await admSrv("avbaja", { e }); AVS.msg = "Avisos apagados en este teléfono."; }
  catch(e){ AVS.msg = "No se pudo apagar: " + (e && e.message || e); }
  AVS.busy = false; await avEstado(); admRender();
}
async function avPrueba(){
  avTono(); AVS.msg = "Mandando la prueba…"; admRender();
  try{ const r = await admSrv("avprueba"); AVS.msg = r && r.estado === "ok" ? (r.n ? "Prueba enviada a " + r.n + (r.n === 1 ? " teléfono" : " teléfonos") + ". Si la app está abierta solo suena aquí; ciérrala para ver la notificación." : "Prueba enviada, pero ningún teléfono tiene los avisos activados.") : "No se pudo: " + ((r && r.msg) || "sin respuesta"); }
  catch(e){ AVS.msg = "Sin conexión."; }
  admRender();
}
/* al abrir la sesión de administración: mantener vivo el registro (el teléfono puede cambiar su dirección de push) */
async function avArranca(){
  if(!S.adm || AVS.arr) return; AVS.arr = true; await avEstado(); avPoll();
  if(AVS.on){ try{ await avReg(); const a = avLee(); if(!a.alta || Date.now() - a.alta > 3 * 864e5){ const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if(sub){ const r = await admSrv("avsub", { s:avAB64u(JSON.stringify({ endpoint:sub.endpoint, ua:navigator.platform || "" })) }); if(r && r.estado === "ok") avGuarda({ e:r.e, alta:Date.now() }); } } }catch(e){} }
  if(VISTA === "admin") admRender();
}
setInterval(() => { if(S.adm && !AVS.arr) avArranca(); }, 3000);

/* cabecera de ADMIN: estado de los avisos en este teléfono */
function avBarra(){
  const est = AVS.on ? `<span class="avd on"></span><span><b>Avisos activados</b></span>`
    : AVS.perm === "denied" ? `<span class="avd off"></span><span><b>Avisos bloqueados</b><small>Actívalos en los ajustes del teléfono › Notificaciones del portal.</small></span>`
    : `<span class="avd"></span><span><b>Avisos apagados</b><small>Activa los avisos para enterarte sin abrir ADMIN.</small></span>`;
  const bt = AVS.on ? `<button class="mini" data-av="prueba"${AVS.busy ? " disabled" : ""}>Probar</button><button class="mini" data-av="apaga"${AVS.busy ? " disabled" : ""}>Apagar</button>`
    : `<button class="mini avon" data-av="activa"${AVS.busy ? " disabled" : ""}>Activar avisos en este teléfono</button>`;
  return `<div class="avb${AVS.on && !AVS.msg ? " fina" : ""}"><div class="avt">${est}</div><div class="avx">${bt}</div>${AVS.msg ? `<p class="avm">${esc(AVS.msg)}</p>` : ""}</div>`;
}
const _avAdmRender = admRender;
admRender = function(){
  _avAdmRender();
  const el = $("vCob"); if(!el || !S.adm || VISTA !== "admin" || !el.querySelector('[data-ad="tab"]') || el.querySelector(".avb")) return;
  el.insertAdjacentHTML("afterbegin", avBarra());
};
$("vCob").addEventListener("click", e => {
  const a = e.target.closest("[data-av]"); if(!a || VISTA !== "admin") return;
  const k = a.dataset.av; if(k === "activa") avActiva(); else if(k === "apaga") avApaga(); else if(k === "prueba") avPrueba();
});
/*FIN-AVISOS*/
