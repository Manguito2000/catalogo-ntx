// FASE 4 del portal de ventas NTX (operación). Archivo aparte dentro del mismo proyecto de Apps Script del receptor
var VER_fase4 = "0be617a2";   // sello de versión: lo pone herramientas/sellos.py, no se edita a mano
// (usa sus funciones: json, ADMIN, VENDEDORES, vendedorDe, cfgPortal, pdHoja, pdFilas, pdPon, pdFila, pdProductos, pdGet, pdSeguro, pdSku, fecha).
// No escribe en Holded: todo queda en la hoja de control.
//
// 4.1 Demanda sin stock y «avísame» (hoja «Demanda»)
//   Del vendedor (con su código y dispositivo):
//     ?a=f4dem&pc=<código>&q=<cantidad>&cli=<cliente>   anota que pidió algo sin stock (una sola solicitud abierta por vendedor y código)
//     ?a=f4demx&pc=<código>                             cancela su aviso
//     ?a=f4dems                                         sus avisos abiertos
//   Administración (llave k = ADMIN):
//     ?a=f4dema                                         ranking por código: veces pedido, unidades, vendedores, clientes, stock de hoy
//     ?a=f4demok&pc=<código>                             da por atendidas todas las solicitudes abiertas de ese código
// 4.4 Carpeta digital (PDF de las notas y presupuestos de un cliente)
//   Del vendedor (no del almacén) o de administración:
//     ?a=f4pdf&t=n|p&id=<documento>                     el PDF en base64 ({estado:"ok", pdf}); solo si el documento es de un cliente de su cartera
//                                                       y, para el vendedor, nunca una nota BCV con descuento (es el ajuste interno del diferencial cambiario)
//   (nunca uses «c» ni «sid» como nombre de parámetro: Apps Script los reserva y la petición no llega)
// 4.5 Listas de precios digitales (23 dic 2026)
//   De cualquier vendedor (con su código y dispositivo) o de administración:
//     ?a=f4listas                                       {estado:"ok", t:<hora de lectura>, p:{código:[USD, BCV, stock]}}: el teléfono arma el PDF con esto y listas.json
//   No depende de la PC, del Excel ni de tareas programadas. Lee Holded como mucho cada 2 h (3 llamadas) y solo si alguien abre la sección.
// 4.3 Por despachar (hoja «Despachos»)
//   Cada nota que administración convierte desde el portal entra sola a la cola (f3Convertir llama a f4DespAlta). También se puede agregar a mano.
//   (24 dic 2026, NE4347) Las creadas fuera del portal (en Holded o por el chat) también entran solas: f4DespDeFuera, desde pdCiclo y al abrir la cola.
//   Del almacén (vendedor cuyo tag esté en config.json › almacen) o de administración:
//     ?a=f4desps                                        cola: por despachar y las que salieron en los últimos 10 días
//     ?a=f4despok&id=<nota>&n=<quién retira, opcional>  marca que la mercancía salió
//     ?a=f4despno&id=<nota>                             deshacer «Salió» (30 dic 2026): la nota vuelve a «por despachar»
//   Administración:
//     ?a=f4despadd&num=<NE####>                         agrega una nota de Holded a la cola (por su número)
//     ?a=f4despx&id=<nota>                              la saca de la cola (agregada por error)

var F4_DEM = ["Fecha", "Vendedor", "Código", "Cantidad", "Cliente", "Estado", "ts", "id", "tag", "tsa"];
var F4_DESP = ["Nota", "Cliente", "Vendedor", "Líneas", "Total $", "Estado", "Entró", "Salió", "Retira", "id", "tag", "ts", "tss", "quien", "listo", "corr"];

function f4Ruta(q) {
  var a = String(q.a || "");
  if (a.indexOf("f4") !== 0) return null;
  if (a === "f4listas") return json(pdSeguro(function () { return String(q.k || "") === ADMIN || vendedorDe(q) ? lsListas() : { estado: "no", msg: "Dispositivo o código no autorizado" }; }));
  if (a === "f4dem") return json(pdSeguro(function () { return f4DemNueva(q); }));
  if (a === "f4demx") return json(pdSeguro(function () { return f4DemCancela(q); }));
  if (a === "f4dems") return json(pdSeguro(function () { return f4DemMias(q); }));
  if (a === "f4pdf") {
    var adm = String(q.k || "") === ADMIN, tg = adm ? "admin" : vendedorDe(q);
    if (!tg) return json({ estado: "no", msg: "No autorizado" });
    var al = cfgPortal().almacen; if (!adm && Array.isArray(al) && al.map(f4Tag).indexOf(f4Tag(tg)) >= 0) return json({ estado: "no", msg: "Esto no es del almacén" });
    return json(pdSeguro(function () { return f4Pdf(q, tg, adm); }));
  }
  if (a === "f4desps" || a === "f4despok" || a === "f4despno") {
    var quien = f4Quien(q); if (!quien) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { if (a === "f4desps") { f4DespSinc(); return f4DespLista(); } return a === "f4despno" ? f4DespNoSale(q, quien) : f4DespSale(q, quien); }));
  }
  if (a === "f4listos") {   // los pedidos listos para retirar de ESTE vendedor (administración ve todos)
    var adm2 = String(q.k || "") === ADMIN, tg2 = adm2 ? "admin" : vendedorDe(q); if (!tg2) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return f4Listos(tg2); }));
  }
  if (a === "f4retira") {   // (18 dic 2026) «Ya lo retiré»: el vendedor confirma que se llevó SU pedido (respaldo si nadie marcó YA SALIÓ)
    var tgr = vendedorDe(q); if (!tgr) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return f4Retira(q, tgr); }));
  }
  if (a === "f4desplisto") {
    var qn2 = f4Quien(q); if (!qn2) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return f4DespListo(q, qn2); }));
  }
  if (a === "f4camnew" || a === "f4cams") {   // «No alcanza»: el almacén pide cambiar cantidades; administración las aprueba
    var qc = f4Quien(q); if (!qc) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return a === "f4cams" ? f4CamLista(q, qc) : f4CamNueva(q, qc); }));
  }
  if (a === "f4tars" || a === "f4tarok" || a === "f4tarresp" || a === "f4tarfotov" || a === "f4cont" || a === "f4conts" || a === "f4contmas") {   // tareas y conteo del almacén: lo usan el almacén y administración
    var qn = f4Quien(q); if (!qn) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return { f4tars: f4TarLista, f4tarok: f4TarOk, f4tarresp: f4TarResp, f4tarfotov: f4TarFotoVer, f4cont: f4ContGuarda, f4conts: f4ContLista, f4contmas: f4ContMas }[a](q, qn); }));
  }
  var f = { f4dema: f4DemAdm, f4demok: f4DemOk, f4despadd: f4DespAgrega, f4despx: f4DespQuita, f4tarnew: f4TarNueva, f4tarx: f4TarQuita, f4tarfija: f4TarFija, f4camres: f4CamRes, f4contadd: f4ContAgrega, f4contx: f4ContQuita, f4difres: f4DifRes }[a];
  if (!f) return null;
  if (String(q.k || "") !== ADMIN) return json({ estado: "no", msg: "No autorizado" });
  return json(pdSeguro(function () { return f(q); }));
}
/* El PDF de una nota (t = n) o de un presupuesto (t = p) de Holded, solo si el documento es de un cliente del vendedor (misma regla que los cobros: su etiqueta en el cliente o en el documento). */
function f4Pdf(q, tag, adm) {
  var t = String(q.t) === "p" ? "estimate" : "invoice", id = String(q.id || "").replace(/[^a-f0-9]/g, "");
  if (id.length !== 24) return { estado: "error", msg: "Documento no válido" };
  if (!adm) {
    var d = pdGet("documents/" + t + "/" + id), cont = pdGet("contacts/" + d.contact);
    if (!notaDeVendedor(d, cont, tag)) return { estado: "error", msg: "Ese documento no es de un cliente de tu cartera" };
    // Nota BCV con el ajuste interno del diferencial cambiario: el PDF de Holded lo mostraría como descuento al cliente. Ante la duda, no se entrega.
    if (t === "invoice" && (Number(d.discount) || 0) > 0) { var bcv = true; try { bcv = typeof f3EsBcv !== "function" || f3EsBcv(d); } catch (e) { bcv = true; }
      if (bcv) return { estado: "error", msg: "Las notas BCV no se entregan en PDF desde aquí: llevan el ajuste interno del diferencial cambiario." }; }
  }
  var r = pdGet("documents/" + t + "/" + id + "/pdf"), b = r && (r.data || (typeof r === "string" ? r : ""));
  if (!b) return { estado: "error", msg: "Holded no entregó el PDF." };
  return { estado: "ok", pdf: b };
}
function f4Ahora() { return Math.floor(Date.now() / 1000); }
function f4Tag(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function f4Nombre(tag) { return String((VENDEDORES[tag] || {}).nombre || tag).replace(/\s*\(.*\)$/, ""); }
/* quién pregunta por el almacén: administración (k) o un vendedor cuyo tag está en config.json › almacen */
function f4Quien(q) {
  if (String(q.k || "") === ADMIN) return "admin";
  var tag = vendedorDe(q); if (!tag) return null;
  var al = cfgPortal().almacen; if (!Array.isArray(al)) return null;
  return al.map(f4Tag).indexOf(f4Tag(tag)) >= 0 ? tag : null;
}

/* ---------- 4.1 demanda sin stock ---------- */
function f4Cod(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9._\/-]/g, "").slice(0, 40); }
function f4DemNueva(q) {
  var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var c = f4Cod(q.pc || q.c); if (!c) return { estado: "error", msg: "Falta el código" };
  var cant = Math.max(1, Math.min(999, Math.round(Number(q.q) || 1))), cli = String(q.cli || "").slice(0, 80);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Demanda", F4_DEM), F = pdFilas(h, F4_DEM);
    var ya = F.filter(function (f) { return String(f.tag) === tag && String(f["Código"]) === c && String(f.Estado) === "abierta"; })[0];
    if (ya) { pdPon(h, F4_DEM, ya.fila, { "Cantidad": cant, "Cliente": cli || ya.Cliente }); return f4DemMias(q); }       // repetir el toque no duplica
    var ts = f4Ahora();
    h.appendRow(pdFila(F4_DEM, { "Fecha": fecha(new Date(ts * 1000).toISOString()), "Vendedor": f4Nombre(tag), "Código": c, "Cantidad": cant, "Cliente": cli,
      "Estado": "abierta", ts: ts, id: Utilities.getUuid().slice(0, 8), tag: tag, tsa: "" }));
    return f4DemMias(q);
  } finally { lock.releaseLock(); }
}
function f4DemCancela(q) {
  var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var c = f4Cod(q.pc || q.c), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Demanda", F4_DEM);
    pdFilas(h, F4_DEM).filter(function (f) { return String(f.tag) === tag && String(f["Código"]) === c && String(f.Estado) === "abierta"; })
      .forEach(function (f) { pdPon(h, F4_DEM, f.fila, { "Estado": "cancelada", tsa: f4Ahora() }); });
    return f4DemMias(q);
  } finally { lock.releaseLock(); }
}
function f4DemMias(q) {
  var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var m = pdFilas(pdHoja("Demanda", F4_DEM), F4_DEM).filter(function (f) { return String(f.tag) === tag && String(f.Estado) === "abierta"; })
    .map(function (f) { return { c: String(f["Código"]), q: Number(f["Cantidad"]) || 1, cli: String(f.Cliente || ""), t: Number(f.ts) || 0 }; });
  return { estado: "ok", dem: m };
}
function f4DemAdm() {
  var lim = f4Ahora() - 90 * 86400, R = {}, P = {};
  try { P = pdProductos(); } catch (e) {}
  pdFilas(pdHoja("Demanda", F4_DEM), F4_DEM).forEach(function (f) {
    if (String(f.Estado) !== "abierta" || Number(f.ts) < lim) return;
    var c = String(f["Código"]), r = R[c] || (R[c] = { c: c, n: 0, u: 0, v: {}, cl: {}, t: 0, quien: [] });
    r.n++; r.u += Number(f["Cantidad"]) || 0; r.v[String(f.Vendedor)] = 1; if (f.Cliente) r.cl[String(f.Cliente)] = 1; r.t = Math.max(r.t, Number(f.ts) || 0);
  });
  var lista = Object.keys(R).map(function (c) {
    var r = R[c], p = P[c], st = p && typeof p.stock === "number" ? p.stock : null;
    var hay = st != null && st > (p.con ? 8 : 0);                                                           // conectores: 8 o menos cuenta como sin stock
    return { c: c, n: r.n, u: r.u, v: Object.keys(r.v), cl: Object.keys(r.cl).slice(0, 6), t: r.t, st: st, hay: hay };
  }).sort(function (a, b) { return (b.hay - a.hay) || (b.n - a.n) || (b.u - a.u); });
  return { estado: "ok", dem: lista };
}
function f4DemOk(q) {
  var c = f4Cod(q.pc || q.c), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Demanda", F4_DEM);
    pdFilas(h, F4_DEM).filter(function (f) { return String(f["Código"]) === c && String(f.Estado) === "abierta"; })
      .forEach(function (f) { pdPon(h, F4_DEM, f.fila, { "Estado": "atendida", tsa: f4Ahora() }); });
    return f4DemAdm();
  } finally { lock.releaseLock(); }
}

/* ---------- 4.3 por despachar ---------- */
function f4DespFila(x) {
  var l = []; try { l = JSON.parse(String(x["Líneas"] || "[]")); } catch (e) {}
  return { id: String(x.id), num: String(x.Nota), cli: String(x.Cliente), ven: String(x.Vendedor), tag: String(x.tag), l: l, tot: Number(x["Total $"]) || 0,
    est: String(x.Estado), t: Number(x.ts) || 0, ts: Number(x.tss) || 0, ret: String(x.Retira || ""), quien: String(x.quien || ""), listo: Number(x.listo) || 0, corr: Number(x.corr) || 0 };
}
/* Lo que hay que entregar de una nota: { código: unidades }. Los ajustes (garantía, redondeo: líneas sin producto, en negativo o que empiezan por «Ajuste») no se despachan */
function f4DespCant(prods) {
  var u = {};
  (prods || []).forEach(function (p) {
    if (!p.productId && !p.sku && (Number(p.price) < 0 || /^\s*ajuste/i.test(String(p.name || "")))) return;
    var s = pdSku(p); if (s && (Number(p.units) || 0) > 0) u[s] = (u[s] || 0) + Number(p.units);
  });
  return u;
}
/* Notas creadas FUERA del portal (en Holded o por el chat): entran solas a la cola. Recibe una lista de notas que otra revisión ya leyó: no gasta llamadas.
   · Solo las creadas desde F4_FUERA.desde (la fecha de creación va en los 8 primeros caracteres del id), para no llenar la cola con notas viejas ya entregadas.
   · Espera F4_FUERA.espera segundos (más de los 6 minutos que puede durar una ejecución) para no adelantarse a «Convertir», que anota la nota ya sin lo que falta.
   · No repite: ni las que ya están (en cualquier estado), ni las que el vendedor marcó «Ya lo retiré» (fila con id «r» + número), ni las que administración sacó de la cola. */
var F4_FUERA = { desde: 1798084800, espera: 420 };                                       // 24 dic 2026, 00:00 de Caracas
function f4FueraNo() { try { var l = JSON.parse(PropertiesService.getScriptProperties().getProperty("F4_FUERA_NO") || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function f4DespDeFuera(notas) {
  var ahora = f4Ahora(), cand = (notas || []).filter(function (n) {
    var t = parseInt(String(n && n.id || "").slice(0, 8), 16) || 0;
    return t >= F4_FUERA.desde && t <= ahora - F4_FUERA.espera && !n.draft && /^NE/i.test(String(n.docNumber || "")) &&
      (n.products || []).some(function (p) { return p.productId && Number(p.units) > 0; });
  });
  if (!cand.length) return [];
  var esta = {}, no = f4FueraNo(), nuevas = [];
  pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).forEach(function (f) { esta[String(f.id)] = 1; });
  cand.sort(function (a, b) { return String(a.id) < String(b.id) ? -1 : 1; }).forEach(function (n) {
    if (esta[String(n.id)] || esta["r" + String(n.docNumber).toUpperCase().replace(/[^A-Z0-9]/g, "")] || no.indexOf(String(n.id)) >= 0) return;
    try { f4DespAlta(n); nuevas.push(String(n.docNumber)); } catch (e) { Logger.log("nota de fuera " + n.docNumber + ": " + (e && e.message || e)); }   // se reintenta en la próxima vuelta
  });
  return nuevas;
}
/* alta desde una nota de Holded (la de f3Convertir, la de «agregar a mano» o la creada fuera del portal); no repite una nota que ya está */
function f4DespAlta(n) {
  var id = String(n.id || ""); if (!id) return;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP);
    if (pdFilas(h, F4_DESP).some(function (f) { return String(f.id) === id; })) return;
    var u = f4DespCant(n.products);
    var lineas = Object.keys(u).map(function (s) { return [s, u[s]]; });
    if (!lineas.length) return;
    var tag = ""; (n.tags || []).forEach(function (t) { if (!tag && VENDEDORES[f4Tag(t)]) tag = f4Tag(t); });
    var ts = f4Ahora();
    h.appendRow(pdFila(F4_DESP, { "Nota": String(n.docNumber || ""), "Cliente": String(n.contactName || ""), "Vendedor": tag ? f4Nombre(tag) : "", "Líneas": JSON.stringify(lineas),
      "Total $": Math.round(Number(n.total) * 100) / 100, "Estado": "por despachar", "Entró": fecha(new Date(ts * 1000).toISOString()), "Salió": "", "Retira": "", id: id, tag: tag, ts: ts, tss: "", quien: "" }));
  } finally { lock.releaseLock(); }
}
/* Las notas por despachar se ponen al día con lo que dice la nota en Holded (si administración la editó después de convertirla). Se revisa al abrir
   la cola, como mucho una vez cada 5 minutos y con UNA sola llamada (la lista de notas). Si algo cambió: renglones y total nuevos y marca
   «Corregida · a imprimir»; si además subió una cantidad o entró un código, deja de estar «lista para retirar». Si Holded no responde, queda lo que había. */
function f4DespMapa(l) { var m = {}; (l || []).forEach(function (x) { var c = String(x[0]); m[c] = (m[c] || 0) + (Number(x[1]) || 0); }); return m; }
function f4DespSinc() {
  var cache = CacheService.getScriptCache(); if (cache.get("F4_SINC")) return;
  var lock = null;
  try {
    var esPor = function (f) { return String(f.Estado) === "por despachar"; };
    var pend = pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).filter(esPor); if (!pend.length) return;
    cache.put("F4_SINC", "1", 300);
    var ahora = f4Ahora(), desde = Math.min.apply(null, pend.map(function (f) { return Number(f.ts) || ahora; })) - 75 * 86400, N = {};
    var leidas = pdGet("documents/invoice?starttmp=" + desde + "&endtmp=" + (ahora + 86400)); leidas.forEach(function (n) { N[String(n.id)] = n; });
    try { f4DespDeFuera(leidas); } catch (eF) { Logger.log("notas de fuera: " + (eF && eF.message || eF)); }      // antes del candado: f4DespAlta usa el suyo
    lock = LockService.getScriptLock(); lock.waitLock(20000);
    var h = pdHoja("Despachos", F4_DESP); f4Cabeza(h, F4_DESP, ["listo", "corr"]);
    pdFilas(h, F4_DESP).filter(esPor).forEach(function (f) {                                  // se relee dentro del candado: pudo salir mientras tanto
      var n = N[String(f.id)]; if (!n || !Array.isArray(n.products)) return;
      var nue = f4DespCant(n.products), ks = Object.keys(nue); if (!ks.length) return;
      var l = []; try { l = JSON.parse(String(f["Líneas"] || "[]")); } catch (e) {}
      var vie = f4DespMapa(l), igual = ks.length === Object.keys(vie).length && ks.every(function (c) { return vie[c] === nue[c]; }); if (igual) return;
      var v = { "Líneas": JSON.stringify(ks.map(function (c) { return [c, nue[c]]; })), "Total $": Math.round(Number(n.total) * 100) / 100, "corr": f4Ahora() };
      if (ks.some(function (c) { return nue[c] > (vie[c] || 0); })) v.listo = "";
      pdPon(h, F4_DESP, f.fila, v);
    });
  } catch (e) { Logger.log("poner al día los despachos: " + (e && e.message || e)); }
  finally { if (lock) try { lock.releaseLock(); } catch (e2) {} }
}
function f4DespLista() {
  var lim = f4Ahora() - 10 * 86400;
  var l = pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).filter(function (f) { return String(f.Estado) === "por despachar" || Number(f.tss) >= lim; }).map(f4DespFila);
  l.sort(function (a, b) { return (a.est === b.est ? 0 : a.est === "por despachar" ? -1 : 1) || (a.est === "por despachar" ? a.t - b.t : b.ts - a.ts); });
  return { estado: "ok", desp: l };
}
function f4DespSale(q, quien) {
  var id = f4Id(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP), f = pdFilas(h, F4_DESP).filter(function (x) { return String(x.id) === id; })[0];
    if (!f) return { estado: "error", msg: "Nota no encontrada en la cola" };
    if (String(f.Estado) === "por despachar") {
      var ts = f4Ahora();
      pdPon(h, F4_DESP, f.fila, { "Estado": "salió", "Salió": fecha(new Date(ts * 1000).toISOString()), "Retira": String(q.n || "").slice(0, 80), tss: ts, quien: quien === "admin" ? "administración" : f4Nombre(quien) });
    }
    return f4DespLista();
  } finally { lock.releaseLock(); }
}
/* Deshacer «Salió» (30 dic 2026, NE4347: el almacén marcó una nota que seguía allí). Vuelve a «por despachar» y conserva «lista para retirar».
   El almacén deshace lo que marcó él o administración, pero no lo que confirmó el vendedor con «Ya lo retiré»: eso solo administración.
   Vale mientras la nota se ve en «Salieron hace poco» (10 días). Solo hojas: no llama a Holded. */
function f4DespNoSale(q, quien) {
  var id = f4Id(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP), f = pdFilas(h, F4_DESP).filter(function (x) { return String(x.id) === id; })[0];
    if (!f) return { estado: "error", msg: "Nota no encontrada en la cola" };
    if (String(f.Estado) !== "por despachar") {
      if (quien !== "admin" && String(f.quien).slice(-F4_AL_RETIRAR.length) === F4_AL_RETIRAR) return { estado: "error", msg: "El vendedor confirmó que la retiró. Si no es así, avísale a Reinhard." };
      if (f4Ahora() - Number(f.tss) > 10 * 86400) return { estado: "error", msg: "Salió hace más de 10 días: ya no se puede deshacer desde aquí." };
      pdPon(h, F4_DESP, f.fila, { "Estado": "por despachar", "Salió": "", "Retira": "", tss: "", quien: "" }); pdMisBorra(f4Tag(f.tag));
    }
    return f4DespLista();
  } finally { lock.releaseLock(); }
}
/* ---------- 4.8 «Ya lo retiré» (18 dic 2026) ----------
   Muchas veces nadie está en el almacén para marcar YA SALIÓ (Emerson va 1 o 2 veces por semana). El vendedor, que casi siempre está cuando se retira,
   lo confirma desde Mis pedidos. Solo notas suyas; queda escrito quién lo marcó. Solo hojas: no llama a Holded.
     ?a=f4retira&num=<NE>         marca que salió (si la nota no estaba en la cola, se anota con lo que dice su pedido)
     ?a=f4retira&num=<NE>&m=0     deshacer: solo lo que marcó ese mismo vendedor, y en las 2 horas siguientes */
var F4_AL_RETIRAR = " (al retirar)";
function f4Retira(q, tag) {
  var num = String(q.num || "").toUpperCase().replace(/[^A-Z0-9-]/g, ""), m = String(q.m) === "0" ? 0 : 1; if (!num) return { estado: "error", msg: "Falta el número de la nota" };
  var yo = f4Nombre(tag) + F4_AL_RETIRAR, lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP), f = pdFilas(h, F4_DESP).filter(function (x) { return String(x.Nota).toUpperCase() === num; })[0], ts = f4Ahora();
    var mio = function () { return pdMisPedidos(tag).ped.filter(function (p) { return String(p.nota).toUpperCase() === num; })[0]; };
    if (f && f4Tag(f.tag) !== f4Tag(tag) && !mio()) return { estado: "error", msg: "Esa nota no es tuya" };
    if (!m) {
      if (!f || String(f.Estado) === "por despachar") return { estado: "ok", ret: 0 };
      if (String(f.quien) !== yo || ts - Number(f.tss) > 7200) return { estado: "error", msg: "Ya no se puede deshacer desde aquí: avísale a administración" };
      pdPon(h, F4_DESP, f.fila, { "Estado": "por despachar", "Salió": "", tss: "", quien: "" }); pdMisBorra(tag); return { estado: "ok", ret: 0 };
    }
    if (f) { if (String(f.Estado) === "por despachar") pdPon(h, F4_DESP, f.fila, { "Estado": "salió", "Salió": fecha(new Date(ts * 1000).toISOString()), tss: ts, quien: yo }); }
    else {
      var p = mio(); if (!p) return { estado: "error", msg: "No encontré esa nota entre tus pedidos" };
      var l = String(p.lin || "").split(/\s*[,·]\s*/).map(function (t) { var k = /^(\d+)\s*×?\s*(\S+)/.exec(t); return k ? [k[2], Number(k[1])] : null; }).filter(Boolean);
      h.appendRow(pdFila(F4_DESP, { "Nota": num, "Cliente": p.cliente, "Vendedor": f4Nombre(tag), "Líneas": JSON.stringify(l), "Total $": p.total, "Estado": "salió", "Entró": "", "Salió": fecha(new Date(ts * 1000).toISOString()),
        "Retira": "", id: "r" + num.replace(/[^A-Z0-9]/g, ""), tag: tag, ts: ts, tss: ts, quien: yo }));
    }
    pdMisBorra(tag); return { estado: "ok", ret: ts };
  } finally { lock.releaseLock(); }
}
function f4Id(s) { return String(s || "").replace(/[^A-Za-z0-9]/g, ""); }
function f4DespAgrega(q) {
  var num = String(q.num || "").toUpperCase().replace(/[^A-Z0-9-]/g, ""); if (!num) return { estado: "error", msg: "Escribe el número de la nota" };
  var ahora = f4Ahora(), nota = pdGet("documents/invoice?starttmp=" + (ahora - 75 * 86400) + "&endtmp=" + (ahora + 86400)).filter(function (n) { return String(n.docNumber || "").toUpperCase() === num; })[0];
  if (!nota) return { estado: "error", msg: "No encontré la nota " + num + " en los últimos 75 días." };
  var n = pdGet("documents/invoice/" + nota.id);
  f4DespAlta(n);
  return f4DespLista();
}
function f4DespQuita(q) {
  var id = f4Id(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP), f = pdFilas(h, F4_DESP).filter(function (x) { return String(x.id) === id && String(x.Estado) === "por despachar"; })[0];
    if (f) {                                                                              // se recuerda, para que la revisión de notas de fuera no la vuelva a meter
      var no = f4FueraNo().filter(function (x) { return x !== id; }); no.push(id); PropertiesService.getScriptProperties().setProperty("F4_FUERA_NO", JSON.stringify(no.slice(-200)));
      h.deleteRow(f.fila);
    }
    return f4DespLista();
  } finally { lock.releaseLock(); }
}


/* ---------- 4.5 tareas del almacén y conteo del día (16 dic 2026) ----------
   Solo hojas de Google: no llama a Holded. Tareas libres (las pone administración) + la fija «Archivar las notas cobradas» (informativa, se activa con un interruptor).
   El conteo lo define config.json › conteo = { id, codigos: [...] } (5 a 10 códigos por visita); el almacén cuenta a ciegas y administración compara con el stock.
     ?a=f4tars                  tareas de hoy + conteo vigente (almacén y administración)
     ?a=f4tarok&id=<id>         marca o desmarca una tarea como hecha (id «archivar» = la fija); almacén y administración
     ?a=f4tarnew&ti=&no=&dia=   tarea libre nueva (solo administración; dia = aaaa-mm-dd opcional)
     ?a=f4tarx&id=              quita una tarea libre (solo administración)
     ?a=f4tarfija&on=1|0        activa o apaga «Archivar las notas cobradas» (solo administración)
     Conteo e inventario: ver 4.5b                                                                                                 */
var F4_TAR = ["id", "Tarea", "Nota", "Estado", "Creada", "Hecha", "Para", "quien", "ts", "items", "resp"];   // «ts»: pdHoja oculta desde esa columna; «items» y «resp» (tareas con respuestas, 20 dic 2026) se crean solas en la hoja que ya existe
// La hoja convierte «2026-12-17» en fecha: se devuelve siempre como texto aaaa-mm-dd.
function f4DiaTxt(v) { return v && typeof v.getTime === "function" ? Utilities.formatDate(v, SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("COB_HOJA") || "").getSpreadsheetTimeZone(), "yyyy-MM-dd") : String(v || ""); }
function f4Hoy() { return Utilities.formatDate(new Date(), "America/Caracas", "yyyy-MM-dd"); }
function f4Arch() { var o = {}; try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty("F4_ARCH") || "{}"); } catch (e) {} return o; }
function f4TarLista(q, quien) {
  var hoy = f4Hoy(), ar = f4Arch(), l = [];
  pdFilas(pdHoja("Tareas", F4_TAR), F4_TAR).forEach(function (f) {
    var est = String(f.Estado), para = f4DiaTxt(f.Para), hecha = est === "hecha";
    if (est === "quitada") return;
    if (para && para > hoy) return;                                                    // todavía no es su día
    if (hecha && Utilities.formatDate(new Date(Number(f.Hecha) * 1000), "America/Caracas", "yyyy-MM-dd") !== hoy) return;   // las hechas se ven solo el día en que se hicieron
    var o = { id: String(f.id), ti: String(f.Tarea), no: String(f.Nota || ""), hecha: hecha, para: para, t: Number(f.Creada) || 0 };
    var it = f4TarItems(f); if (it.length) { o.it = it.map(function (x, i) { return f4TarItemSale(x, f4TarRespDe(f)[i]); }); o.listos = o.it.filter(function (x) { return x.ok; }).length; }
    l.push(o);
  });
  l.sort(function (a, b) { return (a.hecha === b.hecha ? 0 : a.hecha ? 1 : -1) || a.t - b.t; });
  var cn = null; try { var cv = f4ContVigente(); if (cv) cn = f4ContSale(cv); } catch (e) { Logger.log("conteo: " + (e && e.message || e)); }
  return { estado: "ok", fija: { on: !!ar.on, hecha: ar.dia === hoy }, libres: l, conteo: cn, v: 2, hoy: hoy, admin: quien === "admin" };
}
function f4TarOk(q, quien) {
  var id = f4Id(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var hoy = f4Hoy();
    if (id === "archivar") { var ar = f4Arch(); ar.dia = ar.dia === hoy ? "" : hoy; PropertiesService.getScriptProperties().setProperty("F4_ARCH", JSON.stringify(ar)); return f4TarLista(q, quien); }
    var h = pdHoja("Tareas", F4_TAR), f = pdFilas(h, F4_TAR).filter(function (x) { return String(x.id) === id; })[0];
    if (!f || String(f.Estado) === "quitada") return { estado: "error", msg: "Esa tarea ya no existe" };
    if (f4TarItems(f).length) return { estado: "error", msg: "Esta tarea se marca sola cuando terminas todo lo que pide." };
    var hecha = String(f.Estado) === "hecha";
    pdPon(h, F4_TAR, f.fila, { "Estado": hecha ? "abierta" : "hecha", "Hecha": hecha ? "" : f4Ahora(), "quien": quien === "admin" ? "administración" : f4Nombre(quien) });
    return f4TarLista(q, quien);
  } finally { lock.releaseLock(); }
}
function f4TarNueva(q) {
  var ti = String(q.ti || "").replace(/\s+/g, " ").trim().slice(0, 120); if (!ti) return { estado: "error", msg: "Escribe la tarea" };
  var dia = /^\d{4}-\d{2}-\d{2}$/.test(String(q.dia || "")) ? String(q.dia) : "", lock = LockService.getScriptLock(); lock.waitLock(20000);
  var its = f4TarParse(q.it); if (String(q.it || "").trim() && !its.length) { lock.releaseLock(); return { estado: "error", msg: "No entendí los artículos. Una línea por artículo: CÓDIGO | fotos (con coma) | resultados (con coma)" }; }
  try { var h = f4TarAsegura(pdHoja("Tareas", F4_TAR)); h.appendRow(["t" + Utilities.getUuid().replace(/-/g, "").slice(0, 10), ti, String(q.no || "").slice(0, 300), "abierta", f4Ahora(), "", dia ? "'" + dia : "", "", "", its.length ? JSON.stringify(its) : "", ""]); }
  finally { lock.releaseLock(); }
  return f4TarLista(q, "admin");
}
function f4TarQuita(q) {
  var id = f4Id(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var h = pdHoja("Tareas", F4_TAR), f = pdFilas(h, F4_TAR).filter(function (x) { return String(x.id) === id; })[0]; if (f) pdPon(h, F4_TAR, f.fila, { "Estado": "quitada" }); }
  finally { lock.releaseLock(); }
  return f4TarLista(q, "admin");
}
/* ---------- 4.5c tareas con respuestas (20 dic 2026) ----------
   Una tarea puede traer artículos («items»): cada uno pide fotos (con nombre) y/o un resultado a elegir, más un comentario opcional.
   El almacén responde dentro de la misma tarea; cuando todo está completo la tarea se marca sola y llega UN correo a administración con los resultados y las fotos adjuntas.
     ?a=f4tarresp&id=&i=&v=&cm=     guarda el resultado y/o el comentario del artículo i (almacén y administración)
     POST {a:"tafoto", cod, d, x:{id,i,s}, tipo, b64}   foto s del artículo i (la manda el teléfono ya reducida; doPost en cobranzas_apps_script.gs la pasa a f4TarFoto)
     ?a=f4tarfotov&id=&i=&s=        una foto (solo administración)
   Formato del texto de artículos (administración): una línea por artículo →  CÓDIGO | Foto 1, Foto 2 | Resultado A, Resultado B   (fotos y resultados son opcionales) */
function f4TarAsegura(h) {
  if (String(h.getRange(1, 10).getValue() || "") !== "items") {
    h.getRange(1, 10, 1, 2).setValues([["items", "resp"]]).setFontWeight("bold");
    h.getRange(1, 10, h.getMaxRows(), 2).setNumberFormat("@"); try { h.hideColumns(10, 2); } catch (e) {}
  }
  return h;
}
function f4TarParse(txt) {
  var out = [];
  String(txt || "").split(/\r?\n/).forEach(function (ln) {
    var p = ln.split("|"), c = String(p[0] || "").replace(/\s+/g, " ").trim().slice(0, 60); if (!c) return;
    var lista = function (v) { return String(v || "").split(",").map(function (x) { return x.replace(/\s+/g, " ").trim().slice(0, 40); }).filter(Boolean).slice(0, 6); };
    var f = lista(p[1]), r = lista(p[2]); if (!f.length && !r.length) f = ["Foto"];   // sin nada: al menos una foto
    out.push({ c: c, f: f, r: r });
  });
  return out.slice(0, 40);
}
function f4TarJson(v, vacio) { try { var o = JSON.parse(String(v || "")); return o && typeof o === "object" ? o : vacio; } catch (e) { return vacio; } }
function f4TarItems(f) { var a = f4TarJson(f.items, []); return Array.isArray(a) ? a : []; }
function f4TarRespDe(f) { return f4TarJson(f.resp, {}); }
function f4TarItemSale(x, r) {
  r = r || {}; var fo = (x.f || []).map(function (_, s) { return !!(r.fo && r.fo[s]); }), v = String(r.v || "");
  var ok = fo.every(function (b) { return b; }) && (!(x.r || []).length || (x.r || []).indexOf(v) >= 0);
  return { c: x.c, f: x.f || [], r: x.r || [], fo: fo, v: v, cm: String(r.cm || ""), ok: ok };
}
function f4TarBusca(h, id) { return pdFilas(h, F4_TAR).filter(function (x) { return String(x.id) === id; })[0]; }
function f4TarResp(q, quien) {
  var id = f4Id(q.id), i = Math.round(Number(q.i)), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = f4TarAsegura(pdHoja("Tareas", F4_TAR)), f = f4TarBusca(h, id);
    if (!f || String(f.Estado) === "quitada") return { estado: "error", msg: "Esa tarea ya no existe" };
    var its = f4TarItems(f); if (!(i >= 0 && i < its.length)) return { estado: "error", msg: "No encontré ese artículo" };
    var R = f4TarRespDe(f), r = R[i] || (R[i] = { fo: [], v: "", cm: "" });
    if (q.v != null) { var v = String(q.v); if (v && (its[i].r || []).indexOf(v) < 0) return { estado: "error", msg: "Esa opción no existe" }; r.v = v; }
    if (q.cm != null) r.cm = String(q.cm).replace(/\s+/g, " ").trim().slice(0, 200);
    pdPon(h, F4_TAR, f.fila, { "resp": JSON.stringify(R) });
    f4TarCierra(h, f4TarBusca(h, id), quien);
    return f4TarLista(q, quien);
  } finally { lock.releaseLock(); }
}
// POST {a:"tafoto", cod, d, k?, x:{id, i, s}, tipo, b64}
function f4TarFoto(b) {
  var quien = f4Quien(b); if (!quien) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var tipo = String(b.tipo || ""), ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[tipo];
  if (!ext) return { estado: "error", msg: "Solo se aceptan fotos" };
  var x = b.x || {}, id = f4Id(x.id), i = Math.round(Number(x.i)), s = Math.round(Number(x.s));
  var bytes = Utilities.base64Decode(String(b.b64 || ""));
  if (bytes.length < 200 || bytes.length > 6 * 1024 * 1024) return { estado: "error", msg: "La foto está vacía o pesa más de 6 MB" };
  var lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    var h = f4TarAsegura(pdHoja("Tareas", F4_TAR)), f = f4TarBusca(h, id);
    if (!f || String(f.Estado) === "quitada") return { estado: "error", msg: "Esa tarea ya no existe" };
    var its = f4TarItems(f); if (!(i >= 0 && i < its.length) || !(s >= 0 && s < (its[i].f || []).length)) return { estado: "error", msg: "No encontré esa foto" };
    var R = f4TarRespDe(f), r = R[i] || (R[i] = { fo: [], v: "", cm: "" });
    var nombre = "TAREA_" + id + "_" + String(its[i].c).replace(/[^\wÁÉÍÓÚÑáéíóúñ .-]/g, "") + "_" + String(its[i].f[s]).replace(/[^\wÁÉÍÓÚÑáéíóúñ .-]/g, "") + "." + ext;
    var arch = f4TarCarpeta().createFile(Utilities.newBlob(bytes, tipo, nombre));
    if (r.fo && r.fo[s]) { try { DriveApp.getFileById(r.fo[s]).setTrashed(true); } catch (e) {} }   // repetir la foto reemplaza la anterior
    r.fo = r.fo || []; r.fo[s] = arch.getId();
    pdPon(h, F4_TAR, f.fila, { "resp": JSON.stringify(R) });
    f4TarCierra(h, f4TarBusca(h, id), quien);
    return f4TarLista(b, quien);
  } finally { lock.releaseLock(); }
}
function f4TarCarpeta() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty("F4_TAR_DIR");
  if (id) try { return DriveApp.getFolderById(id); } catch (e) {}
  var c = DriveApp.createFolder("Tareas Emerson NTX"); props.setProperty("F4_TAR_DIR", c.getId()); return c;
}
function f4TarFotoVer(q, quien) {
  if (quien !== "admin") return { estado: "no", msg: "No autorizado" };
  var f = f4TarBusca(pdHoja("Tareas", F4_TAR), f4Id(q.id)), i = Math.round(Number(q.i)), s = Math.round(Number(q.s)); if (!f) return { estado: "error", msg: "No encontré la tarea" };
  var R = f4TarRespDe(f)[i], its = f4TarItems(f); if (!R || !R.fo || !R.fo[s]) return { estado: "error", msg: "No hay foto" };
  var blob = DriveApp.getFileById(R.fo[s]).getBlob();
  return { estado: "ok", n: (its[i].f || []).length, tipo: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}
/* cuando todos los artículos están completos la tarea se marca hecha y llega un solo correo (con las fotos adjuntas); si después cambia una foto o un resultado no se avisa otra vez */
function f4TarCierra(h, f, quien) {
  var its = f4TarItems(f); if (!its.length) return;
  var R = f4TarRespDe(f), sal = its.map(function (x, i) { return f4TarItemSale(x, R[i]); });
  if (!sal.every(function (x) { return x.ok; }) || String(f.Estado) === "hecha") return;
  pdPon(h, F4_TAR, f.fila, { "Estado": "hecha", "Hecha": f4Ahora(), "quien": quien === "admin" ? "administración" : f4Nombre(quien) });
  try {
    var adj = [], filas = sal.map(function (x, i) {
      (x.f || []).forEach(function (n, s) { try { var b = DriveApp.getFileById(R[i].fo[s]).getBlob(); b.setName(String(x.c).replace(/[^\wÁÉÍÓÚÑáéíóúñ.-]/g, "_") + "_" + String(n).replace(/[^\wÁÉÍÓÚÑáéíóúñ.-]/g, "_") + ".jpg"); adj.push(b); } catch (e) {} });
      return "• " + x.c + (x.r.length ? " → " + x.v : "") + (x.f.length ? " (" + x.f.length + " foto" + (x.f.length > 1 ? "s" : "") + ")" : "") + (x.cm ? " · «" + x.cm + "»" : "");
    });
    MailApp.sendEmail({ to: destinatarios(), name: "Portal de ventas NTX", attachments: adj, subject: "Emerson terminó: " + String(f.Tarea),
      body: ["La tarea «" + String(f.Tarea) + "» quedó completa (" + sal.length + " de " + sal.length + ").", ""].concat(filas, ["", "Las fotos van adjuntas y también están en Drive › Tareas Emerson NTX. En la app: Admin › Tareas de Emerson."]).join("\n") });
  } catch (err) { Logger.log("aviso de tarea: " + (err && err.message || err)); }
}
/* UNA vez desde el editor: quita las tareas abiertas que mandaban las respuestas por WhatsApp y crea las de relays con respuestas (sin la del multímetro: no hay ese equipo en el almacén) dentro de la app */
function f4TarMigra() {
  var h = f4TarAsegura(pdHoja("Tareas", F4_TAR)), q = 0;
  pdFilas(h, F4_TAR).forEach(function (f) { if (String(f.Estado) === "abierta" && /whatsapp/i.test(String(f.Tarea) + " " + String(f.Nota))) { pdPon(h, F4_TAR, f.fila, { "Estado": "quitada" }); q++; } });
  var nuevas = [
    { ti: "Relays: fotos del cuerpo y de los pines", no: "Una foto de cada lado por artículo. Si repites una, reemplaza la anterior.", it: "RT09 | Cuerpo, Pines\n25230-7996A | Cuerpo, Pines" },
    { ti: "Relays: foto de los pines de frente", no: "Con el relay de frente, que se vean los pines.", it: "96312545 | Pines de frente\n9555034000 | Pines de frente\n8198022060 | Pines de frente\n8198022070 | Pines de frente" }
  ], ya = pdFilas(h, F4_TAR).filter(function (f) { return String(f.Estado) !== "quitada"; }).map(function (f) { return String(f.Tarea); }), n = 0;
  nuevas.forEach(function (t) { if (ya.indexOf(t.ti) >= 0) return; h.appendRow(["t" + Utilities.getUuid().replace(/-/g, "").slice(0, 10), t.ti, t.no, "abierta", f4Ahora(), "", "", "", "", JSON.stringify(f4TarParse(t.it)), ""]); n++; });
  Logger.log("Tareas quitadas: " + q + " · tareas nuevas: " + n);
}
function f4TarFija(q) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var ar = f4Arch(); ar.on = String(q.on) === "1"; PropertiesService.getScriptProperties().setProperty("F4_ARCH", JSON.stringify(ar)); } finally { lock.releaseLock(); }
  return f4TarLista(q, "admin");
}

/* ---------- 4.5b Conteo que lleva a corregir el inventario (16 dic 2026) ----------
   Qué se cuenta: lo que más se vende, lo que ya queda poco y lo que está en negativo (f4Rank: notas de 60 días + stock del almacén).
     config.json › conteo = { id:"aaaa-mm-dd", codigos:[...], porque:{código:texto} }  o  { id, auto:8 } (los elige f4Sugeridos).
     Lo que no se contó queda pendiente. Además: lo que Reinhard agrega y los lotes que pide el almacén (propiedad F4_CONT_X).
   Cómo: 1) el almacén cuenta sin ver el sistema; 2) al guardar se compara con el stock del ALMACÉN PRINCIPAL + lo de notas por despachar (ya bajó del sistema,
     pero sigue en el estante); 3) si no cuadra, cuenta otra vez; 4) si se confirma, queda como «diferencia» y, si es importante, avisa a administración;
     5) administración corrige el inventario (variación relativa por la API v2, con la explicación y la fecha), pide recontar o lo deja así.
     ?a=f4cont&art=&n=          guarda un conteo («art», no «cod»: cod es el código de acceso)               ?a=f4conts      lo de hoy (administración: además «difs»)
     ?a=f4contmas               lote de 5 más                   ?a=f4contadd&pc=A,B  agrega códigos (admin; pc=auto: 5 sugeridos)
     ?a=f4contx&pc=             quita un agregado (admin)       ?a=f4difres&id=&r=ok|no|rec&mo=   resuelve una diferencia (admin)
   Llamadas a Holded: 1 por conteo (se reusa 1 min), 3 por corrección y unas 5 al armar sugerencias (se reusan 12 h). Historial: hoja «Inventario contado». */
var F4_INV = ["Fecha", "Código", "Contó", "Sistema", "Sin despachar", "Diferencia", "Estado", "Explicación", "Quién contó", "Primer conteo", "Porqué", "ts", "id", "dia", "t", "tr", "imp"];
function f4Prop(k, def) { try { var v = JSON.parse(PropertiesService.getScriptProperties().getProperty(k) || "null"); return v == null ? def : v; } catch (e) { return def; } }
function f4PropPon(k, v) { PropertiesService.getScriptProperties().setProperty(k, JSON.stringify(v)); }
function f4InvFilas() { return pdFilas(pdHoja("Inventario contado", F4_INV), F4_INV).map(function (f) { f.dia = f4DiaTxt(f.dia); return f; }); }
var F4_FIN = { cuadra: 1, diferencia: 1, corregido: 1, "sin corregir": 1, trabajando: 1, revisar: 1 };   // conteos terminados (los demás hay que volver a contarlos)

// Almacén principal (no el de «carencias / en revisión»)
function f4Almacen() {
  var P = PropertiesService.getScriptProperties(), k = "F4_ALMACEN_ID2", wh = P.getProperty(k); if (wh) return wh;
  var l = pdGet("warehouses"), w = l.filter(function (x) { return x["default"] === true; })[0] || (l.length === 1 ? l[0] : null);
  if (!w) throw new Error("No sé cuál es el almacén principal"); wh = String(w.id); P.setProperty(k, wh); return wh;
}
function f4Ids() {   // código → [id del producto, precio]
  var ca = CacheService.getScriptCache(), v = ca.get("F4_IDS"); if (v) return JSON.parse(v);
  var i = pdProductos(), o = {}; Object.keys(i).forEach(function (c) { o[c] = [String(i[c].id), i[c].usd]; });
  try { ca.put("F4_IDS", JSON.stringify(o), 21600); } catch (e) {} return o;
}
function f4Estante(fresco) {   // id del producto → stock en el almacén principal
  var ca = CacheService.getScriptCache(), v = fresco ? null : ca.get("F4_EST"); if (v) return JSON.parse(v);
  var d = pdGet("warehouses/" + f4Almacen() + "/stock"), L = d && d.warehouse && d.warehouse.products; if (!Array.isArray(L)) throw new Error("El sistema no devolvió el inventario");
  var o = {}; L.forEach(function (p) { o[String(p.product_id)] = Number(p.stock) || 0; });
  try { ca.put("F4_EST", JSON.stringify(o), 60); } catch (e) {} return o;
}
function f4SinDespachar(c) {
  f4DespSinc(); var t = 0;
  pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).forEach(function (f) { if (String(f.Estado) !== "por despachar") return; try { JSON.parse(String(f["Líneas"] || "[]")).forEach(function (x) { if (f4Cod(x[0]) === c) t += Number(x[1]) || 0; }); } catch (e) {} });
  return t;
}
// Orden de importancia: negativo en el sistema, luego mucha venta y poca existencia, luego mucha venta.
function f4Rank() {
  var g = f4Prop("F4_RANK", null), ahora = f4Ahora(); if (g && ahora - g.t < 43200) return g.l;
  var ids = f4Ids(), est = f4Estante(), N = {}, U = {};
  pdGet("documents/invoice?starttmp=" + (ahora - 60 * 86400) + "&endtmp=" + (ahora + 86400)).forEach(function (n) {
    if (n.draft || !n.docNumber) return; var v = {};
    (n.products || []).forEach(function (p) { var c = pdSku(p); if (!ids[c]) return; U[c] = (U[c] || 0) + (Number(p.units) || 0); if (!v[c]) { v[c] = 1; N[c] = (N[c] || 0) + 1; } });
  });
  var ns = Object.keys(N).map(function (c) { return N[c]; }).sort(function (a, b) { return a - b; }), corte = Math.max(3, ns[Math.floor(ns.length * 0.75)] || 3), l = [];
  Object.keys(ids).forEach(function (c) {
    var s = est[ids[c][0]]; if (s == null) return;
    if (s < 0) { l.push([c, 3000, "El sistema está en negativo"]); return; }
    if (!N[c] || s === 0) return;
    var rota = N[c] >= corte, poco = U[c] > 0 && s / (U[c] / 60) <= 30;
    if (rota || poco) l.push([c, (rota ? 1000 : 0) + (poco ? 1000 : 0) + N[c], rota && poco ? "Se vende mucho y queda poco" : rota ? "Se vende mucho" : "Queda poco"]);
  });
  l.sort(function (a, b) { return b[1] - a[1]; }); l = l.slice(0, 120).map(function (x) { return [x[0], x[2]]; });
  f4PropPon("F4_RANK", { t: ahora, l: l }); return l;
}
function f4Sugeridos(n, fuera) {
  var lim = f4Ahora() - 21 * 86400, no = {}, por = {}, tope = Math.ceil(n / 2), out = [];
  (fuera || []).forEach(function (c) { no[c] = 1; });
  f4InvFilas().forEach(function (f) { if (F4_FIN[String(f.Estado)] && Number(f.t) > lim) no[String(f["Código"])] = 1; });
  f4Rank().forEach(function (x) { var fam = (String(x[0]).match(/^[A-Z]+/) || ["#"])[0]; if (out.length >= n || no[x[0]] || (por[fam] || 0) >= tope) return; por[fam] = (por[fam] || 0) + 1; out.push({ c: x[0], pq: x[1] }); });
  return out;
}
function f4ContVigente() {
  var c = cfgPortal().conteo, hoy = f4Hoy(), hist = f4Prop("F4_CONT_HIST", {}), pq = f4Prop("F4_CONT_PQ", {}), cambio = false;
  if (c && c.id) {
    var id = String(c.id).slice(0, 40), nue = null;
    if (Array.isArray(c.codigos) && c.codigos.length) { nue = c.codigos.map(f4Cod).filter(String).slice(0, 15); if (c.porque) nue.forEach(function (k) { if (c.porque[k]) pq[k] = String(c.porque[k]).slice(0, 80); }); if (JSON.stringify(hist[id] || []) === JSON.stringify(nue)) nue = null; }
    else if (c.auto && !hist[id]) nue = f4Sugeridos(Math.min(15, Number(c.auto) || 8), []).map(function (x) { pq[x.c] = x.pq; return x.c; });
    if (nue) { hist[id] = nue; var ks = Object.keys(hist).sort(); while (ks.length > 8) delete hist[ks.shift()]; cambio = true; }
  }
  if (cambio) { f4PropPon("F4_CONT_HIST", hist); f4PropPon("F4_CONT_PQ", pq); }
  var X = f4Prop("F4_CONT_X", []), ids = Object.keys(hist).sort(); if (!ids.length && !X.length) return null;
  var cur = c && c.id && hist[String(c.id).slice(0, 40)] ? String(c.id).slice(0, 40) : ids.length ? ids[ids.length - 1] : hoy;
  var dia = {}, tt = {}; f4InvFilas().forEach(function (f) { if (!F4_FIN[String(f.Estado)]) return; var k = String(f["Código"]), d = String(f.dia); if (!dia[k] || dia[k] < d) dia[k] = d; tt[k] = Math.max(tt[k] || 0, Number(f.t) || 0); });
  var cod = [], pend = [], ext = [], mete = function (k, l) { if (cod.indexOf(k) >= 0) return; cod.push(k); if (l) l.push(k); };
  X.forEach(function (x) { if (!(tt[x.c] >= x.t) || dia[x.c] === hoy) { mete(x.c, ext); if (x.pq) pq[x.c] = x.pq; } });
  (hist[cur] || []).forEach(function (k) { if (!dia[k] || dia[k] < cur || dia[k] === hoy) mete(k); });
  ids.forEach(function (i) { if (i < cur) hist[i].forEach(function (k) { if (!dia[k] || dia[k] < i) mete(k, pend); }); });
  if (!cod.length) return null;
  return { id: cur, cod: cod.slice(0, 40), pend: pend, ext: ext, pq: pq };
}
function f4ContSale(v) { var p = {}; v.cod.forEach(function (k) { if (v.pq[k]) p[k] = v.pq[k]; }); return { id: v.id, codigos: v.cod, pend: v.pend, ext: v.ext, pq: p }; }
function f4InvFila(f) {
  return { id: String(f.id), c: String(f["Código"]), n: Number(f["Contó"]), n1: Number(f["Primer conteo"]), sis: Number(f.Sistema), des: Number(f["Sin despachar"]) || 0, dif: Number(f.Diferencia) || 0,
    est: String(f.Estado), ex: String(f["Explicación"] || ""), quien: String(f["Quién contó"] || ""), dia: String(f.dia), t: Number(f.t) || 0, tr: Number(f.tr) || 0, imp: String(f.imp) === "1" };
}
function f4ContLista(q, quien) {
  var v = f4ContVigente(), hoy = f4Hoy(), hechos = {}, F = f4InvFilas().map(f4InvFila), r = { estado: "ok", v: 2, conteo: v ? f4ContSale(v) : null, hechos: hechos };
  F.forEach(function (f) { if (f.dia === hoy && ["recontar", "reemplazado"].indexOf(f.est) < 0) hechos[f.c] = f; });
  if (quien === "admin") { var lim = f4Ahora() - 45 * 86400; r.difs = F.filter(function (f) { return ["diferencia", "trabajando", "revisar"].indexOf(f.est) >= 0 || (["corregido", "sin corregir"].indexOf(f.est) >= 0 && f.tr > lim); }).sort(function (a, b) { return b.t - a.t; }).slice(0, 80); }
  return r;
}
function f4ContGuarda(q, quien) {
  var v = f4ContVigente(), c = f4Cod(q.art || q.cod), n = Number(q.n), hoy = f4Hoy(), avisa = null;
  if (!v || v.cod.indexOf(c) < 0) return { estado: "error", msg: "Ese código no está en el conteo de hoy" };
  if (String(q.n || "") === "" || !isFinite(n) || n < 0 || n > 99999 || Math.floor(n) !== n) return { estado: "error", msg: "Escribe un número entero (0 si no hay)" };
  var p = f4Ids()[c]; if (!p) return { estado: "error", msg: "Ese código no está en el sistema" };
  var est; try { est = f4Estante(); } catch (e) { return { estado: "error", msg: "No se pudo comparar con el sistema. Toca GUARDAR otra vez en un minuto." }; }
  var sis = Number(est[p[0]]) || 0, des = f4SinDespachar(c), esp = sis + des, dif = n - esp, ab = Math.abs(dif);
  var imp = dif !== 0 && (sis < 0 || ab * (Number(p[1]) || 0) >= 20 || (ab >= 2 && ab >= 0.2 * Math.max(1, esp))), nom = quien === "admin" ? "administración" : f4Nombre(quien);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Inventario contado", F4_INV), F = pdFilas(h, F4_INV).filter(function (x) { return String(x["Código"]) === c; });
    if (F.some(function (x) { return String(x.Estado) === "trabajando" && f4Ahora() - Number(x.tr) < 300; })) return { estado: "error", msg: "Reinhard está corrigiendo ese código ahora mismo. Espera un momento." };
    var f = F.filter(function (x) { return f4DiaTxt(x.dia) === hoy && ["cuadra", "confirmar", "diferencia"].indexOf(String(x.Estado)) >= 0; })[0];
    var e = dif === 0 ? "cuadra" : f && String(f.Estado) !== "cuadra" ? "diferencia" : "confirmar";
    var vals = { "Contó": n, "Sistema": sis, "Sin despachar": des, "Diferencia": dif, "Estado": e, "Quién contó": nom, "t": f4Ahora(), "imp": imp ? "1" : "" };
    if (f) pdPon(h, F4_INV, f.fila, vals);
    else { vals.Fecha = hoy.split("-").reverse().join("/"); vals["Código"] = c; vals["Primer conteo"] = n; vals["Porqué"] = v.pq[c] || ""; vals.ts = f4Ahora(); vals.id = "i" + Utilities.getUuid().replace(/-/g, "").slice(0, 12); vals.dia = hoy; h.appendRow(pdFila(F4_INV, vals)); }
    if (e !== "confirmar") F.forEach(function (x) { if ((!f || x.fila !== f.fila) && String(x.Estado) === "diferencia") pdPon(h, F4_INV, x.fila, { "Estado": "reemplazado", "Explicación": "Se contó otra vez el " + hoy }); });   // nunca dos correcciones por lo mismo
    if (e === "diferencia" && imp && !(f && String(f.Estado) === "diferencia")) avisa = { ti: "Diferencia de inventario · " + c, tx: nom + " contó " + n + " y debían ser " + esp + " (" + (dif > 0 ? "sobran " : "faltan ") + ab + "). Lo contó dos veces." };
  } finally { lock.releaseLock(); }
  if (avisa) try { avEmite([avisa]); } catch (e2) { Logger.log("aviso diferencia: " + (e2 && e2.message || e2)); }
  return f4ContLista(q, quien);
}
function f4ContMete(L) {   // agrega códigos a la lista: [{c, pq}]
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var hoy = f4Hoy(), tt = {}; f4InvFilas().forEach(function (f) { if (F4_FIN[String(f.Estado)]) tt[String(f["Código"])] = [Number(f.t) || 0, String(f.dia)]; });
    var X = f4Prop("F4_CONT_X", []).filter(function (x) { return !(tt[x.c] && tt[x.c][0] >= x.t && tt[x.c][1] !== hoy); });
    L.forEach(function (a) { X = X.filter(function (x) { return x.c !== a.c; }); X.push({ c: a.c, pq: a.pq || "", t: f4Ahora() }); });
    f4PropPon("F4_CONT_X", X.slice(-40));
  } finally { lock.releaseLock(); }
}
function f4ContMas(q, quien) {
  var v = f4ContVigente(), cod = v ? v.cod : [], hoy = f4Hoy(), ok = {}; f4InvFilas().forEach(function (f) { if (F4_FIN[String(f.Estado)] && String(f.dia) === hoy) ok[String(f["Código"])] = 1; });
  if (cod.filter(function (k) { return !ok[k]; }).length) return { estado: "error", msg: "Primero termina los que te faltan; después pides más." };
  var L = f4Sugeridos(5, cod); if (!L.length) return { estado: "error", msg: "Por ahora no hay más artículos importantes por contar." };
  f4ContMete(L); return f4ContLista(q, quien);
}
function f4ContAgrega(q) {
  var v = f4ContVigente(), cod = v ? v.cod : [], L;
  if (String(q.pc) === "auto") { L = f4Sugeridos(5, cod); if (!L.length) return { estado: "error", msg: "No hay más sugeridos: todo lo importante se contó en las últimas 3 semanas" }; }
  else {
    var ids = f4Ids(), mal = []; L = String(q.pc || "").split(/[\s,;]+/).map(f4Cod).filter(String).slice(0, 15).map(function (c) { if (!ids[c]) mal.push(c); return { c: c, pq: "Lo pidió Reinhard" }; });
    if (!L.length) return { estado: "error", msg: "Escribe uno o varios códigos" }; if (mal.length) return { estado: "error", msg: "No encontré en el sistema: " + mal.join(", ") };
  }
  f4ContMete(L); return f4ContLista(q, "admin");
}
function f4ContQuita(q) {
  var c = f4Cod(q.pc), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { f4PropPon("F4_CONT_X", f4Prop("F4_CONT_X", []).filter(function (x) { return x.c !== c; })); } finally { lock.releaseLock(); }
  return f4ContLista(q, "admin");
}
function f4DifRes(q) {
  var id = f4Id(q.id), r = String(q.r), mo = String(q.mo || "").replace(/\s+/g, " ").trim().slice(0, 200), f = null, lock = LockService.getScriptLock(); if (["ok", "no", "rec"].indexOf(r) < 0) return { estado: "error", msg: "Acción no válida" };
  var pon = function (vals) { var h = pdHoja("Inventario contado", F4_INV), x = pdFilas(h, F4_INV).filter(function (y) { return String(y.id) === id; })[0]; if (x) pdPon(h, F4_INV, x.fila, vals); };
  lock.waitLock(20000);
  try {
    f = f4InvFilas().filter(function (x) { return String(x.id) === id; })[0]; var e = f ? String(f.Estado) : "";
    if (!(e === "diferencia" || ((e === "revisar" || (e === "trabajando" && f4Ahora() - Number(f.tr) > 300)) && r !== "ok"))) return { estado: "error", msg: "Esa diferencia ya se atendió" };
    f = f4InvFila(f); pon(r === "ok" ? { "Estado": "trabajando", "tr": f4Ahora() } : { "Estado": r === "no" ? "sin corregir" : "recontar", "Explicación": mo || (r === "no" ? "Se dejó como estaba" : "Reinhard pidió contarlo otra vez"), "tr": f4Ahora() });
  } finally { lock.releaseLock(); }
  if (r === "rec") f4ContMete([{ c: f.c, pq: "Reinhard pide contarlo otra vez" }]);
  if (r !== "ok") return f4ContLista(q, "admin");
  // corregir: se suma o resta la diferencia (no se pone un total), así lo vendido después del conteo no se pierde
  var tx = "Conteo físico del " + f.dia.split("-").reverse().join("/") + " (" + f.quien + "): contó " + f.n + "; el sistema decía " + f.sis + (f.des ? " y " + f.des + " de notas sin despachar" : "") + ". Diferencia " + (f.dif > 0 ? "+" : "") + f.dif + "." + (mo ? " " + mo : ""), msg = "", est = "diferencia", envio = false;
  try {
    var p = f4Ids()[f.c], pid = p ? f3Id(p[0]) : ""; if (pid.length !== 24) throw new Error("no encontré el producto en el sistema");
    var antes = Number(f4Estante(true)[pid]) || 0; if (antes + f.dif < 0) throw new Error("quedaría en negativo (hoy hay " + antes + "): pide contarlo otra vez");
    envio = true; var rr = f3V2("put", "products/" + pid + "/stock", { warehouse_id: f4Almacen(), stock_variation: f.dif, description: tx.slice(0, 250) });
    var desp = Number(f4Estante(true)[pid]) || 0, bien = [200, 201, 204].indexOf(rr.codigo) >= 0;
    if (desp === antes + f.dif) { est = "corregido"; msg = tx + " Inventario: " + antes + " → " + desp + "."; }
    else if (!bien && desp === antes) msg = "El sistema no aceptó la corrección (respondió " + rr.codigo + "). No cambió nada.";
    else { est = "revisar"; msg = "Revisa " + f.c + " en el sistema: había " + antes + ", debía quedar en " + (antes + f.dif) + " y marca " + desp + "."; }
  } catch (e3) { est = envio ? "revisar" : "diferencia"; msg = envio ? "Se cortó la conexión al corregir: revisa el stock de " + f.c + " antes de repetir." : "No se corrigió: " + (e3 && e3.message || e3) + "."; }
  lock = LockService.getScriptLock(); lock.waitLock(20000); try { pon({ "Estado": est, "Explicación": msg, "tr": f4Ahora() }); } finally { lock.releaseLock(); }
  var out = f4ContLista(q, "admin"); if (est !== "corregido") { out.estado = "error"; out.msg = msg; } return out;
}


/* ---------- 4.6 «Lista para retirar» (16 dic 2026) ----------
   El almacén toca «LISTO PARA RETIRAR» en una nota por despachar: se guarda la hora (columna «listo» de Despachos) y el vendedor de esa nota recibe
   un aviso en el teléfono («Tu pedido está listo para retirar»). También le sale una lista «Listos para retirar» en el catálogo. Solo hojas: no llama a Holded.
     ?a=f4desplisto&id=<nota>&m=1|0   marca (1) o desmarca (0) como lista; el aviso sale solo la primera vez (almacén y administración)
     ?a=f4listos                     las notas listas y aún no entregadas del vendedor (cada vendedor ve las suyas)                      */
function f4DespListo(q, quien) {
  var id = f4Id(q.id), m = String(q.m) === "0" ? 0 : 1, lock = LockService.getScriptLock(), nota = null, aviso = 0;
  lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP), f = pdFilas(h, F4_DESP).filter(function (x) { return String(x.id) === id; })[0];
    if (!f) return { estado: "error", msg: "Nota no encontrada en la cola" };
    if (String(f.Estado) !== "por despachar") return { estado: "error", msg: "Esa nota ya salió" };
    var col = F4_DESP.indexOf("listo") + 1; if (!h.getRange(1, col).getValue()) h.getRange(1, col).setValue("listo");   // hojas creadas antes de esta columna
    var antes = Number(f.listo) || 0;
    pdPon(h, F4_DESP, f.fila, { "listo": m ? (antes || f4Ahora()) : "" });
    if (m && !antes) nota = f;
  } finally { lock.releaseLock(); }
  if (nota) { try { aviso = f4AvisaListo(nota, quien); } catch (e) { Logger.log("aviso listo para retirar: " + (e && e.message || e)); } }
  var r = f4DespLista(); r.avisados = aviso; return r;
}
// Aviso al teléfono del vendedor de la nota (solo a él). avEnviaEquipo manda a todos menos a las etiquetas que se le excluyen: se excluyen todas las demás.
// (29 dic 2026, NE4347) Las notas de Reinhard (etiqueta rm) van por los avisos de administración: su teléfono está suscrito ahí, no como vendedor. Si la marcó él mismo, no se avisa.
function f4AvisaListo(f, quien) {
  var tag = f4Tag(f.tag); if (!tag) return 0;
  if (tag === "rm") {
    if (quien === "admin") return 0;
    avEmite([{ ti: "Tu pedido está listo para retirar", tx: String(f.Nota) + " · " + String(f.Cliente).slice(0, 60) }]); return avSubs().length ? 1 : 0;
  }
  var otras = Object.keys(VENDEDORES).filter(function (k) { return f4Tag(k) !== tag; });
  var av = [{ n: 1, t: f4Ahora(), ir: "", id: "lis-" + String(f.id).slice(0, 40), ti: "Tu pedido está listo para retirar", tx: String(f.Nota) + " · " + String(f.Cliente).slice(0, 60) }];
  return avEnviaEquipo(av, otras).llego;
}
function f4Listos(tag) {
  var t = f4Tag(tag), l = pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).filter(function (f) { return String(f.Estado) === "por despachar" && Number(f.listo) > 0 && (tag === "admin" || f4Tag(f.tag) === t); }).map(f4DespFila);
  l.sort(function (a, b) { return b.listo - a.listo; });
  var ahora = f4Ahora(), sal = {};   // (18 dic 2026) y cuándo salieron sus notas de los últimos 45 días: la app lo muestra en «Ya salieron»
  if (tag !== "admin") pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).forEach(function (f) { if (f4Tag(f.tag) === t && String(f.Estado) !== "por despachar" && ahora - Number(f.tss) < 45 * 86400) sal[String(f.Nota)] = Number(f.tss) || 0; });
  return { estado: "ok", listos: l.map(function (d) { return { id: d.id, num: d.num, cli: d.cli, l: d.l, listo: d.listo }; }), sal: sal };
}


/* ---------- 4.7 «No alcanza» (16 dic 2026, parte 1: pedido de cambio y aprobación; la corrección de la nota en el sistema es la parte 2) ----------
   El almacén, al preparar una nota, ve que de algún artículo no alcanza: cambia la cantidad (hacia abajo) y lo envía. Administración recibe la alerta, aprueba o no,
   y decide si además se ajusta el inventario (apagado por defecto: quizá luego aparezca). Hoja «Cambios». No llama a Holded.
     ?a=f4camnew&id=<nota>&l=[["C154A",4]]&mo=&co=   pide el cambio: l = [código, cantidad que sí hay]  (almacén y administración)
     ?a=f4cams                                        los cambios pendientes y los resueltos hace poco
     ?a=f4camres&id=<cambio>&r=ok|no&inv=0|1          aprueba o no (solo administración); inv=1 ajusta también el inventario                      */
var F4_CAM = ["Nota", "Cliente", "Vendedor", "Líneas", "Motivo", "Comentario", "Estado", "Pidió", "Resolvió", "id", "tag", "quien", "ajusteInv", "fiscal", "ts", "corr", "corrMsg"];
function f4CamFila(x) {
  var l = []; try { l = JSON.parse(String(x["Líneas"] || "[]")); } catch (e) {}
  return { id: String(x.id), num: String(x.Nota), cli: String(x.Cliente), ven: String(x.Vendedor), tag: String(x.tag), l: l, mo: String(x.Motivo || ""), co: String(x.Comentario || ""),
    est: String(x.Estado), t: Number(x["Pidió"]) || 0, res: Number(x["Resolvió"]) || 0, quien: String(x.quien || ""), inv: String(x.ajusteInv) === "1", fis: String(x.fiscal || ""),
    corr: String(x.corr || ""), cmsg: String(x.corrMsg || "") };
}
// ¿Esa nota tiene factura fiscal pedida o emitida desde el portal? («pedida» / «emitida <número>» / ""). Las facturas hechas por fuera del portal no se ven aquí.
function f4FiscalDe(num, notaId) {
  try {
    var o = fcFilas(fcHoja("Solicitudes factura", FC_SOL), FC_SOL).filter(function (x) { return String(x.Nota).toUpperCase() === String(num).toUpperCase() || (notaId && String(x.notaId) === String(notaId)); })[0];
    if (!o) return ""; var fac = String(o.Factura || "").trim(); return fac ? "emitida " + fac : "pedida";
  } catch (e) { return ""; }
}
function f4CamLista(q, quien) {
  var lim = f4Ahora() - 3 * 86400;
  var l = pdFilas(pdHoja("Cambios", F4_CAM), F4_CAM).filter(function (f) { return String(f.Estado) === "pendiente" || Number(f["Resolvió"]) >= lim; }).map(f4CamFila);
  l.sort(function (a, b) { return (a.est === "pendiente" ? 0 : 1) - (b.est === "pendiente" ? 0 : 1) || b.t - a.t; });
  return { estado: "ok", cams: l };
}
function f4CamNueva(q, quien) {
  var id = f4Id(q.id), nuevas = [], cam = null, lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var f = pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).filter(function (x) { return String(x.id) === id; })[0];
    if (!f) return { estado: "error", msg: "Nota no encontrada en la cola" };
    if (String(f.Estado) !== "por despachar") return { estado: "error", msg: "Esa nota ya salió" };
    var ped = {}; try { JSON.parse(String(f["Líneas"] || "[]")).forEach(function (x) { ped[f4Cod(x[0])] = Number(x[1]) || 0; }); } catch (e) {}
    var pedido = []; try { pedido = JSON.parse(String(q.l || "[]")); } catch (e) { return { estado: "error", msg: "Cambio no válido" }; }
    pedido.forEach(function (x) { var c = f4Cod(x[0]), n = Number(x[1]); if (ped[c] != null && isFinite(n) && n >= 0 && Math.floor(n) === n && n < ped[c]) nuevas.push({ c: c, ped: ped[c], hay: n }); });
    if (!nuevas.length) return { estado: "error", msg: "No hay ninguna cantidad menor a la pedida" };
    var h = pdHoja("Cambios", F4_CAM), filas = pdFilas(h, F4_CAM), ya = filas.filter(function (x) { return String(x.id) === id && String(x.Estado) === "pendiente"; })[0];
    var vals = { "Líneas": JSON.stringify(nuevas), "Motivo": String(q.mo || "").slice(0, 60), "Comentario": String(q.co || "").slice(0, 300), "Pidió": f4Ahora(), "quien": f4Nombre(quien === "admin" ? "administración" : quien) };
    if (ya) pdPon(h, F4_CAM, ya.fila, vals);
    else h.appendRow([f.Nota, f.Cliente, f.Vendedor, vals["Líneas"], vals["Motivo"], vals["Comentario"], "pendiente", vals["Pidió"], "", id, String(f.tag || ""), vals["quien"], "", f4FiscalDe(String(f.Nota), id), ""]);
    cam = { num: String(f.Nota), cli: String(f.Cliente), quien: vals["quien"], res: nuevas.map(function (n) { return n.c + " " + n.ped + "→" + n.hay; }).join(", ") };
  } finally { lock.releaseLock(); }
  try { avEmite([{ ti: "No alcanza · " + cam.num, tx: cam.cli + " · " + cam.res + " · pide " + cam.quien }]); } catch (e) { Logger.log("aviso no alcanza: " + (e && e.message || e)); }
  return f4CamLista(q, quien);
}
function f4CamRes(q) {
  var id = f4Id(q.id), r = String(q.r) === "ok" ? "aprobada" : "rechazada", lock = LockService.getScriptLock(), f = null;
  lock.waitLock(20000);
  try {
    var h = pdHoja("Cambios", F4_CAM);
    f4Cabeza(h, F4_CAM, ["corr", "corrMsg"]);
    // pendiente → se decide; aprobada sin corregir → «Reintentar» la corrección
    f = pdFilas(h, F4_CAM).filter(function (x) { return String(x.id) === id && (String(x.Estado) === "pendiente" || (String(x.Estado) === "aprobada" && String(x.corr) !== "ok")); })[0];
    if (!f) return { estado: "error", msg: "Ese cambio ya no está pendiente" };
    if (String(f.Estado) === "pendiente") pdPon(h, F4_CAM, f.fila, { "Estado": r, "Resolvió": f4Ahora(), "ajusteInv": r === "aprobada" && String(q.inv) === "1" ? "1" : "" });
    if (r === "aprobada") pdPon(h, F4_CAM, f.fila, { "corr": "trabajando", "corrMsg": "" });
  } finally { lock.releaseLock(); }
  if (r === "aprobada") {
    var c = f4CamFila(pdFilas(pdHoja("Cambios", F4_CAM), F4_CAM).filter(function (x) { return String(x.id) === id && String(x.Estado) === "aprobada"; })[0]), res;
    try { res = f4Corrige(c); } catch (e) { res = { ok: false, msg: "Error: " + (e && e.message || e) + ". La nota no se tocó o hay que revisarla." }; }
    var h2 = pdHoja("Cambios", F4_CAM), f2 = pdFilas(h2, F4_CAM).filter(function (x) { return String(x.id) === id && String(x.Estado) === "aprobada"; })[0];
    if (f2) pdPon(h2, F4_CAM, f2.fila, { "corr": res.ok ? "ok" : "error", "corrMsg": String(res.msg || "").slice(0, 480) });
    try { avEmite([{ ti: (res.ok ? "Nota corregida · " : "No pude corregir · ") + c.num, tx: String(res.msg || "").slice(0, 150) }]); } catch (e) {}
  }
  return f4CamLista(q, "admin");
}
function f4Cabeza(h, cols, nuevas) { nuevas.forEach(function (k) { var i = cols.indexOf(k) + 1; if (i && !h.getRange(1, i).getValue()) h.getRange(1, i).setValue(k); }); }

/* ---------- 4.7 parte 2 (16 dic 2026): al aprobar, se corrige la nota en Holded ----------
   1) Se lee la nota y se comprueba que cada línea a cambiar todavía tiene la cantidad pedida (si alguien ya la editó, no se toca nada).
   2) Se mandan TODAS las líneas (las cambiadas con la cantidad nueva; las que quedan en 0 se quitan) con fecha, vencimiento, descripción, etiquetas y
      descuento general (un PUT sin «discount» lo pone en 0). Se relee y se comparan líneas, cliente, etiquetas, descuento y total; si algo no cuadra se
      vuelven a poner las líneas originales. Es la misma rutina probada de «quitar líneas sin stock» (fase 3).
   3) Si se pidió, se ajusta el inventario: la nota corregida devuelve al stock lo que no salió, pero eso no está en el estante, así que se resta
      (API v2, variación relativa, con motivo). 4) Se actualiza la cola de despachos, se avisa al vendedor y al almacén («ya puedes imprimir»).
   Factura fiscal: no se toca aquí (va en otro sistema); queda el aviso para corregirla. Llamadas a Holded: 3 por corrección (+1 por código si hay ajuste). */
function f4Corrige(c) {
  var nid = f3Id(c.id); if (nid.length !== 24) return { ok: false, msg: "La nota no tiene un id válido: no toqué nada." };
  var nota = pdGet("documents/invoice/" + nid), L = nota.products || [], num = String(nota.docNumber || c.num);
  var cam = {}; c.l.forEach(function (x) { cam[f4Cod(x.c)] = x; });
  var hallados = {}, mal0 = [];
  L.forEach(function (l) { var k = f4Cod(pdSku(l)); if (cam[k]) { hallados[k] = (hallados[k] || 0) + 1; if (Number(l.units) !== Number(cam[k].ped)) mal0.push(k + " tiene " + l.units + " (se esperaba " + cam[k].ped + ")"); } });
  Object.keys(cam).forEach(function (k) { if (hallados[k] !== 1) mal0.push(k + (hallados[k] ? " aparece " + hallados[k] + " veces" : " no está en la nota")); });
  if (mal0.length) return { ok: false, msg: "No toqué la nota " + num + ": " + mal0.join("; ") + "." };
  var nuevas = []; L.forEach(function (l) { var k = f4Cod(pdSku(l)); if (!cam[k]) { nuevas.push(l); return; } if (cam[k].hay > 0) { var m = JSON.parse(JSON.stringify(l)); m.units = cam[k].hay; nuevas.push(m); } });
  if (!nuevas.length) return { ok: false, msg: "Con el cambio la nota " + num + " quedaría vacía: no la toqué. Hay que anularla a mano." };
  var desc = Number(nota.discount) || 0, due = Number(nota.dueDate) || 0, d = String(nota.desc || ""), K = ["name", "desc", "price", "units", "discount", "tax", "sku", "productId"];
  var cuerpo = function (its) { var o = { date: Number(nota.date), discount: desc, tags: (nota.tags || []).slice(), items: its }; if (due) o.dueDate = due; if (d) o.desc = d; return o; };
  var esperado = 0; nuevas.forEach(function (l) { esperado += (Number(l.units) || 0) * (Number(l.price) || 0) * (1 - (Number(l.discount) || 0) / 100) * (1 + (Number(l.tax) || 0) / 100); });
  esperado = Math.round(esperado * (1 - desc / 100) * 100) / 100;
  var r = pdHttp("put", "documents/invoice/" + nid, cuerpo(nuevas.map(f3ItemDe))), n2 = null, mal = [];
  if (r.codigo === 200 || r.codigo === 201) {
    n2 = pdGet("documents/invoice/" + nid); var L2 = n2.products || [];
    if (L2.length !== nuevas.length) mal.push("quedaron " + L2.length + " líneas (se esperaban " + nuevas.length + ")");
    else nuevas.forEach(function (a, i) { var b = L2[i]; K.forEach(function (k) { if (String(a[k] == null ? "" : a[k]) !== String(b[k] == null ? "" : b[k])) mal.push(String(a.name) + ": quedó distinto " + k); }); });
    if (String(n2.contact) !== String(nota.contact)) mal.push("cambió el cliente");
    if ((n2.tags || []).slice().sort().join(",") !== (nota.tags || []).slice().sort().join(",")) mal.push("cambiaron las etiquetas");
    if (Math.abs((Number(n2.discount) || 0) - desc) > 0.009) mal.push("cambió el descuento general");
    if (Math.abs(Number(n2.total) - esperado) > 0.05) mal.push("el total quedó en " + din(n2.total) + " y debía ser " + din(esperado));
  } else mal.push("el sistema no aceptó el cambio (respondió " + r.codigo + ")");
  if (mal.length) {
    var rv = pdHttp("put", "documents/invoice/" + nid, cuerpo(L.map(f3ItemDe))), n3 = null; try { n3 = pdGet("documents/invoice/" + nid); } catch (e) {}
    var vuelta = (rv.codigo === 200 || rv.codigo === 201) && n3 && (n3.products || []).length === L.length && Math.abs(Number(n3.total) - Number(nota.total)) < 0.02;
    return { ok: false, msg: "No pude corregir la nota " + num + ": " + mal.join("; ") + ". " + (vuelta ? "La nota quedó como estaba." : "NO pude dejarla como estaba: revísala en Holded YA.") };
  }
  var partes = ["Nota " + num + " corregida (" + c.l.map(function (x) { return x.c + " " + x.ped + "→" + x.hay; }).join(", ") + "), total " + din(n2.total) + "."];
  // 3) inventario
  if (c.inv) {
    var inv = f4AjustaInv(L, cam, num); partes.push(inv);
  }
  if (c.fis) partes.push("OJO: tiene factura fiscal (" + c.fis + "): hay que corregirla también.");
  // 4) cola de despachos, vendedor y almacén
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP); f4Cabeza(h, F4_DESP, ["listo", "corr"]);
    var f = pdFilas(h, F4_DESP).filter(function (x) { return String(x.id) === nid; })[0];
    if (f) pdPon(h, F4_DESP, f.fila, { "Líneas": JSON.stringify(nuevas.map(function (l) { return [pdSku(l), Number(l.units)]; })), "Total $": Number(n2.total) || 0, "corr": f4Ahora() });
  } finally { lock.releaseLock(); }
  try {
    var todos = Object.keys(VENDEDORES), al = (cfgPortal().almacen || []).map(f4Tag), tag = f4Tag(c.tag), cambio = c.l.map(function (x) { return x.c + " " + x.ped + "→" + x.hay; }).join(", ");
    if (tag) avEnviaEquipo([{ n: 1, t: f4Ahora(), ir: "", id: "cor-" + nid, ti: "Tu nota " + num + " cambió", tx: String(c.cli).slice(0, 50) + " · " + cambio + " (no alcanzó en el almacén)" }], todos.filter(function (k) { return f4Tag(k) !== tag; }));
    // al almacén: avEnviaEquipo nunca manda a las etiquetas de la lista que recibe, y los del almacén son vendedores con etiqueta propia
    var alVend = todos.filter(function (k) { return al.indexOf(f4Tag(k)) >= 0; });
    if (alVend.length) f4EnviaA(alVend, [{ n: 1, t: f4Ahora(), ir: "", id: "imp-" + nid, ti: "Ya puedes imprimir la nota " + num, tx: "Quedó corregida: " + cambio }]);
  } catch (e) { Logger.log("aviso nota corregida: " + (e && e.message || e)); }
  return { ok: true, msg: partes.join(" ") };
}
// Manda un aviso solo a esas etiquetas (aunque sean del almacén): avEnviaEquipo excluye la lista que recibe, así que se le pasa todo lo demás
// y se saca a esas etiquetas de la lista del almacén por un momento.
function f4EnviaA(tags, av) {
  var otras = Object.keys(VENDEDORES).filter(function (k) { return tags.map(f4Tag).indexOf(f4Tag(k)) < 0; });
  return avEnviaEquipo(av, otras).llego;
}
// Resta del inventario lo que la nota ya no lleva (pedido − hay), con la API v2 (variación relativa). Devuelve un texto para el aviso.
function f4AjustaInv(L, cam, num) {
  var wh = ""; try { wh = f4Almacen(); } catch (e) { return "No pude ajustar el inventario: no encontré el almacén principal. Ajústalo a mano."; }
  var ok = [], mal = [];
  L.forEach(function (l) {
    var k = f4Cod(pdSku(l)), x = cam[k]; if (!x) return; var dv = -(Number(x.ped) - Number(x.hay)); if (!dv) return;
    var pid = f3Id(l.productId); if (pid.length !== 24) { mal.push(k + " (sin producto)"); return; }
    var r = f3V2("put", "products/" + pid + "/stock", { warehouse_id: wh, stock_variation: dv, description: "No alcanzó en el almacén · nota " + num });
    if (r.codigo === 200 || r.codigo === 201 || r.codigo === 204) ok.push(k + " " + dv); else mal.push(k + " (respondió " + r.codigo + ")");
  });
  return (ok.length ? "Inventario ajustado: " + ok.join(", ") + "." : "") + (mal.length ? " No pude ajustar el inventario de " + mal.join(", ") + ": hazlo a mano." : "");
}

/* ---------- 4.5 listas de precios digitales (USD y BCV) ---------- */
// Siempre se conserva la última lectura BUENA (propiedades LS_*). Una lectura incompleta o con las tarifas a medio cambiar no la reemplaza: se avisa
// por correo (una vez al día; los artículos fuera, solo cuando cambian) y se sigue entregando la anterior con su fecha. Un artículo cuyo BCV no cuadra con su USD se deja fuera hasta corregirlo.
var LS_CADA = 2 * 3600, LS_REINTENTO = 300, LS_TROZO = 8000;
function lsListas() {
  var P = PropertiesService.getScriptProperties(), cache = CacheService.getScriptCache(), ahora = Math.floor(Date.now() / 1000), b = lsLee(P);
  if (b && ahora - b.t < LS_CADA) return lsSale(b);
  if (cache.get("LS_OCUPADO")) {                                                        // otro teléfono la está leyendo, o acaba de fallar: no se insiste
    if (!b) { Utilities.sleep(6000); b = lsLee(P); }
    return b ? lsSale(b) : { estado: "error", msg: "El sistema no respondió. Intenta de nuevo en unos minutos." };
  }
  cache.put("LS_OCUPADO", "1", LS_REINTENTO);
  try {
    var n = lsRevisa(pdProductos(true), b, ahora);
    lsGuarda(P, n); b = n; cache.remove("LS_OCUPADO");
    var xs = n.x.join(", "), xa = P.getProperty("LS_X") || ""; P.setProperty("LS_X", xs);
    if (xs && xs !== xa) lsAvisa(P, "artículos fuera de la lista por precio", "Estos artículos tienen existencia, pero su precio BCV no cuadra con el USD (o falta uno de los dos). Quedan fuera de las listas de la app hasta corregirlos:\n\n" + xs);
  } catch (e) {
    if (!b || ahora - b.t > 86400) lsAvisa(P, "las listas de precios no se han podido actualizar", "Motivo: " + (e.message || e) + "\n\n" + (b ? "Los vendedores siguen usando la última copia buena, del " + Utilities.formatDate(new Date(b.t * 1000), "America/Caracas", "dd/MM/yyyy HH:mm") + "." : "Todavía no hay ninguna copia guardada."));
    if (!b) return { estado: "error", msg: "El sistema no respondió. Intenta de nuevo en unos minutos." };
  }
  return lsSale(b);
}
function lsSale(b) { return { estado: "ok", t: b.t, p: b.p }; }
// idx = pdProductos: {CÓDIGO: {usd, bcv, stock}}. Devuelve {t, p, x} o lanza el motivo por el que no sirve.
function lsRevisa(idx, antes, ahora) {
  var ks = Object.keys(idx).filter(function (k) { return idx[k].usd > 0 && idx[k].bcv > 0; }), na = antes ? Object.keys(antes.p).length : 0;
  if (ks.length < 300 || (antes && ahora - antes.t < 3 * 86400 && ks.length < na * 0.9)) throw new Error("llegaron solo " + ks.length + " artículos con precio" + (na ? " (antes " + na + ")" : ""));
  var rs = ks.map(function (k) { return idx[k].bcv / idx[k].usd; }).sort(function (a, b) { return a - b; }), med = rs[Math.floor(rs.length / 2)];
  var raro = function (k) { var i = idx[k]; return Math.abs(i.bcv - i.usd * med) > 0.02 + i.usd * 0.005; }, malos = ks.filter(raro);
  if (malos.length > ks.length * 0.05) throw new Error("las tarifas USD y BCV no cuadran en " + malos.length + " artículos (¿un cambio de precios a medias?)");
  var p = {}, x = [], R = function (n) { return Math.round(n * 100) / 100; };
  ks.forEach(function (k) { if (malos.indexOf(k) < 0) p[k] = [R(idx[k].usd), R(idx[k].bcv), Math.round(idx[k].stock * 100) / 100]; });
  Object.keys(idx).forEach(function (k) { if (!p[k] && idx[k].stock > 0) x.push(k); });
  return { t: ahora, p: p, x: x };
}
function lsGuarda(P, n) {
  var t = JSON.stringify({ t: n.t, p: n.p }), o = {}, i = 0;
  for (; i * LS_TROZO < t.length; i++) o["LS_" + i] = t.slice(i * LS_TROZO, (i + 1) * LS_TROZO);
  o.LS_N = i + ":" + t.length; P.setProperties(o);
}
function lsLee(P) {
  try {
    var m = String(P.getProperty("LS_N") || "").split(":"), t = ""; if (m.length !== 2) return null;
    var o = P.getProperties(); for (var i = 0; i < Number(m[0]); i++) t += o["LS_" + i] || "";
    return t.length === Number(m[1]) ? JSON.parse(t) : null;                            // copia incompleta: como si no hubiera
  } catch (e) { return null; }
}
function lsAvisa(P, asunto, cuerpo) {
  try { var h = Utilities.formatDate(new Date(), "America/Caracas", "yyyy-MM-dd") + asunto; if (P.getProperty("LS_AVISO") === h) return; P.setProperty("LS_AVISO", h); aviso(asunto, cuerpo); } catch (e) {}
}
