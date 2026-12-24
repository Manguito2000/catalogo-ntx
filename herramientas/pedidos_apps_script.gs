// Pedidos del portal de ventas NTX directo a Holded + bandeja de Mango + revisión de notas que salen de pedidos (nov 2026).
var VER_pedidos = "dea5d46c";   // sello de versión: lo pone herramientas/sellos.py, no se edita a mano
// Archivo aparte dentro del proyecto de Apps Script del receptor (junto a receptor y cobranzas). No contiene secretos.
// Usa del receptor: VENDEDORES, ADMIN, destinatarios(), correoPedido(), din(), esc(), html(), json(), pagina(), fecha(), sha().
// Usa de cobranzas: la propiedad HOLDED_KEY y la hoja de cálculo COB_HOJA.
//
// Instalación (una vez):
//  1) Pegar este archivo como "pedidos" en el proyecto.
//  2) En doGet del receptor, justo después de  var q = (e && e.parameter) || {};  añadir la línea:
//       if (typeof pdRuta === "function") { var r = pdRuta(q); if (r) return r; }
//  3) Ejecutar pdInstalar() desde el editor (pide permisos la primera vez) y publicar una nueva versión de la aplicación web.
//
// Qué hace:
//  - ?p=<pedido>: valida (cliente, cartera, tarifa, stock, conectores de 4 en 4) y crea el pedido o presupuesto en Holded en el acto.
//    Lo anota en la hoja "Pedidos", manda el correo a Mango con el resultado y le muestra al vendedor el número o el motivo.
//    Si Holded no responde, queda "en cola" y pdCiclo lo reintenta.
//  - pdCiclo (cada 10 min): reintenta la cola y revisa las notas que salieron de pedidos o presupuestos:
//      envío (si el pedido no se "envió", lo envía para que baje el stock), vencimiento (30 días; 3 si es de contado),
//      descuento (que la nota no tenga menos descuento que el pedido) y la nota del vendedor (que los códigos que pidió estén).
//  - ?p=<pedido>&fmt=json (3 dic 2026): lo mismo, pero responde JSON: el portal envía sin abrir pestaña y muestra el número en la app.
//  - ?a=misped&cod&d (3 dic 2026): pedidos de los últimos 30 días del vendedor, con su estado y la nota que salió de cada uno.
//  - ?a=pdanula&cod&d&id=<pid> (19 dic 2026): el vendedor anula un pedido suyo que aún no es nota: se cancela en Holded (API v2), suelta el stock y se avisa a administración.
//    Antes de estrenarlo, ejecutar probarAnular() una vez: dice si la clave HOLDED_KEY_V2 tiene el permiso (no cancela nada).
//  - ?a=bandeja&k=ADMIN: datos de la bandeja de Mango (pedidos y presupuestos abiertos, en cola, por revisar, hechos 7 días).
//  - ?a=bacc&k=ADMIN&...: acciones de la bandeja (ocultar / mostrar, marcar revisado).
//  - ?a=ciclo&k=ADMIN: «Revisar ahora»: corre a mano la revisión de notas y la conciliación de cobros, aunque sea fuera del horario (lunes a viernes 7:00-19:00, lunes desde 5:30).
//  - POST {a:"rif"} (25 nov 2026): foto del RIF de un cliente nuevo (o, en su lugar, la marca ye=1 «el cliente ya existe»). doPost (cobranzas) la pasa a pdRif: se guarda en Drive y se adjunta
//    al pedido o presupuesto en Holded. El teléfono del cliente nuevo viaja en el pedido (tl) y queda en las notas y la descripción.

var PD_FICHAS = {                 // sha256 de la ficha k de cada vendedor -> tag (la ficha viaja en cada pedido)
  "458b20a55ec125ffba3970ce1bb62a0d6b4e94b9c49abb1926335622d063e172": "elias",
  "86adfa89c4be4218e579c4a071ec31743ec59da3d9e9f927720329b8a36a5515": "gabriel",
  "a3e63689548907d267d597ff81a78e7108c3c1a1951dd278de6065d53bd7e675": "rm",
  "48c7e8edfbaa2ce4928186312b11144fcff1bd198df9fef2cfaf5efef7cbf09d": "natasha",
  "9e3e47b609989a4926558c836c6bcbaf2dc247393770f4ea00fb28cf09d3495b": "nersi",
  "62319bf991661524d9ac33a5fb466e240f646210b8713bda5398617845f369c5": "randy", "95c14b7315e9da132bb239421c0f3399b5f61c13a3fe8d5388e4484dd77d0dff": "julian",
  "be23f17e0b7a5bcd9a6f406532d51713d321fcd00dcd79315b82fb9b73b1e6e0": "emerson",
  "6dbc8fef9acf7c70ea8efb9f9a02e88188250f579187a3b5058c2a5aef6f7125": "lisandro",
  "9408e0c5cdde474e53ea3b8210431acb91e8a00bdea7820cc555dccf3c1088cf": "adriana"
};
var PD = {
  nuevo: "6af59ce1fe2e564cd90b25b4",       // contacto CLIENTE NUEVO
  bcv: "6a230ac4aac0c5474e02901d",         // tarifa BCV
  credito: 30, contado: 3,                 // días de vencimiento de la nota (regla de Mango)
  hechosDias: 7, presVence: 15,            // bandeja: hechos visibles 7 días; presupuestos vencidos a los 15
  revisarDias: 3,                          // solo se corrigen notas de los últimos 3 días...
  piso: 1794783600, pisoHasta: 1796097600, // ...salvo la primera vez: hasta el 1 dic 2026 se revisan también las notas desde el 16 nov (NE4248, NE4254, NE4258…)
  enviarSolo: true, corregirVencimiento: true,
  exigeDisp: Date.UTC(2027, 0, 4, 4)     // desde el 4 ene 2027 (hora de Caracas) un pedido sin teléfono aprobado queda por revisar
};
var PD_COLS = ["Recibido", "Vendedor", "Cliente", "Tipo", "Tarifa", "Desc %", "Contado", "Líneas", "Nota", "Estado", "Documento", "Total", "Observación",
  "ts", "tag", "pid", "docId", "clienteId", "intentos", "ref"];
var PD_REV = ["Fecha", "Nota", "Origen", "Cliente", "Vendedor", "Total", "Envío", "Vencimiento", "Descuento", "Nota del vendedor", "Avisos", "Revisado",
  "ts", "notaId", "origenId", "tipo", "visto", "det", "chk", "primera"];

/* ---------- entrada ---------- */
// Medidor de llamadas a Holded (medidor_apps_script.gs): cada petición de la app se cuenta con su origen y se guarda al terminar.
function pdRuta(q) {
  if (typeof medOrigen === "function") medOrigen("web:" + (q.a || (q.p ? "pedido" : "?")));
  try { return pdRuta0(q); } finally { if (typeof medGuarda === "function") medGuarda(); }
}
function pdRuta0(q) {
  if (typeof acRuta === "function") { var ac = acRuta(q); if (ac) return ac; }
  if (typeof f3Ruta === "function") { var f3 = f3Ruta(q); if (f3) return f3; }                     // Fase 3: convertir en nota, PDF, descuento BCV, equipo y entregas de efectivo (fase3_apps_script.gs, 4 dic 2026)                     // acceso de dispositivos y aviso al vendedor (acceso_apps_script.gs, 4 dic 2026)
  if (typeof dvRuta === "function") { var dv = dvRuta(q); if (dv) return dv; }                      // devoluciones y garantías (devoluciones_apps_script.gs, 5 dic 2026)
  if (typeof f4Ruta === "function") { var f4 = f4Ruta(q); if (f4) return f4; }                    // Fase 4: demanda sin stock y cola «Por despachar» (fase4_apps_script.gs, 4 dic 2026)
  if (/^av[a-z]+$/.test(String(q.a || "")) && typeof avRuta === "function") return avRuta(q);              // avisos al teléfono de Mango (avisos_apps_script.gs)
  if (typeof avPronto === "function" && ((!q.a && q.p) || q.a === "cobro" || q.a === "solfac" || q.a === "avisar")) avPronto();   // un vendedor acaba de hacer algo: revisar ya
  if (q.a === "ciclo") return json(pdSeguro(function () {                                   // «Revisar ahora» de Admin: las dos revisiones automáticas, a mano y sin importar la hora
    if (String(q.k || "") !== ADMIN) return { estado: "no", msg: "No autorizado" };
    var r = pdCiclo(true), c = "";
    try { if (typeof conciliarCobros === "function") { conciliarCobros(true); c = " · cobros al día"; } } catch (e) { c = " · cobros: " + e.message; }
    return { estado: "ok", msg: "Revisión hecha: " + r + c };
  }));
  if (q.a === "version") return json(pdSeguro(function () {                                  // qué versión de cada archivo está publicada (la app avisa si falta pegar)
    if (String(q.k || "") !== ADMIN) return { estado: "no", msg: "No autorizado" };
    return { estado: "ok", v: pdVersiones() };
  }));
  if (q.a === "bandeja") return json(pdSeguro(function () { return pdBandeja(q); }));
  if (q.a === "bacc") return json(pdSeguro(function () { return pdAccion(q); }));
  if (q.a === "misped") return json(pdSeguro(function () {                                  // estado de los pedidos del vendedor (portal, Fase 1: 3 dic 2026)
    var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
    return pdMisPedidos(tag);
  }));
  if (q.a === "misq") return json(pdSeguro(function () {                                    // quitar de «Enviados» un pedido borrado en Holded (5 dic 2026)
    var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
    return pdMisQuita(tag, String(q.id || ""));
  }));
  if (q.a === "pdanula") return json(pdSeguro(function () {                                 // el vendedor anula un pedido suyo que todavía no es nota (19 dic 2026)
    var tag = vendedorDe(q); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
    return pdAnula(tag, String(q.id || ""));
  }));
  if (!q.a && q.p && q.fmt === "json") return json(pdSeguro(function () { return pdRecibirJson(String(q.p), q); }));   // envío desde la app, sin abrir pestaña
  if (!q.a && q.p) return pdRecibir(String(q.p), q);
  return null;
}
function pdVersiones() {
  var v = {};
  if (typeof VER_acceso !== "undefined") v.acceso = VER_acceso;
  if (typeof VER_avisos !== "undefined") v.avisos = VER_avisos;
  if (typeof VER_cobranzas !== "undefined") v.cobranzas = VER_cobranzas;
  if (typeof VER_devoluciones !== "undefined") v.devoluciones = VER_devoluciones;
  if (typeof VER_fase3 !== "undefined") v.fase3 = VER_fase3;
  if (typeof VER_fase4 !== "undefined") v.fase4 = VER_fase4;
  if (typeof VER_medidor !== "undefined") v.medidor = VER_medidor;
  if (typeof VER_pedidos !== "undefined") v.pedidos = VER_pedidos;
  return v;
}
function pdSeguro(f) { try { return f(); } catch (e) { return { estado: "error", msg: String(e.message || e) }; } }

/* ---------- 1) pedido que llega del portal ---------- */
function pdRecibir(p, q) {
  var x = pdNucleo(p, q);
  if (x.err) return pagina(x.err[0], x.err[1]);
  return pdPagina(x.d, x.r);
}
// Envío desde la app (fetch con &fmt=json): mismo trabajo que pdRecibir; responde {estado, doc, total, obs, cliente}. Repetir el envío no duplica (mismo id).
function pdRecibirJson(p, q) {
  var x = pdNucleo(p, q);
  if (x.err) return { estado: "error", msg: x.err[0] + ". " + x.err[1] };
  return { estado: x.r.estado, doc: x.r.doc || "", total: x.r.total || 0, obs: x.r.obs || "", cliente: x.r.cliente || "" };
}
/* Quién puede meter un pedido (23 dic 2026): el vendedor no bloqueado y desde un teléfono aprobado. La app manda cod y d igual que para los cobros.
   Las versiones viejas de la app no los mandan: hasta PD.exigeDisp se aceptan; después quedan «por revisar» (nunca se pierden). */
function pdVeto(tag, q) {
  if (!tag || tag === "rm") return "";
  if (typeof estado === "function" && estado(tag).bloq) return "Vendedor bloqueado: no se creó en el sistema.";
  if (q && (q.d || Date.now() >= PD.exigeDisp) && !vendedorDe(q)) return "Enviado desde un teléfono no autorizado (o con la app sin actualizar): no se creó en el sistema.";
  return "";
}
function pdBusca(h, pid) { return pdFilas(h, PD_COLS).filter(function (x) { return String(x.pid) === String(pid); })[0]; }
function pdYaEsta(x) { return { estado: String(x.Estado), doc: String(x.Documento || ""), total: Number(x.Total) || 0, obs: String(x["Observación"] || ""), cliente: String(x.Cliente || ""), tag: String(x.tag || "") }; }
function pdAnota(h, d, r, p) {                                                        // completa la fila que se anotó antes de llamar a Holded
  var x = pdBusca(h, d.id), fi = pdFilaPedido(d, r, p);
  if (!x) return h.appendRow(pdFila(PD_COLS, fi));
  pdPon(h, PD_COLS, x.fila, { "Estado": r.estado, "Documento": fi["Documento"], "Total": fi["Total"], "Observación": fi["Observación"], "docId": fi["docId"],
    "Cliente": fi["Cliente"], "Vendedor": fi["Vendedor"], "tag": fi["tag"] });
}
function pdNucleo(p, q) {
  if (!/^[A-Za-z0-9_-]{20,6000}$/.test(p)) return { err: ["No llegó ningún pedido", "Vuelve al catálogo y envíalo de nuevo."] };
  var d = pdDecodificar(p);
  if (!d || !d.id) return { err: ["No se pudo leer el pedido", "Envíalo por WhatsApp desde el catálogo."] };
  var tag = pdTag(d.k), veto = pdVeto(tag, q), o = pdOrden(d);
  var antes = function (estado, obs) { return { estado: estado, obs: obs, tag: tag, vend: tag ? pdNombre(tag) : "", cliente: o.cn ? "CLIENTE NUEVO: " + o.cn : o.nm }; };
  var lock = LockService.getScriptLock(), r, nuevo = false;
  if (!lock.tryLock(30000)) {                                                          // muy ocupado: queda en cola y lo pasa pdCiclo
    var hb = pdHoja("Pedidos", PD_COLS), ya = pdBusca(hb, d.id);
    if (ya) return { d: d, r: pdYaEsta(ya) };                                          // ya estaba anotado: no se anota dos veces
    r = veto ? antes("revisar", veto) : antes("cola", "Recibido con el sistema ocupado; se pasa solo en unos minutos.");
    hb.appendRow(pdFila(PD_COLS, pdFilaPedido(d, r, p)));
    pdMisBorra(r.tag);
    return { d: d, r: r };
  }
  try {
    var h = pdHoja("Pedidos", PD_COLS), prev = pdBusca(h, d.id);
    if (prev) r = pdYaEsta(prev);
    else {
      nuevo = true;
      // Primero se anota y después se crea en Holded: si algo se corta a mitad de camino, pdCiclo ve la fila «en cola», la busca en Holded por su «Ref» y no la duplica.
      r = veto ? antes("revisar", veto) : antes("cola", "Recibido; pasando al sistema.");
      h.appendRow(pdFila(PD_COLS, pdFilaPedido(d, r, p)));
      if (typeof SpreadsheetApp !== "undefined") SpreadsheetApp.flush();
      if (!veto) {
        r = pdProcesar(d);
        try { pdAnota(h, d, r, p); } catch (eA) { Logger.log("No pude completar la fila del pedido " + d.id + ": " + eA.message); }   // queda «en cola» y pdCiclo la completa
      }
    }
  } finally { lock.releaseLock(); }
  if (nuevo) { pdMisBorra(r.tag); try { cgBorra("PD_BANDEJA"); } catch (e0) {} try { pdCorreo(d, p, r); } catch (e) {} }   // el pedido nuevo aparece de inmediato en ADMIN
  return { d: d, r: r };
}

/* ---------- 1b) estado de los pedidos para el vendedor (?a=misped, con su código y dispositivo) ---------- */
// Pedidos de los últimos 30 días de ese vendedor (hoja Pedidos) y, si ya salió, la nota que los factura (hoja Revisión notas, la llena pdCiclo).
// El portal cruza la nota con sus datos de cobranza para decir si está cobrada.
function pdMisPedidos(tag) {
  var cache = CacheService.getScriptCache(), k = "PD_MIS_" + tag, c = cache.get(k);
  if (c) { try { return JSON.parse(c); } catch (e0) {} }
  var ahora = Math.floor(Date.now() / 1000), notas = {};
  pdFilas(pdHoja("Revisión notas", PD_REV), PD_REV).forEach(function (f) { if (f.origenId) notas[String(f.origenId)] = String(f.Nota || ""); });
  var desp = {};                                                                        // despacho de cada nota (hoja «Despachos», no gasta llamadas a Holded): 1 = por despachar · 2 = ya salió
  try { if (typeof F4_DESP !== "undefined") pdFilas(pdHoja("Despachos", F4_DESP), F4_DESP).forEach(function (f) { desp[String(f.Nota)] = String(f.Estado) === "por despachar" ? 1 : 2; }); } catch (e1) {}
  var existen = null;                                                                   // pedidos o presupuestos que siguen en Holded; si ya no está y nunca fue nota, no se va a procesar
  var ped = pdFilas(pdHoja("Pedidos", PD_COLS), PD_COLS).filter(function (x) { return String(x.tag) === tag && String(x.Estado) !== "quitado" && ahora - Number(x.ts) < 30 * 86400; }).map(function (x) {
    var nota = x.docId ? (notas[String(x.docId)] || "") : "", bor = 0;
    if (x.docId && !nota && String(x.Estado) === "holded" && ahora - Number(x.ts) > 1200) { if (existen === null) existen = pdExisten(ahora) || false; bor = existen && !existen[String(x.docId)] ? 1 : 0; }
    var adm = String(x.Estado) === "anulado por administración"; if (String(x.Estado) === "anulado" || adm) bor = 1;   // el que anuló administración sí se le muestra al vendedor («No se procesará»)
    return { id: String(x.pid), ts: Number(x.ts) || 0, est: adm ? "holded" : String(x.Estado), doc: String(x.Documento || ""), total: Number(x.Total) || 0, cliente: String(x.Cliente || ""),
      tipo: String(x.Tipo || ""), tarifa: String(x.Tarifa || ""), lin: String(x["Líneas"] || ""), obs: String(x.Estado) === "revisar" ? String(x["Observación"] || "") : "",
      nota: nota, bor: bor, sal: nota && desp[nota] ? desp[nota] : 0 };
  }).sort(function (a, b) { return b.ts - a.ts; });
  var r = { estado: "ok", ahora: ahora, ped: ped, anu: 1 };                              // anu: este receptor sabe anular (la app solo muestra el botón si llega)
  try { cache.put(k, JSON.stringify(r), 60); } catch (e) {}
  return r;
}
// ids de pedidos y presupuestos que siguen en Holded (últimos 60 días, guardado 5 min). null si Holded no respondió: ahí no se marca nada.
function pdExisten(ahora) {
  var cache = CacheService.getScriptCache(), c = cache.get("PD_EXISTEN"); if (c) { try { return JSON.parse(c); } catch (e0) {} }
  var s = {};
  try { ["salesorder", "estimate"].forEach(function (t) { pdGet("documents/" + t + "?starttmp=" + (ahora - 60 * 86400) + "&endtmp=" + (ahora + 86400)).forEach(function (x) { s[x.id] = 1; }); }); } catch (e) { return null; }
  try { cache.put("PD_EXISTEN", JSON.stringify(s), 300); } catch (e2) {}
  return s;
}
// ?a=misq&id=<pid>: el vendedor quita de su lista un pedido que administración borró en Holded (solo si de verdad ya no está y nunca fue nota)
function pdMisQuita(tag, pid) {
  var h = pdHoja("Pedidos", PD_COLS), f = pdFilas(h, PD_COLS).filter(function (x) { return String(x.tag) === tag && String(x.pid) === String(pid); })[0];
  if (!f) return { estado: "error", msg: "No encontré ese pedido" };
  var mis = pdMisPedidos(tag), p = mis.ped.filter(function (x) { return x.id === String(pid); })[0];
  if (!p || !p.bor) return { estado: "error", msg: "Ese pedido sigue en Holded" };
  pdPon(h, PD_COLS, f.fila, { "Estado": "quitado" }); pdMisBorra(tag);
  return { estado: "ok" };
}
/* ---------- 1c) anular un pedido desde la app (?a=pdanula, 19 dic 2026) ---------- */
// Solo pedidos (no presupuestos) del propio vendedor, abiertos y sin nota. Usa el mismo candado que «Convertir en nota»: nunca pasan las dos cosas a la vez.
// Solo se anota «anulado» cuando Holded confirma, al releerlo, que el pedido dejó de estar abierto. Repetirlo no hace daño.
function pdAnula(tag, pid) {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { estado: "error", msg: "El sistema está ocupado. Intenta de nuevo en unos segundos." };
  try {
    var h = pdHoja("Pedidos", PD_COLS), f = pdFilas(h, PD_COLS).filter(function (x) { return String(x.tag) === tag && String(x.pid) === pid; })[0];
    if (!f) return { estado: "error", msg: "No encontré ese pedido." };
    var est = String(f.Estado), ahora = Math.floor(Date.now() / 1000), id = String(f.docId || ""), num = String(f.Documento || "");
    if (est === "anulado" || est === "quitado") return { estado: "ok", doc: num, ya: 1 };
    if (String(f.Tipo) !== "pedido") return { estado: "error", msg: "Solo se anulan pedidos. Para un presupuesto, avísale a administración." };
    if (est !== "holded" && est !== "cola" && est !== "revisar") return { estado: "error", msg: "Este pedido no se puede anular desde aquí. Avísale a administración." };
    if (est === "cola") {                                                                // Holded no respondió al crearlo, pero pudo haberlo creado
      var y = pdGet("documents/salesorder?starttmp=" + (ahora - 4 * 86400) + "&endtmp=" + (ahora + 86400)).filter(function (x) { return String(x.notes || "").indexOf("Ref " + pid) >= 0; })[0];
      if (y) { id = y.id; num = String(y.docNumber || ""); }
    }
    if (est === "holded" && !id) return { estado: "error", msg: "No pude ubicar el pedido en el sistema. Avísale a administración." };
    if (id) {
      var so = pdHttp("get", "documents/salesorder/" + id);
      if (so.codigo !== 200 && so.codigo !== 404) return { estado: "error", msg: "El sistema no respondió: el pedido sigue igual. Intenta de nuevo en unos minutos." };
      if (so.codigo === 200 && so.datos && so.datos.id === id) {                          // si ya no existe (lo borraron), solo se anota
        var tg = String(so.datos.docNumber || num).toLowerCase();
        var nota = pdGet("documents/invoice?starttmp=" + (ahora - 75 * 86400) + "&endtmp=" + (ahora + 86400)).filter(function (n) { return (n.from || {}).id === id || (n.tags || []).indexOf(tg) >= 0; })[0];
        if (nota) { pdMisBorra(tag); return { estado: "nota", msg: "Este pedido ya es la nota " + nota.docNumber + ". Para anularla, avísale a administración." }; }
        if (Number(so.datos.status) !== 0) return { estado: "error", msg: "Este pedido ya no está abierto en el sistema. Avísale a administración." };
        var r = f3V2("post", "sales-orders/" + id + "/cancel"), de = pdHttp("get", "documents/salesorder/" + id);
        if (de.codigo !== 200 || !de.datos || Number(de.datos.status) === 0) {
          Logger.log("anular " + num + ": " + r.codigo + " " + JSON.stringify(r.datos).slice(0, 200) + " · al releer " + de.codigo);
          return { estado: "error", msg: de.codigo === 200 ? "No se pudo anular: el pedido sigue en pie. Avísale a administración." : "El sistema no confirmó si quedó anulado. Intenta de nuevo en unos minutos." };
        }
      } else if (so.codigo === 200) return { estado: "error", msg: "El sistema no mostró el pedido: sigue igual. Intenta de nuevo en unos minutos." };
    }
    pdPon(h, PD_COLS, f.fila, { "Estado": "anulado", "Documento": num, "docId": id, "Observación": "Anulado por el vendedor el " + fecha(new Date().toISOString()) });
    pdMisBorra(tag);
    try { if (id) PropertiesService.getScriptProperties().deleteProperty("FF_" + id); } catch (e) {} try { cgBorra("PD_BANDEJA"); } catch (e2) {}   // ya no hay factura que pedir
    var ti = "Pedido anulado · " + pdNombre(tag), tx = [num || "Sin número", String(f.Cliente || "Cliente"), Number(f.Total) > 0 ? din(f.Total) : ""].filter(String).join(" · ");
    try { if (tag !== "rm" && typeof avEmite === "function") avEmite([{ ti: ti, tx: tx }]); } catch (e1) {}
    try { MailApp.sendEmail({ to: destinatarios(), subject: "NTX · ANULADO " + tx, name: "Portal de ventas NTX",
      body: pdNombre(tag) + " anuló este pedido desde la app.\n\n" + tx + "\n" + String(f["Líneas"] || "") + "\n\n" + (id ? "Ya está cancelado en Holded y la mercancía quedó libre. No hay que hacer nada." : "No había llegado a Holded. No hay que hacer nada.") }); } catch (e2) {}
    return { estado: "ok", doc: num };
  } finally { lock.releaseLock(); }
}
/* Lo mismo desde ADMIN (20 dic 2026): ?a=bacc&k=ADMIN&h=<id del pedido en Holded>&e=anular. Sirve para cualquier pedido abierto sin nota, de cualquier vendedor.
   «ocultar» solo lo quita de la pantalla (sigue abierto y reservando en Holded); esto lo cancela. El vendedor lo ve como anulado por administración. */
function pdAnulaAdm(id) {
  if (!/^[a-f0-9]{24}$/.test(id)) return { estado: "error", msg: "Ese pedido no está en Holded." };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) return { estado: "error", msg: "El sistema está ocupado. Intenta de nuevo en unos segundos." };
  try {
    var ahora = Math.floor(Date.now() / 1000), so = pdHttp("get", "documents/salesorder/" + id);
    if (so.codigo !== 200 || !so.datos || so.datos.id !== id) return { estado: "error", msg: "Holded no mostró el pedido: sigue igual. Intenta de nuevo en unos minutos." };
    var num = String(so.datos.docNumber || ""), tg = num.toLowerCase();
    if (Number(so.datos.status) === 0) {
      var nota = pdGet("documents/invoice?starttmp=" + (ahora - 75 * 86400) + "&endtmp=" + (ahora + 86400)).filter(function (n) { return (n.from || {}).id === id || (n.tags || []).indexOf(tg) >= 0; })[0];
      if (nota) return { estado: "nota", msg: num + " ya es la nota " + nota.docNumber + ": no se anuló." };
      f3V2("post", "sales-orders/" + id + "/cancel");
      var de = pdHttp("get", "documents/salesorder/" + id);
      if (de.codigo !== 200 || !de.datos) return { estado: "error", msg: "Holded no confirmó si " + num + " quedó anulado. Intenta de nuevo en unos minutos." };
      if (Number(de.datos.status) === 0) return { estado: "error", msg: "No se pudo anular " + num + ": sigue abierto en Holded. Avísale a Claude." };
    } else if (Number(so.datos.status) !== -1) return { estado: "error", msg: num + " ya no está abierto en Holded (puede estar convertido): no se anuló." };
    try {
      var h = pdHoja("Pedidos", PD_COLS);
      pdFilas(h, PD_COLS).forEach(function (x) { if (String(x.docId) !== id) return; if (String(x.Estado) === "holded") pdPon(h, PD_COLS, x.fila, { "Estado": "anulado por administración", "Observación": "Anulado desde ADMIN el " + fecha(new Date().toISOString()) }); pdMisBorra(String(x.tag)); });
      PropertiesService.getScriptProperties().deleteProperty("FF_" + id); } catch (e) {}
    return { estado: "ok", doc: num };
  } finally { lock.releaseLock(); }
}
// Ejecutar a mano una vez: pide cancelar un pedido que no existe. Si Holded contesta «no existe», la clave tiene permiso. No cambia nada.
function probarAnular() {
  var c = f3V2("post", "sales-orders/000000000000000000000000/cancel").codigo;
  var m = c === 401 || c === 403 ? "FALTA PERMISO: la clave HOLDED_KEY_V2 no puede modificar pedidos de venta (Holded respondió " + c + ")."
    : c === 400 || c === 404 || c === 422 ? "TODO BIEN: la clave puede anular pedidos (Holded respondió " + c + ", porque el pedido de prueba no existe)."
    : "NO SE PUDO COMPROBAR: Holded respondió " + c + ". Prueba otra vez en unos minutos.";
  Logger.log(m); return m;
}
function pdMisBorra(tag) { if (tag) try { CacheService.getScriptCache().remove("PD_MIS_" + tag); } catch (e) {} }
function pdDecodificar(p) {
  var b = p; while (b.length % 4) b += "=";
  try { return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString("UTF-8")); } catch (e) { return null; }
}
function pdTag(k) { return k ? (PD_FICHAS[sha(String(k))] || "") : ""; }
function pdNombre(tag) { return tag === "rm" ? "Reinhard" : ((VENDEDORES[tag] || {}).nombre || tag || "").replace(/\s*\(.*\)$/, ""); }

// Pedido decodificado -> objeto de trabajo
function pdOrden(d) {
  var pr = String(d.pr || "").split(",");
  return {
    id: String(d.id), t: d.t, ci: String(d.ci || ""), cn: String(d.cn || "").trim(), nm: String(d.nm || ""),
    tl: String(d.tl || "").replace(/[^0-9+()\/ -]/g, "").trim().slice(0, 30), rf: d.rf == 1, ye: d.ye == 1,
    ff: d.ff == 1, fc: String(d.fc || "").replace(/[·\r\n]+/g, ", ").trim().slice(0, 300),         // factura fiscal pedida con el pedido (2 dic 2026)
    tipo: d.tp === "q" ? "presupuesto" : "pedido", tarifa: String(d.tf || ""), desc: d.d == null ? 0 : Number(d.d), contado: d.c == 1, nota: String(d.n || "").trim(),
    lineas: String(d.l || "").split(",").filter(String).map(function (x, i) {
      var j = x.lastIndexOf("*");
      return { c: (j > 0 ? x.slice(0, j) : x).trim(), q: j > 0 ? Number(x.slice(j + 1)) : NaN, p: pr[i] === "" || pr[i] == null ? null : Number(pr[i]) };
    })
  };
}

// Valida y crea el documento. Devuelve {estado: holded|revisar|cola, doc, docId, total, obs, tag, vend, cliente}
function pdProcesar(d) {
  var o = pdOrden(d), tag = pdTag(d.k), vend = tag ? pdNombre(tag) : "", base = { tag: tag, vend: vend, cliente: o.cn ? "CLIENTE NUEVO: " + o.cn : o.nm };
  var out = function (x) { for (var k in base) if (!(k in x)) x[k] = base[k]; return x; };
  if (!tag) return out({ estado: "revisar", obs: "Vendedor no reconocido (ficha desconocida)" });
  var idx, cont;
  try {
    idx = pdProductos(true);
    if (!/^[a-f0-9]{24}$/.test(o.ci)) return out({ estado: "revisar", obs: "Falta el cliente" });
    var rc = pdHttp("get", "contacts/" + o.ci);
    if (rc.codigo === 404 || (rc.codigo === 200 && !rc.datos)) return out({ estado: "revisar", obs: "El cliente no existe en Holded" });
    if (rc.codigo !== 200) throw pdTemporal(rc);
    cont = rc.datos;
    if (!base.cliente) base.cliente = cont.name || ("Cliente " + o.ci.slice(-6));
    var v = pdValidar(o, idx, cont, tag, vend, Math.floor(Date.now() / 1000));
    if (!v.ok) return out({ estado: "revisar", obs: v.obs });
    var tipo = o.tipo === "presupuesto" ? "estimate" : "salesorder";
    var rp = pdHttp("post", "documents/" + tipo, v.body);
    if (rp.codigo !== 200 && rp.codigo !== 201) throw pdTemporal(rp);
    var id = rp.datos && rp.datos.id;
    if (!id) return out({ estado: "revisar", obs: "Holded no devolvió el documento: " + JSON.stringify(rp.datos).slice(0, 200) });
    var chk = pdComprobar(tipo, id, v), rif = "";
    try { rif = pdRifDoc(o.id, tipo, id); } catch (eR) {}
    if (o.ff) PropertiesService.getScriptProperties().setProperty("FF_" + id, JSON.stringify({ num: chk.num, tag: tag, cm: o.fc, t: Math.floor(Date.now() / 1000) }));
    return out({ estado: "holded", doc: chk.num, docId: id, total: chk.total, obs: ["Stock confirmado. Total " + din(chk.total) + "."].concat(v.avisos, chk.avisos, rif ? [rif] : []).join(" ") });
  } catch (e) {
    if (e && e.temporal) return out({ estado: "cola", obs: "Holded no respondió (" + e.codigo + "); se reintenta solo." });
    return out({ estado: "revisar", obs: "Error: " + String(e.message || e).slice(0, 200) });
  }
}

// Reglas de la tarea "Procesar pedidos NTX" (nov 2026). Pura: no llama a nada.
function pdValidar(o, idx, cont, tag, vend, ahora) {
  var err = [], avisos = [];
  if (!cont || cont.type !== "client") err.push("El contacto no es un cliente");
  var nuevo = o.ci === PD.nuevo;
  if (nuevo && !o.cn) err.push("Cliente nuevo sin nombre");
  if (o.cn && !nuevo) err.push("Cliente nuevo mal marcado");
  if (tag && tag !== "rm" && !nuevo && cont && ((cont.tags || [])[0] || "") !== tag) err.push("El cliente no es de la cartera del vendedor");
  if (o.tarifa !== "usd" && o.tarifa !== "bcv") err.push("Tarifa no válida (" + o.tarifa + ")");
  var desc = Number(o.desc); if (isNaN(desc) || desc < 0 || desc > 15) err.push("Descuento fuera de 0 a 15 %");
  if (!o.lineas.length) err.push("Pedido sin líneas");
  var items = [], esperado = 0;
  o.lineas.forEach(function (l) {
    var p = idx[l.c];
    if (!p) { err.push(l.c + ": no existe en Holded"); return; }
    var precio = o.tarifa === "bcv" ? p.bcv : p.usd;
    if (!(precio > 0)) { err.push(l.c + ": sin precio en la tarifa " + o.tarifa.toUpperCase()); return; }
    if (!(l.q >= 1 && l.q <= 999 && Math.floor(l.q) === l.q)) { err.push(l.c + ": cantidad no válida"); return; }
    if (p.con && l.q % 4) { err.push(l.c + ": los conectores van de 4 en 4"); return; }
    if (p.con && p.stock <= 8) { err.push(l.c + ": quedan " + p.stock + ", no alcanza para vender"); return; }
    if (l.q > p.stock) { err.push(l.c + ": pides " + l.q + " y hay " + Math.max(0, p.stock)); return; }
    if (l.p != null && Math.abs(l.p - precio) > 0.01) avisos.push(l.c + ": el vendedor vio " + din(l.p) + " y Holded tiene " + din(precio) + ".");
    items.push({ name: l.c, sku: l.c, desc: p.desc || "", units: l.q, subtotal: precio, discount: desc, tax: 0 });
    esperado += Math.round(l.q * precio * (100 - desc)) / 100;
  });
  if (err.length) return { ok: false, obs: err.join("; ") };
  var partes = ["Pedido desde Pedidos NTX", "Vendedor: " + (vend || tag)];
  if (o.tarifa === "bcv") partes.push("TARIFA BCV");
  if (desc > 0 && !/cr[eé]dito/i.test(o.nota)) o.contado = true; if (o.contado) partes.push("Pago de contado " + desc + "%"); else if (desc > 0) partes.push("Descuento " + desc + "%");
  if (nuevo) partes.push("CLIENTE NUEVO: " + o.cn + (o.ye ? " · EL VENDEDOR DICE QUE EL CLIENTE YA EXISTE (revisar ficha y vendedor asignado)" : "") +
    (o.tl ? " · Tel: " + o.tl : "") + (o.rf ? " · RIF adjunto" : "") + (!o.ye && !o.tl && !o.rf ? " (falta crear su ficha: RIF y teléfono llegan por WhatsApp)" : ""));
  if (o.ff) partes.push("FACTURA FISCAL SOLICITADA" + (o.fc ? ": " + o.fc : ""));   // antes de «Nota:», que debe ir justo antes de «Ref»
  if (o.nota) partes.push("Nota: " + o.nota);
  partes.push("Ref " + o.id);
  var body = { contactId: o.ci, date: ahora, notes: partes.join(" · "), items: items };
  if (!o.contado) body.dueDate = ahora + PD.credito * 86400;
  var dv = "";
  if (nuevo) dv = "CLIENTE NUEVO: " + o.cn + (o.ye ? " · ⚠ ya existe según el vendedor" : "") + (o.tl ? " · Tel " + o.tl : "") + (o.nota ? " · 📝 " + o.nota : "");
  else if (o.nota) dv = "📝 NOTA DE " + String(vend || tag).toUpperCase() + ": " + o.nota;
  if (o.ff) dv = "🧾 FACTURA FISCAL" + (dv ? " · " + dv : "");
  if (dv) body.desc = dv.length > 250 ? dv.slice(0, 249) + "…" : dv;
  return { ok: true, body: body, esperado: Math.round(esperado * 100) / 100, avisos: avisos };
}

// Relee el documento creado y arregla vencimiento o descripción si Holded no los guardó
function pdComprobar(tipo, id, v) {
  var avisos = [], doc = pdGet("documents/" + tipo + "/" + id);
  if (v.body.desc && String(doc.desc || "") !== v.body.desc) { pdHttp("put", "documents/" + tipo + "/" + id, { desc: v.body.desc }); doc = pdGet("documents/" + tipo + "/" + id); }
  if (v.body.dueDate && Math.abs((Number(doc.dueDate) || 0) - (Number(doc.date) + PD.credito * 86400)) > 3600) {
    pdHttp("put", "documents/" + tipo + "/" + id, { date: Number(doc.date), dueDate: Number(doc.date) + PD.credito * 86400 });
    doc = pdGet("documents/" + tipo + "/" + id);
    if (Math.abs((Number(doc.dueDate) || 0) - (Number(doc.date) + PD.credito * 86400)) > 3600) avisos.push("No quedó el vencimiento a 30 días.");
  }
  var total = Math.round((Number(doc.total) || 0) * 100) / 100;
  if (Math.abs(total - v.esperado) > 0.05) avisos.push("Total en Holded " + din(total) + ", calculado " + din(v.esperado) + ".");
  return { num: doc.docNumber || "", total: total, avisos: avisos };
}

function pdFilaPedido(d, r, p) {
  var o = pdOrden(d);
  return { "Recibido": fecha(new Date().toISOString()), "Vendedor": r.vend || "?", "Cliente": r.cliente || o.cn || o.nm, "Tipo": o.tipo, "Tarifa": o.tarifa.toUpperCase(),
    "Desc %": o.desc || 0, "Contado": o.contado ? "sí" : "", "Líneas": o.lineas.map(function (l) { return l.q + " " + l.c; }).join(", "), "Nota": o.nota,
    "Estado": r.estado, "Documento": r.doc || "", "Total": r.total || "", "Observación": r.obs || "", "ts": Math.floor(Date.now() / 1000), "tag": r.tag || "",
    "pid": o.id, "docId": r.docId || "", "clienteId": o.ci, "intentos": 1, "ref": p };
}

function pdCorreo(d, p, r) {
  var c = correoPedido(d, p), o = pdOrden(d), tipo = o.tipo === "presupuesto" ? "Presupuesto" : "Pedido";
  var cab = r.estado === "holded" ? tipo + " " + r.doc + " creado en Holded · " + din(r.total)
    : r.estado === "cola" ? tipo + " en cola: Holded no respondió, se pasa solo en unos minutos"
    : "REVISAR: no se creó en Holded. " + r.obs;
  var asunto = "NTX · " + (r.estado === "holded" ? tipo + " " + r.doc : r.estado === "cola" ? tipo + " en cola" : "REVISAR " + tipo.toLowerCase()) +
    " · " + (r.cliente || o.cn || o.nm) + " · " + (r.vend || "?");          // no empieza con "PEDIDO NTX": la tarea vieja no lo toma
  var color = r.estado === "holded" ? "#1E7B34" : r.estado === "cola" ? "#8A6100" : "#B3261E";
  var obs = r.estado === "holded" && r.obs && r.obs.indexOf("Stock confirmado.") === 0 ? r.obs.replace(/^Stock confirmado\. Total [^ ]+\.\s*/, "") : "";
  if (o.cn) obs = [obs.replace(/\s*RIF adjunto en Holded\.|\s*RIF: se adjunta en unos minutos\./, ""), "Cliente nuevo: " + o.cn + " · " +
    (o.ye ? "el vendedor dice que el cliente YA EXISTE en Holded: revisa su ficha y a qué vendedor está asignado" :
    (o.tl ? "Tel " + o.tl : "sin teléfono") + " · " + (o.rf ? (r.estado === "holded" ? "la foto del RIF va adjunta al documento en Holded" : "la foto del RIF queda en Drive (carpeta «RIF clientes nuevos NTX»)") : "sin foto del RIF"))].filter(String).join(" · ");
  if (o.ff) obs = [obs, "🧾 Factura fiscal solicitada" + (o.fc ? ": " + o.fc : "")].filter(String).join(" · ");
  MailApp.sendEmail({ to: destinatarios(), subject: asunto, name: "Portal de ventas NTX",
    body: cab + (obs ? "\n" + obs : "") + "\n\n" + c.texto,
    htmlBody: '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto 10px;background:' + color + ';color:#fff;border-radius:10px;padding:10px 14px;font-weight:700">' +
      esc(cab) + (obs ? '<div style="font-weight:400;font-size:13px;margin-top:4px">' + esc(obs) + '</div>' : '') + '</div>' + c.html });
}

function pdPagina(d, r) {
  var o = pdOrden(d), tipo = o.tipo === "presupuesto" ? "presupuesto" : "pedido";
  if (r.estado === "holded") return html('<h1>✅ ' + (tipo === "pedido" ? "Pedido recibido" : "Presupuesto recibido") + '</h1><div class="dato"><b>' + esc(r.doc) + '</b> · ' +
    esc(r.cliente || "") + '<br>Total ' + din(r.total) + '</div><p>Ya está en el sistema. Puedes cerrar esta pestaña y volver al catálogo.</p>');
  if (r.estado === "cola") return html('<h1>✅ Pedido recibido</h1><p>El sistema lo pasa en unos minutos. Puedes cerrar esta pestaña.</p>');
  return html('<h1>⚠️ Pedido recibido, con un detalle</h1><div class="dato">' + esc(r.obs) + '</div><p>Administración ya lo ve. Si quieres, corrígelo en el catálogo y envíalo de nuevo.</p>');
}

/* ---------- 2) ciclo cada 10 minutos: cola + revisión de notas ---------- */
/* Horario de las revisiones automáticas (decisión de Mango, 9 dic 2026): lunes a viernes de 7:00 a 19:00, hora de Caracas; los lunes desde las 5:30
   por si hay que incluir algo del fin de semana. Fuera de ese horario el reloj no llama a Holded; el botón «Revisar ahora» de Admin (?a=ciclo) las hace cuando se necesite. */
function pdEnHorario(d) {
  var p = Utilities.formatDate(d || new Date(), "America/Caracas", "u HH mm").split(" "), dia = Number(p[0]), min = Number(p[1]) * 60 + Number(p[2]);
  if (dia > 5) return false;                                   // 6 = sábado, 7 = domingo
  return min >= (dia === 1 ? 330 : 420) && min < 1140;         // lunes 5:30 · martes a viernes 7:00 · hasta las 19:00
}
var PD_LEIDAS = null;            // las notas que leyó la última revisión de esta misma ejecución (para no pedirlas otra vez)
function pdCiclo(forzar) {   // el reloj lo llama con un objeto de evento: solo true lo fuerza
  if (forzar !== true && !pdEnHorario()) {                     // fuera de horario: no toca Holded (solo el correo nocturno del medidor, que no gasta llamadas)
    if (typeof medCorreoSiToca === "function") { try { medCorreoSiToca(); } catch (e0) {} }
    return "fuera de horario";
  }
  var res = [], lock = LockService.getScriptLock(), M = typeof medPaso === "function" ? medPaso : function () {};   // medidor: cada paso con su nombre
  M("auto:ciclo cola de pedidos");
  if (lock.tryLock(20000)) {
    try { res.push(pdReintentar()); } catch (e) { res.push("cola: " + e.message); } finally { lock.releaseLock(); }
  }
  M("auto:ciclo revisión de notas");
  PD_LEIDAS = null;
  try { res.push(pdRevisarNotas(false)); } catch (e2) { res.push("notas: " + e2.message); }
  // (24 dic 2026, NE4347) Las notas creadas fuera del portal entran solas a «Por despachar». Usa la lista que la revisión acaba de leer: 0 llamadas más.
  try { if (PD_LEIDAS && typeof f4DespDeFuera === "function") { var df = f4DespDeFuera(PD_LEIDAS); if (df.length) res.push("a Por despachar: " + df.join(", ")); } } catch (e6) { res.push("por despachar: " + e6.message); }
  PD_LEIDAS = null;
  M("auto:ciclo RIF pendientes");
  try { res.push(pdRifPendientes()); } catch (e3) { res.push("rif: " + e3.message); }
  M("auto:ciclo facturas pedidas");
  try { res.push(pdFacturasPedidas()); } catch (e4) { res.push("facturas pedidas: " + e4.message); }
  if (typeof medGuarda === "function") { medGuarda(); try { medCorreoSiToca(); } catch (e5) {} }
  return res.join(" · ");
}
function pdReintentar() {
  var h = pdHoja("Pedidos", PD_COLS), n = 0, ahora = Math.floor(Date.now() / 1000);
  var cola = pdFilas(h, PD_COLS).filter(function (x) { return String(x.Estado) === "cola" && ahora - Number(x.ts) < 3 * 86400; });
  if (!cola.length) return "cola vacía";
  var recientes = [];                                                                  // por si Holded sí lo creó aunque no respondió a tiempo
  ["salesorder", "estimate"].forEach(function (t) { recientes = recientes.concat(pdGet("documents/" + t + "?starttmp=" + (ahora - 4 * 86400) + "&endtmp=" + (ahora + 86400))); });
  cola.forEach(function (x) {
    var d = pdDecodificar(String(x.ref)); if (!d) return;
    var ya = recientes.filter(function (y) { return String(y.notes || "").indexOf("Ref " + d.id) >= 0; })[0];
    var r = ya ? { estado: "holded", doc: ya.docNumber, docId: ya.id, total: Math.round(Number(ya.total) * 100) / 100, obs: "Creado en Holded (confirmado al reintentar).", tag: pdTag(d.k), vend: pdNombre(pdTag(d.k)), cliente: ya.contactName }
      : pdVeto(pdTag(d.k)) ? { estado: "revisar", obs: pdVeto(pdTag(d.k)), tag: pdTag(d.k), vend: pdNombre(pdTag(d.k)), cliente: String(x.Cliente || "") }
      : pdProcesar(d), fi = pdFilaPedido(d, r, String(x.ref));
    pdPon(h, PD_COLS, x.fila, { "Estado": r.estado, "Documento": fi["Documento"], "Total": fi["Total"], "Observación": fi["Observación"], "docId": fi["docId"],
      "Cliente": fi["Cliente"], "Vendedor": fi["Vendedor"], "tag": fi["tag"], "intentos": (Number(x.intentos) || 1) + 1 });
    if (r.estado !== "cola") { n++; pdMisBorra(r.tag); try { pdCorreo(d, String(x.ref), r); } catch (e) {} }
  });
  return n + " de la cola";
}

// Revisa las notas (facturas NE) que salieron de un pedido o presupuesto en los últimos días
// Una sola revisión a la vez: si el reloj y «Convertir» la piden juntos, la segunda se salta (lo que falte entra en la siguiente vuelta).
function pdRevisarNotas(seco) {
  if (seco) return pdRevisarNotas0(true);
  var c = CacheService.getScriptCache(); if (c.get("PD_REVISANDO")) return "revisión de notas ya en curso";
  c.put("PD_REVISANDO", "1", 360);
  try { return pdRevisarNotas0(false); } finally { c.remove("PD_REVISANDO"); }
}
function pdRevisarNotas0(seco) {
  var ahora = Math.floor(Date.now() / 1000), desde = ahora - (PD.revisarDias + 1) * 86400;
  if (ahora < PD.pisoHasta) desde = Math.min(desde, PD.piso);
  var notas = pdGet("documents/invoice?starttmp=" + desde + "&endtmp=" + (ahora + 86400) + "&sort=created-desc");
  if (!seco) PD_LEIDAS = notas;
  var h = pdHoja("Revisión notas", PD_REV), filas = pdFilas(h, PD_REV), porId = {};
  filas.forEach(function (f) { porId[String(f.notaId)] = f; });
  var hermanas = null, skus = pdSkus(), hechas = 0, log = [], mapa = null, alertas = [];
  // Mapa número→pedido (2 llamadas): solo si alguna nota que de verdad hay que revisar lo necesita, y con copia de 30 min (22 dic 2026)
  var sinEnlace = function (n) { return !(n.from || {}).id && (n.tags || []).some(function (t) { return /^(so|e)\d{6}$/.test(t); }); };
  var pideMapa = function () {
    if (mapa) return;
    if (!seco && typeof cgLee === "function") mapa = cgLee("PD_MAPA");
    if (!mapa) { mapa = pdMapaNumeros(ahora); if (typeof cgPon === "function") cgPon("PD_MAPA", mapa, 1800); }
  };
  notas.forEach(function (n) {
    var f = porId[n.id];
    if (f && (String(f.visto) || pdTodoOk(f)) ) return;                                // ya está bien o Mango lo marcó revisado
    if (f && ahora - Number(f.chk || 0) < 1800 && !seco) return;                        // como mucho cada 30 min por nota
    if (sinEnlace(n)) pideMapa();
    var org = pdOrigenDe(n, mapa); if (!org) return;
    if (!hermanas) hermanas = pdGet("documents/invoice?starttmp=" + (ahora - 75 * 86400) + "&endtmp=" + (ahora + 86400));
    if (hermanas.some(sinEnlace)) pideMapa();
    var origen = pdGet("documents/" + org.tipo + "/" + org.id);
    var env = org.tipo === "salesorder" && !org.porEtiqueta ? pdGet("documents/salesorder/" + org.id + "/shippeditems") : null;
    var ev = pdEvaluar(n, origen, org, desde, hermanas.filter(function (x) { var o2 = pdOrigenDe(x, mapa); return o2 && o2.id === org.id; }), env, skus, ahora);
    var acc = [];
    if (!seco && PD.enviarSolo && ev.enviar.length) {
      var rs = pdHttp("post", "documents/salesorder/" + org.id + "/shipbylines", { lines: ev.enviar.map(function (x) { return { itemLinePosition: x.itemLinePosition, units: x.units }; }) });
      if (rs.codigo === 200) { ev.envio = "enviado solo: " + ev.enviar.map(function (x) { return x.units + " " + x.sku; }).join(", "); acc.push(ev.envio); }
      else ev.envio = "no se pudo enviar (" + rs.codigo + "): falta enviarlo en Holded";
    }
    if (!seco && PD.corregirVencimiento && ev.venc.fix) {
      // Ojo: un PUT de Holded pone en 0 el descuento global si no se manda (pasó en NE4244): se manda todo lo que tiene la nota y se relee.
      var antes = { t: Number(n.total), d: Number(n.discount) || 0, desc: String(n.desc || ""), tags: n.tags || [] };
      var put = { date: Number(n.date), dueDate: ev.venc.fix, discount: antes.d, tags: antes.tags };
      if (antes.desc) put.desc = antes.desc;
      pdHttp("put", "documents/invoice/" + n.id, put);
      var nn = pdGet("documents/invoice/" + n.id), malo = [];
      if (Math.abs((Number(nn.discount) || 0) - antes.d) > 0.001) { pdHttp("put", "documents/invoice/" + n.id, { discount: antes.d, tags: antes.tags }); nn = pdGet("documents/invoice/" + n.id); }
      if (Math.abs(Number(nn.total) - antes.t) >= 0.01) malo.push("el total pasó de " + din(antes.t) + " a " + din(nn.total));
      if (String(nn.desc || "") !== antes.desc) malo.push("cambió la descripción");
      if ((nn.tags || []).join() !== antes.tags.join()) malo.push("cambiaron las etiquetas");
      if (Math.abs(Number(nn.dueDate) - ev.venc.fix) >= 3600) malo.push("no tomó el vencimiento");
      if (!malo.length) { ev.venc.txt = "corregido a " + ev.venc.dias + " días"; acc.push(n.docNumber + " vence a " + ev.venc.dias + " días"); }
      else { ev.venc.txt = "revisar en Holded: " + malo.join(", "); ev.avisos.push("Al corregir el vencimiento " + malo.join(", ")); }
    }
    var vals = { "Fecha": pdDia(n.date), "Nota": n.docNumber, "Origen": origen.docNumber, "Cliente": n.contactName,
      "Vendedor": pdVendDoc(origen, null) || pdVendDoc(n, null), "Total": Math.round(Number(n.total) * 100) / 100, "Envío": ev.envio, "Vencimiento": ev.venc.txt,
      "Descuento": ev.desc.txt, "Nota del vendedor": ev.notaV.txt, "Avisos": ev.avisos.join(" · "), "ts": Number(n.date), "notaId": n.id, "origenId": org.id,
      "tipo": org.tipo, "det": JSON.stringify(ev.det), "chk": ahora, "primera": f ? Number(f.primera) || ahora : ahora };
    if (seco) { log.push(vals); return; }
    var stock = ev.avisos.filter(function (a) { return a.indexOf("STOCK:") === 0; }).concat(/^no se pudo enviar/.test(ev.envio) ? [ev.envio] : []);
    if (stock.length && (!f || String(f.Avisos).indexOf("STOCK:") < 0)) alertas.push(n.docNumber + " (" + n.contactName + ", de " + origen.docNumber + "): " + stock.join(" · ").replace(/STOCK: /g, ""));
    if (f) pdPon(h, PD_REV, f.fila, vals); else h.appendRow(pdFila(PD_REV, vals));
    if (acc.length) hechas++;
  });
  if (alertas.length && !seco) MailApp.sendEmail(destinatarios(), "Portal NTX: stock por corregir (" + alertas.length + ")",
    "Estas notas dejaron el stock de Holded distinto de lo entregado:\n\n" + alertas.join("\n\n") +
    "\n\nPídele a Claude que lo regularice (o hazlo en Holded › producto › Actualizar stock). Para que no pase: si el cliente pide algo más, agrégalo al pedido antes de convertirlo en nota.");
  return seco ? log : hechas + " notas corregidas";
}
function pdTodoOk(f) { return /^(ok|n\/a|enviado|corregido)/.test(String(f["Envío"])) && /^(ok|corregido|pagada)/.test(String(f["Vencimiento"])) &&
  /^ok/.test(String(f["Descuento"])) && /^(ok|n\/a)/.test(String(f["Nota del vendedor"])) && !String(f.Avisos); }

// Origen de una nota: el enlace de Holded (conversión en pantalla) o una etiqueta so260025 / e260009 (notas creadas por API)
function pdOrigenDe(n, mapa) {
  var f = n.from || {};
  if (f.id && (f.docType === "salesorder" || f.docType === "estimate")) return { tipo: f.docType, id: f.id, porEtiqueta: false };
  var t = (n.tags || []).filter(function (x) { return /^(so|e)\d{6}$/.test(x); })[0];
  if (t && mapa && mapa[t]) return { tipo: mapa[t].tipo, id: mapa[t].id, porEtiqueta: true };
  return null;
}
function pdMapaNumeros(ahora) {                                                        // "so260025" -> {tipo, id}
  var m = {};
  [["salesorder", "salesorder"], ["estimate", "estimate"]].forEach(function (t) {
    pdGet("documents/" + t[0] + "?starttmp=" + (ahora - 200 * 86400) + "&endtmp=" + (ahora + 86400)).forEach(function (x) { m[String(x.docNumber || "").toLowerCase()] = { tipo: t[1], id: x.id }; });
  });
  return m;
}
function pdDia(ts) { return Utilities.formatDate(new Date((Number(ts) + 7200) * 1000), "UTC", "dd/MM/yyyy"); }   // fechas de Holded: medianoche de España

// Evalúa una nota contra su pedido o presupuesto. Pura (no llama a Holded).
function pdEvaluar(n, origen, org, desde, hermanas, env, skus, ahora) {
  var det = {}, avisos = [];
  var linO = (origen.products || []), linN = (n.products || []);
  var uN = {}, uH = {};
  linN.forEach(function (p) { var k = pdSku(p); uN[k] = (uN[k] || 0) + (Number(p.units) || 0); });
  (hermanas.length ? hermanas : [n]).forEach(function (x) { (x.products || []).forEach(function (p) { var k = pdSku(p); uH[k] = (uH[k] || 0) + (Number(p.units) || 0); }); });
  var enO = {}; linO.forEach(function (p) { enO[pdSku(p)] = 1; });

  // a) envío: lo facturado de cada línea del pedido debe estar "enviado" (si no, el stock no baja)
  var enviar = [], faltan = [], envio = "n/a";
  if (org.tipo === "salesorder" && !org.porEtiqueta && env) {
    var resto = {}; for (var k in uH) resto[k] = uH[k];
    linO.forEach(function (p, i) {
      var s = pdSku(p), tot = Number(p.units) || 0, e = env[i] && pdSku(env[i]) === s ? env[i] : env.filter(function (x) { return pdSku(x) === s; })[0] || { sent: 0 };
      var fact = Math.min(tot, resto[s] || 0); resto[s] = (resto[s] || 0) - fact;
      var falta = fact - (Number(e.sent) || 0);
      if (falta > 0) enviar.push({ itemLinePosition: i, units: falta, sku: s });
      if (falta < 0) avisos.push("STOCK: se envió más de lo facturado: " + s + " (" + (Number(e.sent) || 0) + " enviados, " + fact + " en notas)");
      if (fact < tot) faltan.push([s, tot - fact]);
    });
    envio = enviar.length ? "falta enviar" : "ok";
  }
  var extras = []; for (var s2 in uN) if (!enO[s2]) extras.push([s2, uN[s2]]);
  // Comprobado en el historial de stock (nov 2026): en una nota que sale de un pedido, solo baja del stock lo que el pedido "envía" (albarán W…).
  // Lo que se agrega a la nota y no estaba en el pedido NO baja (NE4262: A612, MT1; NE4256: C251A, C128A). Las notas que salen de presupuestos sí bajan solas.
  if (extras.length && org.tipo === "salesorder" && !org.porEtiqueta) avisos.push("STOCK: no bajaron " + extras.map(function (x) { return x[1] + " " + x[0]; }).join(", ") + " (se agregaron a la nota y no estaban en el pedido)");
  if (faltan.length) avisos.push("Quedó sin facturar: " + faltan.map(function (x) { return x[1] + " " + x[0]; }).join(", "));

  // b) vencimiento: 30 días; 3 si el pedido era de contado
  var notes = String(origen.notes || ""), portal = /Pedido desde Pedidos NTX/.test(notes);
  var dO = (linO.map(function (p) { return Number(p.discount) || 0; }));
  var hayDesc = (Number(origen.discount) || 0) > 0 || dO.some(function (x) { return x > 0; }); var contado = /Pago de contado/i.test(notes) || (hayDesc && !/cr[eé]dito/i.test(notes + " " + String(origen.desc || "")));
  if (!hayDesc && origen.dueDate && Number(origen.dueDate) - Number(origen.date) >= 20 * 86400 && org.tipo === "salesorder") contado = false;
  var dias = contado ? PD.contado : PD.credito, actual = Math.round(((Number(n.dueDate) || Number(n.date)) - Number(n.date)) / 86400);
  var pagada = (Number(n.paymentsPending) || 0) <= 0.01;
  var venc = { dias: dias, actual: actual, fix: null, txt: "ok (" + actual + " días)" };
  if (actual < dias) {
    if (pagada) venc.txt = "pagada (" + actual + " días)";
    else if (Number(n.date) >= desde) { venc.fix = Number(n.date) + dias * 86400; venc.txt = "corregir: " + actual + " → " + dias + " días"; }
    else venc.txt = "vence a " + actual + " días; debía ser " + dias;
  }

  // c) descuento: la nota no puede quedar con menos descuento que el pedido en las mismas piezas
  var gO = Number(origen.discount) || 0, gN = Number(n.discount) || 0, menos = [];
  var dN = {}; linN.forEach(function (p) { dN[pdSku(p)] = Number(p.discount) || 0; });
  linO.forEach(function (p) {
    var s = pdSku(p); if (!(s in dN)) return;
    var fO = (1 - (Number(p.discount) || 0) / 100) * (1 - gO / 100), fN = (1 - dN[s] / 100) * (1 - gN / 100);
    if (fN > fO + 0.0005) menos.push(s + " " + Math.round((1 - fO) * 1000) / 10 + "% → " + Math.round((1 - fN) * 1000) / 10 + "%");
  });
  var desc = { txt: menos.length ? "falta: " + menos.slice(0, 4).join(", ") + (menos.length > 4 ? " y " + (menos.length - 4) + " más" : "") : "ok" };

  // d) nota del vendedor: los códigos que escribió deben estar en la nota
  var texto = pdNotaVendedor(origen), notaV = { txt: "n/a" };
  if (texto) {
    var pide = pdCodigosEnTexto(texto, skus), falta2 = [];
    pide.forEach(function (x) { if (!uN[x.c] || (x.q && uN[x.c] < x.q)) falta2.push((x.q ? x.q + " " : "") + x.c); });
    notaV.txt = !pide.length ? "leer: «" + texto + "»" : falta2.length ? "falta: " + falta2.join(", ") + " · «" + texto + "»" : "ok: «" + texto + "»";
  }
  if (origen.contact === PD.nuevo && n.contact === PD.nuevo) avisos.push("Cliente nuevo: falta crear la ficha y cambiarlo en la nota");

  det = { enviar: enviar, faltan: faltan, extras: extras, dias: dias, actual: actual, contado: contado };
  return { enviar: enviar, envio: envio, venc: venc, desc: desc, notaV: notaV, avisos: avisos, det: det };
}
function pdSku(p) { return String(p.sku || p.name || "").trim().toUpperCase(); }
function pdNotaVendedor(doc) {
  var m = String(doc.notes || "").match(/·\s*Nota:\s*([\s\S]*?)(?:\s*·\s*Ref\s+\S+)?\s*$/);
  if (m && m[1].trim()) return m[1].trim();
  var d = String(doc.desc || ""), m2 = d.match(/📝\s*(?:NOTA DE [^:]*:\s*)?([\s\S]+)$/);
  return m2 ? m2[1].trim() : "";
}
// "10 C251A", "C251A x10", "C251A*10", "agregar MT1" -> [{c, q}]
function pdCodigosEnTexto(t, skus) {
  var out = [], vistos = {}, T = String(t).toUpperCase();
  var re = /(?:(\d{1,3})\s*(?:X|\*|UDS?\.?|UNIDADES|PZAS?|PIEZAS)?\s*)?\b([A-Z]{1,4}\d[A-Z0-9\-]*)\b(?:\s*(?:X|\*)\s*(\d{1,3}))?/g, m;
  while ((m = re.exec(T))) {
    var c = m[2]; if (!skus[c] || vistos[c]) continue;
    vistos[c] = 1; out.push({ c: c, q: Number(m[1] || m[3]) || 0 });
  }
  return out;
}
// Vendedor de un documento: etiqueta -> hoja Pedidos -> texto "Vendedor: X" de las notas (pedidos creados por la tarea vieja o sin enlace). Vacío = Mango.
function pdVendDoc(doc, pt) {
  var v = pdVendDe(doc.tags) || (pt ? String(pt.Vendedor || "") : "");
  if (v && v !== "?") return v;
  var m = String(doc.notes || "").match(/Vendedor:\s*([^·]+?)\s*(?:·|$)/);
  return m ? m[1].trim() : "";
}
// Nombre del cliente nuevo (el contacto de Holded se llama CLIENTE NUEVO; el nombre real viaja en las notas y en la descripción)
function pdNombreNuevo(doc) {
  if (doc.contact !== PD.nuevo) return "";
  var m = String(doc.notes || "").match(/CLIENTE NUEVO:\s*(.+?)\s*(?:\(falta crear|·|$)/) || String(doc.desc || "").match(/CLIENTE NUEVO:\s*([^·]+?)\s*(?:·|$)/);
  return m ? m[1].trim() : "";
}
function pdVendDe(tags) { var t = (tags || []).filter(function (x) { return x === "rm" || VENDEDORES.hasOwnProperty(x); })[0]; return t ? pdNombre(t) : ""; }

/* ---------- 3) bandeja de Mango ---------- */
function pdBandeja(q) {
  if (String(q.k || "") !== ADMIN) return { estado: "no", msg: "No autorizado" };
  var cache = CacheService.getScriptCache(), c = q.f !== "1" ? cgLee("PD_BANDEJA") : null;
  if (c) return c;
  var ahora = Math.floor(Date.now() / 1000), oc = pdOcultos(), skus = pdSkus();
  var sos = pdGet("documents/salesorder?starttmp=" + (ahora - 200 * 86400) + "&endtmp=" + (ahora + 86400));
  var ess = pdGet("documents/estimate?starttmp=" + (ahora - 200 * 86400) + "&endtmp=" + (ahora + 86400));
  var nts = pdGet("documents/invoice?starttmp=" + (ahora - 75 * 86400) + "&endtmp=" + (ahora + 86400));
  var hechoPor = {};                                                                   // id de pedido/presupuesto -> nota que lo factura
  var dgPor = {}; nts.forEach(function (n) { dgPor[String(n.id)] = Number(n.discount) || 0; });   // descuento global real de cada nota (para saber si el ajuste BCV ya está puesto)
  var porNum = {}; sos.concat(ess).forEach(function (x) { porNum[String(x.docNumber || "").toLowerCase()] = x.id; });
  nts.forEach(function (n) {
    var f = n.from || {}; if (f.id) hechoPor[f.id] = n.docNumber;
    (n.tags || []).forEach(function (t) { if (porNum[t]) hechoPor[porNum[t]] = n.docNumber; });
  });
  var hp = pdHoja("Pedidos", PD_COLS), ped = pdFilas(hp, PD_COLS), portalPor = {}, rifAdm = {};
  var todas = PropertiesService.getScriptProperties().getProperties();                 // RIF que Mango subió desde ADMIN
  Object.keys(todas).forEach(function (p) { if (p.indexOf("RIF_ADM") === 0) rifAdm[p.slice(7)] = 1; });
  ped.forEach(function (x) { if (x.docId) portalPor[String(x.docId)] = x; });
  var vista = function (x, tipo) {
    var pt = portalPor[x.id], notes = String(x.notes || "");
    return { id: x.id, num: x.docNumber, tipo: tipo, fecha: Number(x.date), cliente: x.contactName, clienteId: x.contact, vend: pdVendDoc(x, pt), nombreNuevo: pdNombreNuevo(x),
      total: Math.round(Number(x.total) * 100) / 100, tarifa: /TARIFA BCV/.test(notes) ? "bcv" : /Pedido desde Pedidos NTX/.test(notes) ? "usd" : "",
      contado: /Pago de contado/i.test(notes) || (/Descuento \d/.test(notes) && !/cr[eé]dito/i.test(notes)), desc: Number(x.discount) || Math.max.apply(null, [0].concat((x.products || []).map(function (p) { return Number(p.discount) || 0; }))),
      vence: x.dueDate ? Math.round((Number(x.dueDate) - Number(x.date)) / 86400) : 0, nota: pdNotaVendedor(x), nuevo: x.contact === PD.nuevo,
      ff: /FACTURA FISCAL SOLICITADA/.test(notes), ffc: (notes.match(/FACTURA FISCAL SOLICITADA:\s*([^·]+?)\s*(?:·|$)/) || [])[1] || "",
      tel: x.contact === PD.nuevo ? ((notes.match(/Tel:\s*([^·]+?)\s*(?:·|$)/) || [])[1] || "") : "", rif: x.contact === PD.nuevo && (/RIF adjunto/.test(notes) || !!rifAdm[x.id]),
      portal: !!pt || /Pedido desde Pedidos NTX/.test(notes), lineas: (x.products || []).map(function (p) { return [pdSku(p), Number(p.units) || 0, Number(p.price) || 0, Number(p.discount) || 0]; }),
      dias: Math.floor((ahora - Number(x.date)) / 86400) };
  };
  var abiertos = function (lista, tipo) {
    return lista.filter(function (x) { return Number(x.status) === 0 && !hechoPor[x.id] && !oc[x.id]; }).map(function (x) { return vista(x, tipo); })
      .sort(function (a, b) { return a.fecha - b.fecha; });
  };
  var pre = abiertos(ess, "presupuesto");
  pre.forEach(function (p) { p.vencido = p.dias >= PD.presVence; });
  var cola = [], rev = [];
  ped.forEach(function (x) {
    if (oc[String(x.pid)]) return;
    var o = { id: String(x.pid), recibido: Number(x.ts), cliente: String(x.Cliente), vend: String(x.Vendedor), tipo: String(x.Tipo), lineas: String(x["Líneas"]), nota: String(x.Nota), obs: String(x["Observación"]) };
    if (String(x.Estado) === "cola") cola.push(o);
    if (String(x.Estado) === "revisar" && ahora - Number(x.ts) < 30 * 86400) rev.push(o);
  });
  var hr = pdHoja("Revisión notas", PD_REV), hechos = pdFilas(hr, PD_REV).filter(function (f) { return ahora - Number(f.ts) <= (PD.hechosDias + 1) * 86400; }).map(function (f) {
    return { notaId: String(f.notaId), nota: String(f.Nota), origen: String(f.Origen), tipo: String(f.tipo) === "estimate" ? "presupuesto" : "pedido", cliente: String(f.Cliente),
      vend: String(f.Vendedor), total: Number(f.Total) || 0, fecha: Number(f.ts), envio: String(f["Envío"]), venc: String(f.Vencimiento), desc: String(f.Descuento),
      notaV: String(f["Nota del vendedor"]), avisos: String(f.Avisos), visto: String(f.visto || ""), ok: pdTodoOk(f), primera: Number(f.primera) || 0,
      bcv: !!(portalPor[String(f.origenId)] && /bcv/i.test(String(portalPor[String(f.origenId)].Tarifa))), dg: String(f.notaId) in dgPor ? dgPor[String(f.notaId)] : null };
  }).sort(function (a, b) { return b.fecha - a.fecha; });
  var r = { estado: "ok", anu: 1, ahora: ahora, ped: abiertos(sos, "pedido"), pre: pre, cola: cola, rev: rev, hechos: hechos, cfg: { hechosDias: PD.hechosDias, presVence: PD.presVence } };
  cgPon("PD_BANDEJA", r, 420);
  return r;
}
// ?a=bacc&k=ADMIN & h=<id de pedido/presupuesto o pid del portal> & e=ocultar|mostrar|anular (pedido: lo cancela en Holded)   ·   & n=<id de nota> & e=revisado|pendiente
function pdAccion(q) {
  if (String(q.k || "") !== ADMIN) return { estado: "no", msg: "No autorizado" };
  var e = String(q.e || "");
  if (q.h && (e === "ocultar" || e === "mostrar")) {
    var oc = pdOcultos(); if (e === "ocultar") oc[String(q.h)] = Math.floor(Date.now() / 1000); else delete oc[String(q.h)];
    PropertiesService.getScriptProperties().setProperty("PD_OCULTOS", JSON.stringify(oc));
  } else if (q.h && e === "anular") {
    var an = pdAnulaAdm(String(q.h)); if (an.estado !== "ok") return an;
  } else if (q.n && (e === "revisado" || e === "pendiente")) {
    var h = pdHoja("Revisión notas", PD_REV), f = pdFilas(h, PD_REV).filter(function (x) { return String(x.notaId) === String(q.n); })[0];
    if (!f) return { estado: "error", msg: "Nota no encontrada" };
    pdPon(h, PD_REV, f.fila, { "visto": e === "revisado" ? Math.floor(Date.now() / 1000) : "", "Revisado": e === "revisado" ? fecha(new Date().toISOString()) : "" });
  } else return { estado: "error", msg: "Acción no válida" };
  cgBorra("PD_BANDEJA");
  return pdBandeja({ k: q.k, f: "1" });
}
function pdOcultos() {
  var o; try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty("PD_OCULTOS") || "{}"); } catch (e) { o = {}; }
  var lim = Math.floor(Date.now() / 1000) - 120 * 86400; for (var k in o) if (o[k] < lim) delete o[k];
  return o;
}

/* ---------- 3) foto del RIF de un cliente nuevo (25 nov 2026) ---------- */
// Llega por POST {a:"rif", cod, d, x:{id, cn}, tipo, b64}; doPost (cobranzas_apps_script.gs) la pasa aquí. La foto ya viene reducida por el teléfono.
// Se guarda en Drive («RIF clientes nuevos NTX») y se adjunta al pedido o presupuesto en Holded (V1: POST documents/<tipo>/<id>/attach, probado el 25 nov 2026).
// El pedido (GET ?p=) y la foto (POST) llegan por caminos distintos y en cualquier orden: la propiedad RIF_<id del portal> guarda
// {f: archivo de Drive, cn, tag, t, doc, tipo, ok, av} hasta que la foto queda adjunta; pdCiclo reintenta lo pendiente.
function pdRif(b) {
  var tag = vendedorDe(b); if (!tag) return { estado: "no", msg: "Dispositivo o código no autorizado" };
  var tipo = String(b.tipo || ""), ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[tipo];
  if (!ext) return { estado: "error", msg: "Solo se aceptan fotos o PDF" };
  var x = b.x || {}, pid = String(x.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  // Desde ADMIN (2 dic 2026): Mango sube el RIF de un cliente nuevo directo al pedido/presupuesto que ya está en Holded (x.doc, x.dt).
  var adm = String(b.k || "") === ADMIN && /^[a-f0-9]{24}$/.test(String(x.doc || "")) && (x.dt === "salesorder" || x.dt === "estimate");
  if (adm) pid = "ADM" + x.doc;
  if (pid.length < 10) return { estado: "error", msg: "Falta el pedido" };
  var bytes = Utilities.base64Decode(String(b.b64 || ""));
  if (bytes.length < 200 || bytes.length > 6 * 1024 * 1024) return { estado: "error", msg: "La foto está vacía o pesa más de 6 MB" };
  var props = PropertiesService.getScriptProperties(), lock = LockService.getScriptLock(), info = null;
  lock.waitLock(25000);
  try {
    if (props.getProperty("RIF_" + pid) && !adm) return { estado: "ok", repetido: true };   // ADMIN puede cambiar la foto
    var cn = String(x.cn || "").trim().slice(0, 60) || "cliente nuevo";
    var nombre = "RIF_" + cn.replace(/[^\wÁÉÍÓÚÑáéíóúñ .-]/g, "") + "_" + pdNombre(tag) + "_" + Utilities.formatDate(new Date(), "America/Caracas", "yyyy-MM-dd_HHmm") + "." + ext;
    var arch = pdRifCarpeta().createFile(Utilities.newBlob(bytes, tipo, nombre));
    info = { f: arch.getId(), cn: cn, tag: tag, t: Math.floor(Date.now() / 1000), ok: 0 };
    var fila = pdFilas(pdHoja("Pedidos", PD_COLS), PD_COLS).filter(function (r) { return String(r.pid) === pid; })[0];
    if (adm) { info.doc = String(x.doc); info.tipo = x.dt; }
    else if (fila && fila.docId) { info.doc = String(fila.docId); info.tipo = String(fila.Tipo) === "presupuesto" ? "estimate" : "salesorder"; }
    props.setProperty("RIF_" + pid, JSON.stringify(info));
  } finally { lock.releaseLock(); }
  var pegado = info.doc ? pdRifAdjuntar(pid, info) : false;
  if (adm) { try { cgBorra("PD_BANDEJA"); } catch (e) {} return { estado: "ok", adjunto: pegado }; }
  return { estado: "ok" };
}
// Recién creado el documento en Holded (pdProcesar): si la foto ya llegó, se adjunta en el acto. Devuelve el texto para la observación.
function pdRifDoc(pid, tipo, docId) {
  var props = PropertiesService.getScriptProperties(), raw = props.getProperty("RIF_" + pid); if (!raw) return "";
  var info = JSON.parse(raw); info.doc = docId; info.tipo = tipo; props.setProperty("RIF_" + pid, JSON.stringify(info));
  return pdRifAdjuntar(pid, info) ? "RIF adjunto en Holded." : "RIF: se adjunta en unos minutos.";
}
// Sube la foto de Drive al documento de Holded. true si quedó adjunta.
function pdRifAdjuntar(pid, info) {
  var k = PropertiesService.getScriptProperties().getProperty("HOLDED_KEY"); if (!k || !info.doc) return false;
  var cod = 0;
  try {
    if (typeof medCuenta === "function") medCuenta("post", "documents/" + info.tipo + "/#/attach");
    cod = UrlFetchApp.fetch("https://api.holded.com/api/invoicing/v1/documents/" + info.tipo + "/" + info.doc + "/attach",
      { method: "post", headers: { key: k }, payload: { file: DriveApp.getFileById(info.f).getBlob() }, muteHttpExceptions: true }).getResponseCode();
  } catch (e) {}
  if (cod !== 200 && cod !== 201) return false;
  info.ok = 1; PropertiesService.getScriptProperties().setProperty("RIF_" + pid, JSON.stringify(info));
  return true;
}
// En pdCiclo: fotos que llegaron antes que el documento o que Holded no aceptó a la primera.
// Si el pedido quedó en «revisar» (no se creó en Holded) o nunca llegó, avisa a Mango una vez con el enlace de Drive.
function pdRifPendientes() {
  var props = PropertiesService.getScriptProperties(), todas = props.getProperties(), ahora = Math.floor(Date.now() / 1000), filas = null, n = 0;
  Object.keys(todas).forEach(function (p) {
    if (p.indexOf("RIF_") !== 0) return;
    var pid = p.slice(4), info; try { info = JSON.parse(todas[p]); } catch (e) { return; }
    if (info.ok || info.av) { if (ahora - info.t > 30 * 86400) props.deleteProperty(p); return; }
    if (!filas) filas = pdFilas(pdHoja("Pedidos", PD_COLS), PD_COLS);
    var r = filas.filter(function (x) { return String(x.pid) === pid; })[0];
    if (!info.doc && r && r.docId) { info.doc = String(r.docId); info.tipo = String(r.Tipo) === "presupuesto" ? "estimate" : "salesorder"; props.setProperty(p, JSON.stringify(info)); }
    if (info.doc) { if (pdRifAdjuntar(pid, info)) n++; return; }
    var revisar = r && String(r.Estado) === "revisar" && ahora - info.t > 600, perdido = !r && ahora - info.t > 86400;
    if (revisar || perdido) {
      try {
        MailApp.sendEmail(destinatarios(), "Portal NTX: RIF de cliente nuevo · " + info.cn,
          "Llegó la foto del RIF de " + info.cn + " (vendedor: " + pdNombre(info.tag) + "), pero " +
          (revisar ? "su pedido no se creó en Holded (quedó para revisar: " + String(r["Observación"] || "") + ")." : "no llegó ningún pedido de ese cliente.") +
          "\n\nVer la foto: " + DriveApp.getFileById(info.f).getUrl() + "\n\nTambién está en Drive, en la carpeta «RIF clientes nuevos NTX».");
      } catch (e) {}
      info.av = 1; props.setProperty(p, JSON.stringify(info));
    }
  });
  return n + " RIF adjuntados";
}
/* ---------- 4) factura fiscal pedida con el pedido (2 dic 2026) ---------- */
// El vendedor marca «Pedir factura fiscal» en un pedido BCV. Al crear el documento queda la propiedad FF_<id del pedido>.
// Cuando sale la nota de ese pedido (enlace «from» o etiqueta so######/e######), se crea sola la solicitud en «Solicitudes factura»,
// igual que si el vendedor la hubiera pedido desde Cobranzas: Mango la ve en ADMIN › Facturas y el vendedor la ve en su nota.
function pdFacturasPedidas() {
  var props = PropertiesService.getScriptProperties(), todas = props.getProperties(), pend = {}, porNum = {}, ahora = Math.floor(Date.now() / 1000), desde = ahora, n = 0;
  Object.keys(todas).forEach(function (p) {
    if (p.indexOf("FF_") !== 0) return;
    var i; try { i = JSON.parse(todas[p]); } catch (e) { props.deleteProperty(p); return; }
    if (ahora - Number(i.t) > 90 * 86400) { props.deleteProperty(p); return; }       // nunca se convirtió en nota
    var id = p.slice(3); pend[id] = i; porNum[String(i.num || "").toLowerCase()] = id; desde = Math.min(desde, Number(i.t) || ahora);
  });
  if (!Object.keys(pend).length) return "sin facturas pedidas";
  pdGet("documents/invoice?starttmp=" + (desde - 86400) + "&endtmp=" + (ahora + 86400)).forEach(function (nt) {
    var f = nt.from || {}, id = f.id && pend[f.id] ? f.id : "";
    if (!id) (nt.tags || []).forEach(function (t) { if (porNum[t] && pend[porNum[t]]) id = porNum[t]; });
    if (!id) return;
    pdSolicitudFactura(nt, pend[id]); props.deleteProperty("FF_" + id); delete pend[id]; n++;
  });
  return n + " solicitudes de factura creadas";
}
function pdSolicitudFactura(nt, i) {
  var lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    var h = fcHoja("Solicitudes factura", FC_SOL);
    if (fcFilas(h, FC_SOL).some(function (o) { return o.notaId === nt.id; })) return;    // ya la había pedido el vendedor
    var ya = fcDeTags(nt.tags), ahora = new Date();
    h.appendRow(fcFila(FC_SOL, { "Fecha": fecha(ahora.toISOString()), "Vendedor": pdNombre(i.tag), "Cliente": fcTxt(nt.contactName, 120), "Nota": String(nt.docNumber || ""),
      "Comentarios": fcTxt("Pedida junto con el pedido " + (i.num || "") + (i.cm ? ". " + i.cm : ""), 600), "Estado": ya ? "emitida" : "pendiente", "Factura": ya ? ya[0] : "",
      "Atendida el": ya ? fecha(ahora.toISOString()) : "", "ts": Math.floor(ahora.getTime() / 1000), "tag": i.tag || "", "notaId": nt.id, "uid": Utilities.getUuid().slice(0, 13) }));
  } finally { lock.releaseLock(); }
}

function pdRifCarpeta() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty("PD_RIF_DIR");
  if (id) try { return DriveApp.getFolderById(id); } catch (e) {}
  var c = DriveApp.createFolder("RIF clientes nuevos NTX"); props.setProperty("PD_RIF_DIR", c.getId()); return c;
}

/* ---------- Holded, productos y hojas ---------- */
function pdHttp(metodo, ruta, cuerpo) {
  var k = PropertiesService.getScriptProperties().getProperty("HOLDED_KEY");
  if (!k) throw new Error("Falta la propiedad HOLDED_KEY");
  var op = { method: metodo, headers: { key: k, Accept: "application/json" }, muteHttpExceptions: true };
  if (cuerpo != null) { op.contentType = "application/json"; op.payload = JSON.stringify(cuerpo); }
  for (var i = 0; i < 3; i++) {
    var r, cod;
    if (typeof medCuenta === "function") medCuenta(metodo, ruta);
    try { r = UrlFetchApp.fetch("https://api.holded.com/api/invoicing/v1/" + ruta, op); cod = r.getResponseCode(); } catch (e) { cod = 0; }
    if (cod === 429 || cod >= 500 || cod === 0) { if (metodo === "get" && i < 2) { Utilities.sleep(3000); continue; } }
    var datos = null; try { datos = r ? JSON.parse(r.getContentText() || "null") : null; } catch (e2) { datos = r ? r.getContentText().slice(0, 300) : null; }
    return { codigo: cod, datos: datos };
  }
}
function pdGet(ruta) { var r = pdHttp("get", ruta); if (r.codigo !== 200) throw pdTemporal(r); return r.datos; }
function pdTemporal(r) { var e = new Error("Holded respondió " + r.codigo); e.temporal = r.codigo === 0 || r.codigo === 429 || r.codigo >= 500; e.codigo = r.codigo; return e; }
/* Productos de Holded (precio, stock, etiqueta). Copia de 30 min en memoria: la leen el ranking de demanda, las notas y los despachos. Quien necesite el stock
   al segundo (crear un pedido, registrar una devolución) llama pdProductos(true). */
function pdProductos(fresco) {
  if (!fresco) { var cp = cgLee("PD_PROD"); if (cp) return cp; }
  var idx = pdProductosHolded();
  cgPon("PD_PROD", idx, 1800);
  return idx;
}
function pdProductosHolded() {
  var idx = {}, skus = {};
  for (var pg = 1; pg < 20; pg++) {
    var l = pdGet("products?page=" + pg); if (!l || !l.length) break;
    l.forEach(function (p) {
      var s = String(p.sku || "").trim().toUpperCase(); if (!s) return;
      var bcv = (p.rates || []).filter(function (r) { return r.id === PD.bcv; })[0];
      idx[s] = { id: p.id, desc: p.desc || "", usd: Number(p.price) || 0, bcv: bcv ? Number(bcv.subtotal) || 0 : 0, stock: Number(p.stock) || 0,
        con: (p.tags || []).some(function (t) { return String(t).toUpperCase() === "CONECTORES"; }) };
      skus[s] = 1;
    });
  }
  try { CacheService.getScriptCache().put("PD_SKUS", JSON.stringify(skus), 21600); } catch (e) {}
  return idx;
}
function pdSkus() { var c = CacheService.getScriptCache().get("PD_SKUS"); if (c) return JSON.parse(c); var s = {}; var i = pdProductos(); for (var k in i) s[k] = 1; return s; }
function pdHoja(nombre, cols) {
  var libro = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("COB_HOJA") || ""), h = libro.getSheetByName(nombre);
  if (!h) {
    h = libro.insertSheet(nombre); h.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight("bold"); h.setFrozenRows(1);
    h.getRange(1, cols.indexOf("ts") + 1, h.getMaxRows(), cols.length - cols.indexOf("ts")).setNumberFormat("@");
    h.hideColumns(cols.indexOf("ts") + 1, cols.length - cols.indexOf("ts"));
  }
  return h;
}
function pdFilas(h, cols) {
  var v = h.getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) { var o = { fila: i + 1 }; cols.forEach(function (c, k) { o[c] = v[i][k]; }); out.push(o); }
  return out;
}
function pdPon(h, cols, fila, vals) { for (var k in vals) if (cols.indexOf(k) >= 0) h.getRange(fila, cols.indexOf(k) + 1).setValue(vals[k]); }
function pdFila(cols, vals) { return cols.map(function (c) { var v = vals.hasOwnProperty(c) ? vals[c] : ""; return typeof v === "string" ? v.replace(/^[=+@-]/, "'$&") : v; }); }

/* ---------- instalación ---------- */
// Ejecutar UNA vez desde el editor. Se puede repetir sin dañar nada.
function pdInstalar() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("HOLDED_KEY") || !props.getProperty("COB_HOJA")) throw new Error("Primero tiene que estar instalado cobranzas (HOLDED_KEY y COB_HOJA)");
  pdHoja("Pedidos", PD_COLS); pdHoja("Revisión notas", PD_REV);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "pdCiclo") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("pdCiclo").timeBased().everyMinutes(10).create();
  var n = Object.keys(pdProductos()).length, prueba = pdRevisarNotas(true);
  var txt = "Pedidos directo a Holded quedó instalado.\n\nProductos leídos de Holded: " + n + "\nNotas recientes que salieron de pedidos o presupuestos: " + prueba.length + "\n\n" +
    prueba.map(function (v) { return v["Nota"] + " (de " + v["Origen"] + ", " + v["Cliente"] + "): envío " + v["Envío"] + " · vencimiento " + v["Vencimiento"] + " · descuento " + v["Descuento"] +
      (v["Avisos"] ? " · " + v["Avisos"] : ""); }).join("\n") +
    "\n\nDesde ahora los pedidos del portal entran solos a Holded y estas notas se revisan cada 10 minutos.";
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Portal NTX: pedidos directo a Holded instalado", txt);
  return txt;
}
