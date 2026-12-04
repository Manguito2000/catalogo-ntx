/*FASE1*/
/* Fase 1 del dictamen de diseño (3 dic 2026). Se aplica al final con aplicar_fase1.py.
   1) Una sola navegación: pestañas abajo (Catálogo · Pedidos · Cobros · Admin), regreso siempre arriba a la izquierda,
      perfil (con «Cerrar sesión») arriba a la derecha y el botón atrás del teléfono también en las subpantallas de Cobros y Admin.
   2) Búsqueda en todo el catálogo, con los resultados agrupados por línea.
   3) El pedido se envía dentro de la app (sin abrir pestaña), con su número al instante; sin señal queda guardado y se envía solo.
   4) «Pedidos» muestra el recorrido real de cada pedido: recibido → pedido SO → nota NE → cobrada (receptor: ?a=misped).
   Si el receptor todavía no tiene la versión nueva (pedidos_apps_script.gs del 3 dic), el envío sigue como antes (pestaña). */
const F1 = { d:0, v:null, ign:false, pop:false, desdeCat:false, last:null, catUlt:"catalogo" };
const F1_TIT = { catalogo:"", pedido:"Pedido", enviados:"Pedidos", cobros:"Cobros", admin:"Admin" };
const f1Tab = v => v === "enviados" ? "mis" : v === "cobros" ? "cob" : v === "admin" ? "adm" : "cat";
const LSV2 = "ntx-rcv2";
S.rcv2 = (() => { try{ return localStorage.getItem(LSV2) === "1"; }catch(e){ return false; } })();

/* ---------- cabecera e historial ---------- */
function f1BackEl(){
  if(VISTA !== "cobros" && VISTA !== "admin") return null;
  const v = $("vCob"); if(!v) return null;
  return [...v.querySelectorAll("button.txt")].find(b => /^‹/.test(b.textContent.trim())) || v.querySelector('[data-cb="listo"]');
}
function f1Lbl(b){
  if(b.dataset.cb === "listo") return F1_TIT[VISTA] || "Atrás";
  let t = b.textContent.replace(/^‹\s*/, "").trim().replace(/^Volver a /i, "");
  if(/^Volver$/i.test(t) || t.length > 22) t = F1_TIT[VISTA] || "Atrás";
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const f1Sucio = () => !!((typeof CB !== "undefined") && ((CB.nota && !CB.ok && ["ef", "us", "ze", "mp", "bs", "bsb", "rf", "nv"].some(k => String((CB.f || {})[k] || "").trim())) || (CB.fac && String(CB.facTxt || "").trim())));
function f1Sync(){
  const v = VISTA || "catalogo", hb = $("hBack"), t = $("ttl"); if(!hb || !t) return;
  if(v === "pedido" && F1.last === "catalogo") F1.desdeCat = true; else if(v !== "pedido") F1.desdeCat = false;
  if(v === "catalogo" || v === "pedido") F1.catUlt = v;
  F1.last = v;
  const b = f1BackEl(), sub = !!b;
  if(b && b.dataset.cb !== "listo") b.classList.add("oc");
  t.hidden = v === "catalogo" || (sub && v !== "pedido"); if(v !== "catalogo") t.textContent = F1_TIT[v] || "";
  if(v === "pedido"){ hb.hidden = false; $("hBackT").textContent = "Catálogo"; }
  else if(sub){ hb.hidden = false; $("hBackT").textContent = f1Lbl(b); }
  else hb.hidden = true;
  /* subpantalla nueva: una entrada en el historial para que el botón atrás del teléfono la cierre */
  if(sub && F1.d === 0){ try{ history.pushState({ ntxSub:1 }, ""); }catch(e){} F1.d = 1; F1.v = v; }
  else if(!sub && F1.d === 1){ if(F1.v === v && !F1.pop){ F1.ign = true; try{ history.back(); }catch(e){ F1.ign = false; } } F1.d = 0; }
  const pb = $("btnPerfil"); if(pb){ pb.hidden = S.rol !== "vendedor"; const n = (S.yo && S.yo.nombre || "").trim(); $("pfI").textContent = n ? n.charAt(0).toUpperCase() : "·"; }
}
window.addEventListener("popstate", e => {
  if(F1.ign){ F1.ign = false; return; }
  if(F1.d !== 1 || (e.state && e.state.ntxSub)) return;
  const b = f1BackEl();
  if(!b || VISTA !== F1.v){ F1.d = 0; return; }
  if(f1Sucio() && !confirm("¿Salir sin guardar? Se pierde lo que escribiste.")){ try{ history.pushState({ ntxSub:1 }, ""); }catch(_){} return; }
  F1.d = 0; F1.pop = true; try{ b.click(); }finally{ F1.pop = false; }
  setTimeout(f1Sync, 0);
});
window.addEventListener("hashchange", () => f1Sync());
$("hBack").addEventListener("click", () => {
  if(VISTA === "pedido"){ if(F1.desdeCat) history.back(); else go("catalogo"); return; }
  if(F1.d === 1){ history.back(); return; }
  const b = f1BackEl(); if(b) b.click();
});
new MutationObserver(() => f1Sync()).observe($("vCob"), { childList:true });
const _f1Route = route;
route = function(){ _f1Route(); f1Sync(); };

/* ---------- barra inferior: Catálogo · Pedidos · Cobros · (Admin) ---------- */
const _f1CobNav = cobNav;
cobNav = function(v){
  _f1CobNav(v);
  const ad = S.rol === "vendedor" && !!S.adm, t = f1Tab(v); $("nav").classList.remove("n3"); $("nav").classList.toggle("n4", ad);
  [["navPed", "cat"], ["navMis", "mis"], ["navCob", "cob"], ["navAdm", "adm"]].forEach(([id, k]) => { const b = $(id); if(b) b.setAttribute("aria-current", t === k ? "page" : "false"); });
};
$("nav").addEventListener("click", e => {
  const b = e.target.closest("[data-nav]"); if(!b) return; const k = b.dataset.nav;
  if(k === "ped"){ e.stopImmediatePropagation();
    if(VISTA === "catalogo") window.scrollTo(0, 0); else if(VISTA === "pedido") go("catalogo"); else go(F1.catUlt === "pedido" && cartLines().length ? "pedido" : "catalogo"); }
  else if(k === "mis"){ e.stopImmediatePropagation(); S.hdel = null;
    if(VISTA === "enviados") window.scrollTo(0, 0); else { if(!S.envTab) S.envTab = "enviados"; go("enviados"); } pedEstados(); }
}, true);
const _f1Marca = marcaEspera;
marcaEspera = function(){ _f1Marca(); const b = $("misN"); if(!b) return;
  const n = (S.espera || []).length + (S.pedidos || []).filter(o => o.estado === "cola" && o.ref).length; b.hidden = !n; b.textContent = n; };

/* ---------- perfil: sesión, datos y «Cerrar sesión» (lejos de lo que más se toca) ---------- */
function f1Perfil(abre){
  const h = $("pfH"); if(!abre){ h.hidden = true; const s = $("pfSalir"); s.classList.remove("sure"); s.textContent = "Cerrar sesión"; return; }
  $("pfT").textContent = (S.yo && S.yo.nombre) || "Sesión";
  const f = [], d = S.fecha ? new Date(S.fecha) : null;
  if(d && !isNaN(d)) f.push(["Precios y stock al", d.toLocaleString("es-VE", { weekday:"short", day:"numeric", month:"short", hour:"numeric", minute:"2-digit" })]);
  const pc = (S.pedidos || []).filter(o => o.estado === "cola" && o.ref).length; if(pc) f.push(["Pedidos sin enviar", pc + " (se envían solos)"]);
  try{ const cc = (CB.cola || []).filter(o => o.est === "cola").length; if(cc) f.push(["Cobros sin enviar", cc + " (se envían solos)"]); }catch(e){}
  if(window.NTX_PEXP) f.push(["Sin señal, abre hasta", new Date(window.NTX_PEXP).toLocaleString("es-VE", { weekday:"short", day:"numeric", month:"short", hour:"numeric", minute:"2-digit" })]);
  $("pfF").innerHTML = f.map(([a, b]) => `<div class="fil"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("");
  h.hidden = false; $("pfX").focus();
}
$("btnPerfil").addEventListener("click", () => f1Perfil(true));
$("pfX").addEventListener("click", () => f1Perfil(false));
$("pfH").addEventListener("click", e => { if(e.target === $("pfH")) f1Perfil(false); });
document.addEventListener("keydown", e => { if(e.key === "Escape" && !$("pfH").hidden) f1Perfil(false); });
{ let t = null; $("pfSalir").addEventListener("click", () => {
  const s = $("pfSalir");
  if(!s.classList.contains("sure")){ s.classList.add("sure"); s.textContent = "Toca otra vez para cerrar sesión"; clearTimeout(t); t = setTimeout(() => { s.classList.remove("sure"); s.textContent = "Cerrar sesión"; }, 4000); return; }
  try{ localStorage.removeItem(LSC); }catch(_){}
  Promise.resolve(window.NTX_PASE_BORRA ? window.NTX_PASE_BORRA() : null).catch(() => {}).finally(() => location.replace(location.pathname)); }); }

/* ---------- abierta sin señal (la portada abrió con la llave guardada): se avisa junto a la hora de los datos ---------- */
const _f1DataMsg = dataMsg;
dataMsg = function(){ _f1DataMsg(); const f = $("dfe"); if(f && window.NTX_SIN_SENAL && !f.hidden && navigator.onLine === false){ f.textContent = "Sin señal · " + f.textContent.replace(/^Sin señal · /, ""); f.classList.add("vieja"); } };
window.addEventListener("online", () => { try{ dataMsg(); }catch(e){} });
/* (arreglo de la Fase 0) la hora de los datos no salía con el portal de vendedores: dataMsg solo se llamaba en el modo viejo */
const _f1Unlock = unlock;
unlock = async function(code){ const r = await _f1Unlock(code); if(r) try{ dataMsg(); }catch(e){} return r; };

/* ---------- búsqueda en todo el catálogo ---------- */
const f1Busca = () => norm(S.q).split(/\s+/).filter(Boolean);
filtered = function(){
  const w = f1Busca();
  if(!w.length) return ITEMS.filter(i => i.l === S.linea && (!S.brand || i.b.includes(S.brand)) && (!S.onlyStock || i.n || (stock(i.c) || 0) > 0));
  const ord = Object.fromEntries(LINEAS.map((l, k) => [l.id, k]));
  return ITEMS.map((i, k) => [i, k]).filter(([i]) => w.every(x => i.k.includes(x)) && (!S.onlyStock || i.n || (stock(i.c) || 0) > 0))
    .sort((a, b) => (ord[a[0].l] - ord[b[0].l]) || a[1] - b[1]).map(x => x[0]);
};
enOtras = function(){ return ""; };
renderGrid = function(){
  const qx = $("qx"); if(qx) qx.hidden = !S.q;
  const L = filtered(), busca = f1Busca().length > 0; let h = "", fam = null, ln = null;
  const grouped = !busca && !S.brand;
  for(const i of L){
    if(busca && i.l !== ln){ ln = i.l; const n = L.filter(x => x.l === i.l).length; h += `<h2 class="fam bs">${esc(LIN[i.l].n)} <small class="num">· ${n}</small></h2>`; }
    else if(grouped && i.f && i.f !== fam){ fam = i.f; h += `<h2 class="fam bs">${esc(fam)}</h2>`; }
    h += cardHtml(i);
  }
  const lv = LIN[S.linea], tot = ITEMS.filter(i => i.l === S.linea).length;
  $("grid").innerHTML = h || (busca ? `<div class="empty">Nada en el catálogo coincide con «${esc(S.q.trim())}».<br>Prueba con otro código, marca o modelo.</div>` : `<div class="empty">Nada en ${lv.n} coincide con el filtro.</div>`);
  $("cnt").textContent = busca ? `${L.length} ${L.length === 1 ? "resultado" : "resultados"} en todo el catálogo` : L.length === tot ? `${tot} ${lv.u2}` : `${L.length} de ${tot} ${lv.u2}`;
};
const _f1SetLinea = setLinea;
setLinea = function(id, q){ if(q == null && S.q){ S.q = ""; $("q").value = ""; POSQ = null; } _f1SetLinea(id, q); };

/* ---------- envío dentro de la app y cola sin señal ---------- */
const pedGuarda = () => { try{ localStorage.setItem(LSE, JSON.stringify(S.pedidos || [])); }catch(e){} marcaEspera(); };
const _f1SendCtl = sendCtl;
sendCtl = function(can){ if(!S.rcv2) return _f1SendCtl(can);
  return `<button class="send" id="sendA" data-act="enviar2"${can ? "" : " disabled"}>Enviar ${S.tipo === "presupuesto" ? "presupuesto" : "pedido"}</button>`; };
const _f1SendHint = sendHint;
sendHint = function(){ const h = _f1SendHint(); return S.rcv2 && /^Al enviar se abre/.test(h) ? "Al enviar, el pedido llega a administración y aquí mismo ves su número. Sin señal, queda guardado y se envía solo." : h; };
document.addEventListener("input", () => { if(!S.rcv2) return; const x = $("sendA"); if(x && x.tagName === "BUTTON") x.disabled = !canSend(); });
async function f1Manda(o){
  let j = null;
  try{ const r = await fetch(SCRIPT_URL + "?p=" + o.ref + "&fmt=json", { cache:"no-store", redirect:"follow" }); j = JSON.parse(await r.text()); }
  catch(e){ return { e:"local" }; }                                              // sin señal (o el servidor no respondió): queda en cola
  if(j && (j.estado === "holded" || j.estado === "cola" || j.estado === "revisar")){
    o.estado = "srv"; o.sv = { est:j.estado, doc:j.doc || "", total:Number(j.total) || o.total, obs:j.estado === "revisar" ? String(j.obs || "") : "" }; delete o.ref; pedGuarda();
    return { e:j.estado, doc:j.doc || "", total:Number(j.total) || o.total, obs:String(j.obs || "") };
  }
  o.estado = "error"; o.err = (j && j.msg) || "El servidor no aceptó el pedido."; pedGuarda();
  return { e:"error", msg:o.err };
}
async function f1Envia(){
  if(!canSend() || S.sending) return;
  const o = buildOrder(); o.ref = ref(o); o.rif = !!(o.cliente && o.cliente.nuevo && !o.cliente.existe && RIF); rifEncola(o);
  o.estado = "cola"; o.v2 = 1;
  S.pedidos = [o, ...(S.pedidos || []).filter(x => x.id !== o.id)].slice(0, 80); pedGuarda();
  S.enviado = o; S.envRes = { e:"enviando" }; S.cart = {}; S.nota = ""; S.ff = false; S.ffc = ""; S.cliente = null; S.cq = ""; S.desc = { modo:"no", pct:10 }; S.quit = []; S.ajus = []; S.err = "";
  save(); renderGrid(); renderBar(); renderPed(); window.scrollTo(0, 0);
  const r = await f1Manda(o); S.envRes = r;
  if(S.enviado && S.enviado.id === o.id && VISTA === "pedido") renderPed();
  if(VISTA === "enviados") renderEnv();
  if(r.e !== "local") setTimeout(pedEstados, 4000);
}
let f1Flushing = false;
async function f1Flush(){
  if(f1Flushing || !S.rcv2 || !SCRIPT_URL) return;
  const q = (S.pedidos || []).filter(o => o.estado === "cola" && o.ref).reverse(); if(!q.length) return; f1Flushing = true;
  try{ for(const o of q){ const r = await f1Manda(o); if(r.e === "local") break;
    if(S.enviado && S.enviado.id === o.id){ S.envRes = r; if(VISTA === "pedido") renderPed(); } } }
  finally{ f1Flushing = false; }
  marcaEspera(); if(VISTA === "enviados") renderEnv();
}
window.addEventListener("online", () => setTimeout(f1Flush, 1500));
setInterval(f1Flush, 60000);
const _f1RenderPed = renderPed;
renderPed = function(){
  if(!(S.enviado && S.enviado.v2)){ _f1RenderPed(); return; }
  const o = S.enviado, r = S.envRes || {}, tp = o.tipo === "presupuesto" ? "Presupuesto" : "Pedido", tl = tp.toLowerCase();
  const res = `${esc(cname(o.cliente))} · ${o.unidades} ${o.unidades === 1 ? "pieza" : "piezas"} · ${money(r.total || o.total)}`;
  let box = "";
  if(r.e === "enviando") box = `<div class="okb"><b>Enviando ${tl}…</b>${res}</div>`;
  else if(r.e === "holded") box = `<div class="okb"><b>${tp} recibido · ${esc(r.doc)}</b>${res}\nYa está en el sistema. Su avance lo ves en la pestaña Pedidos.</div>`;
  else if(r.e === "cola") box = `<div class="okb"><b>${tp} recibido</b>${res}\nEntra al sistema en unos minutos. Su número aparece en la pestaña Pedidos.</div>`;
  else if(r.e === "revisar") box = `<div class="okb"><b>${tp} recibido</b>${res}</div><div class="msg"><b>Tiene un detalle:</b> ${esc(r.obs || "")}\nAdministración ya lo ve. Si hace falta, corrígelo en el catálogo y envíalo de nuevo.</div>`;
  else if(r.e === "local") box = `<div class="msg"><b>Sin señal.</b> El ${tl} de ${res} quedó guardado en este teléfono y se envía solo al volver la conexión. Puedes seguir trabajando.</div>`;
  else box = `<div class="msg"><b>No se pudo enviar.</b> ${esc(r.msg || "")}\nEnvíalo por WhatsApp con el botón de abajo.</div><a class="ghost" href="${esc(waHref(o))}" target="_blank" rel="noopener">Enviar por WhatsApp</a>`;
  $("vPed").innerHTML = `<div class="envres">${box}<button class="send" data-act="nuevo">Hacer otro pedido</button><button class="ghost" data-act="verped">Ver mis pedidos</button></div>`;
};
document.addEventListener("click", e => {
  const a = e.target.closest("[data-act]"); if(!a) return;
  if(a.dataset.act === "enviar2"){ e.preventDefault(); f1Envia(); }
  else if(a.dataset.act === "verped"){ S.enviado = null; S.envRes = null; S.envTab = "enviados"; go("enviados"); pedEstados(); }
});

/* ---------- estado de los pedidos (pestaña Pedidos) ---------- */
async function pedEstados(){
  if(!SCRIPT_URL || S.rol !== "vendedor" || S.misBusy) return; S.misBusy = true;
  let r = null; try{ r = await cbSrv("misped"); }catch(e){ S.misErr = true; }
  S.misBusy = false;
  if(r && r.estado === "ok" && Array.isArray(r.ped)){
    if(!S.rcv2){ S.rcv2 = true; try{ localStorage.setItem(LSV2, "1"); }catch(e){} if(VISTA === "pedido" && !S.enviado) renderPed(); }
    S.misSrv = r.ped; S.misT = Date.now(); S.misErr = false; f1Flush();
  } else if(r) S.misErr = true;
  if(VISTA === "enviados" && !(document.activeElement && document.activeElement.matches("input,textarea"))) renderEnv();
}
const f1Lin = t => String(t || "").split(/,\s*/).filter(Boolean).map(x => x.replace(/^(\d+)\s+/, "$1 × ")).join(" · ");
function pedLista(){
  const L = [], vistos = new Set(), mios = (S.pedidos || []).filter(o => !o.por || !S.yo || !o.por.id || o.por.id === S.yo.id);
  (S.misSrv || []).forEach(x => { const o = mios.find(y => y.id === x.id); vistos.add(x.id);
    L.push({ id:x.id, t:x.ts * 1000, cli:o ? cname(o.cliente) : x.cliente, tipo:x.tipo || (o && o.tipo) || "pedido", tarifa:(o && o.tarifa) || String(x.tarifa || "").toLowerCase(),
      lin:o ? (o.lineas || []).map(l => `${l.q} × ${l.c}`).join(" · ") : f1Lin(x.lin), nota:(o && o.nota) || "", total:x.total || (o && o.total) || 0, est:x.est, doc:x.doc, obs:x.obs, ne:x.nota }); });
  mios.forEach(o => { if(vistos.has(o.id)) return;
    L.push({ id:o.id, t:Date.parse(o.creado), cli:cname(o.cliente), tipo:o.tipo, tarifa:o.tarifa, lin:(o.lineas || []).map(l => `${l.q} × ${l.c}`).join(" · "), nota:o.nota || "", total:o.total || 0,
      est:o.estado === "cola" && o.ref ? "local" : o.estado === "error" ? "error" : o.sv ? o.sv.est : "enviado", doc:o.sv ? o.sv.doc : "", obs:o.sv ? o.sv.obs : (o.err || ""), ne:"" }); });
  return L.filter(x => !(Date.now() - x.t > 30 * 864e5)).sort((a, b) => b.t - a.t);
}
function pedEst(x){
  const tp = x.tipo === "presupuesto" ? "Presupuesto" : "Pedido";
  const n = x.ne && Array.isArray(S.nt) ? S.nt.find(r => r[1] === x.ne) : null, cobrada = !!(n && n[7] < 0.01);
  if(x.est === "local") return { chip:`<span class="st no">Sin enviar</span>`, p:0, det:"Sin señal: se envía solo al volver la conexión." };
  if(x.est === "error") return { chip:`<span class="st dif">No enviado</span>`, p:0, det:x.obs || "Envíalo de nuevo o por WhatsApp." };
  if(x.est === "enviado") return { chip:`<span class="st env">Enviado</span>`, p:1, det:"" };
  if(x.est === "cola") return { chip:`<span class="st no">Recibido</span>`, p:1, det:"Entra al sistema en unos minutos." };
  if(x.est === "revisar") return { chip:`<span class="st low">Por revisar</span>`, p:1, det:"Administración lo revisa" + (x.obs ? ": " + x.obs : ".") };
  if(x.ne && cobrada) return { chip:`<span class="st ok">Cobrada · ${esc(x.ne)}</span>`, p:4, det:"" };
  if(x.ne) return { chip:`<span class="st ok">Nota ${esc(x.ne)}</span>`, p:3, det:n ? "Por cobrar " + (n[11] != null ? money(n[11]) + " BCV" : money(n[7])) : "" };
  return { chip:`<span class="st az">${tp} ${esc(x.doc)}</span>`, p:2, det:"" };
}
const _f1RenderEnv = renderEnv;
renderEnv = function(){
  const el = $("vEnv"); if(!S.espera) cargaEspera(); if(!S.envTab) S.envTab = "enviados";
  const ne = (S.espera || []).length;
  let h = `<div class="seg tabs" role="group" aria-label="Pedidos">${[["enviados", "Enviados"], ["espera", "En espera" + (ne ? " (" + ne + ")" : "")]].map(([k, l]) => `<button data-envtab="${k}" aria-pressed="${S.envTab === k}">${l}</button>`).join("")}</div>`;
  if(S.envTab === "espera"){ el.innerHTML = h + renderEspera(); return; }
  const L = pedLista();
  if(!L.length) h += `<div class="box"><p class="hint">${S.misT || S.misErr ? "Aún no tienes pedidos en los últimos 30 días. Los que envíes aparecen aquí con su avance: recibido, pedido, nota y cobrada." : "Consultando tus pedidos…"}</p></div>`;
  else h += L.map(x => { const s = pedEst(x), d = new Date(x.t), tp = x.tipo === "presupuesto" ? "Presupuesto" : "Pedido";
    const pasos = ["Recibido", x.doc ? esc(x.doc) : tp, x.ne ? esc(x.ne) : "Nota", "Cobrada"].map((t, k) => `<span class="${s.p > k ? "si" : "no"}">${t}</span>`).join("<i>›</i>");
    return `<article class="od"><div class="h"><b>${esc(x.cli)}</b>${s.chip}</div>
      <div class="i num">${isNaN(d) ? "" : d.toLocaleString("es-VE", { day:"2-digit", month:"short", hour:"numeric", minute:"2-digit" })} · ${tp}${x.tarifa ? " · tarifa " + esc(TNAME[x.tarifa] || x.tarifa.toUpperCase()) : ""}</div>
      ${x.lin ? `<div class="i num">${esc(x.lin)}</div>` : ""}${x.nota ? `<div class="i">Nota: ${esc(x.nota)}</div>` : ""}
      ${s.p > 0 ? `<div class="pst" aria-label="Avance">${pasos}</div>` : ""}${s.det ? `<div class="pdet">${esc(s.det)}</div>` : ""}
      <div class="f"><span class="pr bs num">${money(x.total || 0)}</span></div></article>`; }).join("");
  h += `<p class="hint">${S.misT ? "Estados al " + esc(new Date(S.misT).toLocaleTimeString("es-VE", { hour:"numeric", minute:"2-digit" })) + " · Jala hacia abajo para actualizar." : S.misErr ? "Sin conexión: se muestra lo guardado en este teléfono." : ""}</p>`;
  el.innerHTML = h;
};
const _f1Ptr = ptrRefresca;
ptrRefresca = async function(){ const p = VISTA === "enviados" ? pedEstados() : null; await _f1Ptr(); if(p) await p; };
setTimeout(() => { pedEstados(); }, 3500);
setInterval(() => { if(VISTA === "enviados" && !document.hidden) pedEstados(); }, 120000);
document.addEventListener("visibilitychange", () => { if(!document.hidden && VISTA === "enviados") pedEstados(); });
/*FIN-FASE1*/
