// (10 dic 2026) Receptor con Google y Holded simulados: pago para varias notas de una misma factura (IVA aparte, también en notas USD) e «IVA cobrado» de ADMIN.
const fs = require("fs"), vm = require("vm"), crypto = require("crypto");
const GS = fs.readFileSync(require("path").join(__dirname, "..", "cobranzas_apps_script.gs"), "utf8");
const CFG = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "..", "config.json"), "utf8"));
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);

function mundo(opts = {}) {
  const H = { notas: {}, contactos: { c1: { tags: ["gabriel"] } }, puts: [], pays: [] };
  const hojas = {};
  const hoja = nombre => hojas[nombre] || (hojas[nombre] = { v: [], getDataRange(){ const me = this; return { getValues: () => me.v.map(r => r.slice()) }; },
    getLastColumn(){ return this.v[0] ? this.v[0].length : 0; }, getLastRow(){ return this.v.length; }, getMaxRows(){ return 1000; },
    appendRow(r){ this.v.push(r.slice()); },
    getRange(f, c, nf, nc){ const me = this; return { getValue(){ return (me.v[f - 1] || [])[c - 1] === undefined ? "" : me.v[f - 1][c - 1]; }, setValue(x){ while(me.v.length < f) me.v.push([]); me.v[f - 1][c - 1] = x; return { setFontWeight(){} }; }, setValues(xs){ xs.forEach((r, i) => r.forEach((x, j) => { while(me.v.length < f + i) me.v.push([]); me.v[f - 1 + i][c - 1 + j] = x; })); return { setFontWeight(){} }; }, setNumberFormat(){} }; },
    getParent(){ return { getUrl: () => "hoja" }; }, setFrozenRows(){}, hideColumns(){}, showColumns(){}, setName(){} });
  const sh = hoja("Cobros");
  const fmt = (d, tz, f) => { const o = new Intl.DateTimeFormat("en-CA", { timeZone: tz === "UTC" ? "UTC" : "America/Caracas", year:"numeric", month:"2-digit", day:"2-digit", hour:"numeric", minute:"2-digit", hour12:true }).formatToParts(d); const g = t => (o.find(x => x.type === t) || {}).value;
    return f === "yyyy-MM-dd" ? g("year") + "-" + g("month") + "-" + g("day") : g("day") + "/" + g("month") + "/" + g("year") + " " + g("hour") + ":" + g("minute"); };
  const props = { COB_HOJA: "x", HOLDED_KEY: "k" }, cache = {};
  const ctx = {
    console, JSON, Math, Date, Number, String, Array, Object, RegExp, isNaN, Intl,
    VENDEDORES: { gabriel: { nombre: "Gabriel", h: "h1" } }, ADMIN: "ADM",
    sha: x => "h1", estado: () => ({ bloq: false, disp: [{ id: "dispositivo123456" }] }), buscar: (l, id) => l.find(x => x.id === id) || null,
    corto: () => "AB12", fecha: iso => fmt(new Date(iso), "x", "f"), aviso: (a, b) => (H.avisos = (H.avisos || []).concat([a])),
    Utilities: { formatDate: fmt, newBlob: b => ({ getDataAsString: () => Buffer.from(b).toString("utf8") }), base64DecodeWebSafe: s => Buffer.from(s, "base64url") },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
    SpreadsheetApp: { openById: () => ({ getSheetByName: n => n === "Cobros" ? sh : hojas[n] || null, insertSheet: n => hoja(n) }) },
    UrlFetchApp: { fetchAll(rs){ return rs.map(q => this.fetch(q.url, q)); }, fetch(url, op = {}) {
      if (/config\.json/.test(url)) return { getContentText: () => JSON.stringify(CFG), getResponseCode: () => 200 };
      const ruta = url.replace("https://api.holded.com/api/invoicing/v1/", ""), m = (op.method || "get").toLowerCase();
      let cod = 200, out;
      let r = /^documents\/invoice\/([a-f0-9]{24})(\/pay)?$/.exec(ruta);
      if (r && m === "get") out = JSON.parse(JSON.stringify(H.notas[r[1]]));
      else if (r && r[2] && m === "post" && opts.negRompe && JSON.parse(op.payload).amount < 0) { cod = 400; out = { status: 0, info: "amount must be positive" }; }
      else if (r && r[2] && m === "post") { const b = JSON.parse(op.payload), n = H.notas[r[1]]; H.pays.push(b); n.paymentsDetail.push({ id: crypto.randomBytes(12).toString("hex"), amount: b.amount, date: b.date, bankId: b.treasury }); n.paymentsTotal += b.amount; n.paymentsPending = Math.round((n.total - n.paymentsTotal) * 100) / 100; out = { status: 1 }; }
      else if (r && m === "put") { const b = JSON.parse(op.payload), n = H.notas[r[1]]; H.puts.push(b);
        if (opts.putRompe) n.tags = []; else if ("tags" in b) n.tags = b.tags;
        if (b.items){ n.products = b.items.map((it, i) => ({ name: it.name, desc: it.desc, price: it.subtotal, units: it.units, discount: it.discount || 0, tax: it.tax || 0, sku: it.sku || "", productId: it.productId || null, variantId: it.variantId || null, account: it.account || null }));
          if (opts.itemsRompe && n.products[0] && !H.rompio){ n.products[0].price += 1; H.rompio = 1; }   // rompe solo el primer PUT
          n.subtotal = Math.round(n.products.reduce((s, l) => s + Math.round(l.price * l.units * (100 - l.discount)) / 100, 0) * 100) / 100; }
        n.discount = b.discount || 0; n.total = Math.round(n.subtotal * (100 - n.discount)) / 100; n.paymentsPending = Math.round((n.total - n.paymentsTotal) * 100) / 100; out = { status: 1 }; }
      else if (/^contacts\?page=/.test(ruta)) out = /page=1$/.test(ruta) ? Object.entries(H.contactos).map(([id, c]) => ({ id, ...c })) : [];
      else if (ruta === "treasury") out = opts.tesoreria || [];
      else if (/^contacts\//.test(ruta)) out = H.contactos[ruta.split("/")[1]];
      else if (/^documents\/invoice\?page=/.test(ruta)) out = /page=1$/.test(ruta) ? Object.values(H.notas) : [];
      else if (/^products\/[A-Za-z0-9]+$/.test(ruta)) { const id = ruta.split("/")[1], l = Object.values(H.notas).flatMap(n => n.products || []).find(x => x.productId === id); const ph = (H.precioHoy || {})[id]; if(l) out = { id, price: ph != null ? ph : l.price, rates: [] }; else { cod = 404; out = {}; } }   // precio de hoy = el de la nota
      else { cod = 404; out = {}; }
      return { getResponseCode: () => cod, getContentText: () => JSON.stringify(out) };
    } },
  };
  vm.createContext(ctx); vm.runInContext(GS, ctx);
  sh.v.push(ctx.COB_COLS.slice());
  return { H, ctx, sh, hojas };
}
// nota en Holded: fecha "yyyy-mm-dd" → segundos a medianoche de España (invierno)
const sec = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 1000 - 3600;
const nota = (id, num, fechaN, total, extra = {}) => ({ id, docNumber: num, contact: "c1", contactName: "TALLER X", date: sec(fechaN), dueDate: sec(fechaN) + 30 * 86400, subtotal: total, total, discount: 0, paymentsTotal: 0, paymentsPending: total, paymentsDetail: [], tags: ["gabriel"], products: [{ name: "A", sku: "A", price: total, units: 1, discount: 0, tax: 0, productId: "p1", variantId: "v1", account: "acc" }, { name: "B", sku: "B", price: 0, units: 1, discount: 0, tax: 0, productId: "p2", variantId: "v2", account: "acc" }], ...extra });
const x = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const hoyCcs = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas" }).format(new Date());
const menosHabiles = (n) => { let d = new Date(hoyCcs + "T12:00:00Z"); let k = 0; while(k < n){ d = new Date(d - 86400000); const w = d.getUTCDay(); if(w && w !== 6 && !CFG.feriados.includes(d.toISOString().slice(0, 10))) k++; } return d.toISOString().slice(0, 10); };
const N1 = "a".repeat(24), N2 = "b".repeat(24), N3 = "c".repeat(24), N4 = "d".repeat(24);
const V = { cod: "GAB", d: "dispositivo123456" };



const IDM = "6b1af47a42441f0bf3016792", IDU = "6a21f1483e0218208d0617fc";
const conMun = (W, nid) => { const h = W.ctx.fcHoja("Retenciones otras", W.ctx.FC_RETX); h.appendRow(W.ctx.fcFila(W.ctx.FC_RETX, { "Fecha": "10/12/2026", "Vendedor": "Gabriel", "Cliente": "MARIPEREZ", "Nota": "NE4279", "Tipo": "mun", "Archivo": "u", "ts": 1, "tag": "gabriel", "notaId": nid })); };
const NM = "5".repeat(24);
// A) cobro completo con comprobante municipal: neto 859,70 + retención 10,88 = 870,58; la nota queda saldada
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58); conMun(W, NM);
  const r = W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m001", n: NM, us: 859.70, ab: 859.70 }) }); eq("A cobro ok", r.estado, "ok");
  const g = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m001" }); si("A registrado", g.reg && g.reg.ok);
  eq("A pagos", W.H.pays.map(p => [p.treasury, p.amount]), [[IDU, 859.70], [IDM, 10.88]]); eq("A saldada", W.H.notas[NM].paymentsPending, 0);
  si("A mensaje dice la retención", /10,88 en Retenciones municipales a favor/.test(g.reg.msg)); eq("A confirmado", W.sh.v[1][W.ctx.COB["Estado"]], "confirmado");
  const g2 = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m001" }); eq("A segunda vez no repite", W.H.pays.length, 2); }
// B) sin comprobante municipal: todo como antes
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58);
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m002", n: NM, us: 859.70, ab: 859.70 }) }); const g = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m002" });
  eq("B solo lo cobrado", W.H.pays.map(p => [p.treasury, p.amount]), [[IDU, 859.70]]); eq("B quedan 10,88", W.H.notas[NM].paymentsPending, 10.88); }
// C) pago parcial: la retención es proporcional a lo que salda
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58); conMun(W, NM);
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m003", n: NM, us: 400, ab: 400 }) }); W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m003" });
  eq("C pagos", W.H.pays.map(p => [p.treasury, p.amount]), [[IDU, 400], [IDM, 5.06]]); eq("C pendiente", W.H.notas[NM].paymentsPending, 465.52); }
// D) la retención ya estaba en la nota (anotada a mano): no se duplica
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58, { paymentsTotal: 10.88, paymentsPending: 859.70, paymentsDetail: [{ id: "p".repeat(24), amount: 10.88, date: sec("2026-12-10"), bankId: IDM }] }); conMun(W, NM);
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m004", n: NM, us: 859.70, ab: 859.70 }) }); W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m004" });
  eq("D solo lo cobrado", W.H.pays.map(p => [p.treasury, p.amount]), [[IDU, 859.70]]); eq("D saldada", W.H.notas[NM].paymentsPending, 0); }
// E) pagó la nota completa Y hay comprobante: no cabe, se avisa y no se registra
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58); conMun(W, NM);
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m005", n: NM, us: 870.58, ab: 870.58 }) }); const g = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m005" });
  eq("E solo lo cobrado", W.H.pays.map(p => [p.treasury, p.amount]), [[IDU, 870.58]]); si("E avisa", /retención municipal/.test(String(g.reg.aviso))); }
// F) ajuste de $10,88 (más del tope de $3): con aj "1" NO se cuadra; con aj "f" (autorizado) la nota baja con la línea y queda saldada
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58);
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m006", n: NM, us: 859.70, ab: 859.70 }) }); const g = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m006", aj: "1" });
  eq("F tope normal: queda pendiente", W.H.notas[NM].paymentsPending, 10.88); si("F avisa", /pasa de \$3/.test(String(g.reg.aviso))); eq("F sin PUT", W.H.puts.length, 0); }
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58);
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m007", n: NM, us: 859.70, ab: 859.70 }) }); const g = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m007", aj: "f" });
  si("G registrado", g.reg && g.reg.ok); eq("G saldada", W.H.notas[NM].paymentsPending, 0); eq("G total de la nota", W.H.notas[NM].total, 859.70); eq("G pagos", W.H.pays.map(p => [p.treasury, p.amount]), [[IDU, 859.70]]);
  si("G línea de ajuste", W.H.notas[NM].products.some(l => l.name === "Ajuste por redondeo" && Math.abs(l.price + 10.88) < 0.005)); }
// H) el ajuste autorizado nunca SUBE la nota ni pasa de $25
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 900);
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m008", n: NM, us: 860, ab: 860 }) }); W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m008", aj: "f" });
  eq("H 40 de diferencia: no se cuadra", W.H.notas[NM].paymentsPending, 40); }
// I) (10 dic 2026, NE4279) el producto tiene hoy otro precio en la tarifa: Holded se lo pondría al reescribir las líneas → no se toca la nota
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE4279", "2026-11-27", 870.58); W.H.precioHoy = { p1: 900 };
  W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m009", n: NM, us: 869.57, ab: 869.57 }) }); const g = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m009", aj: "1" });
  eq("I sin PUT", W.H.puts.length, 0); eq("I total intacto", W.H.notas[NM].total, 870.58); eq("I el pago entra igual (30 dic)", W.H.pays.map(p => p.amount), [869.57]); si("I dice por qué", /quedó con \$1,01 pendientes.*el precio a A/.test(JSON.stringify(g))); }
// J) (10 dic 2026) ADMIN: descuento de pronto pago en nota BCV pagada en Bs: el % se combina con el ajuste BCV (15 % y 10 % → 23,5 %)
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE9001", "2026-12-08", 1000, { discount: 15, total: 850, paymentsPending: 850 });
  const r = W.ctx.cobranzas({ a: "cobro", k: "ADM", ...V, x: x({ id: "uid-0000m010", n: NM, bs: 900, ab: 765, tb: "b", dc: 10 }) }); eq("J cobro ok", r.estado, "ok");
  const g = r.reg || W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000m010" }).reg;
  eq("J descuento combinado", W.H.notas[NM].discount, 23.5); eq("J saldada", W.H.notas[NM].paymentsPending, 0); eq("J pago", W.H.pays.map(p => p.amount), [765]); }
// K) vendedor: en nota BCV sigue sin descuento de contado
{ const W = mundo(); W.H.notas[NM] = nota(NM, "NE9002", "2026-12-08", 1000, { discount: 15, total: 850, paymentsPending: 850 });
  const r = W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000m011", n: NM, bs: 900, ab: 765, tb: "b", dc: 10 }) }); eq("K rechazado", r.estado, "error"); }
console.log(ok + " bien, " + mal + " mal"); process.exit(mal ? 1 : 0);
