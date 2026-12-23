// Avisos de administración (2 dic 2026): notificaciones al teléfono de Mango, con tono suave, cada vez que pasa algo que pide su atención
var VER_avisos = "40fd20bf";   // sello de versión: lo pone herramientas/sellos.py, no se edita a mano
// y que antes solo veía abriendo la pestaña ADMIN del portal. Archivo aparte en el mismo proyecto de Apps Script del receptor (sin secretos).
//
// Qué avisa (lo mismo que cuenta la insignia de ADMIN, más los dispositivos nuevos). Nunca avisa lo que hizo Mango mismo:
//   pedido o presupuesto nuevo de un vendedor · devolución o garantía por aprobar · pedido que quedó «por revisar» · cobro anotado por un vendedor (y si trae descuento de contado
//   por aprobar) · vendedor que avisa una diferencia en un cobro · solicitud de factura fiscal · comprobante de retención · stock por corregir
//   en una nota · vendedor que pide entrar desde otro dispositivo.
// Cómo:
//   - avRevisar (cada 5 min) lee las hojas del libro de Cobranzas NTX y las solicitudes de dispositivo; lo nuevo va a la lista de avisos y sale
//     como notificación push (Web Push con VAPID, sin contenido: el teléfono pide el texto con ?a=avlist). Las llaves VAPID las crea el
//     script la primera vez y quedan en las propiedades (nada secreto en el repositorio).
//   - Cuando un vendedor manda un pedido, un cobro, una solicitud de factura o un aviso de diferencia, pdRuta llama avPronto: un disparador de una
//     sola vez revisa en ~1 minuto, sin esperar los 5 minutos.
// Rutas (GET, mismo /exec; pdRuta las pasa aquí):
//   ?a=avclave&k=ADMIN               → { estado, clave }  (llave pública VAPID para suscribirse)
//   ?a=avsub&k=ADMIN&s=<b64url JSON {endpoint, ua}> → { estado, e }  (registra este teléfono; e = huella del endpoint)
//   ?a=avbaja&k=ADMIN&e=<huella>     → apaga los avisos en ese teléfono
//   ?a=avlist&k=ADMIN&d=<n>          → { estado, ahora, sec, av:[{n,t,ti,tx}] }  avisos con número > d (la página, con la app abierta)
//   ?a=avlist&e=<huella>             → lo mismo, solo lo que ese teléfono aún no recibió (el service worker, al llegar el push)
//   ?a=avprueba&k=ADMIN              → manda un aviso de prueba a todos los teléfonos
// Avisos al equipo (15 dic 2026): los vendedores también reciben notificaciones, solo de config.json › avisos_equipo (los mismos mensajes que
// la app muestra al abrirla). avEquipo corre con avRevisar (cada 5 min): al llegar la hora «desde» manda el push una sola vez a cada
// teléfono de vendedor suscrito. Nunca reciben lo de administración. El almacén (config.json › almacen) no los recibe.
//   ?a=avvclave&cod&d                → llave pública (vendedor con dispositivo aprobado)
//   ?a=avvsub&cod&d&s=<b64url JSON>  → suscribe el teléfono del vendedor   ·   ?a=avvbaja&cod&d → lo apaga
//   ?a=avvisto&cod&d&v=<versión>&i=<ids>  → la app se abrió (o se volvió a ella): último uso, versión y avisos al equipo que ya leyó
// Instalar: pegar este archivo (Archivo nuevo «avisos»), pegar el pedidos_apps_script.gs nuevo, ejecutar avInstalar una vez y hacer versión nueva.

var AV = { cada: 5, dias: 3, log: 25, sub: "mailto:humboldtpartsca@gmail.com" };

/* ---------- rutas ---------- */
function avRuta(q) {
  var a = String(q.a || ""), adm = !!ADMIN && String(q.k || "") === ADMIN;
  try {
    if (a === "avlist" && !adm && q.e) return json(avListaSw(String(q.e)));
    if (a === "avvclave" || a === "avvsub" || a === "avvbaja") return json(avVend(a, q));
    if (a === "avalm") return json(avAlm(q));
    if (a === "avvisto") return json(avVisto(q));
    if (!adm) return json({ estado: "no", msg: "No autorizado" });
    if (a === "avclave") return json({ estado: "ok", clave: avClaves().pub });
    if (a === "avsub") return json(avSuscribe(String(q.s || "")));
    if (a === "avbaja") return json(avBaja(String(q.e || "")));
    if (a === "avlist") { var d = Number(q.d) || 0; return json({ estado: "ok", ahora: Math.floor(Date.now() / 1000), sec: avSec(), av: avLog().filter(function (x) { return x.n > d; }) }); }
    if (a === "avprueba") { avEmite([{ ti: "Prueba de avisos NTX", tx: "Así te llegarán los pedidos, cobros y facturas de los vendedores." }]); return json({ estado: "ok", n: avSubs().length }); }
    return json({ estado: "error", msg: "Acción desconocida" });
  } catch (err) { return json({ estado: "error", msg: String(err && err.message || err) }); }
}

/* ---------- instalación (ejecutar una vez desde el editor; se puede repetir) ---------- */
function avInstalar() {
  if (typeof BigInt !== "function") throw new Error("Este proyecto corre con el motor viejo de Apps Script: en Configuración del proyecto, marca «Habilitar el tiempo de ejecución de Chrome V8».");
  var K = avClaves(), j = avJwt("https://fcm.googleapis.com", K);
  if (j.split(".").length !== 3 || j.split(".")[2].length !== 86) throw new Error("La firma de los avisos no salió bien");
  ScriptApp.getProjectTriggers().forEach(function (t) { var f = t.getHandlerFunction(); if (f === "avRevisar" || f === "avPronto") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("avRevisar").timeBased().everyMinutes(AV.cada).create();
  var n = avRevisar(true);
  var msg = "Avisos NTX instalados. Lo que ya estaba pendiente (" + n + ") no se avisa; desde ahora cada novedad llega al teléfono.\n\n" +
    "Falta activarlos en el teléfono: portal › ADMIN › «Activar avisos en este teléfono».";
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Portal NTX: avisos instalados", msg);
  Logger.log(msg); return msg;
}

/* ---------- revisión: qué hay de nuevo ---------- */
// Revisa ya (en ~1 min) cuando un vendedor acaba de hacer algo. Un solo disparador pendiente a la vez.
function avPronto() {
  try {
    var c = CacheService.getScriptCache(); if (c.get("AV_PRONTO")) return;
    c.put("AV_PRONTO", "1", 50);
    ScriptApp.newTrigger("avProntoCorre").timeBased().after(15 * 1000).create();
  } catch (e) {}
}
function avProntoCorre() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "avProntoCorre") { try { ScriptApp.deleteTrigger(t); } catch (e) {} } });
  avRevisar();
}
// Devuelve cuántas novedades encontró. silencio === true: solo las marca como vistas (instalación).
// (el disparador de cada 5 min pasa un objeto «evento» como primer dato: por eso se compara con true y no basta con «!silencio»)
function avRevisar(silencio) {
  if (silencio !== true) { try { avCopiaDiaria(); } catch (e) { Logger.log("copia diaria: " + (e && e.message || e)); } try { avAlmEnvia(); } catch (e) { Logger.log("avisos del almacén: " + (e && e.message || e)); } try { avEquipo(); } catch (e) { Logger.log("avisos al equipo: " + (e && e.message || e)); } }
  var lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return 0;
  try {
    var props = PropertiesService.getScriptProperties(), ahora = Math.floor(Date.now() / 1000), desde = ahora - AV.dias * 86400;
    var vistos = avVistosLee(props);
    var nuevos = [], mira = function (clave, aviso) {
      var h = sha(clave).slice(0, 10); if (vistos[h]) return; vistos[h] = ahora; if (aviso) nuevos.push(aviso); return true;
    };
    avFuentes(desde, mira);
    for (var h in vistos) if (vistos[h] < ahora - (AV.dias + 2) * 86400) delete vistos[h];
    avVistosGuarda(props, vistos);
    if (silencio !== true && nuevos.length) avEmite(nuevos);
    return nuevos.length;
  } finally { lock.releaseLock(); }
}
// Lo ya avisado se reparte en varias propiedades: Google solo admite unos 9 KB en cada una (AV_VISTOS, AV_VISTOS_1, …).
function avVistosLee(props) {
  var v = {};
  for (var i = 0; i < 10; i++) {
    var s = props.getProperty("AV_VISTOS" + (i ? "_" + i : "")); if (!s) break;
    try { var o = JSON.parse(s); for (var k in o) v[k] = o[k]; } catch (e) {}
  }
  return v;
}
function avVistosGuarda(props, v) {
  var ks = Object.keys(v).sort(function (a, b) { return v[b] - v[a]; });
  for (var i = 0; i < 10; i++) {
    var nombre = "AV_VISTOS" + (i ? "_" + i : ""), parte = ks.slice(i * 300, (i + 1) * 300);
    if (!parte.length && i) { if (props.getProperty(nombre)) props.deleteProperty(nombre); continue; }
    var o = {}; parte.forEach(function (k) { o[k] = v[k]; });
    props.setProperty(nombre, JSON.stringify(o));
  }
}
var avEsYo = function (tag, nombre) { var t = String(tag || "").toLowerCase(), n = String(nombre || "").toLowerCase(); return t === "rm" || n.indexOf("mango") === 0 || n.indexOf("reinhard") === 0; };
var avPrim = function (s) { return String(s || "").replace(/\s*\(.*\)$/, "").trim(); };
// Cada fuente por separado: si una hoja falla, las otras siguen avisando.
function avFuentes(desde, mira) {
  var prueba = function (f) { try { f(); } catch (e) { Logger.log("avisos: " + (e && e.message || e)); } };
  // 1) pedidos y presupuestos del portal
  prueba(function () {
    pdFilas(pdHoja("Pedidos", PD_COLS), PD_COLS).forEach(function (f) {
      if ((Number(f.ts) || 0) < desde || avEsYo(f.tag, f.Vendedor)) return;
      var tipo = String(f.Tipo) === "presupuesto" ? "Presupuesto" : "Pedido", est = String(f.Estado), cli = String(f.Cliente || "Cliente"), ven = avPrim(f.Vendedor);
      var doc = String(f.Documento || ""), tot = Number(f.Total) > 0 ? din(f.Total) : "";
      mira("p:" + f.pid, { ti: tipo + " nuevo · " + ven, tx: [cli, tot, doc].filter(String).join(" · ") });
      if (est === "revisar") mira("r:" + f.pid, { ti: tipo + " por revisar · " + ven, tx: cli + " · " + String(f["Observación"] || "no se creó en Holded").slice(0, 120) });
    });
  });
  // 2) cobros anotados por los vendedores (un pago para varias notas = un solo aviso)
  prueba(function () {
    var grupos = {};
    leerCobros(hojaCobros()).forEach(function (f) {
      if (f.ts < desde || f.org === "admin" || avEsYo(f.tag, f.vendedor) || f.estado === "anulado") return;
      var g = f.gr || f.uid; (grupos[g] = grupos[g] || []).push(f);
      if (f.dce === "por aprobar") mira("dc:" + f.uid, { ti: "Descuento de contado por aprobar · " + avPrim(f.vendedor), tx: f.cliente + " · " + f.nota + " · " + f.dc + " %" });
      if (f.avv && f.avvTs >= desde) mira("av:" + f.uid + ":" + f.avvTs, { ti: avPrim(f.vendedor) + " avisa una diferencia", tx: "Recibo " + f.recibo + " · " + f.cliente + " · " + f.nota });
    });
    for (var g in grupos) {
      var L = grupos[g], f0 = L[0], tot = 0; L.forEach(function (x) { tot += x.nominal; });
      mira("c:" + g, { ti: "Cobro de " + avPrim(f0.vendedor), tx: f0.cliente + " · " + din(tot) + " · " + (L.length > 1 ? L.length + " notas" : f0.nota) + (f0.recibo ? " (" + f0.recibo + ")" : "") });
    }
  });
  // 3) solicitudes de factura fiscal y comprobantes de retención
  prueba(function () {
    fcFilas(fcHoja("Solicitudes factura", FC_SOL), FC_SOL).forEach(function (o) {
      if (String(o.Estado).trim().toLowerCase() !== "pendiente" || (Number(o.ts) || 0) < desde || avEsYo(o.tag, o.Vendedor)) return;
      mira("f:" + o.uid, { ti: "Factura fiscal pedida · " + avPrim(o.Vendedor), tx: String(o.Cliente) + " · " + String(o.Nota) + (o.Comentarios ? " · " + String(o.Comentarios).slice(0, 80) : "") });
    });
    fcFilas(fcHoja("Retenciones", FC_RET), FC_RET).forEach(function (o) {
      if (!(Number(o["Retención %"]) > 0) || o["Recibido en administración"] || (Number(o.ts) || 0) < desde || avEsYo(o.tag, o.Vendedor)) return;
      mira("t:" + o.notaId + ":" + o.ts, { ti: "Comprobante de retención · " + avPrim(o.Vendedor), tx: String(o.Cliente) + " · " + String(o.Nota) + " · " + o["Retención %"] + " %" });
    });
  });
  // 4) notas con stock por corregir
  prueba(function () {
    pdFilas(pdHoja("Revisión notas", PD_REV), PD_REV).forEach(function (f) {
      if (f.visto || f.Revisado || !/STOCK:/.test(String(f.Avisos || ""))) return;
      mira("s:" + f.notaId, { ti: "Stock por corregir · " + String(f.Nota), tx: String(f.Cliente) + " · " + String(f.Avisos).replace(/^.*?STOCK:\s*/, "").slice(0, 100) });
    });
  });
  // 4b) devolución o garantía nueva por aprobar (11 dic 2026; antes solo llegaba por correo)
  prueba(function () {
    if (typeof dvHoja !== "function" || typeof DV_COLS === "undefined") return;
    pdFilas(dvHoja(), DV_COLS).forEach(function (f) {
      if (String(f.Estado) !== "pendiente" || (Number(f.ts) || 0) < desde || avEsYo(f.tag, f.Vendedor)) return;
      var ga = String(f.Tipo) !== "e";
      mira("v:" + f.id, { ti: (ga ? "Garantía" : "Devolución") + " por aprobar · " + avPrim(f.Vendedor), tx: [String(f.Cliente || "Cliente"), f.Nota ? "nota " + f.Nota : "", String(f.Motivo || "").slice(0, 80)].filter(String).join(" · ") });
    });
  });
  // 6) precios y stock sin actualizarse, y copia diaria sin hacerse (23 dic 2026)
  prueba(function () { avVigila(mira); });
  // 5) vendedor que pide entrar desde otro dispositivo (la aprobación sigue siendo por el correo)
  prueba(function () {
    var p = PropertiesService.getScriptProperties().getProperties();
    for (var k in p) if (k.indexOf("REQ_") === 0) {
      var r = {}; try { r = JSON.parse(p[k]); } catch (e) {}
      var v = VENDEDORES[r.tag] || {}; mira("d:" + k, { ti: avPrim(v.nombre || r.tag) + " pide entrar desde otro dispositivo", tx: (r.et || "Dispositivo nuevo") + " · apruébalo o recházalo desde el correo" });
    }
  });
}

/* ---------- vigilante: la app no debe mostrar datos viejos sin que se note ---------- */
var AV_DATOS = { url: "https://manguito2000.github.io/catalogo-ntx/datos.json", horas: 5 };
// Lunes a sábado de 10:30 a 19:00 (los datos se refrescan a las 9:40, 12:40, 15:40 y 18:40). Mira cada 30 min y avisa una vez al día.
function avVigila(mira, ahora) {
  ahora = ahora || new Date();
  var p = Utilities.formatDate(ahora, "America/Caracas", "u HH mm yyyy-MM-dd").split(" "), min = Number(p[1]) * 60 + Number(p[2]), hoy = p[3];
  var copia = PropertiesService.getScriptProperties().getProperty("COPIA_DIA");
  if (copia && (Date.parse(hoy) - Date.parse(copia)) / 86400000 >= 3)
    mira("copia:" + hoy, { ti: "La copia diaria no se está haciendo", tx: "La última copia de la hoja de cobranzas es del " + copia + ". Díselo a Claude." });
  if (Number(p[0]) === 7 || min < 630 || min >= 1140) return;
  var c = CacheService.getScriptCache(); if (c.get("AV_DATOS")) return;
  var r = UrlFetchApp.fetch(AV_DATOS.url + "?" + ahora.getTime(), { muteHttpExceptions: true }); if (r.getResponseCode() !== 200) return;
  var f = Date.parse(JSON.parse(r.getContentText()).fecha); if (!f) return;
  c.put("AV_DATOS", "1", 1700);
  var horas = (ahora.getTime() - f) / 3600000; if (horas <= AV_DATOS.horas) return;
  var desde = Utilities.formatDate(new Date(f), "America/Caracas", "dd/MM h:mm a");
  var a = { ti: "Precios y stock atrasados", tx: "La app muestra datos del " + desde + " (hace " + Math.round(horas) + " horas). Pídele a Claude que los refresque." };
  if (mira("datos:" + hoy, a)) { try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Portal NTX: " + a.ti, a.tx); } catch (e) {} }
}

/* ---------- copia diaria de la hoja de cobranzas ---------- */
var AV_COPIA = "Copia Cobranzas NTX ";
function avCopiaCarpeta() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty("COPIA_DIR");
  if (id) try { return DriveApp.getFolderById(id); } catch (e) {}
  var c = DriveApp.createFolder("Copias Cobranzas NTX"); props.setProperty("COPIA_DIR", c.getId()); return c;
}
// Una vez al día desde las 8 pm. Guarda 30 días y, para siempre, la del día 1 de cada mes.
function avCopiaDiaria(forzar, ahora) {
  ahora = ahora || new Date();
  var p = Utilities.formatDate(ahora, "America/Caracas", "yyyy-MM-dd HH").split(" "), hoy = p[0];
  var props = PropertiesService.getScriptProperties(), antes = props.getProperty("COPIA_DIA"), id = props.getProperty("COB_HOJA");
  if (!id || (!forzar && (Number(p[1]) < 20 || antes === hoy))) return "";
  props.setProperty("COPIA_DIA", hoy);                                                  // primero: dos revisiones a la vez no hacen dos copias
  var dir;
  try { dir = avCopiaCarpeta(); DriveApp.getFileById(id).makeCopy(AV_COPIA + hoy, dir); }
  catch (e) { if (antes) props.setProperty("COPIA_DIA", antes); else props.deleteProperty("COPIA_DIA"); throw e; }
  var limite = Utilities.formatDate(new Date(ahora.getTime() - 30 * 86400000), "America/Caracas", "yyyy-MM-dd"), it = dir.getFiles();
  while (it.hasNext()) {
    var f = it.next(), n = f.getName(), d = n.slice(AV_COPIA.length);
    if (n.indexOf(AV_COPIA) === 0 && /^\d{4}-\d\d-\d\d$/.test(d) && d < limite && d.slice(-2) !== "01") f.setTrashed(true);
  }
  return AV_COPIA + hoy;
}
// Ejecutar UNA vez desde el editor: hace la primera copia y pide los permisos que falten.
function avCopiaPrueba() {
  var n = avCopiaDiaria(true);
  Logger.log(n ? "Listo: quedó «" + n + "» en la carpeta «Copias Cobranzas NTX» de Drive." : "No se hizo: falta la propiedad COB_HOJA.");
}

/* ---------- lista de avisos y envío ---------- */
function avSec() { return Number(PropertiesService.getScriptProperties().getProperty("AV_SEC") || 0); }
function avLog() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("AV_LOG") || "[]"); } catch (e) { return []; } }
function avEmite(lista) {
  var props = PropertiesService.getScriptProperties(), L = avLog(), t = Math.floor(Date.now() / 1000), n = avSec();
  lista.forEach(function (a) { L.push({ n: ++n, t: t, ti: String(a.ti).slice(0, 80), tx: String(a.tx || "").slice(0, 400) }); });
  props.setProperty("AV_SEC", String(n));
  L = L.slice(-AV.log); while (JSON.stringify(L).length > 8000) L.shift();
  props.setProperty("AV_LOG", JSON.stringify(L));
  avPush();
}
function avSubs() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("AV_SUBS") || "[]"); } catch (e) { return []; } }
function avGuardaSubs(S) { PropertiesService.getScriptProperties().setProperty("AV_SUBS", JSON.stringify(S)); }
function avSuscribe(s) {
  var o; try { while (s.length % 4) s += "="; o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(s)).getDataAsString("UTF-8")); } catch (e) { return { estado: "error", msg: "Suscripción ilegible" }; }
  var ep = String(o.endpoint || "");
  if (!/^https:\/\/[a-z0-9.-]+\//i.test(ep) || ep.length > 900) return { estado: "error", msg: "Suscripción no válida" };
  var e = sha(ep).slice(0, 32), S = avSubs().filter(function (x) { return x.e !== e; });
  var prev = avSubs().filter(function (x) { return x.e === e; })[0];
  S.push({ e: e, ep: ep, ua: String(o.ua || "").slice(0, 60), alta: Math.floor(Date.now() / 1000), vn: prev ? prev.vn : avSec() });
  avGuardaSubs(S.slice(-6));
  return { estado: "ok", e: e };
}
function avBaja(e) { avGuardaSubs(avSubs().filter(function (x) { return x.e !== e; })); return { estado: "ok" }; }
// El service worker pide lo que su teléfono aún no recibió (máximo 2 días)
function avListaSw(e) {
  e = String(e).replace(/[^a-f0-9]/g, "");
  var pv = PropertiesService.getScriptProperties(), mv = pv.getProperty("AVM_" + e);
  if (mv) { pv.deleteProperty("AVM_" + e); return { estado: "ok", av: JSON.parse(mv) }; }        // teléfono de un vendedor: solo los avisos al equipo, una vez
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var S = avSubs(), s = S.filter(function (x) { return x.e === e; })[0]; if (!s) return { estado: "no" };
    var ahora = Math.floor(Date.now() / 1000), vn = Number(s.vn) || 0, L = avLog().filter(function (x) { return x.n > vn && x.t > ahora - 2 * 86400; });
    s.vn = avSec(); avGuardaSubs(S);
    return { estado: "ok", ahora: ahora, av: L };
  } finally { lock.releaseLock(); }
}
// Push sin contenido a cada teléfono suscrito. 404/410 = el teléfono ya no existe: se borra.
function avPush() {
  var S = avSubs(); if (!S.length) return;
  var K = avClaves(), jwts = {};
  var req = S.map(function (s) {
    var aud = s.ep.match(/^https:\/\/[^\/]+/i)[0];
    if (!jwts[aud]) jwts[aud] = avJwt(aud, K);
    return { url: s.ep, method: "post", payload: "", muteHttpExceptions: true,
      headers: { TTL: "86400", Urgency: "high", Authorization: "vapid t=" + jwts[aud] + ", k=" + K.pub } };
  });
  var R = UrlFetchApp.fetchAll(req), quita = {};
  R.forEach(function (r, i) { var c = r.getResponseCode(); if (c === 404 || c === 410) quita[S[i].e] = 1; else if (c >= 300) Logger.log("avisos push " + c + ": " + r.getContentText().slice(0, 200)); });
  if (Object.keys(quita).length) avGuardaSubs(avSubs().filter(function (x) { return !quita[x.e]; }));
}

/* ---------- avisos al equipo: teléfonos de los vendedores ---------- */
// Cada teléfono en su propiedad AVV_<huella> = { tag, d (dispositivo), ep, alta }
function avVend(a, q) {
  var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  if (a === "avvclave") return { estado: "ok", clave: avClaves().pub };
  var props = PropertiesService.getScriptProperties(), d = String(q.d || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40), o = null, ep = "";
  if (a === "avvsub") {
    var s = String(q.s || ""); try { while (s.length % 4) s += "="; o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(s)).getDataAsString("UTF-8")); } catch (e) { return { estado: "error", msg: "Suscripción ilegible" }; }
    ep = String(o.endpoint || "");
    if (!/^https:\/\/[a-z0-9.-]+\//i.test(ep) || ep.length > 900) return { estado: "error", msg: "Suscripción no válida" };
  }
  avVSubs().forEach(function (x) { if (x.d === d) { props.deleteProperty("AVV_" + x.e); props.deleteProperty("AVM_" + x.e); } });   // un dispositivo, una suscripción
  if (a === "avvsub") props.setProperty("AVV_" + sha(ep).slice(0, 32), JSON.stringify({ tag: tag, d: d, ep: ep, alta: Math.floor(Date.now() / 1000) }));
  return { estado: "ok" };
}
function avVSubs() {
  var p = PropertiesService.getScriptProperties().getProperties(), L = [];
  for (var k in p) if (k.indexOf("AVV_") === 0) { try { var o = JSON.parse(p[k]); o.e = k.slice(4); L.push(o); } catch (e) {} }
  return L;
}
// Manda lo que ya llegó a su hora y no se ha mandado. Cada aviso (por su id) sale una sola vez.
function avEquipo() {
  var r = UrlFetchApp.fetch("https://manguito2000.github.io/catalogo-ntx/config.json?t=" + Date.now(), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return 0;
  var cfg = JSON.parse(r.getContentText()), ahora = Date.now(), props = PropertiesService.getScriptProperties(), toca = [];
  var vig = (cfg.avisos_equipo || []).filter(function (a) { return a && a.id && a.titulo && ahora >= Date.parse(a.desde) && ahora < Date.parse(a.hasta); });
  if (!vig.length) return 0;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return 0;
  try {
    var h = {}; try { h = JSON.parse(props.getProperty("AV_EQ_HECHO") || "{}"); } catch (e) {}
    toca = vig.filter(function (a) { return !h[a.id]; }); if (!toca.length) return 0;
    toca.forEach(function (a) { h[a.id] = ahora; });
    for (var k in h) if (h[k] < ahora - 60 * 86400000) delete h[k];
    props.setProperty("AV_EQ_HECHO", JSON.stringify(h));
  } finally { lock.releaseLock(); }
  var alm = (cfg.almacen || []).map(String);
  var av = toca.map(function (a) { return { n: 1, t: Math.floor(ahora / 1000), ir: "", id: String(a.id).slice(0, 60), ti: String(a.titulo).slice(0, 80), tx: String(a.texto || "").slice(0, 160) }; });
  var env = avEnviaEquipo(av, alm), llego = env.llego, nom = env.nom;
  var res = { si: Object.keys(env.si), no: {} }, faltan = "";
  try { res = avAlcance(env, alm); faltan = avFaltan(res.no); avRegistra(toca.map(function (a) { return { id: String(a.id).slice(0, 60), ti: String(a.titulo).slice(0, 80), t: Math.floor(ahora / 1000), si: res.si, no: res.no, vis: {} }; })); }
  catch (e) { Logger.log("alcance del aviso: " + (e && e.message || e)); }
  avEmite(toca.map(function (a) { return { ti: "Aviso al equipo: " + a.titulo, tx: (llego ? "Enviado a " + nom.join(", ") + "." : "No salió a ningún teléfono; lo ven al abrir la app.") + (faltan ? " No les llegó: " + faltan + "." : "") }; }));   // confirmación para administración
  return llego;
}

/* ---------- alcance de los avisos al equipo (23 dic 2026) ----------
   A quién le salió, a quién no y por qué, y quién ya lo leyó dentro de la app. Lo muestra ADMIN › Hoy › Equipo (f3Equipo).
   Propiedad AV_EQ_REG = los últimos 4 avisos: [{ id, ti, t, si:[tags], no:{ tag: motivo }, vis:{ tag: hora } }]. No usa Holded. */
var AV_MOTIVO = { nunca: "nunca han entrado", bloq: "bloqueados", sin: "sin teléfono aprobado", apag: "avisos sin activar", fallo: "falló el envío" };
function avAlcance(env, alm) {
  var S = avVSubs(), si = [], no = {};
  Object.keys(VENDEDORES).forEach(function (tag) {
    if (alm.indexOf(tag) >= 0 || avEsYo(tag, "")) return;
    if (env.si[tag]) { si.push(tag); return; }
    var st = estado(tag);
    no[tag] = st.bloq ? "bloq" : !st.disp.length ? (st.usado ? "sin" : "nunca") : env.mal[tag] || S.some(function (s) { return s.tag === tag && buscar(st.disp, s.d); }) ? "fallo" : "apag";
  });
  return { si: si, no: no };
}
function avFaltan(no) {
  var G = {}; Object.keys(no).forEach(function (t) { (G[no[t]] = G[no[t]] || []).push(avPrim(VENDEDORES[t].nombre)); });
  return Object.keys(AV_MOTIVO).filter(function (m) { return G[m]; }).map(function (m) { return G[m].join(", ") + " (" + AV_MOTIVO[m] + ")"; }).join("; ");
}
function avReg() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("AV_EQ_REG") || "[]"); } catch (e) { return []; } }
function avRegistra(L) {
  var ids = L.map(function (x) { return x.id; }), R = avReg().filter(function (x) { return ids.indexOf(x.id) < 0; }).concat(L).slice(-4);
  PropertiesService.getScriptProperties().setProperty("AV_EQ_REG", JSON.stringify(R));
}
function avVisto(q) {
  var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(8000)) return { estado: "error", msg: "Ocupado" };       // la app lo vuelve a intentar
  try {
    var st = estado(tag), d = buscar(st.disp, String(q.d || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40)), ver = String(q.v || "").replace(/[^a-f0-9]/g, "").slice(0, 12);
    if (st.bloq || !d) return { estado: "no", msg: "Dispositivo o código no autorizado" };
    d.visto = new Date().toISOString(); if (ver) d.ver = ver; guardar(tag, st);
    var ids = String(q.i || "").split(",").map(function (x) { return x.slice(0, 60); }).filter(String).slice(0, 10);
    if (ids.length && !avEsYo(tag, "")) {
      var props = PropertiesService.getScriptProperties(), R = avReg(), h = {}, cambia = false; try { h = JSON.parse(props.getProperty("AV_EQ_HECHO") || "{}"); } catch (e) {}
      ids.forEach(function (id) {
        var a = R.filter(function (x) { return x.id === id; })[0];
        if (!a) { if (!h[id]) return; a = { id: id, ti: "", t: Math.floor(h[id] / 1000), si: null, no: {}, vis: {} }; R.push(a); }     // salió antes de instalar esto: solo se sabe quién lo leyó
        if (!a.vis[tag]) { a.vis[tag] = Math.floor(Date.now() / 1000); cambia = true; }
      });
      if (cambia) props.setProperty("AV_EQ_REG", JSON.stringify(R.sort(function (x, y) { return x.t - y.t; }).slice(-4)));
    }
    return { estado: "ok" };
  } finally { lock.releaseLock(); }
}

// Manda un aviso (o varios) al teléfono de cada vendedor con la app activada (nunca al almacén). Devuelve { llego, nom: [nombres] }.
function avEnviaEquipo(av, alm, excl) { return avEnvia(av, function (s) { return alm.indexOf(s.tag) < 0 && !(excl && excl.indexOf(s.tag) >= 0); }); }
// (17 dic 2026) Aviso a etiquetas concretas, el almacén incluido (recordatorio de una pieza entregada, «tienes piezas por entregar»).
function avEnviaA(tags, av) { return avEnvia(av, function (s) { return tags.indexOf(s.tag) >= 0; }); }
function avEnvia(av, filtro) {
  var props = PropertiesService.getScriptProperties(), ahora = Date.now();
  var S = avVSubs().filter(function (s) { var st = VENDEDORES[s.tag] && estado(s.tag); return st && !st.bloq && buscar(st.disp, s.d) && filtro(s); });   // solo dispositivos que siguen aprobados
  var llego = 0, nom = {}, si = {}, mal = {};
  if (S.length) {
    var K = avClaves(), jwts = {};
    var R = UrlFetchApp.fetchAll(S.map(function (s) {
      props.setProperty("AVM_" + s.e, JSON.stringify(av));
      var aud = s.ep.match(/^https:\/\/[^\/]+/i)[0]; if (!jwts[aud]) jwts[aud] = avJwt(aud, K);
      return { url: s.ep, method: "post", payload: "", muteHttpExceptions: true, headers: { TTL: "43200", Urgency: "high", Authorization: "vapid t=" + jwts[aud] + ", k=" + K.pub } };
    }));
    R.forEach(function (x, i) { var c = x.getResponseCode();
      if (c < 300) { llego++; nom[avPrim(VENDEDORES[S[i].tag].nombre)] = 1; si[S[i].tag] = 1; return; }
      mal[S[i].tag] = 1;
      props.deleteProperty("AVM_" + S[i].e);
      if (c === 404 || c === 410) props.deleteProperty("AVV_" + S[i].e); else Logger.log("avisos al equipo push " + c + ": " + x.getContentText().slice(0, 200)); });
  }
  return { llego: llego, nom: Object.keys(nom), si: si, mal: mal };
}

/* ---------- «Estoy en el almacén» (16 dic 2026) ----------
   El almacén (config.json › almacen) toca «Ya llegué»: se guarda que está (AV_ALM, solo vale el día de hoy, hora de Caracas) y los vendedores reciben
   «<Nombre> ya llegó al almacén». Una sola vez al día: si se va y vuelve, no repite el aviso. «Ya me voy» lo marca fuera, sin aviso.
   Los vendedores y administración consultan el estado con m=estado (la app lo muestra al abrir). Acción: ?a=avalm&m=aqui|fuera|estado */
var AV_GRACIA = 90;   // segundos para arrepentirse: el aviso a los vendedores sale pasado este tiempo
// Manda el aviso «ya llegó» si ya pasó la gracia y nadie lo deshizo. La llaman: el estado (cuando alguien lo consulta) y avRevisar (cada 5 min).
function avAlmEnvia() {
  var props = PropertiesService.getScriptProperties(), tz = "America/Caracas", hoy = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd"), o = {};
  try { o = JSON.parse(props.getProperty("AV_ALM") || "{}"); } catch (e) {}
  var ahora = Math.floor(Date.now() / 1000);
  if (!(o.aqui && o.dia === hoy && !o.av && ahora - Number(o.t) >= AV_GRACIA)) return 0;   // lectura barata: casi siempre termina aquí
  var lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return 0;
  try {
    try { o = JSON.parse(props.getProperty("AV_ALM") || "{}"); } catch (e) { o = {}; }
    if (!(o.aqui && o.dia === hoy && !o.av && ahora - Number(o.t) >= AV_GRACIA)) return 0;
    var cfg = {}; try { var r = UrlFetchApp.fetch("https://manguito2000.github.io/catalogo-ntx/config.json?t=" + Date.now(), { muteHttpExceptions: true }); if (r.getResponseCode() === 200) cfg = JSON.parse(r.getContentText()); } catch (e) {}
    var alm = (cfg.almacen || []).map(String), hora = Utilities.formatDate(new Date(Number(o.t) * 1000), tz, "h:mm a");
    o.av = 1; props.setProperty("AV_ALM", JSON.stringify(o));   // se marca antes de enviar: si algo falla, no se repite
    var pend = {}; try { if (typeof dvPendientesPorTag === "function") pend = dvPendientesPorTag(); } catch (e) {}   // vendedores con piezas por entregar reciben un aviso con la cuenta
    var tt = Object.keys(pend), nom = String(o.nom || "El almacén"), n = Number(o.t), llego = avEnviaEquipo([{ n: 1, t: n, ir: "", id: "alm-" + hoy, ti: nom + " ya llegó al almacén", tx: "Está desde las " + hora }], alm, tt).llego;
    tt.forEach(function (tg) { try { llego += avEnviaA([tg], [{ n: 1, t: n, ir: "", id: "alm-" + hoy, ti: nom + " ya llegó al almacén", tx: "Tienes " + pend[tg] + (pend[tg] === 1 ? " pieza" : " piezas") + " por entregar. Está desde las " + hora }]).llego; } catch (e) {} });
    return llego;
  } finally { lock.releaseLock(); }
}

// Llegada del almacén («Estoy en el almacén»). Estado en la propiedad AV_ALM = { aqui, dia, t, av (1 = ya se avisó), nom }.
//  m=estado (admin, vendedor o almacén) · m=aqui / m=fuera (solo el almacén). «aqui» no avisa de inmediato: hay AV_GRACIA segundos para deshacer con «fuera».
function avAlm(q) {
  var adm = !!ADMIN && String(q.k || "") === ADMIN, tag = adm ? "" : vendedorDe(q);
  if (!adm && !tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var m = String(q.m || "estado"), props = PropertiesService.getScriptProperties(), tz = "America/Caracas";
  var hoy = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd"), o = {}; try { o = JSON.parse(props.getProperty("AV_ALM") || "{}"); } catch (e) {}
  if (m === "estado") {
    try { avAlmEnvia(); } catch (e) { Logger.log("avAlmEnvia: " + (e && e.message || e)); }
    try { o = JSON.parse(props.getProperty("AV_ALM") || "{}"); } catch (e) { o = {}; }
    var aqui = !!o.aqui && o.dia === hoy, ahora = Math.floor(Date.now() / 1000);
    // el almacén ve su propio estado desde el primer toque (con la cuenta atrás); los vendedores solo cuando el aviso ya salió
    var cuenta = aqui && !o.av ? Math.max(0, AV_GRACIA - (ahora - Number(o.t))) : 0;
    var visible = aqui && (!!o.av || (!adm && esAlmacenTag_(tag)));
    return { estado: "ok", aqui: visible, t: visible ? o.t : 0, nom: visible ? String(o.nom || "") : "", pend: !!(visible && !o.av), falta: cuenta, gracia: AV_GRACIA };
  }
  if (m !== "aqui" && m !== "fuera") return { estado: "error", msg: "Acción desconocida" };
  if (adm) return { estado: "no", msg: "Solo el almacén marca su llegada" };
  if (!esAlmacenTag_(tag)) return { estado: "no", msg: "Solo el almacén" };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return { estado: "error", msg: "Ocupado, intenta de nuevo" };
  try {
    try { o = JSON.parse(props.getProperty("AV_ALM") || "{}"); } catch (e) { o = {}; }
    var nombre = avPrim(VENDEDORES[tag] && VENDEDORES[tag].nombre) || "El almacén", hayHoy = o.dia === hoy && !!o.aqui;
    if (m === "fuera") {   // antes de que salga el aviso, deshace la llegada sin avisar a nadie; después, solo marca que se fue
      var antes = hayHoy && !o.av; o.aqui = false; if (antes) o.av = 0; props.setProperty("AV_ALM", JSON.stringify(o));
      return { estado: "ok", aqui: false, t: 0, nom: nombre, deshecho: antes };
    }
    if (hayHoy) return { estado: "ok", aqui: true, t: o.t, nom: nombre, pend: !o.av, falta: o.av ? 0 : Math.max(0, AV_GRACIA - (Math.floor(Date.now() / 1000) - Number(o.t))), gracia: AV_GRACIA };
    var t = Math.floor(Date.now() / 1000), yaAvisado = o.dia === hoy && !!o.av;   // si ya avisó hoy y se fue y volvió, no se repite el aviso
    props.setProperty("AV_ALM", JSON.stringify({ aqui: true, dia: hoy, t: yaAvisado ? (Number(o.t) || t) : t, av: yaAvisado ? 1 : 0, nom: nombre }));
    return { estado: "ok", aqui: true, t: yaAvisado ? (Number(o.t) || t) : t, nom: nombre, pend: !yaAvisado, falta: yaAvisado ? 0 : AV_GRACIA, gracia: AV_GRACIA };
  } finally { lock.releaseLock(); }
}
// ¿Esta etiqueta es del almacén? (config.json › almacen; se guarda 10 min para no ir a GitHub en cada consulta)
function esAlmacenTag_(tag) {
  var cache = CacheService.getScriptCache(), v = cache.get("AV_ALMTAGS");
  if (!v) { var cfg = {}; try { var r = UrlFetchApp.fetch("https://manguito2000.github.io/catalogo-ntx/config.json?t=" + Date.now(), { muteHttpExceptions: true }); if (r.getResponseCode() === 200) cfg = JSON.parse(r.getContentText()); } catch (e) {}
    v = JSON.stringify((cfg.almacen || []).map(String)); if ((cfg.almacen || []).length) cache.put("AV_ALMTAGS", v, 600); }
  return JSON.parse(v).indexOf(String(tag)) >= 0;
}

/* ---------- VAPID: ES256 (ECDSA P-256 + SHA-256) con BigInt; k determinista (RFC 6979). Probado contra los vectores del RFC. ---------- */
var AV_EC = null;
function avEc() {
  if (AV_EC) return AV_EC;
  var B = function (h) { return BigInt("0x" + h); };
  AV_EC = { p: B("ffffffff00000001000000000000000000000000ffffffffffffffffffffffff"), n: B("ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551"),
    b: B("5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b"),
    G: [B("6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"), B("4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5")] };
  return AV_EC;
}
function avMod(a, m) { var r = a % m; return r < BigInt(0) ? r + m : r; }
function avPow(b, e, m) { var r = BigInt(1), one = BigInt(1), two = BigInt(2); b = avMod(b, m); while (e > BigInt(0)) { if (e % two === one) r = (r * b) % m; b = (b * b) % m; e = e / two; } return r; }
function avInv(a, m) { return avPow(a, m - BigInt(2), m); }
// puntos en coordenadas jacobianas [X, Y, Z]; Z = 0 es el infinito
function avDbl(P) {
  var p = avEc().p, X = P[0], Y = P[1], Z = P[2], z = BigInt(0), three = BigInt(3), two = BigInt(2), four = BigInt(4), eight = BigInt(8);
  if (Z === z || Y === z) return [BigInt(1), BigInt(1), z];
  var YY = (Y * Y) % p, S = (four * X * YY) % p, ZZ = (Z * Z) % p, M = (three * (X - ZZ) * (X + ZZ)) % p;
  var X3 = avMod(M * M - two * S, p), Y3 = avMod(M * (S - X3) - eight * YY * YY, p), Z3 = (two * Y * Z) % p;
  return [X3, Y3, Z3];
}
function avAdd(P, Q) {
  var p = avEc().p, z = BigInt(0), two = BigInt(2);
  if (P[2] === z) return Q; if (Q[2] === z) return P;
  var Z1Z1 = (P[2] * P[2]) % p, Z2Z2 = (Q[2] * Q[2]) % p, U1 = (P[0] * Z2Z2) % p, U2 = (Q[0] * Z1Z1) % p;
  var S1 = (P[1] * Q[2] * Z2Z2) % p, S2 = (Q[1] * P[2] * Z1Z1) % p;
  if (U1 === U2) return S1 === S2 ? avDbl(P) : [BigInt(1), BigInt(1), z];
  var H = avMod(U2 - U1, p), R = avMod(S2 - S1, p), HH = (H * H) % p, HHH = (H * HH) % p, V = (U1 * HH) % p;
  var X3 = avMod(R * R - HHH - two * V, p), Y3 = avMod(R * (V - X3) - S1 * HHH, p), Z3 = (P[2] * Q[2] * H) % p;
  return [X3, Y3, Z3];
}
function avMul(k, G) {
  var R = [BigInt(1), BigInt(1), BigInt(0)], A = [G[0], G[1], BigInt(1)], s = k.toString(2);
  for (var i = 0; i < s.length; i++) { R = avDbl(R); if (s[i] === "1") R = avAdd(R, A); }
  var p = avEc().p, zi = avInv(R[2], p), zi2 = (zi * zi) % p;
  return [(R[0] * zi2) % p, (R[1] * zi2 * zi) % p];
}
// bytes: arreglos de 0..255
function avHex(b) { return b.map(function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
function avInt(b) { return BigInt("0x" + (avHex(b) || "0")); }
function avBytes(n, len) { var h = n.toString(16); while (h.length < len * 2) h = "0" + h; var o = []; for (var i = 0; i < len; i++) o.push(parseInt(h.substr(i * 2, 2), 16)); return o; }
function avU(b) { return b.map(function (x) { return x & 255; }); }
function avS(b) { return b.map(function (x) { return x > 127 ? x - 256 : x; }); }
function avSha(b) { return avU(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, avS(b))); }
function avHmac(k, b) { return avU(Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_256, avS(b), avS(k))); }
function avUtf8(s) { return avU(Utilities.newBlob(s).getBytes()); }
function avB64(b) { return Utilities.base64EncodeWebSafe(avS(b)).replace(/=+$/, ""); }
function avFirma(d, msg) {
  var C = avEc(), n = C.n, h = avSha(msg), z = avMod(avInt(h), n), x = avBytes(d, 32), h1 = avBytes(z, 32);
  var V = [], K = []; for (var i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = avHmac(K, V.concat([0], x, h1)); V = avHmac(K, V);
  K = avHmac(K, V.concat([1], x, h1)); V = avHmac(K, V);
  for (;;) {
    V = avHmac(K, V); var k = avInt(V);
    if (k > BigInt(0) && k < n) {
      var r = avMod(avMul(k, C.G)[0], n);
      if (r > BigInt(0)) { var s = avMod(avInv(k, n) * avMod(z + r * d, n), n); if (s > BigInt(0)) return avBytes(r, 32).concat(avBytes(s, 32)); }
    }
    K = avHmac(K, V.concat([0])); V = avHmac(K, V);
  }
}
function avClaves() {
  var props = PropertiesService.getScriptProperties(), d = props.getProperty("AV_PRIV"), pub = props.getProperty("AV_PUB");
  if (d && pub) return { d: BigInt("0x" + d), pub: pub };
  var C = avEc(), sem = avSha(avUtf8(Utilities.getUuid() + Utilities.getUuid() + Date.now() + Math.random()));
  var dn = avMod(avInt(sem), C.n - BigInt(1)) + BigInt(1), Q = avMul(dn, C.G);
  pub = avB64([4].concat(avBytes(Q[0], 32), avBytes(Q[1], 32)));
  props.setProperty("AV_PRIV", dn.toString(16)); props.setProperty("AV_PUB", pub);
  return { d: dn, pub: pub };
}
function avJwt(aud, K) {
  var cab = avB64(avUtf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  var cue = avB64(avUtf8(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: AV.sub })));
  return cab + "." + cue + "." + avB64(avFirma(K.d, avUtf8(cab + "." + cue)));
}
