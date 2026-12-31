// DEVOLUCIONES Y GARANTÍAS del portal de ventas NTX (5 dic 2026) — parte 1. Archivo aparte dentro del mismo proyecto de Apps Script del receptor
var VER_devoluciones = "65e471c3";   // sello de versión: lo pone herramientas/sellos.py, no se edita a mano
// (usa sus funciones: json, ADMIN, VENDEDORES, vendedorDe, cfgPortal, pdHoja, pdFilas, pdPon, pdFila, pdSeguro, fecha, fcLee).
// NO escribe en Holded: todo queda en la hoja «Devoluciones». El registro contable en Holded es la parte 2 (cuando administración aprueba, hoy se
// anota a mano y se marca «registrada en Holded»).
//
// Del vendedor (con su código y dispositivo; el almacén no usa esto):
//   ?a=dvnueva&x=<caso en base64>        crea el caso (x = {id, cli, nota, t:"g"|"e", l:[[código, cantidad]], mot, prop:"d"|"c"|"m"|"a"}); repetir el mismo id no duplica
//   ?a=dvmias                            sus casos de los últimos 120 días
//   ?a=dvfotov&id=<caso>&i=<n>           una foto de su caso (base64); i=g es la foto de la guía de encomienda
//   ?a=dvent&id=<caso>&a2=emerson|reinhard|enc   (17 dic 2026) «Ya la entregué»: marca a quién se la dio (nunca «a»: nombre reservado de la ruta → va como a2). Sirve en casos pendientes o aprobados
//   ?a=dvrecordar&id=<caso>              «Recordarle»: aviso al teléfono de quien debe recibirla; máximo uno cada 18 horas por caso
//   POST {a:"dvfoto", ..., x:{id, g:1}}  foto de la guía de la encomienda (columna guia)
// Almacén (código y dispositivo del almacén) o administración (k):
//   ?a=dvpor                             piezas por confirmar: las que le entregaron (Emerson o encomienda) y las aún sin marcar
//   ?a=dvrecibe&id=<caso>&v=1|0          «La tengo» (v=0 lo deshace) · ?a=dvnodada&id=<caso>   «No me la han dado»: vuelve a la lista del vendedor
//   POST {a:"dvfoto", cod, d, x:{id, i}, tipo, b64}    foto del caso (hasta 3), la manda el teléfono ya reducida (doPost en cobranzas_apps_script.gs)
// Administración (llave k = ADMIN):
//   ?a=dvadm                             pendientes, resueltos de los últimos 60 días y el reporte «Garantías por modelo»
//   ?a=dvres&id=<caso>&e=a|r&cm=<comentario>&r=d|c|m   (nunca «c»: Apps Script reserva ese nombre y la petición no llega)     aprueba (a) o rechaza (r), con comentario y la resolución final
//   ?a=dvhol&id=<caso>&v=1|0             marca (o desmarca) «ya registrada en Holded»
//   ?a=dvrec&id=<caso>&v=1|0             marca que la pieza volvió a la empresa (recibida en mano del vendedor); v=0 lo deshace
//   ?a=dvfotov&id=<caso>&i=<n>           cualquier foto
// Estados: pendiente · aprobada · rechazada. Tipo: g = garantía (la pieza defectuosa NO vuelve a la venta) · e = error del pedido (la pieza vuelve al stock).
// Propuesta / resolución: d = descontar de una nota abierta del cliente · c = cambiar (reemplazo) · m = devolver el dinero · a = que decida administración (solo propuesta).

var DV_COLS = ["Fecha", "Vendedor", "Cliente", "Nota", "Tipo", "Líneas", "Motivo", "Propuesta", "Estado", "Comentario", "Resolución", "Fotos", "ts", "id", "tag", "tsr", "holded", "recibida", "Correcto", "cid", "Holded doc", "entregada", "entA", "entNo", "recordado", "recPor", "guia", "recibo", "ndid", "ndnum"];
// Casos de garantía de antes de este portal (cuenta 41990001 de Holded, julio–diciembre 2026), para que el reporte los cuente desde el primer día.
var DV_HIST = [
  { n: "NE3942", c: "MT1203", q: 1 }, { n: "NE3996", c: "S919", q: 1 }, { n: "NE4078", c: "C166A", q: 30 },
  { n: "NE4089", c: "MT1206", q: 1 }, { n: "NE4089", c: "MT7", q: 1 }, { n: "CN260003", c: "MT1215", q: 1, mig: 1 }
];

function dvRuta(q) {
  var a = String(q.a || "");
  if (a.indexOf("dv") !== 0) return null;
  if (a === "dvnueva" || a === "dvmias" || a === "dvent" || a === "dvrecordar") {
    var tag = vendedorDe(q); if (!tag) return json({ estado: "no", msg: "Dispositivo o código no autorizado" });
    if (dvAlmacen(tag)) return json({ estado: "no", msg: "Esta sección no es del almacén" });
    return json(pdSeguro(function () { return a === "dvnueva" ? dvNueva(q, tag) : a === "dvmias" ? dvMias(tag) : a === "dvent" ? dvEnt(q, tag) : dvRecordar(q, tag); }));
  }
  if (a === "dvpor" || a === "dvrecibe" || a === "dvnodada") {   // las atiende el almacén o administración
    var esAdm = String(q.k || "") === ADMIN, tg = esAdm ? "" : vendedorDe(q);
    if (!esAdm && !(tg && dvAlmacen(tg))) return json({ estado: "no", msg: "No autorizado" });
    var quien = esAdm ? "Reinhard" : dvNombre(tg);
    return json(pdSeguro(function () { return a === "dvpor" ? dvPor(esAdm) : dvRecibe(q, quien, esAdm, a === "dvnodada"); }));
  }
  if (a === "dvfotov") {
    var adm = String(q.k || "") === ADMIN, t = adm ? "admin" : vendedorDe(q); if (!t) return json({ estado: "no", msg: "No autorizado" });
    if (!adm && dvAlmacen(t)) { if (String(q.i) !== "g") return json({ estado: "no", msg: "No autorizado" }); t = "almacen"; }   // el almacén solo ve la foto de la guía
    return json(pdSeguro(function () { return dvFotoVer(q, t); }));
  }
  var f = { dvadm: dvAdm, dvres: dvRes, dvhol: dvHol, dvrec: dvRec, dvplan: dvPlanQ, dvhacer: dvHacer }[a];
  if (!f) return null;
  if (String(q.k || "") !== ADMIN) return json({ estado: "no", msg: "No autorizado" });
  return json(pdSeguro(function () { return f(q); }));
}
function dvHoja() {
  var h = pdHoja("Devoluciones", DV_COLS);
  if (h.getLastColumn() < DV_COLS.length) h.getRange(1, 1, 1, DV_COLS.length).setValues([DV_COLS]).setFontWeight("bold");   // hoja creada con menos columnas
  return h;
}
function dvAhora() { return Math.floor(Date.now() / 1000); }
function dvTag(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function dvAlmacen(tag) { var al = cfgPortal().almacen; return Array.isArray(al) && al.map(dvTag).indexOf(dvTag(tag)) >= 0; }
function dvTxt(s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n); }
function dvCod(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9._\/-]/g, "").slice(0, 40); }
function dvId(s) { return String(s || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 40); }

function dvCaso(x) {
  var l = []; try { l = JSON.parse(String(x["Líneas"] || "[]")); } catch (e) {}
  var est = String(x.Estado || "pendiente");
  return { id: String(x.id), ven: String(x.Vendedor), tag: String(x.tag), t: Number(x.ts) || 0, cli: String(x.Cliente), nota: String(x.Nota), tipo: String(x.Tipo) === "e" ? "e" : "g",
    l: l, mot: String(x.Motivo), prop: String(x.Propuesta || "a"), est: est === "aprobada" ? "a" : est === "rechazada" ? "r" : "p", com: String(x.Comentario || ""),
    res: String(x["Resolución"] || ""), nf: String(x.Fotos || "").split(",").filter(Boolean).length, hol: String(x.holded) === "1" ? 1 : 0, tsr: Number(x.tsr) || 0, rec: Number(x.recibida) || 0, ok: dvJ(x.Correcto), cid: String(x.cid || ""), hdoc: String(x["Holded doc"] || ""),
    ent: Number(x.entregada) || 0, ea: String(x.entA || ""), en: Number(x.entNo) || 0, rm: Number(x.recordado) || 0, rp: String(x.recPor || ""), gu: String(x.guia || "") ? 1 : 0,
    rb: String(x.recibo || ""), nd: String(x.ndid || ""), ndn: String(x.ndnum || "") };
}
function dvJ(t) { try { var v = JSON.parse(String(t || "[]")); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function dvNueva(q, tag) {
  var c = fcLee(q.x); if (!c) return { estado: "error", msg: "No se pudo leer la devolución" };
  var id = dvId(c.id); if (id.length < 8) return { estado: "error", msg: "Falta el identificador" };
  var tipo = c.t === "e" ? "e" : "g", cli = dvTxt(c.cli, 80), mot = dvTxt(c.mot, 400), nota = dvTxt(c.nota, 20).toUpperCase().replace(/[^A-Z0-9-]/g, "");
  var prop = ["d", "c", "m", "a"].indexOf(c.prop) >= 0 ? c.prop : "a";
  var L = []; (Array.isArray(c.l) ? c.l : []).slice(0, 12).forEach(function (r) { var k = dvCod(r && r[0]), n = Math.round(Number(r && r[1]) || 0); if (k && n >= 1 && n <= 9999) L.push([k, n]); });
  var OK = []; if (tipo === "e") (Array.isArray(c.ok) ? c.ok : []).slice(0, 12).forEach(function (r) { var k = dvCod(r && r[0]), n = Math.round(Number(r && r[1]) || 0); if (k && n >= 1 && n <= 9999) OK.push([k, n]); });
  var cid = String(c.cid || "").replace(/[^a-f0-9]/g, "").slice(0, 24);
  // (17 dic 2026) devolución que vino con un cobro: recibo del cobro y nota de Holded donde se descuenta
  var rb = dvTxt(c.rb, 24), ndid = String(c.nd || "").replace(/[^a-f0-9]/g, "").slice(0, 24), ndnum = dvTxt(c.ndn, 20).toUpperCase().replace(/[^A-Z0-9-]/g, "");
  if (!cli) return { estado: "error", msg: "Falta el cliente" };
  if (!L.length) return { estado: "error", msg: "Falta el código de la pieza" };
  if (mot.length < 4) return { estado: "error", msg: "Cuenta brevemente qué pasó" };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = dvHoja(), F = pdFilas(h, DV_COLS);
    if (!F.some(function (f) { return String(f.id) === id; })) {
      var ts = dvAhora();
      h.appendRow(pdFila(DV_COLS, { "Fecha": fecha(new Date(ts * 1000).toISOString()), "Vendedor": dvNombre(tag), "Cliente": cli, "Nota": nota, "Tipo": tipo, "Líneas": JSON.stringify(L), "Motivo": mot,
        "Propuesta": prop, "Estado": "pendiente", "Comentario": "", "Resolución": "", "Fotos": "", ts: ts, id: id, tag: tag, tsr: "", holded: "", recibida: "", "Correcto": OK.length ? JSON.stringify(OK) : "", cid: cid, "Holded doc": "", recibo: rb, ndid: ndid, ndnum: ndnum }));
      try { dvAvisa(dvNombre(tag), tipo, cli, nota, L, mot); } catch (e) {}
    }
    return dvMias(tag);
  } finally { lock.releaseLock(); }
}
function dvNombre(tag) { return String((VENDEDORES[tag] || {}).nombre || tag).replace(/\s*\(.*\)$/, ""); }
function dvAvisa(ven, tipo, cli, nota, L, mot) {
  aviso("devolución por aprobar (" + (tipo === "e" ? "error del pedido" : "garantía") + ")",
    ven + " registró una " + (tipo === "e" ? "devolución por error del pedido" : "garantía") + "\nCliente: " + cli + (nota ? " · nota " + nota : "") + "\n" + L.map(function (r) { return r[0] + " × " + r[1]; }).join(", ") + "\n\n" + mot +
    "\n\nApruébala o recházala en el portal: Admin › Hoy › Devoluciones.");
}
function dvMias(tag) {
  var lim = dvAhora() - 120 * 86400;
  var l = pdFilas(dvHoja(), DV_COLS).filter(function (f) { return String(f.tag) === tag && Number(f.ts) >= lim; }).map(dvCaso);
  l.sort(function (a, b) { return b.t - a.t; });
  return { estado: "ok", dev: l };
}

/* ---------- fotos ---------- */
function dvCarpeta() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty("DV_DIR");
  if (id) try { return DriveApp.getFolderById(id); } catch (e) {}
  var c = DriveApp.createFolder("Devoluciones NTX"); props.setProperty("DV_DIR", c.getId()); return c;
}
// POST {a:"dvfoto", cod, d, k?, x:{id, i}, tipo, b64}
function dvFoto(b) {
  var adm = String(b.k || "") === ADMIN, tag = adm ? "admin" : vendedorDe(b); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var tipo = String(b.tipo || ""), ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[tipo];
  if (!ext) return { estado: "error", msg: "Solo se aceptan fotos" };
  var x = b.x || {}, id = dvId(x.id), i = Math.max(0, Math.min(2, Math.round(Number(x.i) || 0)));
  var bytes = Utilities.base64Decode(String(b.b64 || ""));
  if (bytes.length < 200 || bytes.length > 6 * 1024 * 1024) return { estado: "error", msg: "La foto está vacía o pesa más de 6 MB" };
  var lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    var h = dvHoja(), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id; })[0];
    if (!f) return { estado: "error", msg: "El caso todavía no llegó" };                        // el teléfono lo reintenta
    if (!adm && String(f.tag) !== tag) return { estado: "no", msg: "No autorizado" };
    if (x.g) {   // foto de la guía de la encomienda: columna aparte, no cuenta entre las 3 fotos del caso
      var ag = dvCarpeta().createFile(Utilities.newBlob(bytes, tipo, "GUIA_" + dvTxt(f.Cliente, 40).replace(/[^\wÁÉÍÓÚÑáéíóúñ .-]/g, "") + "_" + String(f.Vendedor) + "_" + id.slice(0, 6) + "." + ext));
      pdPon(h, DV_COLS, f.fila, { "guia": ag.getId() }); return { estado: "ok", g: 1 };
    }
    var ids = String(f.Fotos || "").split(",").filter(Boolean);
    var nombre = "DEV_" + dvTxt(f.Cliente, 40).replace(/[^\wÁÉÍÓÚÑáéíóúñ .-]/g, "") + "_" + String(f.Vendedor) + "_" + id.slice(0, 6) + "_" + (i + 1) + "." + ext;
    var arch = dvCarpeta().createFile(Utilities.newBlob(bytes, tipo, nombre));
    ids[i] = arch.getId(); ids = ids.filter(Boolean);
    pdPon(h, DV_COLS, f.fila, { "Fotos": ids.join(",") });
    return { estado: "ok", n: ids.length };
  } finally { lock.releaseLock(); }
}
function dvFotoVer(q, quien) {
  var id = dvId(q.id), i = Math.max(0, Math.round(Number(q.i) || 0));
  var f = pdFilas(dvHoja(), DV_COLS).filter(function (r) { return String(r.id) === id; })[0];
  if (!f || (quien !== "admin" && quien !== "almacen" && String(f.tag) !== quien)) return { estado: "error", msg: "No encontré el caso" };
  var ids = String(f.Fotos || "").split(",").filter(Boolean);
  if (String(q.i) === "g") ids = [String(f.guia || "")];   // la guía de la encomienda
  else if (quien === "almacen") return { estado: "no", msg: "No autorizado" };
  if (!ids[i]) return { estado: "error", msg: "No hay foto" };
  var blob = DriveApp.getFileById(ids[i]).getBlob();
  return { estado: "ok", n: ids.length, tipo: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

/* ---------- administración ---------- */
function dvAdm() {
  var F = pdFilas(dvHoja(), DV_COLS), lim = dvAhora() - 60 * 86400;
  var todos = F.map(dvCaso);
  var pend = todos.filter(function (c) { return c.est === "p"; }).sort(function (a, b) { return a.t - b.t; });
  var res = todos.filter(function (c) { return c.est !== "p" && ((c.tsr || c.t) >= lim || (c.est === "a" && (!c.rec || !c.hol))); }).sort(function (a, b) { return (b.tsr || b.t) - (a.tsr || a.t); });
  return { estado: "ok", pend: pend, res: res, rep: dvReporte(todos) };
}
/* «Garantías por modelo»: por código, casos (notas distintas) y piezas de garantías aprobadas (más las de antes del portal), y las que están por aprobar.
   Las piezas vendidas y el costo vienen del paquete cifrado de administración (refrescar_datos.py), así que el porcentaje se calcula en la página. */
function dvReporte(todos) {
  var R = {};
  var fila = function (c) { return R[c] || (R[c] = { c: c, casos: {}, pzs: 0, pend: 0, hist: 0 }); };
  DV_HIST.forEach(function (h) { var r = fila(h.c); r.casos[h.n] = 1; r.pzs += h.q; r.hist += h.q; });
  todos.filter(function (c) { return c.tipo === "g"; }).forEach(function (c) {
    c.l.forEach(function (ln) {
      var r = fila(String(ln[0]));
      if (c.est === "a") { r.casos[c.nota || c.id] = 1; r.pzs += Number(ln[1]) || 0; }
      else if (c.est === "p") r.pend += Number(ln[1]) || 0;
    });
  });
  return Object.keys(R).map(function (k) { var r = R[k]; return { c: k, casos: Object.keys(r.casos).length, pzs: r.pzs, pend: r.pend, hist: r.hist }; })
    .sort(function (a, b) { return (b.casos - a.casos) || (b.pzs - a.pzs); });
}
function dvRes(q) {
  var id = dvId(q.id), e = String(q.e) === "a" ? "aprobada" : String(q.e) === "r" ? "rechazada" : "";
  if (!e) return { estado: "error", msg: "Falta aprobar o rechazar" };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = dvHoja(), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id; })[0];
    if (!f) return { estado: "error", msg: "No encontré el caso" };
    if (String(f.holded) === "1") return { estado: "error", msg: "Ya está registrada en Holded: no se puede cambiar" };
    var res = e === "aprobada" && ["d", "c", "m"].indexOf(String(q.r)) >= 0 ? String(q.r) : "";
    if (e === "aprobada" && !res) return { estado: "error", msg: "Elige cómo se resuelve: descontar, cambiar o devolver el dinero" };
    pdPon(h, DV_COLS, f.fila, { "Estado": e, "Comentario": dvTxt(q.cm != null ? q.cm : q.c, 300), "Resolución": res, tsr: dvAhora() });
    return dvAdm();
  } finally { lock.releaseLock(); }
}
function dvHol(q) {
  var id = dvId(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = dvHoja(), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id && String(r.Estado) === "aprobada"; })[0];
    if (!f) return { estado: "error", msg: "Solo se marca una devolución aprobada" };
    pdPon(h, DV_COLS, f.fila, { holded: String(q.v) === "0" ? "" : "1" });
    return dvAdm();
  } finally { lock.releaseLock(); }
}
/* La pieza que el vendedor devuelve a la empresa: administración la recibe en mano y lo marca (no la maneja el almacén). Solo en casos aprobados. */
function dvRec(q) {
  var id = dvId(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = dvHoja(), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id && String(r.Estado) !== "rechazada"; })[0];
    if (!f) return { estado: "error", msg: "No encontré la devolución (o fue rechazada)" };
    var col = DV_COLS.indexOf("recibida") + 1; if (!String(h.getRange(1, col).getValue() || "")) h.getRange(1, col).setValue("recibida").setFontWeight("bold");   // hoja creada antes de esta columna
    pdPon(h, DV_COLS, f.fila, { recibida: String(q.v) === "0" ? "" : dvAhora() });
    return dvAdm();
  } finally { lock.releaseLock(); }
}

/* ---------- Entrega y recibo de la pieza (17 dic 2026) ----------
   El vendedor entrega la pieza (a Emerson, a Reinhard o por encomienda) y lo marca; quien la recibe confirma con «La tengo». Mientras no esté confirmada,
   sigue en la lista del vendedor. Quien recibe puede marcar primero. «No me la han dado» la devuelve a la lista del vendedor. */
var DV_A = { emerson: "Emerson", reinhard: "Reinhard", enc: "Encomienda" }, DV_RECORDAR = 18 * 3600;
function dvPropio(id, tag) {
  var f = pdFilas(dvHoja(), DV_COLS).filter(function (r) { return String(r.id) === dvId(id) && String(r.tag) === tag; })[0];
  return f || null;
}
function dvEnt(q, tag) {
  var a = String(q.a2 || ""); if (!DV_A[a]) return { estado: "error", msg: "Elige a quién se la diste" };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = dvHoja(), f = dvPropio(q.id, tag);
    if (!f) return { estado: "error", msg: "No encontré el caso" };
    if (String(f.Estado) === "rechazada") return { estado: "error", msg: "Esa devolución fue rechazada: no hay pieza que entregar" };
    if (Number(f.recibida)) return dvMias(tag);   // ya la recibieron
    pdPon(h, DV_COLS, f.fila, { entregada: dvAhora(), entA: a, entNo: "", recordado: "" });
    if (a === "reinhard") { try { avEmite([{ ti: dvNombre(tag) + " te entregó una pieza", tx: String(f.Cliente) + " · " + dvPiezas(f) + ". Confírmala en Devoluciones cuando la tengas." }]); } catch (e) {} }
    else { try { var ahE = dvAhora(); dvPushAlmacen([{ n: 1, t: ahE, ir: "", id: "dve-" + dvId(f.id) + "-" + ahE, ti: dvNombre(tag) + (a === "enc" ? " te envió una pieza por encomienda" : " te entregó una pieza"), tx: String(f.Cliente) + " · " + dvPiezas(f) + ". Confírmala cuando la tengas." }]); } catch (e2) {} }   // (31 dic 2026) antes al almacén solo le llegaba «Recordarle»
    return dvMias(tag);
  } finally { lock.releaseLock(); }
}
function dvPiezas(f) { return dvJ(f["Líneas"]).map(function (r) { return r[0] + " × " + r[1]; }).join(", "); }
function dvRecordar(q, tag) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = dvHoja(), f = dvPropio(q.id, tag);
    if (!f) return { estado: "error", msg: "No encontré el caso" };
    if (!Number(f.entregada) || Number(f.recibida)) return { estado: "error", msg: "Esa pieza no está pendiente de confirmación" };
    var ya = Number(f.recordado) || 0, ahora = dvAhora();
    if (ya && ahora - ya < DV_RECORDAR) return { estado: "error", msg: "Ya se lo recordaste hoy. Puedes volver a hacerlo mañana." };
    pdPon(h, DV_COLS, f.fila, { recordado: ahora });
    var para = String(f.entA) === "reinhard" ? "admin" : "almacen", llego = 0;
    var ti = dvNombre(tag) + " te recuerda una pieza", tx = String(f.Cliente) + " · " + dvPiezas(f) + ". Confírmala si ya la tienes.";
    try { if (para === "admin") { avEmite([{ ti: ti, tx: tx }]); llego = 1; } else llego = dvPushAlmacen([{ n: 1, t: ahora, ir: "", id: "dvr-" + dvId(f.id) + "-" + ahora, ti: ti, tx: tx }]); } catch (e) {}
    var r = dvMias(tag); r.llego = llego; return r;
  } finally { lock.releaseLock(); }
}
// Aviso al teléfono del almacén (si tiene la app activada). Devuelve cuántos teléfonos recibieron.
function dvPushAlmacen(av) {
  var al = (cfgPortal().almacen || []).map(String); if (!al.length || typeof avEnviaA !== "function") return 0;
  return avEnviaA(al, av).llego;
}
// Piezas que cada vendedor aún no ha entregado (sin marcar «ya la entregué» ni recibida): { tag: cantidad de casos }. La usa el aviso «ya llegó al almacén».
function dvPendientesPorTag() {
  var lim = dvAhora() - 90 * 86400, m = {};
  pdFilas(dvHoja(), DV_COLS).forEach(function (f) { if (String(f.Estado) !== "rechazada" && !Number(f.recibida) && !Number(f.entregada) && Number(f.ts) >= lim) m[String(f.tag)] = (m[String(f.tag)] || 0) + 1; });
  return m;
}
function dvPor(esAdm) {
  var lim = dvAhora() - 90 * 86400;
  var todos = pdFilas(dvHoja(), DV_COLS).filter(function (f) { return String(f.Estado) !== "rechazada" && !Number(f.recibida) && Number(f.ts) >= lim; }).map(dvCaso);
  var fila = function (c) { return { id: c.id, ven: c.ven, cli: c.cli, nota: c.nota, tipo: c.tipo, l: c.l, t: c.t, ent: c.ent, ea: c.ea, rm: c.rm, gu: c.gu, est: c.est }; };
  var dadas = todos.filter(function (c) { return c.ent && (esAdm || c.ea === "emerson" || c.ea === "enc"); }).sort(function (a, b) { return a.ent - b.ent; });
  var otras = todos.filter(function (c) { return !c.ent; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 30);
  return { estado: "ok", dadas: dadas.map(fila), otras: otras.map(fila) };
}
function dvRecibe(q, quien, esAdm, no) {
  var id = dvId(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = dvHoja(), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id; })[0];
    if (!f || String(f.Estado) === "rechazada") return { estado: "error", msg: "No encontré la devolución (o fue rechazada)" };
    if (no) pdPon(h, DV_COLS, f.fila, { entregada: "", entA: "", entNo: dvAhora(), recordado: "" });   // vuelve a la lista del vendedor, con el aviso de que no la tienen
    else {
      pdPon(h, DV_COLS, f.fila, String(q.v) === "0" ? { recibida: "", recPor: "" } : { recibida: dvAhora(), recPor: quien, entNo: "" }); }
    var r = dvPor(esAdm); if (esAdm) r.adm = dvAdm(); return r;
  } finally { lock.releaseLock(); }
}

/* ======================= PARTE 2: registro en Holded (5 dic 2026) =======================
   Administración pide la vista previa (?a=dvplan) y confirma (?a=dvhacer). Solo casos aprobados; en «error del pedido», solo con la pieza ya recibida.
   Parámetros de los dos: id (caso), nd (nota abierta donde descontar, opcional), m (JSON {código: precio pagado por unidad} cuando no se sabe).
   Recetas (probadas en Holded real el 4 y 5 dic 2026 con documentos PRUEBA-… borrados después):
   - Error del pedido, nota sin cobrar, sin factura fiscal y sin cobro anotado → se EDITA la nota original: bajan las piezas devueltas y entran las que
     sí debía llevar (a la tarifa de esa nota). Holded corrige el stock solo. El PUT lleva fecha, descuento, etiquetas, vencimiento y descripción (si no, los borra).
   - Descontar (d): líneas en una nota abierta del cliente. Error del pedido: la pieza con unidades negativas (vuelve al stock). Garantía: línea libre
     «GARANTÍA <código>» con precio negativo a la cuenta 41990001 (no toca stock).
   - Cambiar (c): nota nueva. Garantía: la pieza de reemplazo + «GARANTÍA <código>» por el mismo monto (total $0; baja el stock del reemplazo y entra en
     «Por despachar»). Error del pedido: la pieza devuelta en negativo + lo que sí debía llevar.
   - Devolver dinero (m): nota de crédito (serie CN). Error del pedido: con la pieza (vuelve al stock). Garantía: solo la línea GARANTÍA. La salida del
     efectivo la registra administración (elige la caja).
   El precio de la pieza devuelta es lo que pagó el cliente: precio × (1 − desc. de línea) × (1 − desc. de la nota) de su nota original. */
var DV_VENTAS = "6a18dd18878d3ba7170e2489", DV_GAR = "6a18dd18878d3ba7170e248c", DV_SERIE_NE = "6a18dd16878d3ba7170e23ed", DV_SERIE_CN = "6a18dd16878d3ba7170e23ee";
var DV_PRUEBA = "";   // solo en pruebas: si tiene texto, los documentos nuevos llevan ese número (no gastan la serie)
function dvR2(x) { return Math.round(x * 100) / 100; }
function dvR4(x) { return Math.round(x * 10000) / 10000; }
function dvNeto(p, dd) { return (Number(p.price) || 0) * (1 - (Number(p.discount) || 0) / 100) * (1 - (Number(dd) || 0) / 100); }
function dvSkuL(p) { return String(p.sku || "").trim().toUpperCase(); }
/* línea de Holded → línea para mandar en un PUT (sin perder nada) */
function dvItem(p) {
  var o = { name: String(p.name || ""), desc: String(p.desc || ""), units: Number(p.units) || 0, subtotal: Number(p.price) || 0, discount: Number(p.discount) || 0, tax: Number(p.tax) || 0,
    accountingAccountId: String(p.account || DV_VENTAS) };
  if (p._i != null) o._i = p._i;   // qué línea de la nota es (f3Editor)
  if (p.productId) { o.productId = String(p.productId); o.sku = String(p.sku || ""); }
  return o;
}
function dvProdItem(P, sku, units, precio, desc) {
  var x = P[sku] || {}; return { productId: x.id, sku: sku, name: sku, desc: x.desc || "", units: units, subtotal: dvR4(precio), discount: desc || 0, tax: 0, accountingAccountId: DV_VENTAS };
}
function dvGarItem(sku, units, precio) { return { name: "GARANTÍA " + sku, desc: "Pieza en garantía", units: units, subtotal: dvR4(precio), discount: 0, tax: 0, accountingAccountId: DV_GAR }; }
function dvTotal(items, dd) { return dvR2(items.reduce(function (s, i) { return s + i.units * i.subtotal * (1 - (i.discount || 0) / 100); }, 0) * (1 - (dd || 0) / 100)); }
function dvVer(items) { return items.map(function (i) { return [i.sku || i.name, i.units, dvR2(i.subtotal * (1 - (i.discount || 0) / 100))]; }); }
/* notas de los últimos 400 días (lista corta, sin líneas), guardadas 5 min */
function dvNotas() {
  var ahora = dvAhora(), out = [];
  for (var pg = 1; pg <= 12; pg++) {
    var l = pdGet("documents/invoice?starttmp=" + (ahora - 400 * 86400) + "&endtmp=" + (ahora + 86400) + "&page=" + pg); if (!l || !l.length) break;
    out = out.concat(l.map(function (n) { return { id: n.id, num: String(n.docNumber || ""), c: String(n.contact || ""), cn: String(n.contactName || ""), f: Number(n.date) || 0,
      t: Number(n.total) || 0, pen: Number(n.paymentsPending) || 0, tags: n.tags || [], dr: !!n.draft }; }));
    if (l.length < 50) break;
  }
  return out;
}
/* ¿algún vendedor anotó un cobro de esta nota que todavía no está en Holded? (entonces no se edita) */
function dvCobroAnotado(n) {
  try { return leerCobros(hojaCobros()).some(function (f) { return f.estado !== "anulado" && (f.notaId === n.id || (f.gn && f.gn.indexOf(String(n.docNumber)) >= 0)); }); } catch (e) { return true; }
}
function dvPlanQ(q) {
  var c = dvBusca(q.id); if (!c) return { estado: "error", msg: "No encontré el caso" };
  var p = dvPlan(c, q); p.estado = "ok"; p.ops = p.ops.map(function (o) { var x = {}; for (var k in o) if (k !== "body" && k !== "orig") x[k] = o[k]; return x; });   // a la página no le hace falta lo que se manda
  return p;
}
function dvBusca(id) { id = dvId(id); var f = pdFilas(dvHoja(), DV_COLS).filter(function (r) { return String(r.id) === id; })[0]; return f ? { f: f, c: dvCaso(f) } : null; }
function dvPlan(cc, q) {
  var c = cc.c, falta = [], avisos = [], ops = [], P = pdProductos(true), N = dvNotas();
  if (c.est !== "a") falta.push("La devolución no está aprobada.");
  if (c.hol) falta.push("Ya está registrada en Holded" + (c.hdoc ? ": " + c.hdoc : "") + ".");
  if (c.tipo === "e" && !c.rec) falta.push("Primero confirma que la pieza llegó (en un error del pedido, el stock sube cuando la pieza llega).");
  var o = null, ol = c.nota ? N.filter(function (n) { return n.num.toUpperCase() === c.nota.toUpperCase(); })[0] : null;
  if (ol) o = pdGet("documents/invoice/" + ol.id);
  else if (c.nota) avisos.push("No encontré la nota " + c.nota + " en Holded.");
  var cid = c.cid || (o && o.contact) || "";
  if (!cid) { var porNom = N.filter(function (n) { return dvNorm(n.cn) === dvNorm(c.cli); })[0]; if (porNom) cid = porNom.c; }
  if (!cid) falta.push("No sé qué cliente de Holded es «" + c.cli + "».");
  var m = {}; try { m = JSON.parse(String(q.m || "{}")) || {}; } catch (e) {}
  // lo que pagó el cliente por cada pieza devuelta
  var pago = {}, lineaO = {};
  c.l.forEach(function (ln) {
    var k = ln[0], x = o ? (o.products || []).filter(function (p) { return dvSkuL(p) === k; })[0] : null;
    if (x) { lineaO[k] = x; pago[k] = dvR4(dvNeto(x, o.discount)); }
    if (Number(m[k]) > 0) pago[k] = dvR4(Number(m[k]));
    if (!(pago[k] > 0)) { pago[k] = 0; falta.push("Escribe cuánto pagó el cliente por cada " + k + " (no está en la nota" + (c.nota ? " " + c.nota : "") + ")."); }
  });
  // precio de lo que sí debía llevar: a la tarifa de la nota original (si la línea devuelta coincide con BCV o USD, esa tarifa; si no, en proporción)
  var ref = o ? c.l.map(function (ln) { return lineaO[ln[0]]; }).filter(Boolean)[0] : null;
  var tarifa = function (sku) {
    var x = P[sku] || {}; if (!ref) return { pr: x.usd || 0, d: 0 };
    var r0 = P[dvSkuL(ref)] || {}, pr = Number(ref.price) || 0;
    if (r0.bcv && Math.abs(pr - r0.bcv) < 0.011) return { pr: x.bcv || x.usd || 0, d: Number(ref.discount) || 0 };
    if (r0.usd && Math.abs(pr - r0.usd) < 0.011) return { pr: x.usd || 0, d: Number(ref.discount) || 0 };
    return { pr: dvR2((x.usd || 0) * (r0.usd ? pr / r0.usd : 1)), d: Number(ref.discount) || 0 };
  };
  c.ok.forEach(function (ln) { var x = P[ln[0]]; if (!x) falta.push("El código " + ln[0] + " no está en Holded."); else if (x.stock < ln[1]) avisos.push(ln[0] + ": hay " + x.stock + " en stock y van " + ln[1] + "."); });
  var abiertas = N.filter(function (n) { return n.c === cid && !n.dr && n.pen >= 0.01 && !fcDeTags(n.tags); }).sort(function (a, b) { return b.f - a.f; })
    .map(function (n) { return { id: n.id, num: n.num, pen: dvR2(n.pen), f: n.f }; });
  var modo = "", res = c.res || (c.est === "p" && ["d", "c", "m"].indexOf(String(q.r || "")) >= 0 ? String(q.r) : "");   // vista previa de un caso aún por aprobar (tarjeta del cobro)
  // ¿se puede editar la nota original?
  var editable = c.tipo === "e" && o && !fcDeTags(o.tags) && (Number(o.paymentsTotal) || 0) < 0.01 && Math.abs((Number(o.paymentsPending) || 0) - (Number(o.total) || 0)) < 0.01 &&
    c.l.every(function (ln) { var u = (o.products || []).filter(function (p) { return dvSkuL(p) === ln[0]; }).reduce(function (s, p) { return s + (Number(p.units) || 0); }, 0); return u >= ln[1]; });
  if (editable && dvCobroAnotado(o)) { editable = false; avisos.push("Hay un cobro anotado de " + o.docNumber + ": no se edita la nota."); }
  if (editable) {
    modo = "editar"; (o.products || []).forEach(function (p, i) { p._i = i; });
    var quedan = {}; c.l.forEach(function (ln) { quedan[ln[0]] = ln[1]; });
    var items = [];
    (o.products || []).forEach(function (p) { var it = dvItem(p), k = dvSkuL(p); if (quedan[k]) { var b = Math.min(quedan[k], it.units); it.units -= b; quedan[k] -= b; } if (it.units !== 0) items.push(it); });
    c.ok.forEach(function (ln) { var t = tarifa(ln[0]); items.push(dvProdItem(P, ln[0], ln[1], t.pr, t.d)); });
    var antes = (o.products || []).map(dvItem);
    ops.push({ acc: "editar", doc: "invoice", id: o.id, num: o.docNumber, antes: dvVer(antes), despues: dvVer(items), tot0: dvR2(Number(o.total) || 0), tot1: dvTotal(items, o.discount),
      body: { items: items }, orig: o, dd: Number(o.discount) || 0 });
  } else if (res === "d") {
    modo = "linea";
    // la devolución que vino con un cobro se descuenta en la nota de ese cobro
    var nd = String(q.nd || "") || c.nd || (abiertas[0] && abiertas[0].id) || "", t = nd ? pdGet("documents/invoice/" + nd) : null;
    if (!t) falta.push("El cliente no tiene notas abiertas donde descontar. Elige cambiar o devolver el dinero.");
    else {
      (t.products || []).forEach(function (p, i) { p._i = i; });
      if (fcDeTags(t.tags)) falta.push("La nota " + t.docNumber + " ya tiene factura fiscal: elige otra.");
      var dd = Number(t.discount) || 0, f = 1 - dd / 100, nuevas = [];
      c.l.forEach(function (ln) { nuevas.push(c.tipo === "e" ? dvProdItem(P, ln[0], -ln[1], pago[ln[0]] / f, 0) : dvGarItem(ln[0], ln[1], -pago[ln[0]] / f)); });
      if (c.tipo === "e") c.ok.forEach(function (ln) { var tt = tarifa(ln[0]); nuevas.push(dvProdItem(P, ln[0], ln[1], tt.pr, tt.d)); });
      var items2 = (t.products || []).map(dvItem).concat(nuevas), tot1 = dvTotal(items2, dd), baja = dvR2((Number(t.total) || 0) - tot1);
      if (baja > (Number(t.paymentsPending) || 0) + 0.01) falta.push("La nota " + t.docNumber + " debe " + dvR2(t.paymentsPending) + " y el descuento es " + baja + ": no alcanza. Elige otra nota o devuelve el dinero.");
      if (tot1 < 0) falta.push("La nota " + t.docNumber + " quedaría en negativo.");
      ops.push({ acc: "editar", doc: "invoice", id: t.id, num: t.docNumber, antes: dvVer((t.products || []).map(dvItem)), despues: dvVer(items2), nuevas: dvVer(nuevas),
        tot0: dvR2(Number(t.total) || 0), tot1: tot1, body: { items: items2 }, orig: t, dd: dd });
    }
  } else if (res === "c") {
    modo = "nueva";
    var it3 = [];
    if (c.tipo === "g") c.l.forEach(function (ln) { if (!P[ln[0]]) falta.push("El código " + ln[0] + " no está en Holded."); it3.push(dvProdItem(P, ln[0], ln[1], pago[ln[0]], 0)); it3.push(dvGarItem(ln[0], ln[1], -pago[ln[0]])); });
    else {
      if (!c.ok.length) falta.push("Para cambiar, falta saber qué sí debía llevar el cliente. Elige descontar o devolver el dinero.");
      c.l.forEach(function (ln) { it3.push(dvProdItem(P, ln[0], -ln[1], pago[ln[0]], 0)); });
      c.ok.forEach(function (ln) { var t3 = tarifa(ln[0]); it3.push(dvProdItem(P, ln[0], ln[1], t3.pr, t3.d)); });
    }
    if (c.tipo === "g") c.l.forEach(function (ln) { var x = P[ln[0]]; if (x && x.stock < ln[1]) avisos.push(ln[0] + ": hay " + x.stock + " en stock para el reemplazo."); });
    var tot3 = dvTotal(it3, 0); if (tot3 < -0.005) falta.push("La nota nueva quedaría en negativo (" + tot3 + "): elige descontar o devolver el dinero.");
    ops.push({ acc: "crear", doc: "invoice", num: "nota nueva", despues: dvVer(it3), tot0: 0, tot1: tot3, dd: 0,
      body: dvNuevo(cid, it3, c, tot3 > 0.005 ? 30 : 0) });
  } else if (res === "m") {
    modo = "nc";
    var it4 = c.l.map(function (ln) { return c.tipo === "e" ? dvProdItem(P, ln[0], ln[1], pago[ln[0]], 0) : dvGarItem(ln[0], ln[1], pago[ln[0]]); });
    ops.push({ acc: "crear", doc: "creditnote", num: "nota de crédito", despues: dvVer(it4), tot0: 0, tot1: dvTotal(it4, 0), dd: 0, body: dvNuevo(cid, it4, c, 0) });
    avisos.push("La salida del dinero (de qué caja) la registras tú en Holded.");
  } else falta.push("La devolución no tiene resolución.");
  return { modo: modo, ops: ops, falta: falta, avisos: avisos, abiertas: abiertas, nd: modo === "linea" && ops[0] ? ops[0].id : "", pago: pago, tipo: c.tipo, res: res };
}
function dvNorm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
function dvNuevo(cid, items, c, dias) {
  var ahora = dvAhora(), tags = [c.tag, c.tipo === "g" ? "garantia" : "devolucion"].filter(Boolean);
  var b = { contactId: cid, date: ahora, approveDoc: true, tags: tags, items: items,
    notes: (c.tipo === "g" ? "Garantía" : "Devolución por error del pedido") + " aprobada en el portal (caso " + c.id.slice(0, 8) + (c.nota ? ", nota " + c.nota : "") + "). " + c.mot };
  if (dias) b.dueDate = ahora + dias * 86400;
  return b;
}
function dvHacer(q) {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { estado: "error", msg: "Hay otra operación en curso. Intenta en unos segundos." };
  try {
    var cc = dvBusca(q.id); if (!cc) return { estado: "error", msg: "No encontré el caso" };
    var props = PropertiesService.getScriptProperties(), marca = "DVH_" + cc.c.id;
    if (props.getProperty(marca)) return { estado: "error", msg: "Este caso ya se intentó registrar (" + props.getProperty(marca) + "). Revísalo en Holded y márcalo a mano." };
    var p = dvPlan(cc, q); if (p.falta.length) return { estado: "error", msg: p.falta.join(" ") };
    props.setProperty(marca, "en curso " + fecha(new Date().toISOString()));
    var hechos = [], malo = [], intacta = false;
    p.ops.forEach(function (o, i) {
      if (o.acc === "editar") {
        // (30 dic 2026) por la API v2: los precios que ya tenía la nota no cambian. Si algo no queda bien, la nota se devuelve a como estaba y el caso se puede intentar otra vez.
        var E = f3Editor(o.id, o.orig.products || []); if (E.error) { intacta = true; malo.push("no toqué " + o.num + ": " + E.error); return; }
        E.mide(o.body.items); var cod = E.pon(o.body.items), n = pdGet("documents/invoice/" + o.id), mal = [];
        if (cod !== 200 && cod !== 201) mal.push("Holded no aceptó el cambio de " + o.num + " (" + cod + ")"); else dvRevisa(n, o, mal);
        if (mal.length) {
          if (!f3Igual(n, o.orig)) { E.pon(o.orig.products || []); try { n = pdGet("documents/invoice/" + o.id); } catch (e4) { n = null; } }
          intacta = f3Igual(n, o.orig); malo.push(mal.join("; ") + (intacta ? ". La nota quedó como estaba" : ". NO pude dejarla como estaba: revísala en Holded YA")); return;
        }
        var tQ = f3StockTxt(E.quieto()); if (tQ) malo.push(tQ);
        hechos.push(o.num + " ajustada (" + o.tot0 + " → " + dvR2(n.total) + ")");
        try { dvDespActualiza(n); } catch (e) {}
      } else {
        var b = o.body; if (DV_PRUEBA) b.invoiceNum = DV_PRUEBA + (i + 1); else b.numSerieId = o.doc === "creditnote" ? DV_SERIE_CN : DV_SERIE_NE;
        var r2 = pdHttp("post", "documents/" + o.doc, b);
        if (r2.codigo !== 200 && r2.codigo !== 201 || !r2.datos || !r2.datos.id) { malo.push("Holded no creó la " + o.num + " (" + r2.codigo + ")"); return; }
        var n2 = pdGet("documents/" + o.doc + "/" + r2.datos.id); dvRevisa(n2, o, malo); hechos.push((o.doc === "creditnote" ? "nota de crédito " : "nota ") + n2.docNumber + " creada (" + dvR2(n2.total) + ")");
        if (o.doc === "invoice" && (n2.products || []).some(function (x) { return x.productId && Number(x.units) > 0; })) try { f4DespAlta(n2); } catch (e) { malo.push("anótala a mano en «Por despachar»"); }
      }
    });
    if (intacta && !hechos.length) { props.deleteProperty(marca); return { estado: "error", msg: "No se registró la devolución: " + malo.join("; ") + "." }; }
    var txt = hechos.join(" · ") + (malo.length ? " · REVISAR: " + malo.join("; ") : "");
    props.setProperty(marca, txt.slice(0, 400));
    if (hechos.length) pdPon(dvHoja(), DV_COLS, cc.f.fila, { holded: "1", "Holded doc": txt.slice(0, 400) });
    var out = dvAdm(); out.msg = (malo.length ? "Registrado con observaciones: " : "Registrado en Holded: ") + txt; out.ok = !malo.length;
    return out;
  } finally { lock.releaseLock(); }
}
/* relee el documento y compara con lo que se mandó: líneas (código/nombre y unidades) y total */
function dvRevisa(n, o, malo) {
  var a = (n.products || []).map(function (p) { return (dvSkuL(p) || String(p.name)) + "×" + Number(p.units); }).sort().join(","),
      b = o.body.items.map(function (i) { return (String(i.sku || "").toUpperCase() || i.name) + "×" + i.units; }).sort().join(",");
  if (a !== b) malo.push("las líneas de " + n.docNumber + " no quedaron como se esperaba");
  else if (o.acc === "editar" && o.body.items.some(function (i, k) { return Math.abs(Number(n.products[k].price) - i.subtotal) > 0.0051; })) malo.push("cambió algún precio de " + n.docNumber);
  if (Math.abs(Number(n.total) - o.tot1) >= 0.03) malo.push("el total de " + n.docNumber + " quedó en " + dvR2(n.total) + " y debía ser " + o.tot1);
  if (o.acc === "editar" && Math.abs((Number(n.discount) || 0) - o.dd) > 0.001) malo.push("cambió el descuento de " + n.docNumber);
}
/* si la nota ajustada sigue en «Por despachar», sus líneas se actualizan */
function dvDespActualiza(n) {
  if (typeof F4_DESP === "undefined") return;
  var h = pdHoja("Despachos", F4_DESP), f = pdFilas(h, F4_DESP).filter(function (x) { return String(x.id) === String(n.id) && String(x.Estado) === "por despachar"; })[0]; if (!f) return;
  var u = {}; (n.products || []).forEach(function (p) { var s = pdSku(p); if (s && (Number(p.units) || 0) > 0) u[s] = (u[s] || 0) + Number(p.units); });
  pdPon(h, F4_DESP, f.fila, { "Líneas": JSON.stringify(Object.keys(u).map(function (s) { return [s, u[s]]; })), "Total $": dvR2(Number(n.total) || 0) });
}
