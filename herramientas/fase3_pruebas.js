// Pruebas de fase3_apps_script.gs con el receptor real (receptor, pedidos, cobranzas, acceso) y Holded + Google simulados.
// node herramientas/fase3_pruebas.js
const v2sim = require("./pruebas_pagina/holded_v2.js"); const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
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
  contactos: [], inv: [], prods: [{ id: "p1", sku: "MT1", price: 40, stock: 5, rates: [{ id: "6a230ac4aac0c5474e02901d", subtotal: 50 }], tags: ["MOTORES"] },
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
    if (v2[1] === "contacts" && o.method === "post") { if (H.contactoMal) return resp(422, { message: "invalid" }); const b = JSON.parse(o.payload), c = { id: "c9".repeat(12), ...b }; H.contactos.push(c); H.ultimoContacto = b; return resp(201, { id: c.id }); }
    if (/^invoices\/[a-z0-9]+$/.test(v2[1])) { const nv = H.inv.find(x => x.id === v2[1].split("/")[1]);
      if (nv && o.method !== "put") { const g = v2sim({ notas: { [nv.id]: nv }, puts: [] }, {})("get", v2[1]); return resp(200, { data: Object.assign(g.datos, { body: H.cuerpoV2 || "" }) }); }
      if (nv && JSON.parse(o.payload).items) { const b = JSON.parse(o.payload); if (H.itemsRechaza && !H.yaRevierte) { H.yaRevierte = true; return resp(500, {}); }
        v2sim({ notas: { [nv.id]: nv }, puts: [] }, { itemsRompe: H.itemsPrecio && b.items.length < 2 })("put", v2[1], b); return resp(200, {}); }
      if (o.method === "put") { H.cuerpoV2 = JSON.parse(o.payload).body; return resp(200, {}); } return resp(200, { data: { body: H.cuerpoV2 || "" } }); }
    if (v2[1].startsWith("invoices")) return resp(200, []);
    if (v2[1] === "documents/convert") {
      if (H.v2 !== 201) return resp(H.v2, { message: "conversion not supported" });
      const b = JSON.parse(o.payload); H.ultimoDraft = b.draft; const n = { id: "b2".repeat(12), docNumber: "NE4300", contact: H.so.contact, contactName: H.so.contactName, date: 1796100000, dueDate: 1796100000 + 30 * 86400,
        total: H.so.total, discount: 0, tags: [], desc: "", paymentsTotal: 0, products: H.so.products.map(p => ({ ...p })), from: { id: b.source_id, docType: "salesorder" } };
      H.inv.push(n); H.ultimoConvert = b; return resp(201, { id: n.id });
    }
  }
  const r = url.replace("https://api.holded.com/api/invoicing/v1/", "").split("?")[0], m = (o && o.method) || "get";
  const mc = r.match(/^contacts\/([a-z0-9]+)$/); if (mc) { const c = H.contactos.find(x => x.id === mc[1]); return c ? resp(200, c) : resp(404, {}); }
  if (r === "documents/salesorder/" + H.so.id && m === "put") { const b = JSON.parse(o.payload); H.ultimoPutSo = b; if (H.soIgnora) return resp(200, { status: 1 }); if ("contactId" in b) H.so.contact = b.contactId; if (H.soMal) { H.so.notes = ""; H.soMal = false; } else if ("notes" in b) H.so.notes = b.notes; return resp(200, { status: 1 }); }
  if (r === "documents/salesorder/" + H.so.id) return resp(200, H.so);
  if (r === "documents/salesorder") return resp(200, [H.so]);
  if (r === "documents/estimate") return resp(200, []);
  if (r === "documents/invoice" && m === "get") return resp(200, H.inv);
  if (r.startsWith("products")) return resp(200, /page=1\b/.test(url) ? H.prods : []);
  const mi = r.match(/^documents\/invoice\/([a-z0-9]+)(\/pdf|\/shippeditems)?$/);
  if (mi) { const n = H.inv.find(x => x.id === mi[1]); if (!n) return resp(404, {});
    if (mi[2] === "/pdf") return resp(200, { status: 1, data: "JVBERi0xLjQK" });
    if (m === "delete") { H.inv.splice(H.inv.indexOf(n), 1); H.borrados = (H.borrados || 0) + 1; return resp(200, { status: 1 }); }
    if (m === "put" && JSON.parse(o.payload).items) { const b = JSON.parse(o.payload); if (H.itemsRechaza && !H.yaRevierte) { H.yaRevierte = true; return resp(500, {}); }
      n.products = b.items.map(i => ({ name: i.name, desc: i.desc, sku: i.sku, units: i.units, price: H.itemsPrecio && b.items.length < 2 ? i.subtotal + 1 : i.subtotal, discount: i.discount, tax: i.tax, productId: i.productId }));
      ["date", "dueDate", "desc", "tags", "discount"].forEach(k => { if (k in b) n[k] = b[k]; }); n.total = Math.round(n.products.reduce((t, l) => t + l.units * l.price * (1 - l.discount / 100), 0) * (1 - (n.discount || 0) / 100) * 100) / 100; return resp(200, { status: 1 }); }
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
vm.runInContext([lee("receptor_apps_script.gs").replace("__VENDEDORES__", JSON.stringify(V)).replace('"__ADMIN__"', '"ADM"'), lee("cobranzas_apps_script.gs"), lee("pedidos_apps_script.gs"), lee("acceso_apps_script.gs"), lee("fase4_apps_script.gs"), lee("fase3_apps_script.gs")].join("\n"), ctx, { filename: "receptor" });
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
H.inv[0].discount = 0; H.inv[0].total = 100; H.inv[0].paymentsTotal = 90; r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id }); ok(r.estado === "error" && /pagos/.test(r.msg) && H.inv[0].discount === 0, "si lo pagado pasa del total con el ajuste, no lo toca");
H.inv[0].paymentsTotal = 85; r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id }); ok(r.estado === "ok" && r.total === 85 && H.inv[0].paymentsTotal === 85, "con el pago justo (NE4263) sí lo aplica"); H.inv[0].discount = 0; H.inv[0].total = 100;
H.inv[0].paymentsTotal = 0; H.so.notes = "Pedido desde Pedidos NTX"; H.inv[0].products[0].price = 40; r = R({ a: "f3bcv", k: "ADM", id: H.inv[0].id });
ok(r.estado === "error" && /no es de tarifa BCV/.test(r.msg), "a una nota en USD no le pone descuento BCV");
// --- contado: vence a 3 días ---
H.inv.length = 0; H.so.notes = "Pedido desde Pedidos NTX · Pago de contado 15%"; H.so.products[0].discount = 15; R({ a: "f3conv", k: "ADM", id: H.so.id });
ok(Math.round((Date.parse(H.ultimoConvert.due_date) - Date.parse(H.ultimoConvert.date)) / 864e5) === 3, "pedido de contado: la nota vence a 3 días");
// --- cliente nuevo y conectores ---
H.inv.length = 0; H.so.contact = "6af59ce1fe2e564cd90b25b4"; ok(/CLIENTE NUEVO/.test(R({ a: "f3conv", k: "ADM", id: H.so.id }).msg), "pedido de CLIENTE NUEVO no se convierte");
H.so.contact = "c1"; H.so.products = [{ sku: "C100", units: 4, price: 2 }]; r = R({ a: "f3conv", k: "ADM", id: H.so.id });
ok(r.estado === "stock" && /C100: quedan 8/.test(r.msg), "conector con 8 o menos cuenta como sin stock");


// --- (11 dic) convertir sin lo que falta ---
{
  const SO0 = JSON.stringify(H.so), ln = (name, sku, units, price, pid) => ({ name, desc: "", sku, units, price, discount: 0, tax: 0, productId: pid });
  const prep = () => { H.so = JSON.parse(SO0); H.so.tags = ["elias", "so260200"]; H.so.notes = "Pedido desde Pedidos NTX"; H.so.products = [ln("Motor", "MT1", 2, 50, "p1"), ln("Conector", "C100", 4, 2, "p2")]; H.so.total = 108; H.inv.length = 0; H.itemsRechaza = H.itemsPrecio = H.yaRevierte = false; H.borrados = 0; delete hojas["Demanda"]; H.prods[0].stock = 5; H.prods[1].stock = 3; };
  prep(); r = R({ a: "f3conv", k: "ADM", id: H.so.id });
  ok(r.estado === "stock" && r.puede === true && !H.inv.length, "sin stock en una línea: avisa y ofrece convertir lo que hay: " + r.msg);
  prep(); r = R({ a: "f3conv", k: "ADM", id: H.so.id, sin: "ens" });
  ok(r.estado === "ensayo" && /C100/.test(r.msg) && r.total === 100 && H.ultimoDraft === true && !H.inv.length && H.borrados === 1 && !hojas["Demanda"], "ensayo: convierte en borrador, quita la línea, lo verifica y borra el borrador sin anotar nada: " + JSON.stringify(r));
  prep(); r = R({ a: "f3conv", k: "ADM", id: H.so.id, sin: "1" });
  const inv = H.inv[0];
  ok(r.estado === "ok" && r.total === 100 && H.ultimoDraft === false && inv.products.length === 1 && inv.products[0].sku === "MT1" && inv.discount === 0 && Array.isArray(inv.tags), "convierte sin lo que falta: la nota queda con la línea que sí hay: " + JSON.stringify(r));
  ok((r.avisos || []).some(a => /SIN C100/.test(a)), "avisa que la nota salió sin esa línea");
  const dem = hojas["Demanda"] && hojas["Demanda"].filas.slice(1); ok(dem && dem.length === 1 && dem[0].indexOf("C100") >= 0 && dem[0].indexOf("elias") >= 0 && dem[0].indexOf("abierta") >= 0, "lo que faltó queda en «Avísame» del vendedor del pedido: " + JSON.stringify(dem) + JSON.stringify(r.avisos));
  prep(); H.itemsPrecio = true; r = R({ a: "f3conv", k: "ADM", id: H.so.id, sin: "1" });
  ok(r.estado === "error" && /cambió price/.test(r.msg) && /quedó completa/.test(r.msg) && H.inv[0].products.length === 2 && !hojas["Demanda"], "si Holded cambia un precio al reescribir, deja la nota completa y no anota nada: " + r.msg);
  prep(); H.itemsRechaza = true; r = R({ a: "f3conv", k: "ADM", id: H.so.id, sin: "1" });
  ok(r.estado === "error" && /no aceptó/.test(r.msg) && !hojas["Demanda"], "si Holded rechaza el cambio, lo dice: " + r.msg);
  prep(); H.prods[0].stock = 0; r = R({ a: "f3conv", k: "ADM", id: H.so.id, sin: "1" }); ok(r.estado === "stock" && r.puede === false && !H.inv.length, "si todo está sin stock no hay nada que convertir");
  prep(); H.so.products.push(ln("Raro", "ZZ9", 1, 5, "p9")); r = R({ a: "f3conv", k: "ADM", id: H.so.id, sin: "1" }); ok(r.estado === "stock" && r.puede === false, "una línea que no existe en Holded no se quita sola");
  H.so = JSON.parse(SO0); H.inv.length = 0; H.prods[0].stock = 5; H.prods[1].stock = 8;
}

// --- crear cliente nuevo desde ADMIN ---
const NUEVO = "6af59ce1fe2e564cd90b25b4", pedNuevo = () => { H.so.contact = NUEVO; H.so.tags = ["elias", "so260200"]; H.so.notes = "Pedido desde Pedidos NTX · Cliente nuevo: TALLER X · TARIFA BCV"; H.so.status = 0; H.so.products = [{ sku: "MT1", units: 2, price: 50, discount: 0 }]; H.so.total = 100; H.soMal = false; H.soIgnora = false; H.contactoMal = false; H.contactos.length = 0; };
pedNuevo(); const dat = { a: "f3ccli", k: "ADM", id: H.so.id, nombre: "Taller X, C.A.", rif: "j-12345678-9", tel: "0414-1234567", dir: "Av. Principal, Caracas" };
ok(R({ ...dat, k: "MALA" }).estado === "no", "crear cliente: sin la llave no entra");
ok(/razón social/.test(R({ ...dat, nombre: "X" }).msg) && /RIF/.test(R({ ...dat, rif: "123" }).msg) && /teléfono/.test(R({ ...dat, tel: "123" }).msg) && !H.contactos.length, "crear cliente: pide razón social, RIF válido y teléfono con código; no crea nada si falta");
r = R(dat); ok(r.estado === "ok" && r.cid === "c9".repeat(12) && H.so.contact === r.cid && /Taller X, C.A./.test(r.msg), "crea la ficha y la pone en el pedido: " + JSON.stringify(r));
ok(H.ultimoContacto.code === "J-12345678-9" && H.ultimoContacto.type === "client" && H.ultimoContacto.tags[0] === "elias" && H.ultimoContacto.mobile === "04141234567" && H.ultimoContacto.bill_address.address === "Av. Principal, Caracas", "la ficha lleva RIF con guiones, tipo cliente, etiqueta del vendedor primero, teléfono y dirección");
ok(H.ultimoPutSo.notes.indexOf("TARIFA BCV") >= 0 && H.ultimoPutSo.tags.join() === "elias,so260200", "al cambiar el contacto se reenvían notas y etiquetas (no se pierden)");
r = R(dat); ok(r.estado === "ya", "si el pedido ya tiene cliente, no crea otra ficha");
pedNuevo(); H.soIgnora = true; r = R(dat); ok(r.estado === "parcial" && /Cámbiala/.test(r.msg) && H.contactos.length === 1, "si Holded no cambia el cliente del pedido, la ficha queda y se avisa: " + r.msg);
pedNuevo(); H.soMal = true; r = R(dat); ok(r.estado === "parcial" && /notas/.test(r.msg) && H.so.contact !== "c9".repeat(12) && H.so.notes !== "", "si al cambiar se pierde algo, lo devuelve como estaba: " + r.msg);
pedNuevo(); H.contactoMal = true; r = R(dat); ok(r.estado === "error" && !H.contactos.length && H.so.contact === NUEVO, "si Holded no crea la ficha, no toca el pedido: " + r.msg);
pedNuevo(); r = R({ a: "f3conv", k: "ADM", id: H.so.id }); ok(/CLIENTE NUEVO/.test(r.msg), "mientras no tenga ficha, sigue sin convertirse");
H.so.contact = "c1"; H.so.tags = []; H.so.notes = "Pedido desde Pedidos NTX · TARIFA BCV";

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
// --- administración recibe de una vez todo el efectivo de un vendedor (12 dic 2026) ---
r = R({ a: "f3ent", ...vend, x: b64({ id: "ent3", items: [{ c: "cob3", rec: "E-0003", cn: "AUTOMAX", nn: "NE4190", ef: 40 }], total: 40 }) }); ok(r.estado === "ok", "el vendedor arma otra entrega con un solo cobro");
const todo = { id: "adm1", tag: "elias", items: [{ c: "cob3", rec: "E-0003", cn: "AUTOMAX", nn: "NE4190", ef: 40 }, { c: "cob4", rec: "E-0004", cn: "FRIOPARTS", nn: "NE4191 + NE4192", ef: 60 }, { c: "cob5", rec: "E-0005", cn: "LA 5", nn: "NE4193", ef: 15.25 }], total: 115.25 };
ok(R({ a: "f3entadm", x: b64(todo) }).estado === "no" || R({ a: "f3entadm", x: b64(todo) }).estado === "error", "recibir todo: sin la llave de administración no entra");
ok(R({ a: "f3entadm", k: "ADM", x: b64({ ...todo, total: 1 }) }).estado === "error", "recibir todo: el total tiene que cuadrar");
ok(R({ a: "f3entadm", k: "ADM", x: b64({ ...todo, tag: "nadie", ven: "Nadie" }) }).estado === "error", "recibir todo: hay que saber de qué vendedor es");
r = R({ a: "f3entadm", k: "ADM", x: b64({ ...todo, id: "adm0", items: [todo.items[0], { c: "cob1", rec: "E-0001", cn: "X", nn: "NE4180", ef: 5 }], total: 45 }) }); ok(r.estado === "error" && /E-0001/.test(r.msg), "recibir todo: no acepta un cobro que ya se recibió antes");
r = R({ a: "f3entadm", k: "ADM", x: b64(todo) });
const nueva = r.ent.filter(e => e.id === "adm1")[0];
ok(r.estado === "ok" && nueva && nueva.est === "recibida" && nueva.rec === 115.25 && nueva.total === 115.25 && nueva.items.length === 3, "recibir todo: una sola entrega recibida con el total");
ok(!r.ent.some(e => e.id === "ent3"), "recibir todo: la entrega pendiente que tenía uno de esos cobros queda unida y ya no se ve");
ok(["cob1", "cob2", "cob3", "cob4", "cob5"].every(c => r.usados.includes(c)), "recibir todo: avisa qué cobros ya se recibieron");
r = R({ a: "f3entadm", k: "ADM", x: b64(todo) }); ok(r.estado === "ok" && hojas["Entregas efectivo"].filas.length === 4, "recibir todo: reintentar no duplica");
r = R({ a: "f3entadm", k: "ADM", x: b64({ id: "adm2", ven: "Elías", items: [{ c: "cob6", rec: "E-0006", cn: "Z", nn: "NE4200", ef: 30 }], total: 30, m: "25", n: "faltaron 5" }) });
ok(r.estado === "ok" && r.ent.filter(e => e.id === "adm2")[0].est === "diferencia" && r.ent.filter(e => e.id === "adm2")[0].nota === "faltaron 5", "recibir todo: con otro monto queda con diferencia (el vendedor se busca por nombre)");
r = R({ a: "f3ents", ...vend }); ok(r.ent.some(e => e.id === "adm1" && e.est === "recibida") && r.ent.some(e => e.id === "ent3" && e.est === "unida"), "el vendedor ve la entrega recibida y la suya como unida");
console.log(bien + " bien, " + mal + " mal");
process.exit(mal ? 1 : 0);
