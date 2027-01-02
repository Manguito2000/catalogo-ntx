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
      else if (/^documents\/invoice\?starttmp=\d+&endtmp=\d+&page=/.test(ruta)) out = /page=1$/.test(ruta) ? Object.values(H.notas) : [];
      else if (/^products\/[A-Za-z0-9]+$/.test(ruta)) { const id = ruta.split("/")[1], l = Object.values(H.notas).flatMap(n => n.products || []).find(x => x.productId === id); if(l) out = { id, price: l.price, rates: [] }; else { cod = 404; out = {}; } }   // precio de hoy = el de la nota
      else { cod = 404; out = {}; }
      return { getResponseCode: () => cod, getContentText: () => JSON.stringify(out) };
    } },
  };
  ctx.f3V2 = require("./holded_v2.js")(H, typeof opts === "undefined" ? {} : opts); vm.createContext(ctx); vm.runInContext(GS, ctx);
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


const fac = (id, num, total, f, iva, extra = {}) => nota(id, num, "2026-07-22", total, Object.assign({ contactName: "2020 AUTO ELECTRIC C.A.", tags: ["gabriel", "fac" + f, "iva" + Math.round(iva * 100)] }, extra));
const NA = "1".repeat(24), NB = "2".repeat(24), NC = "3".repeat(24), ND = "4".repeat(24);
// 1) Un pago, dos notas de la misma factura (USD): bolívares con IVA. El IVA no abona a la nota.
{ const W = mundo(); W.H.notas[NA] = fac(NA, "NE3965", 433.70, "000015", 69.39); W.H.notas[NB] = fac(NB, "NE3966", 480.50, "000015", 76.88); W.H.notas[NC] = nota(NC, "NE5000", "2026-07-22", 100, { contactName: "2020 AUTO ELECTRIC C.A." });
  const r1 = W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000f001", n: NA, bs: 503.09, iv: 69.39, ab: 433.70, ta: 400, gr: "grupo-00001", gn: "NE3965 + NE3966", rec: "G-0009" }) });
  eq("1 fila 1 ok", r1.estado, "ok"); eq("1 iv guardado", r1.cobro.iv, 69.39);
  const fila = W.sh.v[1]; eq("1 abono a la nota (neto)", fila[W.ctx.COB["Abono a la nota $"]], 433.70); eq("1 factura", String(fila[W.ctx.COB["Factura"]]).replace("'", ""), "000015");
  const r2 = W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000f002", n: NB, bs: 557.38, iv: 76.88, ab: 480.50, ta: 400, gr: "grupo-00001", gn: "NE3965 + NE3966" }) });
  eq("1 fila 2 ok", r2.estado, "ok"); eq("1 mismo recibo", r2.cobro.rec, r1.cobro.rec);
  si("1 nota sin factura no entra", /misma factura/.test(W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000f003", n: NC, ef: 50, ab: 50, gr: "grupo-00001", gn: "x" }) }).msg));
  // registrar en Holded: solo el neto
  const g1 = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000f001" }), g2 = W.ctx.cobranzas({ a: "adreg", k: "ADM", id: "uid-0000f002" });
  si("1 registrados", g1.reg.ok && g2.reg.ok); eq("1 pagos = neto", W.H.pays.map(p => p.amount), [433.70, 480.50]); }
// 2) Antes: en nota USD el receptor botaba el IVA y el cobro con IVA daba «mayor que lo que falta». Ahora cuadra.
{ const W = mundo(); W.H.notas[NA] = fac(NA, "NE3965", 433.70, "000015", 69.39);
  eq("2 nota USD con IVA", W.ctx.cobranzas({ a: "cobro", ...V, x: x({ id: "uid-0000f010", n: NA, bs: 503.09, iv: 69.39, ab: 433.70, ta: 400 }) }).estado, "ok"); }
// 3) IVA por confirmar: neto pagado en Holded sin cobros en la app → tarjeta; «entró completo» marca las notas y la tarjeta se va
const pag = t => ({ paymentsTotal: t, paymentsPending: 0, paymentsDetail: [{ id: "p" + t, amount: t, date: Math.floor(Date.now() / 1000) - 86400, bankId: "b1" }] });
{ const W = mundo();
  W.H.notas[NA] = fac(NA, "NE5100", 433.70, "000025", 69.39, pag(433.70)); W.H.notas[NB] = fac(NB, "NE5101", 480.50, "000025", 76.88, pag(480.50));
  W.H.notas[ND] = fac(ND, "NE5200", 200, "000030", 32, { paymentsTotal: 100, paymentsPending: 100 });   // aún debe neto: no sale
  const v = W.ctx.cobranzas({ a: "adcob", k: "ADM" }); eq("3 una tarjeta", v.ivp.map(f => [f.fa, f.iva, f.nts.length]), [["000025", 146.27, 2]]);
  si("3 con neto pendiente no", /aún tiene neto/.test(W.ctx.cobranzas({ a: "adiva", k: "ADM", f: "000030", e: "completo" }).msg));
  const m = W.ctx.cobranzas({ a: "adiva", k: "ADM", f: "25", e: "completo" }); eq("3 ok", m.estado, "ok"); si("3 msg", /2 notas/.test(m.msg)); si("3 ret con ivc", m.ret[NA] && m.ret[NA].ivc && m.ret[NB].rt === 0);
  W.ctx.CacheService.getScriptCache().remove("COB_TODAS");
  eq("3 ya no sale", W.ctx.cobranzas({ a: "adcob", k: "ADM" }).ivp.length, 0);
  const c = W.ctx.cobranzas({ a: "cobros", ...V, ids: NA }); si("3 vendedor ve ivc", c.ret[NA] && c.ret[NA].ivc);
  W.ctx.cobranzas({ a: "adiva", k: "ADM", f: "000025", e: "r75" }); const b = W.ctx.cobranzas({ a: "adm", k: "ADM" }); eq("3 bandeja retención", b.ret.map(r => r.rt), [75, 75]);
  W.ctx.cobranzas({ a: "adiva", k: "ADM", f: "000025", e: "pendiente" }); W.ctx.CacheService.getScriptCache().remove("COB_TODAS");
  eq("3 vuelve a salir", W.ctx.cobranzas({ a: "adcob", k: "ADM" }).ivp.length, 1);
  eq("3 sin llave", W.ctx.cobranzas({ a: "adiva", k: "x", f: "25", e: "completo" }).estado, "no"); }
// 4) Facturas históricas (000001–000019): se marcan solas al estar pagadas; 000003 y 000007 con retención 75 % y comprobante ya recibido
{ const W = mundo();
  W.H.notas[NA] = fac(NA, "NE3965", 433.70, "000015", 69.39, pag(433.70)); W.H.notas[NB] = fac(NB, "NE4244", 75.78, "000003", 12.12, pag(75.78));
  W.H.notas[NC] = fac(NC, "NE4279", 1024.21, "000019", 163.87, { paymentsTotal: 0, paymentsPending: 1024.21 });
  eq("4 sin tarjetas", W.ctx.cobranzas({ a: "adcob", k: "ADM" }).ivp.length, 0);
  const r = W.ctx.cobranzas({ a: "cobros", ...V, ids: NA }).ret;
  si("4 000015 completo", r[NA] && r[NA].ivc && r[NA].rt === 0); si("4 000003 retuvo 75 con comprobante recibido", r[NB] && r[NB].rt === 75 && r[NB].rec);
  eq("4 000019 sin pagar: sin marca", !!r[NC], false);
  eq("4 bandeja de retenciones vacía", W.ctx.cobranzas({ a: "adm", k: "ADM" }).ret.filter(x => !x.rec).length, 0); }
console.log(ok + " bien, " + mal + " mal"); if(mal) process.exit(1);
