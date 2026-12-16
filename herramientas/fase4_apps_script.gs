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
var F4_DESP = ["Nota", "Cliente", "Vendedor", "Líneas", "Total $", "Estado", "Entró", "Salió", "Retira", "id", "tag", "ts", "tss", "quien", "listo", "corr"];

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
    return json(pdSeguro(function () { if (a === "f4desps") { f4DespSinc(); return f4DespLista(); } return f4DespSale(q, quien); }));
  }
  if (a === "f4listos") {   // los pedidos listos para retirar de ESTE vendedor (administración ve todos)
    var adm2 = String(q.k || "") === ADMIN, tg2 = adm2 ? "admin" : vendedorDe(q); if (!tg2) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return f4Listos(tg2); }));
  }
  if (a === "f4desplisto") {
    var qn2 = f4Quien(q); if (!qn2) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return f4DespListo(q, qn2); }));
  }
  if (a === "f4camnew" || a === "f4cams") {   // «No alcanza»: el almacén pide cambiar cantidades; administración las aprueba
    var qc = f4Quien(q); if (!qc) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return a === "f4cams" ? f4CamLista(q, qc) : f4CamNueva(q, qc); }));
  }
  if (a === "f4tars" || a === "f4tarok" || a === "f4cont" || a === "f4conts") {   // tareas y conteo del almacén: lo usan el almacén y administración
    var qn = f4Quien(q); if (!qn) return json({ estado: "no", msg: "No autorizado" });
    return json(pdSeguro(function () { return { f4tars: f4TarLista, f4tarok: f4TarOk, f4cont: f4ContGuarda, f4conts: f4ContLista }[a](q, qn); }));
  }
  var f = { f4dema: f4DemAdm, f4demok: f4DemOk, f4despadd: f4DespAgrega, f4despx: f4DespQuita, f4tarnew: f4TarNueva, f4tarx: f4TarQuita, f4tarfija: f4TarFija, f4camres: f4CamRes }[a];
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
    pdGet("documents/invoice?starttmp=" + desde + "&endtmp=" + (ahora + 86400)).forEach(function (n) { N[String(n.id)] = n; });
    lock = LockService.getScriptLock(); lock.waitLock(20000);
    var h = pdHoja("Despachos", F4_DESP); f4Cabeza(h, F4_DESP, ["listo", "corr"]);
    pdFilas(h, F4_DESP).filter(esPor).forEach(function (f) {                                  // se relee dentro del candado: pudo salir mientras tanto
      var n = N[String(f.id)]; if (!n || !Array.isArray(n.products)) return;
      var nue = f4DespMapa(n.products.map(function (p) { return [pdSku(p), p.units]; }).filter(function (x) { return x[0] && Number(x[1]) > 0; })), ks = Object.keys(nue); if (!ks.length) return;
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


/* ---------- 4.5 tareas del almacén y conteo del día (16 dic 2026) ----------
   Solo hojas de Google: no llama a Holded. Tareas libres (las pone administración) + la fija «Archivar las notas cobradas» (informativa, se activa con un interruptor).
   El conteo lo define config.json › conteo = { id, codigos: [...] } (5 a 10 códigos por visita); el almacén cuenta a ciegas y administración compara con el stock.
     ?a=f4tars                  tareas de hoy + conteo vigente (almacén y administración)
     ?a=f4tarok&id=<id>         marca o desmarca una tarea como hecha (id «archivar» = la fija); almacén y administración
     ?a=f4tarnew&ti=&no=&dia=   tarea libre nueva (solo administración; dia = aaaa-mm-dd opcional)
     ?a=f4tarx&id=              quita una tarea libre (solo administración)
     ?a=f4tarfija&on=1|0        activa o apaga «Archivar las notas cobradas» (solo administración)
     ?a=f4cont&cod=&n=          guarda lo contado de un código (almacén)
     ?a=f4conts                 lo contado del conteo vigente                                                                      */
var F4_TAR = ["id", "Tarea", "Nota", "Estado", "Creada", "Hecha", "Para", "quien", "ts"];   // «ts»: pdHoja oculta desde esa columna
var F4_CNT = ["id", "Código", "Contado", "t", "quien", "ts"];
function f4Hoy() { return Utilities.formatDate(new Date(), "America/Caracas", "yyyy-MM-dd"); }
function f4Arch() { var o = {}; try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty("F4_ARCH") || "{}"); } catch (e) {} return o; }
function f4TarLista(q, quien) {
  var hoy = f4Hoy(), ar = f4Arch(), l = [];
  pdFilas(pdHoja("Tareas", F4_TAR), F4_TAR).forEach(function (f) {
    var est = String(f.Estado), para = String(f.Para || ""), hecha = est === "hecha";
    if (est === "quitada") return;
    if (para && para > hoy) return;                                                    // todavía no es su día
    if (hecha && Utilities.formatDate(new Date(Number(f.Hecha) * 1000), "America/Caracas", "yyyy-MM-dd") !== hoy) return;   // las hechas se ven solo el día en que se hicieron
    l.push({ id: String(f.id), ti: String(f.Tarea), no: String(f.Nota || ""), hecha: hecha, para: para, t: Number(f.Creada) || 0 });
  });
  l.sort(function (a, b) { return (a.hecha === b.hecha ? 0 : a.hecha ? 1 : -1) || a.t - b.t; });
  var cn = null; try { var cv = f4ContVigente(); if (cv) cn = { id: cv.id, codigos: cv.cod, pend: cv.pend }; } catch (e) {}
  return { estado: "ok", fija: { on: !!ar.on, hecha: ar.dia === hoy }, libres: l, conteo: cn, hoy: hoy, admin: quien === "admin" };
}
function f4TarOk(q, quien) {
  var id = f4Id(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var hoy = f4Hoy();
    if (id === "archivar") { var ar = f4Arch(); ar.dia = ar.dia === hoy ? "" : hoy; PropertiesService.getScriptProperties().setProperty("F4_ARCH", JSON.stringify(ar)); return f4TarLista(q, quien); }
    var h = pdHoja("Tareas", F4_TAR), f = pdFilas(h, F4_TAR).filter(function (x) { return String(x.id) === id; })[0];
    if (!f || String(f.Estado) === "quitada") return { estado: "error", msg: "Esa tarea ya no existe" };
    var hecha = String(f.Estado) === "hecha";
    pdPon(h, F4_TAR, f.fila, { "Estado": hecha ? "abierta" : "hecha", "Hecha": hecha ? "" : f4Ahora(), "quien": quien === "admin" ? "administración" : f4Nombre(quien) });
    return f4TarLista(q, quien);
  } finally { lock.releaseLock(); }
}
function f4TarNueva(q) {
  var ti = String(q.ti || "").replace(/\s+/g, " ").trim().slice(0, 120); if (!ti) return { estado: "error", msg: "Escribe la tarea" };
  var dia = /^\d{4}-\d{2}-\d{2}$/.test(String(q.dia || "")) ? String(q.dia) : "", lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { pdHoja("Tareas", F4_TAR).appendRow(["t" + Utilities.getUuid().replace(/-/g, "").slice(0, 10), ti, String(q.no || "").slice(0, 300), "abierta", f4Ahora(), "", dia, ""]); }
  finally { lock.releaseLock(); }
  return f4TarLista(q, "admin");
}
function f4TarQuita(q) {
  var id = f4Id(q.id), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var h = pdHoja("Tareas", F4_TAR), f = pdFilas(h, F4_TAR).filter(function (x) { return String(x.id) === id; })[0]; if (f) pdPon(h, F4_TAR, f.fila, { "Estado": "quitada" }); }
  finally { lock.releaseLock(); }
  return f4TarLista(q, "admin");
}
function f4TarFija(q) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var ar = f4Arch(); ar.on = String(q.on) === "1"; PropertiesService.getScriptProperties().setProperty("F4_ARCH", JSON.stringify(ar)); } finally { lock.releaseLock(); }
  return f4TarLista(q, "admin");
}
// El conteo lo arma Claude para cada visita (config.json › conteo = { id: "aaaa-mm-dd", codigos: [...] }). Lo que no alcanzó a contar queda pendiente y se suma solo al conteo siguiente.
function f4ContVigente() {
  var c = cfgPortal().conteo, props = PropertiesService.getScriptProperties(), hist = {};
  try { hist = JSON.parse(props.getProperty("F4_CONT_HIST") || "{}"); } catch (e) {}
  if (c && c.id && Array.isArray(c.codigos)) {
    var id = String(c.id).slice(0, 40), cods = c.codigos.map(f4Cod).filter(String).slice(0, 15);
    if (JSON.stringify(hist[id] || []) !== JSON.stringify(cods)) {   // conteo nuevo (o cambiado): se guarda lo asignado, solo los últimos 8
      hist[id] = cods; var ks = Object.keys(hist).sort(); while (ks.length > 8) delete hist[ks.shift()];
      props.setProperty("F4_CONT_HIST", JSON.stringify(hist));
    }
  }
  var ids = Object.keys(hist).sort(); if (!ids.length) return null;
  var cur = c && c.id && hist[String(c.id).slice(0, 40)] ? String(c.id).slice(0, 40) : ids[ids.length - 1];
  var contado = {};   // código → último conteo (id) en que se contó
  pdFilas(pdHoja("Conteos", F4_CNT), F4_CNT).forEach(function (f) { var k = String(f["Código"]), i = String(f.id); if (!contado[k] || contado[k] < i) contado[k] = i; });
  var cod = hist[cur].slice(), pend = [];
  ids.forEach(function (i) { if (i >= cur) return; hist[i].forEach(function (k) { if ((!contado[k] || contado[k] < i) && cod.indexOf(k) < 0) { cod.push(k); pend.push(k); } }); });
  return { id: cur, cod: cod.slice(0, 25), pend: pend };
}
function f4ContLista(q, quien) {
  var v = f4ContVigente(); if (!v) return { estado: "ok", conteo: null, hechos: {} };
  var hechos = {}; pdFilas(pdHoja("Conteos", F4_CNT), F4_CNT).forEach(function (f) { if (String(f.id) === v.id) hechos[String(f["Código"])] = { n: Number(f.Contado), t: Number(f.t) || 0, quien: String(f.quien || "") }; });
  return { estado: "ok", conteo: { id: v.id, codigos: v.cod, pend: v.pend }, hechos: hechos };
}
function f4ContGuarda(q, quien) {
  var v = f4ContVigente(), c = f4Cod(q.cod), n = Number(q.n);
  if (!v || v.cod.indexOf(c) < 0) return { estado: "error", msg: "Ese código no está en el conteo de hoy" };
  if (!isFinite(n) || n < 0 || n > 99999 || Math.floor(n) !== n) return { estado: "error", msg: "Escribe un número entero (0 si no hay)" };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Conteos", F4_CNT), f = pdFilas(h, F4_CNT).filter(function (x) { return String(x.id) === v.id && String(x["Código"]) === c; })[0], nom = quien === "admin" ? "administración" : f4Nombre(quien);
    if (f) pdPon(h, F4_CNT, f.fila, { "Contado": n, "t": f4Ahora(), "quien": nom }); else h.appendRow([v.id, c, n, f4Ahora(), nom]);
  } finally { lock.releaseLock(); }
  return f4ContLista(q, quien);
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
  if (nota) { try { aviso = f4AvisaListo(nota); } catch (e) { Logger.log("aviso listo para retirar: " + (e && e.message || e)); } }
  var r = f4DespLista(); r.avisados = aviso; return r;
}
// Aviso al teléfono del vendedor de la nota (solo a él). avEnviaEquipo manda a todos menos a las etiquetas que se le excluyen: se excluyen todas las demás.
function f4AvisaListo(f) {
  var tag = f4Tag(f.tag); if (!tag) return 0;
  var otras = Object.keys(VENDEDORES).filter(function (k) { return f4Tag(k) !== tag; });
  var av = [{ n: 1, t: f4Ahora(), ir: "", id: "lis-" + String(f.id).slice(0, 40), ti: "Tu pedido está listo para retirar", tx: String(f.Nota) + " · " + String(f.Cliente).slice(0, 60) }];
  return avEnviaEquipo(av, otras).llego;
}
function f4Listos(tag) {
  var t = f4Tag(tag), l = pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).filter(function (f) { return String(f.Estado) === "por despachar" && Number(f.listo) > 0 && (tag === "admin" || f4Tag(f.tag) === t); }).map(f4DespFila);
  l.sort(function (a, b) { return b.listo - a.listo; });
  return { estado: "ok", listos: l.map(function (d) { return { id: d.id, num: d.num, cli: d.cli, l: d.l, listo: d.listo }; }) };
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
  var P = PropertiesService.getScriptProperties(), wh = P.getProperty("F4_ALMACEN_ID") || "";
  if (!wh) {
    var rw = f3V2("get", "warehouses"), lw = rw && rw.datos ? (rw.datos.data || rw.datos.items || rw.datos) : [];
    if (rw.codigo !== 200 || !Array.isArray(lw) || !lw.length) return "No pude ajustar el inventario: no encontré el almacén en el sistema (respondió " + rw.codigo + "). Ajústalo a mano.";
    var w = lw.filter(function (x) { return x.default || x.isDefault || x["default_warehouse"]; })[0] || lw[0]; wh = String(w.id || w._id || ""); if (lw.length > 1 && !(w.default || w.isDefault || w["default_warehouse"])) return "No ajusté el inventario: hay varios almacenes y no sé cuál es el principal. Ajústalo a mano.";
    if (wh) P.setProperty("F4_ALMACEN_ID", wh);
  }
  var ok = [], mal = [];
  L.forEach(function (l) {
    var k = f4Cod(pdSku(l)), x = cam[k]; if (!x) return; var dv = -(Number(x.ped) - Number(x.hay)); if (!dv) return;
    var pid = f3Id(l.productId); if (pid.length !== 24) { mal.push(k + " (sin producto)"); return; }
    var r = f3V2("put", "products/" + pid + "/stock", { warehouse_id: wh, stock_variation: dv, description: "No alcanzó en el almacén · nota " + num });
    if (r.codigo === 200 || r.codigo === 201 || r.codigo === 204) ok.push(k + " " + dv); else mal.push(k + " (respondió " + r.codigo + ")");
  });
  return (ok.length ? "Inventario ajustado: " + ok.join(", ") + "." : "") + (mal.length ? " No pude ajustar el inventario de " + mal.join(", ") + ": hazlo a mano." : "");
}
