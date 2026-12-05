// DEVOLUCIONES Y GARANTÍAS del portal de ventas NTX (5 dic 2026) — parte 1. Archivo aparte dentro del mismo proyecto de Apps Script del receptor
// (usa sus funciones: json, ADMIN, VENDEDORES, vendedorDe, cfgPortal, pdHoja, pdFilas, pdPon, pdFila, pdSeguro, fecha, fcLee).
// NO escribe en Holded: todo queda en la hoja «Devoluciones». El registro contable en Holded es la parte 2 (cuando administración aprueba, hoy se
// anota a mano y se marca «registrada en Holded»).
//
// Del vendedor (con su código y dispositivo; el almacén no usa esto):
//   ?a=dvnueva&x=<caso en base64>        crea el caso (x = {id, cli, nota, t:"g"|"e", l:[[código, cantidad]], mot, prop:"d"|"c"|"m"|"a"}); repetir el mismo id no duplica
//   ?a=dvmias                            sus casos de los últimos 120 días
//   ?a=dvfotov&id=<caso>&i=<n>           una foto de su caso (base64)
//   POST {a:"dvfoto", cod, d, x:{id, i}, tipo, b64}    foto del caso (hasta 3), la manda el teléfono ya reducida (doPost en cobranzas_apps_script.gs)
// Administración (llave k = ADMIN):
//   ?a=dvadm                             pendientes, resueltos de los últimos 60 días y el reporte «Garantías por modelo»
//   ?a=dvres&id=<caso>&e=a|r&c=<comentario>&r=d|c|m     aprueba (a) o rechaza (r), con comentario y la resolución final
//   ?a=dvhol&id=<caso>&v=1|0             marca (o desmarca) «ya registrada en Holded»
//   ?a=dvrec&id=<caso>&v=1|0             marca que la pieza volvió a la empresa (recibida en mano del vendedor); v=0 lo deshace
//   ?a=dvfotov&id=<caso>&i=<n>           cualquier foto
// Estados: pendiente · aprobada · rechazada. Tipo: g = garantía (la pieza defectuosa NO vuelve a la venta) · e = error del pedido (la pieza vuelve al stock).
// Propuesta / resolución: d = descontar de una nota abierta del cliente · c = cambiar (reemplazo) · m = devolver el dinero · a = que decida administración (solo propuesta).

var DV_COLS = ["Fecha", "Vendedor", "Cliente", "Nota", "Tipo", "Líneas", "Motivo", "Propuesta", "Estado", "Comentario", "Resolución", "Fotos", "ts", "id", "tag", "tsr", "holded", "recibida"];
// Casos de garantía de antes de este portal (cuenta 41990001 de Holded, julio–diciembre 2026), para que el reporte los cuente desde el primer día.
var DV_HIST = [
  { n: "NE3942", c: "MT1203", q: 1 }, { n: "NE3996", c: "S919", q: 1 }, { n: "NE4078", c: "C166A", q: 30 },
  { n: "NE4089", c: "MT1206", q: 1 }, { n: "NE4089", c: "MT7", q: 1 }, { n: "CN260003", c: "MT1215", q: 1, mig: 1 }
];

function dvRuta(q) {
  var a = String(q.a || "");
  if (a.indexOf("dv") !== 0) return null;
  if (a === "dvnueva" || a === "dvmias") {
    var tag = vendedorDe(q); if (!tag) return json({ estado: "no", msg: "Dispositivo o código no autorizado" });
    if (dvAlmacen(tag)) return json({ estado: "no", msg: "Esta sección no es del almacén" });
    return json(pdSeguro(function () { return a === "dvnueva" ? dvNueva(q, tag) : dvMias(tag); }));
  }
  if (a === "dvfotov") {
    var adm = String(q.k || "") === ADMIN, t = adm ? "admin" : vendedorDe(q); if (!t) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return dvFotoVer(q, t); }));
  }
  var f = { dvadm: dvAdm, dvres: dvRes, dvhol: dvHol, dvrec: dvRec }[a];
  if (!f) return null;
  if (String(q.k || "") !== ADMIN) return json({ estado: "no", msg: "No autorizado" });
  return json(pdSeguro(function () { return f(q); }));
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
    res: String(x["Resolución"] || ""), nf: String(x.Fotos || "").split(",").filter(Boolean).length, hol: String(x.holded) === "1" ? 1 : 0, tsr: Number(x.tsr) || 0, rec: Number(x.recibida) || 0 };
}
function dvNueva(q, tag) {
  var c = fcLee(q.x); if (!c) return { estado: "error", msg: "No se pudo leer la devolución" };
  var id = dvId(c.id); if (id.length < 8) return { estado: "error", msg: "Falta el identificador" };
  var tipo = c.t === "e" ? "e" : "g", cli = dvTxt(c.cli, 80), mot = dvTxt(c.mot, 400), nota = dvTxt(c.nota, 20).toUpperCase().replace(/[^A-Z0-9-]/g, "");
  var prop = ["d", "c", "m", "a"].indexOf(c.prop) >= 0 ? c.prop : "a";
  var L = []; (Array.isArray(c.l) ? c.l : []).slice(0, 12).forEach(function (r) { var k = dvCod(r && r[0]), n = Math.round(Number(r && r[1]) || 0); if (k && n >= 1 && n <= 9999) L.push([k, n]); });
  if (!cli) return { estado: "error", msg: "Falta el cliente" };
  if (!L.length) return { estado: "error", msg: "Falta el código de la pieza" };
  if (mot.length < 4) return { estado: "error", msg: "Cuenta brevemente qué pasó" };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Devoluciones", DV_COLS), F = pdFilas(h, DV_COLS);
    if (!F.some(function (f) { return String(f.id) === id; })) {
      var ts = dvAhora();
      h.appendRow(pdFila(DV_COLS, { "Fecha": fecha(new Date(ts * 1000).toISOString()), "Vendedor": dvNombre(tag), "Cliente": cli, "Nota": nota, "Tipo": tipo, "Líneas": JSON.stringify(L), "Motivo": mot,
        "Propuesta": prop, "Estado": "pendiente", "Comentario": "", "Resolución": "", "Fotos": "", ts: ts, id: id, tag: tag, tsr: "", holded: "", recibida: "" }));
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
  var l = pdFilas(pdHoja("Devoluciones", DV_COLS), DV_COLS).filter(function (f) { return String(f.tag) === tag && Number(f.ts) >= lim; }).map(dvCaso);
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
    var h = pdHoja("Devoluciones", DV_COLS), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id; })[0];
    if (!f) return { estado: "error", msg: "El caso todavía no llegó" };                        // el teléfono lo reintenta
    if (!adm && String(f.tag) !== tag) return { estado: "no", msg: "No autorizado" };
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
  var f = pdFilas(pdHoja("Devoluciones", DV_COLS), DV_COLS).filter(function (r) { return String(r.id) === id; })[0];
  if (!f || (quien !== "admin" && String(f.tag) !== quien)) return { estado: "error", msg: "No encontré el caso" };
  var ids = String(f.Fotos || "").split(",").filter(Boolean); if (!ids[i]) return { estado: "error", msg: "No hay foto" };
  var blob = DriveApp.getFileById(ids[i]).getBlob();
  return { estado: "ok", n: ids.length, tipo: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

/* ---------- administración ---------- */
function dvAdm() {
  var F = pdFilas(pdHoja("Devoluciones", DV_COLS), DV_COLS), lim = dvAhora() - 60 * 86400;
  var todos = F.map(dvCaso);
  var pend = todos.filter(function (c) { return c.est === "p"; }).sort(function (a, b) { return a.t - b.t; });
  var res = todos.filter(function (c) { return c.est !== "p" && ((c.tsr || c.t) >= lim || (c.est === "a" && !c.rec)); }).sort(function (a, b) { return (b.tsr || b.t) - (a.tsr || a.t); });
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
    var h = pdHoja("Devoluciones", DV_COLS), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id; })[0];
    if (!f) return { estado: "error", msg: "No encontré el caso" };
    if (String(f.holded) === "1") return { estado: "error", msg: "Ya está registrada en Holded: no se puede cambiar" };
    var res = e === "aprobada" && ["d", "c", "m"].indexOf(String(q.r)) >= 0 ? String(q.r) : "";
    if (e === "aprobada" && !res) return { estado: "error", msg: "Elige cómo se resuelve: descontar, cambiar o devolver el dinero" };
    pdPon(h, DV_COLS, f.fila, { "Estado": e, "Comentario": dvTxt(q.c, 300), "Resolución": res, tsr: dvAhora() });
    return dvAdm();
  } finally { lock.releaseLock(); }
}
function dvHol(q) {
  var id = dvId(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Devoluciones", DV_COLS), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id && String(r.Estado) === "aprobada"; })[0];
    if (!f) return { estado: "error", msg: "Solo se marca una devolución aprobada" };
    pdPon(h, DV_COLS, f.fila, { holded: String(q.v) === "0" ? "" : "1" });
    return dvAdm();
  } finally { lock.releaseLock(); }
}
/* La pieza que el vendedor devuelve a la empresa: administración la recibe en mano y lo marca (no la maneja el almacén). Solo en casos aprobados. */
function dvRec(q) {
  var id = dvId(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Devoluciones", DV_COLS), f = pdFilas(h, DV_COLS).filter(function (r) { return String(r.id) === id && String(r.Estado) === "aprobada"; })[0];
    if (!f) return { estado: "error", msg: "Solo se recibe la pieza de una devolución aprobada" };
    var col = DV_COLS.indexOf("recibida") + 1; if (!String(h.getRange(1, col).getValue() || "")) h.getRange(1, col).setValue("recibida").setFontWeight("bold");   // hoja creada antes de esta columna
    pdPon(h, DV_COLS, f.fila, { recibida: String(q.v) === "0" ? "" : dvAhora() });
    return dvAdm();
  } finally { lock.releaseLock(); }
}
