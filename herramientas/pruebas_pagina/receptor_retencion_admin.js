// (10 dic 2026) Receptor simulado: administración marca la retención y sube el comprobante de la nota de CUALQUIER vendedor; lectura de todas las páginas de notas.
const fs = require("fs"), vm = require("vm"), crypto = require("crypto");
const GS = fs.readFileSync(require("path").join(__dirname, "..", "cobranzas_apps_script.gs"), "utf8");
const CFG = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "..", "config.json"), "utf8"));
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);

function mundo(opts = {}) {
  const H = { notas: {}, contactos: { c1: { tags: ["gabriel"] }, c2: { tags: [] } }, puts: [], pays: [] };
  const hojas = {};
  const hoja = nombre => hojas[nombre] || (hojas[nombre] = { v: [], getDataRange(){ const me = this; return { getValues: () => me.v.map(r => r.slice()) }; },
    getLastColumn(){ return this.v[0] ? this.v[0].length : 0; }, getLastRow(){ return this.v.length; }, getMaxRows(){ return 1000; },
    appendRow(r){ this.v.push(r.slice()); },
    getRange(f, c, nf, nc){ const me = this; return { getValue(){ return (me.v[f - 1] || [])[c - 1] === undefined ? "" : me.v[f - 1][c - 1]; }, setValue(x){ while(me.v.length < f) me.v.push([]); me.v[f - 1][c - 1] = x; return { setFontWeight(){} }; }, setValues(xs){ xs.forEach((r, i) => r.forEach((x, j) => { while(me.v.length < f + i) me.v.push([]); me.v[f - 1 + i][c - 1 + j] = x; })); return { setFontWeight(){} }; }, setNumberFormat(){} }; },
    getParent(){ return { getUrl: () => "hoja" }; }, setFrozenRows(){}, hideColumns(){}, showColumns(){}, setName(){} });
  const sh = hoja("Cobros");
  const fmt = (d, tz, f) => { const o = new Intl.DateTimeFormat("en-CA", { timeZone: tz === "UTC" ? "UTC" : "America/Caracas", year:"numeric", month:"2-digit", day:"2-digit", hour:"numeric", minute:"2-digit", hour12:true }).formatToParts(d); const g = t => (o.find(x => x.type === t) || {}).value;
    return f === "yyyy-MM-dd" ? g("year") + "-" + g("month") + "-" + g("day") : g("day") + "/" + g("month") + "/" + g("year") + " " + g("hour") + ":" + g("minute"); };
  const props = { COB_HOJA: "x", HOLDED_KEY: "k", COB_RET_DIR: "carpeta" }, cache = {};
  const ctx = {
    json: o => ({ getContent: () => JSON.stringify(o) }),
    console, JSON, Math, Date, Number, String, Array, Object, RegExp, isNaN, Intl,
    VENDEDORES: { gabriel: { nombre: "Gabriel", h: "h1" }, rm: { nombre: "Reinhard", h: "h2" } }, ADMIN: "ADM",
    sha: x => x === "RM" ? "h2" : "h1", estado: () => ({ bloq: false, disp: [{ id: "dispositivo123456" }] }), buscar: (l, id) => l.find(x => x.id === id) || null,
    corto: () => "AB12", fecha: iso => fmt(new Date(iso), "x", "f"), aviso: (a, b) => (H.avisos = (H.avisos || []).concat([a])),
    Utilities: { base64Decode: s => Array.from(Buffer.from(s, "base64")), formatDate: fmt, newBlob: b => ({ getDataAsString: () => Buffer.from(b).toString("utf8") }), base64DecodeWebSafe: s => Buffer.from(s, "base64url") },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    MailApp: { sendEmail: o => { if(globalThis.__mailRompe) throw new Error("sin cupo"); (globalThis.__correos = globalThis.__correos || []).push(o); } }, destinatarios: () => "a@b.c",
    DriveApp: { getFolderById: () => ({ createFile: b => ({ getUrl: () => "https://drive/archivo" }) }) },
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
      else if (/^documents\/invoice\?starttmp=\d+&endtmp=\d+&page=/.test(ruta)) { const pg = +/page=(\d+)$/.exec(ruta)[1]; out = H.paginas ? (H.paginas[pg - 1] || []) : (pg === 1 ? Object.values(H.notas) : []); }
      else if (/^products\/[A-Za-z0-9]+$/.test(ruta)) { const id = ruta.split("/")[1], l = Object.values(H.notas).flatMap(n => n.products || []).find(x => x.productId === id); if(l) out = { id, price: l.price, rates: [] }; else { cod = 404; out = {}; } }   // precio de hoy = el de la nota
      else { cod = 404; out = {}; }
      return { getResponseCode: () => cod, getContentText: () => JSON.stringify(out) };
    } },
  };
  vm.createContext(ctx); vm.runInContext(GS, ctx);
  sh.v.push(ctx.COB_COLS.slice());
  return { H, ctx, sh, hojas };
}

const sec = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 1000 - 3600;
const nota = (id, num, f, total, extra = {}) => Object.assign({ id, docNumber: num, contact: "c1", contactName: "ESTACION MARIPEREZ", date: sec(f), dueDate: sec(f) + 86400, subtotal: total, total, discount: 0, paymentsTotal: 0, paymentsPending: total, paymentsDetail: [], products: [], tags: [] }, extra);
const x = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const NA = "1".repeat(24), NB = "2".repeat(24);
const ADM = { cod: "RM", d: "dispositivo123456", k: "ADM" }, RM = { cod: "RM", d: "dispositivo123456" };
// 1) administración marca la retención de una nota de Gabriel con factura; sin la llave no puede
{ const W = mundo(); W.H.notas[NA] = nota(NA, "NE4279", "2026-11-27", 870.58, { tags: ["fac000019", "iva16387"] });
  const sin = W.ctx.cobranzas({ a: "ret", ...RM, x: x({ n: NA, rt: 75, cp: "adjunto" }) });
  si("1 sin llave no es suya", sin.estado === "error" && /cartera/.test(sin.msg));
  const r = W.ctx.cobranzas({ a: "ret", ...ADM, x: x({ n: NA, rt: 75, cp: "whatsapp" }) });
  eq("1 con llave ok", r.estado, "ok"); eq("1 retención", r.ret[NA].rt, 75);
  const fila = W.hojas["Retenciones"].v[1]; eq("1 fila a nombre de Gabriel", [fila[1], fila[10]], ["Gabriel", "gabriel"]);
  const g = W.ctx.cobranzas({ a: "cobros", cod: "GAB", d: "dispositivo123456", ids: NA }); eq("1 el vendedor la ve", g.ret && g.ret[NA] && g.ret[NA].rt, 75);
  // 2) subir el comprobante (POST) con la llave; sin llave falla
  const png = Buffer.alloc(400, 1).toString("base64");
  const bad = JSON.parse(W.ctx.doPost({ postData: { contents: JSON.stringify({ a: "ret", ...RM, x: { n: NA, rt: 75 }, nombre: "a.jpg", tipo: "image/jpeg", b64: png }) } }).getContent());
  si("2 POST sin llave rechazado", bad.estado === "error");
  const ok = W.ctx.doPost({ postData: { contents: JSON.stringify({ a: "ret", ...ADM, x: { n: NA, rt: 75 }, nombre: "a.jpg", tipo: "image/jpeg", b64: png }) } });
  const j = JSON.parse(ok.getContent()); eq("2 POST con llave", j.estado, "ok"); si("2 archivo guardado", j.ret[NA].url === "https://drive/archivo" && j.ret[NA].cp === "adjunto");
  const m = (globalThis.__correos || [])[0]; si("2b correo con asunto ordenado", m && /^RETENCIÓN IVA · NE4279 · factura 000019 · 75 % · recibida \d{4}-\d{2}-\d{2}$/.test(m.subject)); si("2b adjunto", m && m.attachments.length === 1); si("2b dice quién y a qué mes", m && /Subido por: administración/.test(m.body) && /Escaneos del mes \d{4}-\d{2}/.test(m.body));
  globalThis.__mailRompe = true; const png2 = Buffer.alloc(400, 2).toString("base64");
  const ok2 = JSON.parse(W.ctx.doPost({ postData: { contents: JSON.stringify({ a: "ret", ...ADM, x: { n: NA, rt: 100 }, nombre: "b.jpg", tipo: "image/jpeg", b64: png2 }) } }).getContent()); eq("2c sin correo igual queda subido", [ok2.estado, ok2.ret[NA].rt], ["ok", 100]); globalThis.__mailRompe = false; }
// 3) nota de un cliente sin vendedor: queda a nombre de quien la marca (rm)
{ const W = mundo(); W.H.notas[NB] = nota(NB, "NE4300", "2026-12-01", 100, { contact: "c2", tags: ["fac000020", "iva1600"] });
  const r = W.ctx.cobranzas({ a: "ret", ...ADM, x: x({ n: NB, rt: 100, cp: "fisico" }) }); eq("3 ok", r.estado, "ok"); eq("3 fila rm", W.hojas["Retenciones"].v[1][10], "rm"); }
// 4) lectura de notas: varias páginas de menos de 500; la nota nueva (página 3) aparece en la lista de administración
{ const W = mundo(), N = i => String(i).padStart(24, "0"); W.H.paginas = [[1, 2, 3].map(i => nota(N(i), "NE" + (4000 + i), "2026-06-10", 10)), [4, 5].map(i => nota(N(i), "NE" + (4000 + i), "2026-09-10", 10)), [nota(N(6), "NE4279", "2026-11-27", 870.58, { tags: ["fac000019"] })], []];
  const v = W.ctx.cobranzas({ a: "adcob", k: "ADM" }); eq("4 estado", v.estado, "ok");
  si("4 aparece NE4279 con su factura", v.np.some(n => n.num === "NE4279" && n.fac && n.fac[0] === "000019")); eq("4 notas leídas", v.nn, 6); eq("4 más reciente", v.nf, "2026-11-27");
  // una página que se repite no cicla
  const W2 = mundo(); const pg = [nota(N(1), "NE1", "2026-06-10", 10)]; W2.H.paginas = Array(60).fill(pg); eq("4b repetida", W2.ctx.cobranzas({ a: "adcob", k: "ADM" }).nn, 1); }

// 5) varias retenciones por nota: municipal y otra, subidas por administración y por el vendedor; la de IVA sigue aparte
{ const W = mundo(); W.H.notas[NA] = nota(NA, "NE4279", "2026-11-27", 870.58, { tags: ["fac000019", "iva16387"] }); globalThis.__correos = [];
  const png = Buffer.alloc(400, 3).toString("base64"), sube = (c, x) => JSON.parse(W.ctx.doPost({ postData: { contents: JSON.stringify({ a: "ret", ...c, x, nombre: "m.jpg", tipo: "image/jpeg", b64: png }) } }).getContent());
  const a = sube(ADM, { n: NA, tp: "mun" }); eq("5 municipal admin ok", a.estado, "ok"); eq("5 aparece en otras", (a.otras[NA] || []).map(o => o.tp), ["mun"]); si("5 no toca la de IVA", !a.ret[NA]);
  const g = sube({ cod: "GAB", d: "dispositivo123456" }, { n: NA, tp: "mun" }); eq("5 el vendedor sube otra municipal", [g.estado, g.otras[NA].length], ["ok", 2]);
  const o = sube(ADM, { n: NA, tp: "otra" }); eq("5 y una «otra»", o.otras[NA].map(x => x.tp), ["mun", "mun", "otra"]);
  const iv = sube(ADM, { n: NA, rt: 75 }); eq("5 y la de IVA aparte", [iv.estado, iv.ret[NA].rt, iv.otras ? 1 : 0], ["ok", 75, 0]);
  eq("5 filas en la hoja", W.hojas["Retenciones otras"].v.length - 1, 3);
  eq("5 asuntos de los correos", globalThis.__correos.map(m => m.subject.replace(/ · recibida.*/, "")), ["RETENCIÓN MUNICIPAL · NE4279 · factura 000019", "RETENCIÓN MUNICIPAL · NE4279 · factura 000019", "RETENCIÓN OTRA · NE4279 · factura 000019", "RETENCIÓN IVA · NE4279 · factura 000019 · 75 %"]);
  si("5 tipo inválido", sube(ADM, { n: NA, tp: "xx" }).estado === "error");
  const c = W.ctx.cobranzas({ a: "cobros", cod: "GAB", d: "dispositivo123456", ids: NA }); eq("5 el vendedor ve todas las de su nota (también las que subió administración)", (c.otras[NA] || []).length, 3);
  const m = W.ctx.cobranzas({ a: "adm", k: "ADM" }); eq("5 admin ve las otras", m.retx.map(r => r.tp).sort(), ["mun", "mun", "otra"]); eq("5 con nota y factura", [m.retx[0].nn, m.retx[0].fa], ["NE4279", "000019"]); eq("5 admin: 3 en total", m.retx.length, 3); }
console.log(ok + " bien, " + mal + " mal"); process.exit(mal ? 1 : 0);
