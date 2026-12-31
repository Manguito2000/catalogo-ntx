// Prueba de los avisos de la página (bloque /*AVISOS*/ de fuente/app.js) y avisos_apps_script.gs (receptor) con dobles mínimos.
const fs = require("fs"), vm = require("vm"), path = require("path"), crypto = require("crypto");
let ok = 0, mal = 0; const si = (n, c) => { c ? ok++ : mal++; if(!c) console.log("FALLA", n); };
(async () => {
  // ---------- página ----------
  const els = {}, mk = id => els[id] || (els[id] = { id, innerHTML:"", className:"", children:[], dataset:{}, setAttribute(){}, addEventListener(t, f){ this.l = f; },
    insertAdjacentHTML(w, s){ this.innerHTML = s + this.innerHTML; }, querySelector(sel){ return sel === '[data-ad="tab"]' ? (/data-ad="tab"/.test(this.innerHTML) ? {} : null) : sel === ".avb" ? (/class="avb/.test(this.innerHTML) ? {} : null) : null; } });
  const store = {}, llamadas = [], sonidos = []; let resp = { estado:"ok", ahora:1000, sec:0, av:[] };
  const ctx = { console, JSON, Math, Date, Number, String, Array, Object, RegExp, Promise, setTimeout:() => 0, clearTimeout(){}, setInterval:() => 0, encodeURIComponent, unescape, btoa:s => Buffer.from(s, "binary").toString("base64"), atob:s => Buffer.from(s, "base64").toString("binary"), Uint8Array,
    document:{ addEventListener(){}, hidden:false, createElement:() => mk("nuevo"), body:{ appendChild(e){ els.avBan = e; } } }, navigator:{ userAgent:"Android", platform:"Linux" }, window:{}, location:{ hash:"" },
    localStorage:{ getItem:k => k in store ? store[k] : null, setItem:(k, v) => { store[k] = String(v); } },
    S:{ adm:"K" }, AD:{ tab:"hoy" }, NI: new Proxy({}, { get: () => "" }), VISTA:"admin", SCRIPT_URL:"https://x/exec", $:mk, esc:x => String(x),
    admSrv:async (a, ex) => { llamadas.push([a, ex]); return resp; }, admCarga:f => llamadas.push(["carga", f]),
    admRender(){ mk("vCob").innerHTML = '<div><button data-ad="tab"></button></div>'; } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(require("../fuente_bloque.js")("/*AVISOS*/", "/*FIN-AVISOS*/") + ";globalThis.X={AVS,avPoll,avBarra,setTono:f=>{avTono=f}};", ctx);
  vm.runInContext("avTono = () => globalThis.__son = (globalThis.__son||0)+1;", ctx);
  await ctx.X.avPoll(); si("primera vez: no suena", ctx.X.AVS.ult === 0 && !ctx.__son && JSON.parse(store["ntx-av"]).ult === 0);
  resp = { estado:"ok", ahora:1300, sec:2, av:[{ n:1, t:1200, ti:"Pedido nuevo · Elías", tx:"TALLER X · $10.00" }, { n:2, t:1250, ti:"Cobro de Gabriel", tx:"Y" }] };
  await ctx.X.avPoll(); si("nuevo: suena", ctx.__son === 1); si("nuevo: banner", /2 novedades · Cobro de Gabriel/.test(els.avBan.innerHTML) && els.avBan.className === "on"); si("nuevo: refresca ADMIN", llamadas.some(x => x[0] === "carga" && x[1] === true));
  si("pide desde el último", llamadas.filter(x => x[0] === "avlist").pop()[1].d === 0); si("ult avanza", ctx.X.AVS.ult === 2);
  resp = { estado:"ok", ahora:5000, sec:3, av:[{ n:3, t:1300, ti:"Viejo", tx:"" }] }; await ctx.X.avPoll(); si("viejo (app cerrada): no suena", ctx.__son === 1 && /Viejo/.test(els.avBan.innerHTML));
  ctx.admRender(); si("barra en ADMIN", /Avisos apagados/.test(mk("vCob").innerHTML) && /data-av="activa"/.test(mk("vCob").innerHTML));
  ctx.X.AVS.on = true; ctx.admRender(); si("barra activada fina", /avb fina/.test(mk("vCob").innerHTML) && /data-av="prueba"/.test(mk("vCob").innerHTML));
  ctx.VISTA = "cobros"; ctx.admRender(); si("fuera de ADMIN no pinta", !/avb/.test(mk("vCob").innerHTML));

  // ---------- cada aviso abre su pantalla (23 dic 2026) ----------
  const swTxt = fs.readFileSync(path.join(__dirname, "../../fuente/sw.js"), "utf8"), apTxt = fs.readFileSync(path.join(__dirname, "../../fuente/app.js"), "utf8"), fnD = s => (/function avDest\(ti\)\{[\s\S]*?"hoy"; \}\n/.exec(s) || [""])[0];
  si("destino: app.js y sw.js iguales", fnD(swTxt) && fnD(swTxt) === fnD(apTxt)); const dest = vm.runInNewContext("(" + fnD(swTxt).trim() + ")");
  Object.entries({ "Cobro de Gabriel":"cob", "Descuento de contado por aprobar · Elías":"cob", "Elías avisa una diferencia":"cob", "Elías te entregó una pieza":"dev", "Pedido nuevo · Randy":"ped", "Pedido por revisar · Randy":"ped", "Pedido anulado · Gabriel":"ped", "Presupuesto nuevo · Elías":"pre",
    "Stock por corregir · NE4262":"ped", "Factura fiscal pedida · Natasha":"fac", "Comprobante de retención · Elías":"ret", "Garantía por aprobar · Elías":"dev", "Devolución por aprobar · Elías":"dev", "No alcanza · NE1":"cam", "Tu pedido está listo para retirar":"desp", "Diferencia de inventario · MT1":"dif", "Elías pide entrar desde otro dispositivo":"eq", "Precios y stock atrasados":"hoy", "Aviso al equipo: Cobro de X":"eq" })
    .forEach(([k, v]) => si("destino: " + k + " → " + dest(k), dest(k) === v));
  const oy = {}, notas = [], msgs = [], abiertas = [], guard = {}; let ventanas = [], avs = [];
  const sw = { self:{ location:{ href:"https://x/sw.js?u=https%3A%2F%2Fr%2Fexec", origin:"https://x" }, navigator:{ userAgent:"iPhone" }, addEventListener:(k, f) => { (oy[k] = oy[k] || []).push(f); }, clients:{ matchAll:async () => ventanas, openWindow:async u => abiertas.push(u) },
      registration:{ scope:"https://x/", pushManager:{ getSubscription:async () => ({ endpoint:"e" }) }, showNotification:async (ti, o) => notas.push([ti, o]) } }, crypto:crypto.webcrypto, TextEncoder, URL, Response, console, setTimeout,
    fetch:async () => ({ text:async () => JSON.stringify({ estado:"ok", av:avs }) }), caches:{ open:async n => ({ put:async (k, r) => { guard[n + k] = await r.text(); } }) } };
  vm.runInNewContext(swTxt, sw); const lanza = async (k, e) => { let p; oy[k].forEach(f => f(Object.assign({ waitUntil:x => { p = x; } }, e))); await p; };
  avs = [{ ti:"Pedido nuevo · Elías", tx:"TALLER · SO260040" }, { ti:"Cobro de Gabriel", tx:"A · NE1 (G-0001)" }, { ti:"Cobro de Elías", tx:"B · NE2 (E-0002)" }]; await lanza("push", {});
  si("push: una notificación por pantalla", notas.length === 2 && notas[0][1].data.va.t === "ped" && notas[1][1].data.va.t === "cob" && /^2 novedades/.test(notas[1][0]) && notas[0][1].tag !== notas[1][1].tag);
  await lanza("notificationclick", { notification:{ close(){}, data:notas[0][1].data } }); si("toque con la app cerrada: abre y deja el destino", abiertas[0] === "https://x/#admin" && JSON.parse(guard["ntx-irir"]).t === "ped");
  ventanas = [{ url:"https://x/#admin", postMessage:m => msgs.push(m), focus:async () => 1 }]; await lanza("notificationclick", { notification:{ close(){}, data:notas[1][1].data } }); si("toque con la app abierta: manda el destino", msgs[0].ntxIr === "admin" && msgs[0].va.t === "cob" && msgs[0].va.id > 0);
  notas.length = 0; avs = [{ ti:"Emerson", tx:"x", ir:"", id:"a" }]; await lanza("push", {}); si("aviso de vendedor sigue igual", notas.length === 1 && notas[0][1].data.ir === "" && !notas[0][1].data.va);

  // ---------- receptor ----------
  const props = {}, mails = [], fetches = [], trig = [];
  const now = Math.floor(Date.now() / 1000);
  const hojas = {
    Pedidos: [{ Vendedor:"Elías", Cliente:"TALLER X", Tipo:"pedido", Estado:"holded", Documento:"SO260040", Total:213.66, ts:now - 60, tag:"elias", pid:"p1" },
              { Vendedor:"Mango (prueba)", Cliente:"YO", Tipo:"pedido", Estado:"holded", Documento:"SO260041", Total:5, ts:now - 60, tag:"rm", pid:"p2" },
              { Vendedor:"Gabriel", Cliente:"Z", Tipo:"presupuesto", Estado:"revisar", Documento:"", Total:"", "Observación":"sin stock", ts:now - 30, tag:"gabriel", pid:"p3" }],
    "Revisión notas": [{ Nota:"NE4262", Cliente:"Q", Avisos:"STOCK: A612 no bajó", Revisado:"", visto:"", notaId:"n9" }],
    "Solicitudes factura": [{ Vendedor:"Natasha", Cliente:"W", Nota:"NE4270", Comentarios:"", Estado:"pendiente", ts:now - 10, tag:"natasha", notaId:"n1", uid:"s1" }],
    Retenciones: [],
    Devoluciones: [{ Vendedor:"Gabriel", Cliente:"VIEJA", Tipo:"g", Estado:"pendiente", Nota:"NE1", Motivo:"vieja", ts:now - 60, tag:"gabriel", id:"d0" }] };
  let cobros = [{ ts:now - 20, org:"", tag:"gabriel", vendedor:"Gabriel", estado:"cobrado", uid:"c1", gr:"g1", cliente:"TALLER X", nota:"NE1", nominal:100, recibo:"G-1", dce:"", avv:"" },
                { ts:now - 20, org:"", tag:"gabriel", vendedor:"Gabriel", estado:"cobrado", uid:"c2", gr:"g1", cliente:"TALLER X", nota:"NE2", nominal:50, recibo:"G-1", dce:"por aprobar", dc:15, avv:"" },
                { ts:now - 20, org:"admin", tag:"rm", vendedor:"Mango", estado:"cobrado", uid:"c3", gr:"", cliente:"A", nota:"NE3", nominal:5, recibo:"A-1", dce:"", avv:"" }];
  const B = b => Buffer.from(b.map(x => x & 255)), sb = b => [...b].map(x => x > 127 ? x - 256 : x);
  const G = { console, JSON, Math, Date, Number, String, Array, Object, RegExp, BigInt,
    Utilities:{ DigestAlgorithm:{ SHA_256:1 }, MacAlgorithm:{ HMAC_SHA_256:1 }, computeDigest:(a, b) => sb(crypto.createHash("sha256").update(B(b)).digest()), computeHmacSignature:(a, v, k) => sb(crypto.createHmac("sha256", B(k)).update(B(v)).digest()),
      newBlob:s => ({ getBytes:() => sb(Buffer.from(s, "utf8")), getDataAsString:() => s }), base64EncodeWebSafe:b => B(b).toString("base64url") + "=", base64DecodeWebSafe:s => Buffer.from(s, "base64url").toString("utf8"), getUuid:() => crypto.randomUUID() },
    PropertiesService:{ getScriptProperties:() => ({ getProperty:k => props[k] || null, setProperty:(k, v) => { props[k] = v; }, getProperties:() => Object.assign({}, props) }) },
    LockService:{ getScriptLock:() => ({ tryLock:() => true, waitLock(){}, releaseLock(){} }) },
    CacheService:{ getScriptCache:() => ({ get:() => null, put(){} }) },
    ScriptApp:{ getProjectTriggers:() => [], newTrigger:f => ({ timeBased:() => ({ after:() => ({ create:() => trig.push(f) }), everyMinutes:() => ({ create:() => trig.push(f) }) }) }) },
    UrlFetchApp:{ fetchAll:r => { fetches.push(...r); return r.map((x, i) => ({ getResponseCode:() => i === 1 ? 410 : 201, getContentText:() => "" })); } },
    MailApp:{ sendEmail:(...a) => mails.push(a) }, Session:{ getEffectiveUser:() => ({ getEmail:() => "m@x" }) }, Logger:{ log(){} },
    ADMIN:"K", VENDEDORES:{ elias:{ nombre:"Elías" } }, PD_COLS:[], PD_REV:[], FC_SOL:[], FC_RET:[], DV_COLS:[], dvHoja:() => "Devoluciones",
    pdHoja:n => n, pdFilas:n => hojas[n], fcHoja:n => n, fcFilas:n => hojas[n], hojaCobros:() => 0, leerCobros:() => cobros,
    din:n => "$" + Number(n).toFixed(2), json:o => o, sha:s => crypto.createHash("sha256").update(s).digest("hex") };
  G.globalThis = G; vm.createContext(G); vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "avisos_apps_script.gs"), "utf8"), G);
  G.avInstalar(); si("instalar: disparador y correo", trig.includes("avRevisar") && mails.length === 1 && /pendiente \(8\)/.test(mails[0][2]));
  si("instalar: no avisa lo viejo", !props.AV_LOG);
  // teléfono suscrito
  const s1 = Buffer.from(JSON.stringify({ endpoint:"https://fcm.googleapis.com/fcm/send/abc", ua:"Linux" })).toString("base64url");
  const s2 = Buffer.from(JSON.stringify({ endpoint:"https://web.push.apple.com/xyz", ua:"iPhone" })).toString("base64url");
  const r1 = G.avRuta({ a:"avsub", k:"K", s:s1 }); G.avRuta({ a:"avsub", k:"K", s:s2 }); si("suscribe", r1.estado === "ok" && JSON.parse(props.AV_SUBS).length === 2);
  si("sin llave no", G.avRuta({ a:"avclave", k:"X" }).estado === "no"); si("clave pública", G.avRuta({ a:"avclave", k:"K" }).clave.length === 87);
  // novedades
  props.REQ_abc = JSON.stringify({ tag:"elias", et:"Samsung A54" });
  hojas.Pedidos.push({ Vendedor:"Randy", Cliente:"NUEVO SA", Tipo:"pedido", Estado:"holded", Documento:"SO260050", Total:80, ts:now, tag:"randy", pid:"p9" });
  cobros.push({ ts:now, org:"", tag:"nersi", vendedor:"Nersi", estado:"cobrado", uid:"c9", gr:"", cliente:"K", nota:"NE9", nominal:20, recibo:"N-3", dce:"", avv:"" });
  hojas.Devoluciones.push({ Vendedor:"Elías", Cliente:"TALLER Q", Tipo:"g", Estado:"pendiente", Nota:"NE4180", Motivo:"El motor no gira", ts:now, tag:"elias", id:"d1" },
    { Vendedor:"Mango (prueba)", Cliente:"YO", Tipo:"g", Estado:"pendiente", Nota:"NE1", Motivo:"mío", ts:now, tag:"rm", id:"d2" },
    { Vendedor:"Gabriel", Cliente:"APROB", Tipo:"e", Estado:"aprobada", Nota:"NE2", Motivo:"x", ts:now, tag:"gabriel", id:"d3" });
  const n = G.avRevisar(); const L = JSON.parse(props.AV_LOG);
  si("solo lo nuevo", n === 4 && L.length === 4); si("devolución por aprobar avisa (no la mía, no la aprobada)", L.filter(a => /por aprobar/.test(a.ti)).length === 1 && L.some(a => a.ti === "Garantía por aprobar · Elías" && /TALLER Q · nota NE4180 · El motor no gira/.test(a.tx))); si("textos", L.some(a => a.ti === "Pedido nuevo · Randy" && /NUEVO SA · \$80.00 · SO260050/.test(a.tx)) && L.some(a => /Elías pide entrar/.test(a.ti)) && L.some(a => a.ti === "Cobro de Nersi"));
  si("push a los dos", fetches.length === 2 && /^vapid t=[^.]+\.[^.]+\.[A-Za-z0-9_-]{86}, k=/.test(fetches[0].headers.Authorization));
  si("410 borra el teléfono", JSON.parse(props.AV_SUBS).length === 1);
  si("segunda vuelta sin novedades", G.avRevisar() === 0 && fetches.length === 2);
  // el service worker lee lo suyo una sola vez
  const e = r1.e, a1 = G.avRuta({ a:"avlist", e }), a2 = G.avRuta({ a:"avlist", e });
  si("sw lee", a1.estado === "ok" && a1.av.length === 4 && a2.av.length === 0); si("sw desconocido", G.avRuta({ a:"avlist", e:"zzz" }).estado === "no");
  si("página lee desde d", G.avRuta({ a:"avlist", k:"K", d:0 }).av.length === 4);
  si("prueba", G.avRuta({ a:"avprueba", k:"K" }).n === 1 && fetches.length === 3);
  G.avPronto(); si("pronto crea disparador", trig.includes("avProntoCorre"));
  // ---------- avisos al equipo (15 dic 2026) ----------
  const cfg = { almacen:["emerson"], avisos_equipo:[{ id:"a1", desde:new Date(Date.now() + 3600e3).toISOString(), hasta:new Date(Date.now() + 7200e3).toISOString(), titulo:"Emerson está hoy en el almacén", texto:"Martes" }] };
  const est = { elias:{ disp:[{ id:"DISPELIAS0001" }, { id:"DISPELIAS0002" }] }, natasha:{ disp:[{ id:"DISPNATASHA01" }] }, emerson:{ disp:[{ id:"DISPEMERSON01" }] }, randy:{ usado:true, disp:[{ id:"DISPRANDY0001" }] } };
  Object.assign(G.VENDEDORES, { natasha:{ nombre:"Natasha" }, nersi:{ nombre:"Nersi" }, randy:{ nombre:"Randy" }, rm:{ nombre:"Mango (prueba)" }, emerson:{ nombre:"Emerson" } });
  Object.assign(G, { estado:t => est[t] || { disp:[] }, buscar:(L, id) => L.find(x => x.id === id) || null, vendedorDe:q => est[q.cod] && est[q.cod].disp.some(x => x.id === q.d) && !est[q.cod].bloq ? q.cod : null });
  G.PropertiesService = { getScriptProperties:() => ({ getProperty:k => props[k] || null, setProperty:(k, v) => { props[k] = v; }, deleteProperty:k => { delete props[k]; }, getProperties:() => Object.assign({}, props) }) };
  let cod = 201; const eq = []; G.UrlFetchApp = { fetch:() => ({ getResponseCode:() => 200, getContentText:() => JSON.stringify(cfg) }), fetchAll:r => { eq.push(...r); return r.map(x => ({ getResponseCode:() => /natasha/.test(x.url) ? cod : 201, getContentText:() => "" })); } };
  const su = (c, d, ep) => G.avRuta({ a:"avvsub", cod:c, d, s:Buffer.from(JSON.stringify({ endpoint:ep })).toString("base64url") }), hu = ep => G.sha(ep).slice(0, 32), U = x => "https://web.push.apple.com/" + x;
  si("eq: clave solo con dispositivo aprobado", G.avRuta({ a:"avvclave", cod:"elias", d:"DISPELIAS0001" }).clave.length === 87 && G.avRuta({ a:"avvclave", cod:"elias", d:"OTRO" }).estado === "no");
  si("eq: un vendedor no llega a las rutas de administración", ["avclave", "avsub", "avprueba", "avlist"].every(a => G.avRuta({ a, cod:"elias", d:"DISPELIAS0001" }).estado === "no"));
  su("elias", "DISPELIAS0001", U("viejo")); su("elias", "DISPELIAS0001", U("elias1")); su("elias", "DISPELIAS0002", U("elias2")); su("natasha", "DISPNATASHA01", U("natasha")); su("emerson", "DISPEMERSON01", U("emerson"));
  si("eq: un dispositivo, una suscripción", G.avVSubs().length === 4);
  G.avRevisar({ triggerUid:"1" }); si("eq: antes de la hora no sale nada", eq.length === 0);
  cfg.avisos_equipo[0].desde = new Date(Date.now() - 1000).toISOString(); est.elias.disp.pop();          // y se quitó un dispositivo de Elías
  G.avRevisar({ triggerUid:"1" }); const v = eq.filter(x => x.url !== "https://fcm.googleapis.com/fcm/send/abc").map(x => x.url.split("/").pop()).sort().join();
  si("eq: a la hora llega a los vendedores aprobados, no al almacén ni al dispositivo retirado: " + v, v === "elias1,natasha");
  const conf = JSON.parse(props.AV_LOG).pop(); si("eq: confirmación para administración", conf.ti === "Aviso al equipo: Emerson está hoy en el almacén" && conf.tx === "Enviado a Elías, Natasha. No les llegó: Nersi (nunca han entrado); Randy (avisos sin activar).");
  G.guardar = (tg, st) => { est[tg] = st; }; const V = q => G.avRuta(Object.assign({ a:"avvisto", cod:"elias", d:"DISPELIAS0001", v:"abc123" }, q)), reg = () => JSON.parse(props.AV_EQ_REG);
  si("alcance: guardado", reg().length === 1 && reg()[0].si.join() === "elias,natasha" && reg()[0].no.nersi === "nunca" && reg()[0].no.randy === "apag" && !("rm" in reg()[0].no) && !("emerson" in reg()[0].no));
  si("visto: último uso, versión y aviso leído", V({ i:"a1,inventado" }).estado === "ok" && est.elias.disp[0].ver === "abc123" && est.elias.disp[0].visto && reg().length === 1 && reg()[0].vis.elias > 0);
  si("visto: sin dispositivo aprobado no", V({ d:"OTRODISPOSITIVO" }).estado === "no");
  { const h = JSON.parse(props.AV_EQ_HECHO); h.viejo = Date.now() - 864e5; props.AV_EQ_HECHO = JSON.stringify(h); V({ i:"viejo" }); si("visto: aviso anterior a esta versión", reg().length === 2 && reg()[0].id === "viejo" && reg()[0].si === null && reg()[1].id === "a1"); }
  const n1 = eq.length; G.avRevisar({}); si("eq: no se repite", eq.length === n1);
  const l1 = G.avRuta({ a:"avlist", e:hu(U("elias1")) }); si("eq: el teléfono lee solo el aviso al equipo, una vez", l1.av.length === 1 && l1.av[0].ir === "" && /Emerson/.test(l1.av[0].ti) && G.avRuta({ a:"avlist", e:hu(U("elias1")) }).estado === "no");
  cod = 410; cfg.avisos_equipo[0].id = "a2"; G.avRevisar({}); si("alcance: envío fallido", reg().pop().no.natasha === "fallo"); si("eq: 410 borra el teléfono", !G.avVSubs().some(x => x.tag === "natasha"));
  G.avRuta({ a:"avvbaja", cod:"elias", d:"DISPELIAS0001" }); si("eq: apagar", !G.avVSubs().some(x => x.d === "DISPELIAS0001"));
  hojas.Pedidos.push({ Vendedor:"Randy", Cliente:"EVENTO", Tipo:"pedido", Estado:"holded", Documento:"SO9", Total:1, ts:now, tag:"randy", pid:"p10" });
  G.avRevisar({ triggerUid:"1" }); si("el disparador de 5 min (pasa un evento) sí avisa", JSON.parse(props.AV_LOG).some(a => /EVENTO/.test(a.tx)));
  console.log(mal ? "FALLAS: " + mal : "todo bien", "(" + ok + " comprobaciones)"); process.exit(mal ? 1 : 0);
})();
