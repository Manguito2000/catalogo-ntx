// FASE 4 del portal de ventas NTX (operación). Archivo aparte dentro del mismo proyecto de Apps Script del receptor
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
// 4.3 Por despachar (hoja «Despachos»)
//   Cada nota que administración convierte desde el portal entra sola a la cola (f3Convertir llama a f4DespAlta). También se puede agregar a mano.
//   Del almacén (vendedor cuyo tag esté en config.json › almacen) o de administración:
//     ?a=f4desps                                        cola: por despachar y las que salieron en los últimos 10 días
//     ?a=f4despok&id=<nota>&n=<quién retira, opcional>  marca que la mercancía salió
//   Administración:
//     ?a=f4despadd&num=<NE####>                         agrega una nota de Holded a la cola (por su número)
//     ?a=f4despx&id=<nota>                              la saca de la cola (agregada por error)

var F4_DEM = ["Fecha", "Vendedor", "Código", "Cantidad", "Cliente", "Estado", "ts", "id", "tag", "tsa"];
var F4_DESP = ["Nota", "Cliente", "Vendedor", "Líneas", "Total $", "Estado", "Entró", "Salió", "Retira", "id", "tag", "ts", "tss", "quien"];

function f4Ruta(q) {
  var a = String(q.a || "");
  if (a.indexOf("f4") !== 0) return null;
  if (a === "f4dem") return json(pdSeguro(function () { return f4DemNueva(q); }));
  if (a === "f4demx") return json(pdSeguro(function () { return f4DemCancela(q); }));
  if (a === "f4dems") return json(pdSeguro(function () { return f4DemMias(q); }));
  if (a === "f4pdf") {
    var adm = String(q.k || "") === ADMIN, tg = adm ? "admin" : vendedorDe(q);
    if (!tg) return json({ estado: "no", msg: "No autorizado" });
    var al = cfgPortal().almacen; if (!adm && Array.isArray(al) && al.map(f4Tag).indexOf(f4Tag(tg)) >= 0) return json({ estado: "no", msg: "Esto no es del almacén" });
    return json(pdSeguro(function () { return f4Pdf(q, tg, adm); }));
  }
  if (a === "f4desps" || a === "f4despok") {
    var quien = f4Quien(q); if (!quien) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return a === "f4desps" ? f4DespLista() : f4DespSale(q, quien); }));
  }
  var f = { f4dema: f4DemAdm, f4demok: f4DemOk, f4despadd: f4DespAgrega, f4despx: f4DespQuita }[a];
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
    est: String(x.Estado), t: Number(x.ts) || 0, ts: Number(x.tss) || 0, ret: String(x.Retira || ""), quien: String(x.quien || "") };
}
/* alta desde una nota de Holded (la de f3Convertir o la de «agregar a mano»); no repite una nota que ya está */
function f4DespAlta(n) {
  var id = String(n.id || ""); if (!id) return;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Despachos", F4_DESP);
    if (pdFilas(h, F4_DESP).some(function (f) { return String(f.id) === id; })) return;
    var u = {}; (n.products || []).forEach(function (p) { var s = pdSku(p); if (s && (Number(p.units) || 0) > 0) u[s] = (u[s] || 0) + Number(p.units); });
    var lineas = Object.keys(u).map(function (s) { return [s, u[s]]; });
    if (!lineas.length) return;
    var tag = ""; (n.tags || []).forEach(function (t) { if (!tag && VENDEDORES[f4Tag(t)]) tag = f4Tag(t); });
    var ts = f4Ahora();
    h.appendRow(pdFila(F4_DESP, { "Nota": String(n.docNumber || ""), "Cliente": String(n.contactName || ""), "Vendedor": tag ? f4Nombre(tag) : "", "Líneas": JSON.stringify(lineas),
      "Total $": Math.round(Number(n.total) * 100) / 100, "Estado": "por despachar", "Entró": fecha(new Date(ts * 1000).toISOString()), "Salió": "", "Retira": "", id: id, tag: tag, ts: ts, tss: "", quien: "" }));
  } finally { lock.releaseLock(); }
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
    if (f) h.deleteRow(f.fila);
    return f4DespLista();
  } finally { lock.releaseLock(); }
}
