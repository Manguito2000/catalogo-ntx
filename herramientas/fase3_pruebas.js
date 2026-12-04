// Pruebas de fase3_apps_script.gs con el receptor real (receptor, pedidos, cobranzas, acceso) y Holded + Google simulados.
// node herramientas/fase3_pruebas.js
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const props = { HOLDED_KEY: "CLAVE", COB_HOJA: "LIBRO" }, cache = {}, correos = [], llamadas = [];
const sbytes = buf => Array.from(buf, x => (x > 127 ? x - 256 : x));
// ---- hoja de cálculo en memoria ----
const hojas = {};
const hoja = nombre => { const filas = []; const h = {
  getRange: (f, c, nf, nc) => ({ setValues: v => { v.forEach((r, i) => { filas[f - 1 + i] = r.slice(); }); return h.getRange(f, c); }, setFontWeight(){ return this; }, setNumberFormat(){ return this; },
    setValue: x => { filas[f - 1][c - 1] = x; } }),
  setFrozenRows(){}, hideColumns(){}, getMaxRows: () => 1000, appendRow: r => filas.push(r.slice()), getDataRange: () => ({ getValues: () => filas.map(r => r.slice()) }), filas };
  return h; };
// ---- Holded simulado ----
const H = {
  so: { id: "a1".repeat(12), docNumber: "SO260200", status: 0, contact: "c1", contactName: "ELECTRIASIA", date: 1796000000, dueDate: 1796000000 + 30 * 86400, total: 100, notes: "Pedido desde Pedidos NTX · TARIFA BCV",
        products: [{ sku: "MT1", units: 2, price: 50, discount: 0 }] },
  inv: [], prods: [{ id: "p1", sku: "MT1", price: 40, stock: 5, rates: [{ id: "6a230ac4aac0c5474e02901d", subtotal: 50 }], tags: ["MOTORES"] },
                   { id: "p2", sku: "C100", price: 2, stock: 8, rates: [], tags: ["CONECTORES"] }],
  v2: 201, auth: "Bearer CLAVE"
};
const resp = (cod, d) => ({ getResponseCode: () => cod, getContentText: () => JSON.stringify(d) });
const fetch = (url, o) => {
  llamadas.push({ url, m: (o && o.method) || "get", body: o && o.payload ? JSON.parse(o.payload) : null, h: o && o.headers });
  if (/config\.json/.test(url)) return resp(200, { descuento_bcv: 15 });
  const v2 = url.match(/\/api\/v2\/(.*)$/);
  if (v2) {
    if ((o.headers.Authorization || "key " + o.headers.key) !== H.auth && o.headers.key !== H.auth) return resp(401, { message: "no" });
    if (v2[1].startsWith("invoices")) return resp(200, []);
    if (v2[1] === "documents/convert") {
      if (H.v2 !== 201) return resp(H.v2, { message: "conversion not supported" });
      const b = JSON.parse(o.payload), n = { id: "b2".repeat(12), docNumber: "NE4300", contact: H.so.contact, contactName: H.so.contactName, date: 1796100000, dueDate: 1796100000 + 30 * 86400,
        total: H.so.total, discount: 0, tags: [], desc: "", paymentsTotal: 0, products: H.so.products.map(p => ({ ...p })), from: { id: b.source_id, docType: "salesorder" } };
      H.inv.push(n); H.ultimoConvert = b; return resp(201, { id: n.id });
    }
  }
  const r = url.replace("https://api.holded.com/api/invoicing/v1/", "").split("?")[0], m = (o && o.method) || "get";
  if (r === "documents/salesorder/" + H.so.id) return resp(200, H.so);
  if (r === "documents/salesorder") return resp(200, [H.so]);
  if (r === "documents/estimate") return resp(200, []);
  if (r === "documents/invoice" && m === "get") return resp(200, H.inv);
  if (r.startsWith("products")) return resp(200, /page=1\b/.test(url) ? H.prods : []);
  const mi = r.match(/^documents\/invoice\/([a-z0-9]+)(\/pdf|\/shippeditems)?$/);
  if (mi) { const n = H.inv.find(x => x.id === mi[1]); if (!n) return resp(404, {});
    if (mi[2] === "/pdf") return resp(200, { status: 1, data: "JVBERi0xLjQK" });
    if (m === "put") { const b = JSON.parse(o.payload); if (H.putMal) b.discount = 0; Object.assign(n, b); if ("discount" in b) n.total = Math.round(H.so.total * (1 - (b.discount || 0) / 100) * 100) / 100; return resp(200, { status: 1 }); }
    return resp(200, n); }
  if (/shippeditems/.test(r)) return resp(200, H.so.products.map(p => ({ sku: p.sku, sent: 0 })));
  if (/shipbylines/.test(r)) return resp(200, { status: 1 });
  return resp(404, {});
};
const ctx = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; }, getProperties: () => ({ ...props }) }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock(){}, tryLock(){ return true; }, releaseLock(){} }) },
  SpreadsheetApp: { openById: () => ({ getSheetByName: n => hojas[n] || null, insertSheet: n => (hojas[n] = hoja(n)) }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" }, sleep(){},
    computeDigest: (a, s) => sbytes(crypto.createHash("sha256").update(String(s), "utf8").digest()),
    base64DecodeWebSafe: s => sbytes(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64")),
    newBlob: b => ({ getDataAsString: () => Buffer.from(b.map(x => x & 255)).toString("utf8") }),
    formatDate: (d, tz, f) => f === "yyyy-MM-dd" ? new Date(d).toISOString().slice(0, 10) : new Date(d).toISOString().slice(0, 16)
  },
  MailApp: { sendEmail: (to, asunto, cuerpo) => correos.push({ asunto, cuerpo }) },
  Session: { getEffectiveUser: () => ({ getEmail: () => "mango@ejemplo.com" }) },
  ScriptApp: { getService: () => ({ getUrl: () => "https://script.google.com/macros/s/X/exec" }) },
  HtmlService: { createHtmlOutput: s => ({ s, setTitle(){ return this; }, setXFrameOptionsMode(){ return this; } }), XFrameOptionsMode: { DEFAULT: 1 } },
  ContentService: { createTextOutput: s => ({ s, setMimeType(){ return this; } }), MimeType: { JSON: 1 } },
  UrlFetchApp: { fetch }, Logger: { log(){} }, console,
  avClaves: () => ({ pub: "BPUBLICA", d: [1] }), avJwt: () => "JWT"
};
vm.createContext(ctx);
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const V = { elias: { nombre: "Elías", h: sha("ELIASAAAABBBBCCCC"), s: "S1" } };
const lee = f => fs.readFileSync(path.join(__dirname, f), "utf8");
vm.runInContext([lee("receptor_apps_script.gs").replace("__VENDEDORES__", JSON.stringify(V)).replace('"__ADMIN__"', '"ADM"'), lee("cobranzas_apps_script.gs"), lee("pedidos_apps_script.gs"), lee("acceso_apps_script.gs"), lee("fase3_apps_script.gs")].join("\n"), ctx, { filename: "receptor" });
let bien = 0, mal = 0;
const ok = (c, t) => { c ? bien++ : (mal++, console.log("MAL:", t)); };
const R = q => JSON.parse(ctx.pdRuta(q).s);

// --- llave ---
ok(R({ a: "f3conv", k: "MALA", id: H.so.id }).estado === "no", "sin la llave de administración no convierte");
// --- stock insuficiente ---
H.prods[0].stock = 1; let r = R({ a: "f3conv", k: "ADM", id: H.so.id });
ok(r.estado === "stock" && /MT1: pide 2 y hay 1/.test(r.msg) && !H.inv.length, "sin stock no convierte y dice cuánto falta: " + r.msg);
H.prods[0].stock = 5;
// --- Holded v2 no acepta la conversión ---
H.v2 = 422; r = R({ a: "f3conv", k: "ADM", id: H.so.id });
ok(r.estado === "error" && /422/.test(r.msg) && !H.inv.length, "si Holded no convierte, avisa y no crea nada: " + r.msg); H.v2 = 201;
// --- conversión buena (la clave entra como key en v2) ---
H.auth = "CLAVE"; llamadas.length = 0; r = R({ a: "f3conv", k: "ADM", id: H.so.id });
ok(r.estado === "ok" && r.nota === "NE4300" && r.total === 100 && r.bcv === true && !r.avisos.length, "convierte el pedido en la nota NE4300: " + JSON.stringify(r));
ok(H.ultimoConvert.source_type === "salesorder" && H.ultimoConvert.target_type === "invoice" && H.ultimoConvert.source_id === H.so.id, "usa «convert» de Holded (queda enlazada al pedido)");
ok(Math.round((Date.parse(H.ultimoConvert.due_date) - Date.parse(H.ultimoConvert.date)) / 864e5) === 30, "vence a 30 días (crédito)");
ok(llamadas.some(c => /\/api\/v2\//.test(c.url) && c.h.Authorization) && llamadas.some(c => /\/api\/v2\//.test(c.url) && c.h.key), "prueba la clave como Bearer y luego como key");
ok(llamadas.some(c => /shipbylines/.test(c.url)), "después corre la revisión de notas: envía el pedido para que baje el stock");
// --- no convierte dos veces ---
r = R({ a: "f3conv", k: "ADM", id: H.so.id }); ok(r.estado === "ya" && r.nota === "NE4300", "un pedido que ya tiene nota no se vuelve a convertir");
// --- PDF ---
r = R({ a: "f3pdf", k: "ADM", id: H.inv[0].id }); ok(r.estado === "ok" && r.pdf === "JVBERi0xLjQK", "entrega el PDF de la nota");
// --- descuento BCV ---
H.putMal = true; r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id }); ok(r.estado === "error" && /descuento quedó en 0/.test(r.msg), "si Holded no guarda el descuento, lo dice: " + r.msg); H.putMal = false;
H.inv[0].discount = 0; H.inv[0].total = 100; llamadas.length = 0;
r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id });
ok(r.estado === "ok" && r.antes === 100 && r.total === 85 && r.pct === 15, "aplica el 15 % BCV y la nota queda en $85: " + JSON.stringify(r));
const put = llamadas.find(c => c.m === "put"); ok(put && put.body.discount === 15 && put.body.date && put.body.dueDate && Array.isArray(put.body.tags), "el cambio lleva fecha, vencimiento y etiquetas (no se pierden)");
r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id }); ok(r.estado === "ya", "no aplica el descuento dos veces");
H.inv[0].discount = 0; H.inv[0].paymentsTotal = 10; r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id }); ok(r.estado === "error" && /pagos/.test(r.msg), "con pagos registrados no lo toca");
H.inv[0].paymentsTotal = 0; H.so.notes = "Pedido desde Pedidos NTX"; H.inv[0].products[0].price = 40; r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id });
ok(r.estado === "error" && /no es de tarifa BCV/.test(r.msg), "a una nota en USD no le pone descuento BCV");
// --- contado: vence a 3 días ---
H.inv.length = 0; H.so.notes = "Pedido desde Pedidos NTX · Pago de contado 15%"; H.so.products[0].discount = 15; R({ a: "f3conv", k: "ADM", id: H.so.id });
ok(Math.round((Date.parse(H.ultimoConvert.due_date) - Date.parse(H.ultimoConvert.date)) / 864e5) === 3, "pedido de contado: la nota vence a 3 días");
// --- cliente nuevo y conectores ---
H.inv.length = 0; H.so.contact = "6af59ce1fe2e564cd90b25b4"; ok(/CLIENTE NUEVO/.test(R({ a: "f3conv", k: "ADM", id: H.so.id }).msg), "pedido de CLIENTE NUEVO no se convierte");
H.so.contact = "c1"; H.so.products = [{ sku: "C100", units: 4, price: 2 }]; r = R({ a: "f3conv", k: "ADM", id: H.so.id });
ok(r.estado === "stock" && /C100: quedan 8/.test(r.msg), "conector con 8 o menos cuenta como sin stock");

// --- equipo ---
props.EST_elias = JSON.stringify({ disp: [{ id: "D".repeat(24), et: "iPhone · Safari · ícono", alta: "2026-12-01" }] });
props.REQ_abc123 = JSON.stringify({ tag: "elias", d: "E".repeat(24), et: "iPhone · Safari", fecha: "2026-12-04" }); props["PEND_elias_" + "E".repeat(24)] = "abc123";
r = R({ a: "f3eq", k: "ADM" }); const e0 = r.v[0];
ok(r.estado === "ok" && e0.n === "Elías" && e0.disp.length === 1 && e0.pend.length === 1 && e0.pend[0].r === "abc123", "equipo: dispositivos y solicitudes por aprobar");
r = R({ a: "f3eqa", k: "ADM", acc: "agregar", r: "abc123" }); ok(/Aprobado/.test(r.msg) && r.v[0].disp.length === 2 && !r.v[0].pend.length, "aprobar como adicional desde la app: " + r.msg);
r = R({ a: "f3eqa", k: "ADM", acc: "quitar", tag: "elias", d: "D".repeat(24) }); ok(r.v[0].disp.length === 1 && /quitado/.test(r.msg), "quitar un dispositivo");
r = R({ a: "f3eqa", k: "ADM", acc: "bloquear", tag: "elias" }); ok(r.v[0].bloq === true, "bloquear a un vendedor");
R({ a: "f3eqa", k: "ADM", acc: "desbloquear", tag: "elias" });

// --- entregas de efectivo ---
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const vend = { cod: "ELIAS-AAAA-BBBB-CCCC", d: "E".repeat(24) };
const ent = { id: "ent1", items: [{ c: "cob1", rec: "E-0001", cn: "ELECTRIASIA", nn: "NE4180", ef: 100 }, { c: "cob2", rec: "E-0002", cn: "LA 5", nn: "NE4181", ef: 20.5 }], total: 120.5 };
ok(R({ a: "f3ent", cod: "MALO", d: "X".repeat(20), x: b64(ent) }).estado === "no", "entrega: sin código válido no entra");
ok(R({ a: "f3ent", ...vend, x: b64({ ...ent, total: 99 }) }).estado === "error", "entrega: el total tiene que cuadrar");
r = R({ a: "f3ent", ...vend, x: b64(ent) }); ok(r.estado === "ok" && r.ent.total === 120.5 && r.ent.est === "pendiente", "el vendedor arma la entrega de $120,50");
r = R({ a: "f3ent", ...vend, x: b64(ent) }); ok(r.estado === "ok" && hojas["Entregas efectivo"].filas.length === 2, "reintentar la misma entrega no la duplica");
r = R({ a: "f3ent", ...vend, x: b64({ id: "ent2", items: [ent.items[0]], total: 100 }) }); ok(r.estado === "error" && /E-0001/.test(r.msg), "un cobro no puede ir en dos entregas");
r = R({ a: "f3ents", ...vend }); ok(r.ent.length === 1 && r.ent[0].items.length === 2, "el vendedor ve sus entregas");
r = R({ a: "f3enta", k: "ADM" }); ok(r.ent.length === 1 && r.ent[0].ven === "Elías", "administración ve la entrega pendiente");
r = R({ a: "f3entok", k: "ADM", id: "ent1", m: "100", n: "faltaron 20,50" }); ok(r.ent[0].est === "diferencia" && r.ent[0].rec === 100 && r.ent[0].nota === "faltaron 20,50", "recibir otro monto la marca con diferencia");
ok(R({ a: "f3ents", ...vend }).ent[0].est === "diferencia", "el vendedor ve lo que recibió administración");
console.log(bien + " bien, " + mal + " mal");
process.exit(mal ? 1 : 0);
