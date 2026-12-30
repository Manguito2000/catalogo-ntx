// FASE 3 del portal de ventas NTX (administración). Archivo aparte dentro del mismo proyecto de Apps Script del receptor
var VER_fase3 = "885376a3";   // sello de versión: lo pone herramientas/sellos.py, no se edita a mano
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
//   ?a=f3entadm&x=<base64url>  administración recibe de una vez TODO el efectivo de un vendedor (lo haya agrupado él o no):
//                           {id, tag, items:[{c, rec, cn, nn, ef}], total, m, n}. Crea la entrega ya recibida (con su acta) y marca como «unida»
//                           las entregas pendientes de ese vendedor que tengan alguno de esos cobros. No acepta cobros ya recibidos antes.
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
  var f = { f3conv: f3Convertir, f3ccli: f3CrearCliente, f3rif: f3RifVer, f3pdf: f3Pdf, f3bcv: f3Bcv, f3eq: f3Equipo, f3eqa: f3EquipoAcc, f3enta: f3EntregasAdm, f3entok: f3EntregaOk, f3entadm: f3EntregaAdm }[a];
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
/* (11 dic 2026) Quita de una nota las líneas sin stock. Se envían las líneas que se quedan MÁS los datos de la nota (fecha, vencimiento, descripción, etiquetas, descuento general):
   un PUT sin «discount» lo pone en 0 (NE4244). Se relee y se compara cada línea que queda, el contacto, las etiquetas, el descuento y el total;
   si algo no cuadra se vuelven a poner las líneas originales (y si tampoco eso se puede, se dice claro que la nota hay que revisarla YA). */
/* (30 dic 2026) Cambiar las líneas de una nota YA emitida sin tocar sus precios. La API v1 le ponía a cada producto el precio de HOY en la tarifa; la v2 guarda el que se le manda
   (probado en vivo en NE4292). El PUT v2 reemplaza TODO, así que se manda la nota completa. La usan: quitar líneas sin stock (aquí), corregir lo que faltó (fase4) y las devoluciones.
   Usa v2Num, v2Linea y v2Cuerpo, del archivo «cobranzas».
     var E = f3Editor(nid, nota.products);  if (E.error) … no se tocó nada
     E.pon(lineas) → código de Holded. Cada línea es la de la v1 (aunque sea copia, conserva su marca _i); las que no tienen _i son nuevas ({ name, desc, units, subtotal, productId… }). */
function f3Editor(nid, L) {
  if (typeof v2Cuerpo !== "function") return { error: "falta pegar el archivo «cobranzas» nuevo en Apps Script" };
  var g = f3V2("get", "invoices/" + nid), d = g.datos && (g.datos.data || g.datos), W = d && d.lines;
  if (g.codigo !== 200 || !W || W.length !== L.length || L.some(function (l, i) { return String(l.name || "") !== String(W[i].name || "") || Math.abs(Number(l.price) - v2Num(W[i].price)) > 0.0051; }))
    return { error: "Holded no me dejó leer la nota completa (respuesta " + g.codigo + ")" };
  if (d.multiple_due_dates && d.multiple_due_dates.length > 1) return { error: "la nota tiene varios vencimientos" };
  L.forEach(function (l, i) { l._i = i; });
  var imp = (W[0] && v2Num(W[0].tax) === 0 && W[0].taxes) || [];
  var linea = function (l) {
    var x = {}; for (var k in l) x[k] = l[k]; if (x.price == null) x.price = l.subtotal;
    if (l._i != null) return v2Linea(x, W[l._i]);
    var costo = Number(l.costPrice) || 0; if (!costo && l.productId) try { costo = Number(pdGet("products/" + l.productId).cost) || 0; } catch (e) {}
    return v2Linea(x, { taxes: imp, cost_price: costo, product_id: l.productId || null, variant_id: l.variantId || null, account: l.account || l.accountingAccountId || null });
  };
  // inventario: mide(lineas) antes de pon() anota el stock de lo que cambia; quieto() después dice qué códigos NO se movieron lo que debían ([] = todo bien, null = no se pudo leer)
  var st = {}, lee = function (id) { return Number(pdGet("products/" + id).stock) || 0; };
  return {
    pon: function (lineas) { return f3V2("put", "invoices/" + nid, v2Cuerpo(d, lineas.map(linea))).codigo; },
    mide: function (lineas) {
      var u = {}, sk = {}, suma = function (l, s) { if (l.productId) { u[l.productId] = (u[l.productId] || 0) + s * (Number(l.units) || 0); sk[l.productId] = String(l.sku || l.name); } };
      L.forEach(function (l) { suma(l, 1); }); lineas.forEach(function (l) { suma(l, -1); });
      try { Object.keys(u).forEach(function (id) { if (Math.abs(u[id]) > 0.0001) st[id] = { s: sk[id], a: lee(id), d: u[id] }; }); } catch (e) { st = null; }
    },
    quieto: function () {
      if (!st) return null;
      try {
        for (var i = 0; i < 3; i++) {                                                      // Holded puede tardar un momento en mover el inventario
          var q = Object.keys(st).filter(function (id) { return Math.abs(lee(id) - st[id].a - st[id].d) > 0.001; });
          if (!q.length) return []; if (i < 2) Utilities.sleep(2500);
        }
        return q.map(function (id) { return st[id].s; });
      } catch (e) { return null; }
    }
  };
}
function f3StockTxt(q) { return q === null ? "No pude comprobar el inventario: revísalo en Holded." : q.length ? "OJO: el inventario de " + q.join(", ") + " no se movió como debía al cambiar la nota: revísalo en Holded." : ""; }
/* ¿la nota quedó igual que «nota»? (líneas con su precio, total, cliente y descuento) */
function f3Igual(n, nota) {
  var L = nota.products || [], M = (n && n.products) || [];
  return !!n && M.length === L.length && L.every(function (a, i) { var b = M[i]; return String(a.name) === String(b.name) && Number(a.units) === Number(b.units) && Math.abs(Number(a.price) - Number(b.price)) < 0.0051 && (Number(a.discount) || 0) === (Number(b.discount) || 0); }) &&
    Math.abs(Number(n.total) - Number(nota.total)) < 0.02 && String(n.contact) === String(nota.contact) && Math.abs((Number(n.discount) || 0) - (Number(nota.discount) || 0)) < 0.009;
}
function f3QuitaLineas(nid, nota, quitan, ens) {
  var num = String(nota.docNumber || (ens ? "(borrador)" : "")), L = nota.products || [], K = ["name", "desc", "price", "units", "discount", "tax", "sku", "productId"];
  var quedan = L.filter(function (l) { return !quitan[pdSku(l)]; }), fuera = L.length - quedan.length;
  if (!fuera) return { ok: false, msg: "No encontré en la nota " + num + " las líneas sin stock: no toqué nada." };
  if (!quedan.length) return { ok: false, msg: "No queda ninguna línea en la nota: no toqué nada." };
  var desc = Number(nota.discount) || 0, E = f3Editor(nid, L);
  if (E.error) return { ok: false, msg: "No quité las líneas sin stock de la nota " + num + ": " + E.error + ". La nota quedó completa, como se convirtió" + (ens ? " (era un ensayo: borra el borrador en Holded)." : ".") };
  var esperado = 0; quedan.forEach(function (l) { esperado += (Number(l.units) || 0) * (Number(l.price) || 0) * (1 - (Number(l.discount) || 0) / 100) * (1 + (Number(l.tax) || 0) / 100); });
  esperado = Math.round(esperado * (1 - desc / 100) * 100) / 100;
  if (!ens) E.mide(quedan);
  var cod = E.pon(quedan), n2 = null, mal = [];
  if (cod === 200 || cod === 201) {
    n2 = pdGet("documents/invoice/" + nid); var L2 = n2.products || [];
    if (L2.length !== quedan.length) mal.push("quedaron " + L2.length + " líneas (se esperaban " + quedan.length + ")");
    else quedan.forEach(function (a, i) { var b = L2[i]; K.forEach(function (k) { if (String(a[k] == null ? "" : a[k]) !== String(b[k] == null ? "" : b[k])) mal.push(String(a.name) + ": cambió " + k); }); });
    if (String(n2.contact) !== String(nota.contact)) mal.push("cambió el cliente");
    if ((n2.tags || []).slice().sort().join(",") !== (nota.tags || []).slice().sort().join(",")) mal.push("cambiaron las etiquetas");
    if (Math.abs((Number(n2.discount) || 0) - desc) > 0.009) mal.push("cambió el descuento general");
    if (Math.abs(Number(n2.total) - esperado) > 0.05) mal.push("el total quedó en " + din(n2.total) + " y debía ser " + din(esperado));
    if (!mal.length) return { ok: true, nota: n2, stock: ens ? "" : f3StockTxt(E.quieto()) };
  } else mal.push("Holded no aceptó el cambio (respondió " + cod + ")");
  var n3 = null; E.pon(L); try { n3 = pdGet("documents/invoice/" + nid); } catch (e) {}
  var vuelta = f3Igual(n3, nota);
  return { ok: false, msg: "No pude quitar las líneas sin stock de la nota " + num + ": " + mal.join("; ") + ". " + (vuelta ? "La nota quedó completa, como se convirtió" : "NO pude dejarla como estaba: revísala en Holded YA") + (ens ? " (era un ensayo: borra el borrador en Holded)." : ".") };
}
/* lo que faltó queda anotado en «Avísame» (hoja Demanda) del vendedor del pedido, como si él lo hubiera pedido */
function f3DemandaDe(so, cortas) {
  var tag = (so.tags || []).map(function (t) { return String(t).toLowerCase(); }).filter(function (t) { return !!VENDEDORES[t]; })[0];
  if (!tag) throw new Error("el pedido no tiene etiqueta de vendedor");
  var h = pdHoja("Demanda", F4_DEM), F = pdFilas(h, F4_DEM), ts = f4Ahora(), cli = String(so.contactName || "").slice(0, 80);
  cortas.forEach(function (c) {
    var ya = F.filter(function (f) { return String(f.tag) === tag && String(f["Código"]) === c.s && String(f.Estado) === "abierta"; })[0];
    if (ya) { pdPon(h, F4_DEM, ya.fila, { "Cantidad": Math.max(Number(ya.Cantidad) || 0, c.pide), "Cliente": cli || ya.Cliente }); return; }
    h.appendRow(pdFila(F4_DEM, { "Fecha": fecha(new Date(ts * 1000).toISOString()), "Vendedor": f4Nombre(tag), "Código": c.s, "Cantidad": Math.max(1, Math.min(999, c.pide)), "Cliente": cli, "Estado": "abierta", ts: ts, id: Utilities.getUuid().slice(0, 8), tag: tag, tsa: "" }));
  });
}
/* (11 dic 2026) «Convertir» de Holded no copia el texto del documento: la NE4330 (SO260086, TARIFA BCV) salió sin el «BCV» en negrita debajo del cliente.
   Después de convertir se pone por API v2 (campo body, el «Añadir texto en el documento») y se relee para comprobarlo.
   BCV: el pedido dice «TARIFA BCV» o usa la tarifa BCV. Electriasia lleva «TASA EUROS» en negrita y resaltado amarillo en vez de «BCV». Devuelve un aviso si no quedó. */
var F3_TARIFA_BCV = "6a230ac4aac0c5474e02901d";
function f3TextoTarifa(nid, n, so) {
  var notes = String(so.notes || ""), esBcv = /TARIFA BCV/i.test(notes) || String(so.rate || so.priceListId || "") === F3_TARIFA_BCV;
  var euros = /ELECTRIASIA/i.test(String(n.contactName || so.contactName || ""));
  if (!esBcv && !euros) return "";
  var html = euros ? '<p><strong><span style="background-color: rgb(255, 255, 0);">TASA EUROS</span></strong></p>' : "<p><strong>BCV</strong></p>", txt = euros ? "TASA EUROS" : "BCV";
  var r = null, ok = false;
  try { r = f3V2("put", "invoices/" + nid, { body: html }); } catch (e) { r = { codigo: 0 }; }
  try { var g = f3V2("get", "invoices/" + nid), d = g.datos && (g.datos.data || g.datos); ok = !!d && String(d.body || "").indexOf(txt) >= 0; } catch (e2) { ok = r && r.codigo === 200; }
  return ok ? "" : "La nota " + (n.docNumber || "") + " quedó SIN el texto «" + txt + "» debajo del cliente (Holded respondió " + (r ? r.codigo : 0) + "). Ponlo en Holded antes de imprimirla: Añadir texto en el documento, en negrita.";
}
function f3Convertir(q) {
  var id = f3Id(q.id); if (!id) return { estado: "error", msg: "Falta el pedido" };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { estado: "error", msg: "Hay otra operación en curso. Intenta de nuevo en unos segundos." };
  try {
    var so = pdGet("documents/salesorder/" + id);
    if (!so || so.id !== id) return { estado: "error", msg: "No encontré el pedido en Holded." };
    if (Number(so.status) !== 0) return { estado: "error", msg: "El pedido " + so.docNumber + " ya no está abierto en Holded." };
    var ahora = Math.floor(Date.now() / 1000), num = String(so.docNumber || "").toLowerCase();
    var buscaNota = function () { return pdGet("documents/invoice?starttmp=" + (ahora - 75 * 86400) + "&endtmp=" + (ahora + 86400)).filter(function (n) {
      return (n.from || {}).id === id || (n.tags || []).indexOf(num) >= 0; })[0]; };
    var ya = buscaNota();
    if (ya) return { estado: "ya", msg: "El pedido " + so.docNumber + " ya tiene la nota " + ya.docNumber + ".", nota: ya.docNumber, notaId: ya.id };
    if (so.contact === PD.nuevo) return { estado: "error", msg: "Es de CLIENTE NUEVO: crea su ficha y cámbiala en el pedido antes de convertirlo." };
    var P = pdProductos(true), u = {}, falta = [], cortas = [], sinFicha = false;
    (so.products || []).forEach(function (p) { var s = pdSku(p); if (s) u[s] = (u[s] || 0) + (Number(p.units) || 0); });
    Object.keys(u).forEach(function (s) {
      var p = P[s]; if (!p) { falta.push(s + ": no está en Holded"); sinFicha = true; return; }
      if (p.con && p.stock <= 8) { falta.push(s + ": quedan " + p.stock + ", no alcanza para vender"); cortas.push({ s: s, pide: u[s], hay: p.stock }); }       // conectores: 8 o menos cuenta como sin stock
      else if (p.stock < u[s]) { falta.push(s + ": pide " + u[s] + " y hay " + p.stock); cortas.push({ s: s, pide: u[s], hay: p.stock }); }
    });
    // (11 dic 2026) «Convertir sin lo que falta»: q.sin = "1" convierte el pedido y le quita a la nota las líneas sin stock; q.sin = "ens" lo ensaya con un borrador y lo borra
    var sin = q.sin === "1" || q.sin === "ens";
    var quitan = {}; cortas.forEach(function (c) { quitan[c.s] = c; });
    var quedan = (so.products || []).filter(function (p) { return !quitan[pdSku(p)]; });
    var puede = cortas.length > 0 && !sinFicha && quedan.length > 0;
    if (falta.length && !(sin && puede)) return { estado: "stock", puede: puede, msg: "Falta stock: " + falta.join(" · ") + ". " + (puede ? "Puedes convertir lo que sí hay (la nota sale sin esas líneas) o esperar." : "Ajusta el pedido en Holded y vuelve a intentarlo.") };
    if (falta.length && sin && quedan.length === 0) return { estado: "stock", puede: false, msg: "No queda nada que convertir: todo lo del pedido está sin stock." };
    var notes = String(so.notes || ""), hayDesc = (Number(so.discount) || 0) > 0 || (so.products || []).some(function (p) { return (Number(p.discount) || 0) > 0; });
    var contado = /Pago de contado/i.test(notes) || (hayDesc && !/cr[eé]dito/i.test(notes + " " + String(so.desc || "")));
    if (!hayDesc && so.dueDate && Number(so.dueDate) - Number(so.date) >= 20 * 86400) contado = false;
    var dias = contado ? PD.contado : PD.credito;
    var ens = q.sin === "ens" && cortas.length > 0;
    var r = f3V2("post", "documents/convert", { source_type: "salesorder", source_id: id, target_type: "invoice", date: f3Hoy(0), due_date: f3Hoy(dias),
      description: so.desc ? String(so.desc) : null, draft: ens });
    var nid = r.datos && (r.datos.id || (r.datos.data || {}).id);
    var perdida = false;
    if (!(r.codigo === 200 || r.codigo === 201) || !nid) {
      // (23 dic 2026) Si la respuesta se perdió, la nota pudo haberse creado: se busca antes de pedir que la haga a mano
      var dudoso = r.codigo === 0 || r.codigo === 200 || r.codigo === 201 || r.codigo === 429 || r.codigo >= 500, hallada = null;
      if (dudoso) { try { Utilities.sleep(4000); hallada = buscaNota(); } catch (eB) {} }
      if (hallada) { nid = hallada.id; perdida = true; }
      else if (dudoso) return { estado: "error", msg: "Holded no confirmó si la nota se creó (respondió " + r.codigo + "). NO la hagas a mano todavía: espera un minuto y toca «Convertir» otra vez (si ya existe, te lo dice)." };
      else return { estado: "error", msg: "Holded no convirtió el pedido (respondió " + r.codigo + (r.datos && r.datos.message ? ": " + r.datos.message : "") + "). Conviértelo en Holded." };
    }
    var n = pdGet("documents/invoice/" + nid), avisos = [], quitadas = [];
    if (perdida) avisos.push("La respuesta de Holded se perdió, pero la nota sí se creó.");
    if (cortas.length && sin) {                                                      // quita de la nota las líneas sin stock (con relectura y marcha atrás)
      var rq = f3QuitaLineas(nid, n, quitan, ens);
      if (!rq.ok) return { estado: "error", msg: rq.msg };
      if (rq.stock) avisos.push(rq.stock);
      n = rq.nota; quitadas = cortas.map(function (c) { return c.s + " ×" + c.pide; });
      if (ens) {
        var rb = pdHttp("delete", "documents/invoice/" + nid);
        return { estado: "ensayo", msg: "ENSAYO BIEN: la nota habría quedado en " + din(n.total) + " sin " + quitadas.join(", ") + " (pedido " + so.docNumber + ")." + (rb.codigo === 200 ? " El borrador de prueba ya se borró." : " OJO: no pude borrar el borrador de prueba (respuesta " + rb.codigo + "): bórralo en Holded."), total: Math.round(Number(n.total) * 100) / 100, quitadas: quitadas };
      }
      var anotado = true; try { f3DemandaDe(so, cortas); } catch (e) { anotado = false; avisos.push("No pude anotar lo que faltó en «Avísame»: " + e.message); }
      avisos.push("La nota salió SIN " + quitadas.join(", ") + " (sin stock)." + (anotado ? " Quedó anotado en «Avísame» del vendedor." : "") + "");
    }
    var rt = f3TextoTarifa(nid, n, so); if (rt) avisos.push(rt);                       // (11 dic 2026) texto «BCV» / «TASA EUROS» debajo del cliente
    if (!quitadas.length && Math.abs(Number(n.total) - Number(so.total)) >= 0.02) avisos.push("El total de la nota (" + din(n.total) + ") no coincide con el del pedido (" + din(so.total) + "): revísala en Holded.");
    if ((n.from || {}).id !== id) avisos.push("La nota no quedó enlazada al pedido.");
    try { pdRevisarNotas(false); } catch (e) { avisos.push("La revisión de la nota quedó para la próxima vuelta (" + e.message + ")."); }
    cgBorra("PD_BANDEJA");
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
    try { cgBorra("PD_BANDEJA"); } catch (e3) {}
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
    // (17 dic 2026, NE4263) con pagos ya registrados también se puede, mientras lo pagado no pase del total con el ajuste
    var pagado = Number(n.paymentsTotal) || 0, queda = Math.round(Number(n.total) * (1 - pct / 100) * 100) / 100;
    if (pagado > queda + 0.02) return { estado: "error", msg: "La nota " + n.docNumber + " ya tiene " + din(pagado) + " en pagos y con el ajuste BCV quedaría en " + din(queda) + ": revísala en Holded." };
    if (!/TARIFA BCV/.test(String(n.desc || "") + " " + String(n.notes || "")) && !f3EsBcv(n)) return { estado: "error", msg: "La nota " + n.docNumber + " no es de tarifa BCV." };
    // Ojo (NE4244): un PUT sin "discount" lo pone en 0, y uno con dueDate sin date da «Wrong date». Se manda todo y se relee.
    var antes = { t: Number(n.total), desc: String(n.desc || ""), tags: n.tags || [], due: Number(n.dueDate) || 0 };
    var put = { date: Number(n.date), discount: pct, tags: antes.tags }; if (antes.due) put.dueDate = antes.due; if (antes.desc) put.desc = antes.desc;
    var r = pdHttp("put", "documents/invoice/" + id, put);
    if (r.codigo !== 200) return { estado: "error", msg: "Holded no aceptó el cambio (respondió " + r.codigo + ")." };
    try { var ch = CacheService.getScriptCache(); cgBorra("COB_TODAS"); ch.remove("COB_NT"); } catch (e) {}   // para que Cobros vea el total nuevo enseguida
    var nn = pdGet("documents/invoice/" + id), malo = [], esperado = Math.round(antes.t * (1 - pct / 100) * 100) / 100;
    if (Math.abs((Number(nn.discount) || 0) - pct) > 0.001) malo.push("el descuento quedó en " + (Number(nn.discount) || 0) + " %");
    if (Math.abs(Number(nn.total) - esperado) >= 0.02) malo.push("el total quedó en " + din(nn.total) + " y debía ser " + din(esperado));
    if (String(nn.desc || "") !== antes.desc) malo.push("cambió la descripción");
    if ((nn.tags || []).join() !== antes.tags.join()) malo.push("cambiaron las etiquetas");
    if (antes.due && Math.abs(Number(nn.dueDate) - antes.due) >= 3600) malo.push("cambió el vencimiento");
    if (Math.abs((Number(nn.paymentsTotal) || 0) - pagado) > 0.01) malo.push("cambiaron los pagos");
    if (malo.length) return { estado: "error", msg: "Revisa la nota " + n.docNumber + " en Holded: " + malo.join(", ") + "." };
    return { estado: "ok", nota: n.docNumber, antes: Math.round(antes.t * 100) / 100, total: Math.round(Number(nn.total) * 100) / 100, pct: pct };
  } finally { lock.releaseLock(); }
}

/* ---------- equipo: vendedores y dispositivos ---------- */
function f3Equipo() {
  var props = PropertiesService.getScriptProperties().getProperties(), v = [];
  var nv = typeof avVisto === "function", con = {}; if (nv) avVSubs().forEach(function (s) { con[s.tag + " " + s.d] = 1; });   // avisos activos por teléfono (avisos_apps_script.gs)
  Object.keys(VENDEDORES).forEach(function (tag) {
    var st = estado(tag);
    var pend = Object.keys(props).filter(function (p) { return p.indexOf("PEND_" + tag + "_") === 0; }).map(function (p) {
      var rid = props[p], r = {}; try { r = JSON.parse(props["REQ_" + rid] || "{}"); } catch (e) {}
      return { r: rid, et: r.et || "", c: corto(r.d || ""), f: r.fecha || "" }; }).filter(function (x) { return x.r; });
    v.push({ tag: tag, n: String(VENDEDORES[tag].nombre || tag).replace(/\s*\(.*\)$/, ""), bloq: !!st.bloq, usado: !!st.usado,
      disp: st.disp.map(function (x) { return { d: x.id, c: corto(x.id), et: x.et || "", alta: x.alta || "", visto: x.visto || "", ver: x.ver || "", av: con[tag + " " + x.id] ? 1 : 0 }; }),
      pend: pend, rech: (st.rech || []).map(function (d) { return { d: d, c: corto(d) }; }) });
  });
  return { estado: "ok", v: v, nv: nv ? 1 : 0, reg: nv ? avReg() : [] };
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
  var lim = Math.floor(Date.now() / 1000) - 15 * 86400, lim2 = Math.floor(Date.now() / 1000) - 150 * 86400, F = pdFilas(pdHoja("Entregas efectivo", F3_ENT), F3_ENT), usados = {};
  F.forEach(function (f) { if ((String(f.Estado) === "recibida" || String(f.Estado) === "diferencia") && Number(f.tsr) >= lim2) f3EntFila(f).items.forEach(function (i) { usados[i.c] = 1; }); });   // cobros que administración ya recibió (la pantalla «Efectivo» no los vuelve a pedir)
  return { estado: "ok", usados: Object.keys(usados), ent: F.filter(function (f) { return String(f.Estado) === "pendiente" || (String(f.Estado) !== "unida" && Number(f.tsr) >= lim); }).map(f3EntFila).sort(function (a, b) { return b.t - a.t; }) };
}
/* (12 dic 2026) Administración recibe de una vez el efectivo de un vendedor: la entrega nace ya recibida, con su acta.
   Si el vendedor ya había armado una entrega con alguno de esos cobros, esa entrega queda «unida» (no se cuenta dos veces). */
function f3EntregaAdm(q) {
  var x = pdDecodificar(String(q.x || "")); if (!x || !x.id || !Array.isArray(x.items) || !x.items.length) return { estado: "error", msg: "Entrega ilegible" };
  var tag = String(x.tag || "");
  if (!VENDEDORES[tag]) { var nm = String(x.ven || "").toLowerCase(); tag = ""; Object.keys(VENDEDORES).forEach(function (k) { if (!tag && nm && String((VENDEDORES[k] || {}).nombre || "").toLowerCase().replace(/\s*\(.*\)$/, "") === nm) tag = k; }); }
  if (!tag) return { estado: "error", msg: "No pude saber de qué vendedor es este efectivo." };
  var id = String(x.id).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40), items = x.items.slice(0, 80).map(function (i) {
    return { c: String(i.c || "").slice(0, 60), rec: String(i.rec || "").slice(0, 20), cn: String(i.cn || "").slice(0, 80), nn: String(i.nn || "").slice(0, 60), ef: Math.round((Number(i.ef) || 0) * 100) / 100 }; });
  if (items.some(function (i) { return !(i.ef > 0) || !i.c; })) return { estado: "error", msg: "Cada cobro de la entrega debe tener efectivo." };
  var total = Math.round(items.reduce(function (s, i) { return s + i.ef; }, 0) * 100) / 100;
  if (Math.abs(total - (Number(x.total) || 0)) >= 0.01) return { estado: "error", msg: "El total no cuadra con los cobros." };
  var m = x.m === undefined || x.m === "" ? total : Math.round((Number(String(x.m).replace(",", ".")) || 0) * 100) / 100;
  if (!(m >= 0)) return { estado: "error", msg: "Monto no válido" };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var h = pdHoja("Entregas efectivo", F3_ENT), F = pdFilas(h, F3_ENT);
    if (F.filter(function (f) { return String(f.id) === id; })[0]) return f3EntregasAdm();                                   // reintento del teléfono
    var recibidos = {}; F.forEach(function (f) { if (String(f.Estado) === "recibida" || String(f.Estado) === "diferencia") f3EntFila(f).items.forEach(function (i) { recibidos[i.c] = f.id; }); });
    var rep = items.filter(function (i) { return recibidos[i.c]; });
    if (rep.length) return { estado: "error", msg: "Ya se recibió antes: " + rep.map(function (i) { return i.rec || i.nn; }).join(", ") + ". Actualiza la pantalla." };
    var ts = Math.floor(Date.now() / 1000), nom = String((VENDEDORES[tag] || {}).nombre || tag).replace(/\s*\(.*\)$/, ""), mias = {}; items.forEach(function (i) { mias[i.c] = 1; });
    F.forEach(function (f) { if (String(f.Estado) === "pendiente" && String(f.tag) === tag && f3EntFila(f).items.some(function (i) { return mias[i.c]; }))
      pdPon(h, F3_ENT, f.fila, { "Estado": "unida", "Nota de administración": "Incluida en la entrega recibida el " + fecha(new Date(ts * 1000).toISOString()) }); });
    var dif = Math.abs(m - total) >= 0.01, vals = { "Fecha": fecha(new Date(ts * 1000).toISOString()), "Vendedor": nom, "Total $": total, "Recibos": items.map(function (i) { return (i.rec || "") + " " + i.nn + " " + din(i.ef); }).join(" · "),
      "Estado": dif ? "diferencia" : "recibida", "Recibido $": m, "Recibido el": fecha(new Date(ts * 1000).toISOString()), "Nota de administración": String(x.n || "").slice(0, 200), ts: ts, id: id, tag: tag, items: JSON.stringify(items), tsr: ts };
    h.appendRow(pdFila(F3_ENT, vals));
    return f3EntregasAdm();
  } finally { lock.releaseLock(); }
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
