// FASE 3 del portal de ventas NTX (administración). Archivo aparte dentro del mismo proyecto de Apps Script del receptor
// (usa sus funciones: json, ADMIN, VENDEDORES, vendedorDe, pdGet, pdHttp, pdHoja, pdFilas, pdPon, pdFila, pdProductos, pdRevisarNotas,
// pdSeguro, PD, descuentoBcv, estado, adminAccion, decidir, acDecidir). No contiene secretos: las claves de Holded van en las propiedades
// HOLDED_KEY (API V1) y HOLDED_KEY_V2 (API v2, solo para convertir en nota; clave nueva con permisos de ventas).
// Qué hace (todo lo de administración exige la llave k = ADMIN):
//   ?a=f3conv&id=<pedido>   convierte un pedido de venta en nota (factura) en Holded, con el enlace pedido → nota (API v2 «convert»,
//                           igual que convertir en pantalla). Antes revisa que el pedido siga abierto, que no tenga ya nota, que no sea
//                           de CLIENTE NUEVO y que haya stock. Fecha hoy; vence a 30 días (3 si es de contado). Después corre la revisión
//                           de notas de siempre (envía el pedido para que baje el stock, revisa vencimiento, descuento y nota del vendedor).
//   ?a=f3pdf&id=<nota>      PDF de la nota (para imprimir las 3 copias)
//   ?a=f3bcv&id=<nota>      aplica el descuento BCV (config.json › descuento_bcv) a una nota BCV ya impresa; verifica al releer
//   ?a=f3eq                 equipo: vendedores, sus dispositivos y las solicitudes por aprobar
//   ?a=f3eqa&acc=…          agregar | reemplazar | rechazar (r = solicitud) · quitar | bloquear | desbloquear | perdonar (tag, d)
//   ?a=f3enta               entregas de efectivo (pendientes y recibidas en 15 días)
//   ?a=f3entok&id&m&n       administración confirma que recibió el efectivo de una entrega (m = monto contado, n = nota)
// Del vendedor (con su código y dispositivo, como los cobros):
//   ?a=f3ent&x=<base64url>  arma una entrega de efectivo: {id, items:[{c: id del cobro, rec, cn, nn, ef}], total}
//   ?a=f3ents               sus entregas de los últimos 60 días
// Prueba (ejecutar a mano UNA vez, solo lee): probarHoldedV2()

var F3_ENT = ["Fecha", "Vendedor", "Total $", "Recibos", "Estado", "Recibido $", "Recibido el", "Nota de administración",
  "ts", "id", "tag", "items", "tsr"];

function f3Ruta(q) {
  var a = String(q.a || "");
  if (a.indexOf("f3") !== 0) return null;
  if (a === "f3ent") return json(pdSeguro(function () { return f3EntregaNueva(q); }));
  if (a === "f3ents") return json(pdSeguro(function () { return f3EntregasMias(q); }));
  var f = { f3conv: f3Convertir, f3ccli: f3CrearCliente, f3rif: f3RifVer, f3pdf: f3Pdf, f3bcv: f3Bcv, f3eq: f3Equipo, f3eqa: f3EquipoAcc, f3enta: f3EntregasAdm, f3entok: f3EntregaOk }[a];
  if (!f) return null;
  if (String(q.k || "") !== ADMIN) return json({ estado: "no", msg: "No autorizado" });
  return json(pdSeguro(function () { return f(q); }));
}

/* ---------- Holded API v2 (solo para «convert»): se prueba la clave como Bearer y, si no la acepta, en la cabecera key ---------- */
function f3V2(metodo, ruta, cuerpo) {
  // La API v2 no acepta la clave V1 (403 «Access denied», 4 dic 2026): usa una clave nueva de Holded (Configuración › API) con permisos de ventas,
  // guardada en la propiedad HOLDED_KEY_V2. Si no está, prueba la V1 (HOLDED_KEY).
  var P = PropertiesService.getScriptProperties(), k = P.getProperty("HOLDED_KEY_V2") || P.getProperty("HOLDED_KEY"); if (!k) throw new Error("Falta la propiedad HOLDED_KEY_V2");
  var res = null;
  [{ Authorization: "Bearer " + k }, { key: k }].some(function (h) {
    h.Accept = "application/json";
    var op = { method: metodo, headers: h, muteHttpExceptions: true };
    if (cuerpo != null) { op.contentType = "application/json"; op.payload = JSON.stringify(cuerpo); }
    if (typeof medCuenta === "function") medCuenta("v2 " + metodo, ruta);
    var r, cod; try { r = UrlFetchApp.fetch("https://api.holded.com/api/v2/" + ruta, op); cod = r.getResponseCode(); } catch (e) { cod = 0; }
    var d = null; try { d = r ? JSON.parse(r.getContentText() || "null") : null; } catch (e2) { d = r ? r.getContentText().slice(0, 300) : null; }
    res = { codigo: cod, datos: d };
    return cod !== 401 && cod !== 403;                                                 // 401/403: esta forma de la clave no sirve; se prueba la otra
  });
  return res;
}
function probarHoldedV2() {
  var r = f3V2("get", "invoices?limit=1");
  var tiene = !!PropertiesService.getScriptProperties().getProperty("HOLDED_KEY_V2");
  Logger.log(r.codigo === 200 ? "La conexión con Holded v2 funciona: «convertir en nota» va a andar." :
    "Holded v2 respondió " + r.codigo + (tiene ? " con la clave HOLDED_KEY_V2 (revisa que tenga los permisos de ventas)" : " (falta la propiedad HOLDED_KEY_V2 con la clave nueva)") + ": " + JSON.stringify(r.datos).slice(0, 200));
}
function f3Hoy(dias) { return Utilities.formatDate(new Date(Date.now() + (dias || 0) * 86400000), "America/Caracas", "yyyy-MM-dd"); }
function f3Id(s) { return String(s || "").replace(/[^a-f0-9]/g, ""); }

/* ---------- convertir pedido en nota ---------- */
function f3Convertir(q) {
  var id = f3Id(q.id); if (!id) return { estado: "error", msg: "Falta el pedido" };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { estado: "error", msg: "Hay otra operación en curso. Intenta de nuevo en unos segundos." };
  try {
    var so = pdGet("documents/salesorder/" + id);
    if (!so || so.id !== id) return { estado: "error", msg: "No encontré el pedido en Holded." };
    if (Number(so.status) !== 0) return { estado: "error", msg: "El pedido " + so.docNumber + " ya no está abierto en Holded." };
    var ahora = Math.floor(Date.now() / 1000), num = String(so.docNumber || "").toLowerCase();
    var ya = pdGet("documents/invoice?starttmp=" + (ahora - 75 * 86400) + "&endtmp=" + (ahora + 86400)).filter(function (n) {
      return (n.from || {}).id === id || (n.tags || []).indexOf(num) >= 0; })[0];
    if (ya) return { estado: "ya", msg: "El pedido " + so.docNumber + " ya tiene la nota " + ya.docNumber + ".", nota: ya.docNumber, notaId: ya.id };
    if (so.contact === PD.nuevo) return { estado: "error", msg: "Es de CLIENTE NUEVO: crea su ficha y cámbiala en el pedido antes de convertirlo." };
    var P = pdProductos(), u = {}, falta = [];
    (so.products || []).forEach(function (p) { var s = pdSku(p); if (s) u[s] = (u[s] || 0) + (Number(p.units) || 0); });
    Object.keys(u).forEach(function (s) {
      var p = P[s]; if (!p) { falta.push(s + ": no está en Holded"); return; }
      if (p.con && p.stock <= 8) falta.push(s + ": quedan " + p.stock + ", no alcanza para vender");       // conectores: 8 o menos cuenta como sin stock
      else if (p.stock < u[s]) falta.push(s + ": pide " + u[s] + " y hay " + p.stock);
    });
    if (falta.length) return { estado: "stock", msg: "Falta stock: " + falta.join(" · ") + ". Ajusta el pedido en Holded y vuelve a intentarlo." };
    var notes = String(so.notes || ""), hayDesc = (Number(so.discount) || 0) > 0 || (so.products || []).some(function (p) { return (Number(p.discount) || 0) > 0; });
    var contado = /Pago de contado/i.test(notes) || (hayDesc && !/cr[eé]dito/i.test(notes + " " + String(so.desc || "")));
    if (!hayDesc && so.dueDate && Number(so.dueDate) - Number(so.date) >= 20 * 86400) contado = false;
    var dias = contado ? PD.contado : PD.credito;
    var r = f3V2("post", "documents/convert", { source_type: "salesorder", source_id: id, target_type: "invoice", date: f3Hoy(0), due_date: f3Hoy(dias),
      description: so.desc ? String(so.desc) : null, draft: false });
    var nid = r.datos && (r.datos.id || (r.datos.data || {}).id);
    if (!(r.codigo === 200 || r.codigo === 201) || !nid) return { estado: "error", msg: "Holded no convirtió el pedido (respondió " + r.codigo + (r.datos && r.datos.message ? ": " + r.datos.message : "") + "). Conviértelo en Holded." };
    var n = pdGet("documents/invoice/" + nid), avisos = [];
    if (Math.abs(Number(n.total) - Number(so.total)) >= 0.02) avisos.push("El total de la nota (" + din(n.total) + ") no coincide con el del pedido (" + din(so.total) + "): revísala en Holded.");
    if ((n.from || {}).id !== id) avisos.push("La nota no quedó enlazada al pedido.");
    try { pdRevisarNotas(false); } catch (e) { avisos.push("La revisión de la nota quedó para la próxima vuelta (" + e.message + ")."); }
    CacheService.getScriptCache().remove("PD_BANDEJA");
    try { if (typeof f4DespAlta === "function") f4DespAlta(n); } catch (e) { avisos.push("No pude anotar la nota en «Por despachar»: agrégala a mano."); }       // Fase 4: entra a la cola del almacén
    return { estado: "ok", nota: n.docNumber, notaId: n.id, total: Math.round(Number(n.total) * 100) / 100, dias: dias, bcv: /TARIFA BCV/.test(notes), cliente: n.contactName, avisos: avisos };
  } finally { lock.releaseLock(); }
}


/* ---------- cliente nuevo: crear su ficha desde ADMIN y ponerla en el pedido (11 dic 2026) ----------
   Mango mira la foto del RIF (f3RifVer la entrega desde Drive), escribe razón social, RIF y dirección, y un toque hace todo:
   1) crea el contacto en Holded (API v2: tipo cliente, etiqueta del vendedor primero, teléfono que mandó el vendedor);
   2) lo relee; 3) cambia el contacto del pedido o presupuesto y relee: si algo más cambió (notas, etiquetas, descuento, líneas, total) lo deja como estaba.
   Si Holded no acepta cambiar el contacto del pedido, la ficha queda creada y se avisa para cambiarla a mano (nunca se pierde nada). */
function f3RifVer(q) {
  var id = f3Id(q.id); if (!id) return { estado: "error", msg: "Falta el pedido" };
  var P = PropertiesService.getScriptProperties().getProperties(), info = null;
  Object.keys(P).forEach(function (k) {
    if (k.indexOf("RIF_") !== 0) return; var o; try { o = JSON.parse(P[k]); } catch (e) { return; }
    if (o && o.doc === id && o.f && (!info || (Number(o.t) || 0) >= (Number(info.t) || 0))) info = o;
  });
  if (!info) return { estado: "error", msg: "Todavía no llega la foto del RIF de este pedido." };
  var b = DriveApp.getFileById(info.f).getBlob();
  return { estado: "ok", tipo: String(b.getContentType()), b64: Utilities.base64Encode(b.getBytes()) };
}
function f3RifFormato(t) {
  var x = String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[JGVEPC]\d{8,10}$/.test(x) ? x.charAt(0) + "-" + x.slice(1, -1) + "-" + x.slice(-1) : "";
}
function f3CrearCliente(q) {
  var id = f3Id(q.id), dt = q.dt === "estimate" ? "estimate" : "salesorder"; if (!id) return { estado: "error", msg: "Falta el pedido" };
  var nombre = String(q.nombre || "").replace(/\s+/g, " ").trim().slice(0, 100), rif = f3RifFormato(q.rif), dir = String(q.dir || "").replace(/\s+/g, " ").trim().slice(0, 200);
  var tel = String(q.tel || "").replace(/[^0-9+]/g, "");
  if (nombre.length < 3) return { estado: "error", msg: "Escribe la razón social del cliente." };
  if (!rif) return { estado: "error", msg: "El RIF no parece válido. Escríbelo como en la foto, por ejemplo J-12345678-9." };
  if (tel.replace(/\D/g, "").length < 10) return { estado: "error", msg: "El teléfono debe llevar código de área (por ejemplo 0414-1234567)." };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { estado: "error", msg: "Hay otra operación en curso. Intenta de nuevo en unos segundos." };
  try {
    var doc = pdGet("documents/" + dt + "/" + id);
    if (!doc || doc.id !== id) return { estado: "error", msg: "No encontré el pedido en Holded." };
    if (doc.contact !== PD.nuevo) return { estado: "ya", msg: "El " + (dt === "estimate" ? "presupuesto" : "pedido") + " " + doc.docNumber + " ya tiene cliente asignado (" + (doc.contactName || "") + ")." };
    var tag = (doc.tags || []).filter(function (x) { return x === "rm" || VENDEDORES.hasOwnProperty(x); })[0] || "";
    var cuerpo = { name: nombre, code: rif, type: "client", is_person: false, mobile: tel, tags: tag ? [tag] : [] };
    if (dir) cuerpo.bill_address = { address: dir, country: "Venezuela", country_code: "VE" };
    var r = f3V2("post", "contacts", cuerpo), cid = r && r.datos && (r.datos.id || (r.datos.data || {}).id);
    if (!(r && (r.codigo === 200 || r.codigo === 201)) || !cid) return { estado: "error", msg: "Holded no creó la ficha (respondió " + (r ? r.codigo : 0) + (r && r.datos && r.datos.message ? ": " + r.datos.message : "") + "). Créala en Holded." };
    var c = null; try { c = pdGet("contacts/" + cid); } catch (e) {}
    var avisos = [];
    if (c) {
      if (String(c.name) !== nombre) avisos.push("el nombre quedó «" + c.name + "»");
      if (String(c.code || "") !== rif) avisos.push("el RIF quedó «" + (c.code || "") + "»");
      if (tag && (c.tags || [])[0] !== tag) avisos.push("la etiqueta del vendedor no quedó (" + tag + ")");
    } else avisos.push("no pude releer la ficha");
    var antes = { notes: String(doc.notes || ""), desc: String(doc.desc || ""), tags: (doc.tags || []).slice(), disc: Number(doc.discount) || 0, total: Number(doc.total), n: (doc.products || []).length, date: Number(doc.date), due: Number(doc.dueDate) || 0 };
    var put = { contactId: cid, notes: antes.notes, tags: antes.tags, discount: antes.disc, date: antes.date }; if (antes.due) put.dueDate = antes.due; if (antes.desc) put.desc = antes.desc;
    var rp = pdHttp("put", "documents/" + dt + "/" + id, put), d2 = null; try { d2 = pdGet("documents/" + dt + "/" + id); } catch (e2) {}
    var cambio = !!d2 && d2.contact === cid, mal = [];
    if (d2) {
      if (String(d2.notes || "") !== antes.notes) mal.push("notas");
      if ((d2.tags || []).slice().join() !== antes.tags.join()) mal.push("etiquetas");
      if ((Number(d2.discount) || 0) !== antes.disc) mal.push("descuento");
      if ((d2.products || []).length !== antes.n || Math.abs(Number(d2.total) - antes.total) >= 0.02) mal.push("líneas o total");
    }
    if (mal.length) {                                                                  // algo más se movió: se deja como estaba
      var back = { contactId: doc.contact, notes: antes.notes, tags: antes.tags, discount: antes.disc, date: antes.date }; if (antes.due) back.dueDate = antes.due; if (antes.desc) back.desc = antes.desc;
      pdHttp("put", "documents/" + dt + "/" + id, back);
      return { estado: "parcial", cid: cid, nombre: nombre, msg: "La ficha de " + nombre + " quedó creada, pero al cambiarla en el " + (dt === "estimate" ? "presupuesto" : "pedido") + " se movió " + mal.join(", ") + ". Lo devolví a como estaba: cambia el cliente a mano en Holded." };
    }
    try { CacheService.getScriptCache().remove("PD_BANDEJA"); } catch (e3) {}
    if (!cambio) return { estado: "parcial", cid: cid, nombre: nombre, msg: "La ficha de " + nombre + " quedó creada" + (rp.codigo !== 200 ? " (Holded no aceptó cambiar el cliente del pedido: respondió " + rp.codigo + ")" : "") + ". Cámbiala en el " + (dt === "estimate" ? "presupuesto" : "pedido") + " " + doc.docNumber + " en Holded y ya se puede convertir." };
    return { estado: "ok", cid: cid, nombre: nombre, num: doc.docNumber, avisos: avisos, msg: "Ficha de " + nombre + " creada y puesta en el " + (dt === "estimate" ? "presupuesto" : "pedido") + " " + doc.docNumber + "." + (avisos.length ? " Revisa: " + avisos.join("; ") + "." : "") };
  } finally { lock.releaseLock(); }
}

/* ---------- PDF de la nota ---------- */
function f3Pdf(q) {
  var id = f3Id(q.id); if (!id) return { estado: "error", msg: "Falta la nota" };
  var d = pdGet("documents/invoice/" + id + "/pdf");
  var b = d && (d.data || (typeof d === "string" ? d : ""));
  if (!b) return { estado: "error", msg: "Holded no entregó el PDF." };
  return { estado: "ok", pdf: b };
}

/* ---------- descuento BCV en una nota ya impresa ---------- */
function f3EsBcv(n) {
  var f = n.from || {};
  if (f.id && f.docType === "salesorder") { try { if (/TARIFA BCV/.test(String(pdGet("documents/salesorder/" + f.id).notes || ""))) return true; } catch (e) {} }
  if (f.id && f.docType === "estimate") { try { if (/TARIFA BCV/.test(String(pdGet("documents/estimate/" + f.id).notes || ""))) return true; } catch (e2) {} }
  var P = pdProductos(), m = 0, b = 0;                                                  // sin pedido del portal: precios de la nota contra la tarifa BCV
  (n.products || []).forEach(function (p) { var x = P[pdSku(p)], pr = Number(p.price) || 0; if (!x || !x.bcv || !pr) return; m++; if (Math.abs(pr - x.bcv) / x.bcv <= 0.02) b++; });
  return m > 0 && b * 2 > m;
}
function f3Bcv(q) {
  var id = f3Id(q.id); if (!id) return { estado: "error", msg: "Falta la nota" };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { estado: "error", msg: "Hay otra operación en curso. Intenta de nuevo en unos segundos." };
  try {
    var n = pdGet("documents/invoice/" + id), pct = descuentoBcv();
    if ((Number(n.discount) || 0) > 0) return { estado: "ya", msg: "La nota " + n.docNumber + " ya tiene " + n.discount + " % de descuento." };
    if ((Number(n.paymentsTotal) || 0) > 0) return { estado: "error", msg: "La nota " + n.docNumber + " ya tiene pagos registrados: aplica el descuento en Holded." };
    if (!f3EsBcv(n)) return { estado: "error", msg: "La nota " + n.docNumber + " no es de tarifa BCV." };
    // Ojo (NE4244): un PUT sin "discount" lo pone en 0, y uno con dueDate sin date da «Wrong date». Se manda todo y se relee.
    var antes = { t: Number(n.total), desc: String(n.desc || ""), tags: n.tags || [], due: Number(n.dueDate) || 0 };
    var put = { date: Number(n.date), discount: pct, tags: antes.tags }; if (antes.due) put.dueDate = antes.due; if (antes.desc) put.desc = antes.desc;
    var r = pdHttp("put", "documents/invoice/" + id, put);
    if (r.codigo !== 200) return { estado: "error", msg: "Holded no aceptó el cambio (respondió " + r.codigo + ")." };
    var nn = pdGet("documents/invoice/" + id), malo = [], esperado = Math.round(antes.t * (1 - pct / 100) * 100) / 100;
    if (Math.abs((Number(nn.discount) || 0) - pct) > 0.001) malo.push("el descuento quedó en " + (Number(nn.discount) || 0) + " %");
    if (Math.abs(Number(nn.total) - esperado) >= 0.02) malo.push("el total quedó en " + din(nn.total) + " y debía ser " + din(esperado));
    if (String(nn.desc || "") !== antes.desc) malo.push("cambió la descripción");
    if ((nn.tags || []).join() !== antes.tags.join()) malo.push("cambiaron las etiquetas");
    if (antes.due && Math.abs(Number(nn.dueDate) - antes.due) >= 3600) malo.push("cambió el vencimiento");
    if (malo.length) return { estado: "error", msg: "Revisa la nota " + n.docNumber + " en Holded: " + malo.join(", ") + "." };
    return { estado: "ok", nota: n.docNumber, antes: Math.round(antes.t * 100) / 100, total: Math.round(Number(nn.total) * 100) / 100, pct: pct };
  } finally { lock.releaseLock(); }
}

/* ---------- equipo: vendedores y dispositivos ---------- */
function f3Equipo() {
  var props = PropertiesService.getScriptProperties().getProperties(), v = [];
  Object.keys(VENDEDORES).forEach(function (tag) {
    var st = estado(tag);
    var pend = Object.keys(props).filter(function (p) { return p.indexOf("PEND_" + tag + "_") === 0; }).map(function (p) {
      var rid = props[p], r = {}; try { r = JSON.parse(props["REQ_" + rid] || "{}"); } catch (e) {}
      return { r: rid, et: r.et || "", c: corto(r.d || ""), f: r.fecha || "" }; }).filter(function (x) { return x.r; });
    v.push({ tag: tag, n: String(VENDEDORES[tag].nombre || tag).replace(/\s*\(.*\)$/, ""), bloq: !!st.bloq, usado: !!st.usado,
      disp: st.disp.map(function (x) { return { d: x.id, c: corto(x.id), et: x.et || "", alta: x.alta || "", visto: x.visto || "" }; }),
      pend: pend, rech: (st.rech || []).map(function (d) { return { d: d, c: corto(d) }; }) });
  });
  return { estado: "ok", v: v };
}
function f3EquipoAcc(q) {
  var acc = String(q.acc || ""), msg;
  if (["agregar", "reemplazar", "rechazar"].indexOf(acc) >= 0) msg = typeof acDecidir === "function" ? acDecidir(q.r, acc) : decidir(q.r, acc);
  else if (["quitar", "bloquear", "desbloquear", "perdonar"].indexOf(acc) >= 0) msg = adminAccion(ADMIN, acc, String(q.tag || ""), String(q.d || ""));
  else return { estado: "error", msg: "Acción no válida" };
  var r = f3Equipo(); r.msg = msg; return r;
}

/* ---------- entregas de efectivo con acta ---------- */
function f3EntFila(x) {
  var it = []; try { it = JSON.parse(String(x.items || "[]")); } catch (e) {}
  return { id: String(x.id), t: Number(x.ts) || 0, tag: String(x.tag), ven: String(x.Vendedor), total: Number(x["Total $"]) || 0, items: it,
    est: String(x.Estado || "pendiente"), rec: x["Recibido $"] === "" ? null : Number(x["Recibido $"]), tr: Number(x.tsr) || 0, nota: String(x["Nota de administración"] || "") };
}
function f3EntregaNueva(q) {
  var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var x = pdDecodificar(String(q.x || "")); if (!x || !x.id || !Array.isArray(x.items) || !x.items.length) return { estado: "error", msg: "Entrega ilegible" };
  var id = String(x.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40), items = x.items.slice(0, 80).map(function (i) {
    return { c: String(i.c || "").slice(0, 60), rec: String(i.rec || "").slice(0, 20), cn: String(i.cn || "").slice(0, 80), nn: String(i.nn || "").slice(0, 40), ef: Math.round((Number(i.ef) || 0) * 100) / 100 }; });
  if (items.some(function (i) { return !(i.ef > 0) || !i.c; })) return { estado: "error", msg: "Cada cobro de la entrega debe tener efectivo." };
  var total = Math.round(items.reduce(function (s, i) { return s + i.ef; }, 0) * 100) / 100;
  if (Math.abs(total - (Number(x.total) || 0)) >= 0.01) return { estado: "error", msg: "El total no cuadra con los cobros." };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Entregas efectivo", F3_ENT), F = pdFilas(h, F3_ENT), mias = F.filter(function (f) { return String(f.tag) === tag; });
    var ya = mias.filter(function (f) { return String(f.id) === id; })[0]; if (ya) return { estado: "ok", ent: f3EntFila(ya) };       // reintento del teléfono
    var usados = {}; mias.forEach(function (f) { f3EntFila(f).items.forEach(function (i) { usados[i.c] = f.id; }); });
    var rep = items.filter(function (i) { return usados[i.c]; });
    if (rep.length) return { estado: "error", msg: "Ya entregaste " + rep.map(function (i) { return i.rec || i.nn; }).join(", ") + " en otra entrega." };
    var ts = Math.floor(Date.now() / 1000), nom = String((VENDEDORES[tag] || {}).nombre || tag).replace(/\s*\(.*\)$/, "");
    var vals = { "Fecha": fecha(new Date(ts * 1000).toISOString()), "Vendedor": nom, "Total $": total, "Recibos": items.map(function (i) { return (i.rec || "") + " " + i.nn + " " + din(i.ef); }).join(" · "),
      "Estado": "pendiente", "Recibido $": "", "Recibido el": "", "Nota de administración": "", ts: ts, id: id, tag: tag, items: JSON.stringify(items), tsr: "" };
    h.appendRow(pdFila(F3_ENT, vals));
    try { if (typeof avPronto === "function") avPronto(); } catch (e) {}
    return { estado: "ok", ent: f3EntFila(vals) };
  } finally { lock.releaseLock(); }
}
function f3EntregasMias(q) {
  var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var lim = Math.floor(Date.now() / 1000) - 60 * 86400;
  return { estado: "ok", ent: pdFilas(pdHoja("Entregas efectivo", F3_ENT), F3_ENT).filter(function (f) { return String(f.tag) === tag && Number(f.ts) >= lim; }).map(f3EntFila).sort(function (a, b) { return b.t - a.t; }) };
}
function f3EntregasAdm() {
  var lim = Math.floor(Date.now() / 1000) - 15 * 86400;
  return { estado: "ok", ent: pdFilas(pdHoja("Entregas efectivo", F3_ENT), F3_ENT).filter(function (f) { return String(f.Estado) === "pendiente" || Number(f.tsr) >= lim; }).map(f3EntFila).sort(function (a, b) { return b.t - a.t; }) };
}
function f3EntregaOk(q) {
  var id = String(q.id || ""), m = Math.round((Number(String(q.m || "").replace(",", ".")) || 0) * 100) / 100;
  if (!(m >= 0)) return { estado: "error", msg: "Monto no válido" };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Entregas efectivo", F3_ENT), f = pdFilas(h, F3_ENT).filter(function (x) { return String(x.id) === id; })[0];
    if (!f) return { estado: "error", msg: "Entrega no encontrada" };
    if (String(f.Estado) !== "pendiente") return f3EntregasAdm();
    var ts = Math.floor(Date.now() / 1000), dif = Math.abs(m - (Number(f["Total $"]) || 0)) >= 0.01;
    pdPon(h, F3_ENT, f.fila, { "Estado": dif ? "diferencia" : "recibida", "Recibido $": m, "Recibido el": fecha(new Date(ts * 1000).toISOString()),
      "Nota de administración": String(q.n || "").slice(0, 200), tsr: ts });
    return f3EntregasAdm();
  } finally { lock.releaseLock(); }
}
