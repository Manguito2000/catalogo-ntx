// (30 dic 2026) Cambiar líneas de una nota emitida no cambia sus precios: corregir lo que faltó (fase4) y devoluciones. node herramientas/lineas_fijas_pruebas.js
const fs = require("fs"), path = require("path"), vm = require("vm"), A = require("assert"), v2 = require("./pruebas_pagina/holded_v2.js");
const NID = "a".repeat(24), props = {}, avisosOut = [];
function mundo(opts = {}) {
  const H = { notas: {}, puts: [] };
  const ctx = { console, Logger: { log(){} }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: () => null, put(){}, remove(){}, removeAll(){}, getAll: () => ({}) }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock(){}, releaseLock(){} }) },
    Utilities: { formatDate: d => new Date(d).toISOString().slice(0, 10), getUuid: () => "u", sleep(){} }, VENDEDORES: {}, ADMIN: "ADM", fecha: x => x, aviso(){}, din: x => "$" + x };
  vm.createContext(ctx);
  for (const f of ["cobranzas", "pedidos", "fase3", "fase4", "devoluciones"]) vm.runInContext(fs.readFileSync(path.join(__dirname, f + "_apps_script.gs"), "utf8"), ctx);
  const sim = v2(H, opts); let n = 0;
  Object.assign(ctx, { f3V2: (m, r, b) => m === "put" && opts.rechaza && !n++ ? { codigo: 422 } : sim(m, r, b),
    pdGet: r => r.startsWith("products/") ? { cost: 9, stock: 100 - (opts.stockQuieto ? 0 : H.notas[NID].products.reduce((t, l) => t + (l.productId === r.slice(9) ? l.units : 0), 0)) } : JSON.parse(JSON.stringify(H.notas[r.split("/")[2]])), pdHttp: (m, r) => { throw new Error("v1 no se usa: " + m + " " + r); },
    pdHoja: () => ({}), pdFilas: () => [], pdPon(){}, f4Cabeza(){}, f4AjustaInv: () => { H.aj = 1; return "ajustado"; }, pdProductos: () => ({ A1: { id: "p1", usd: 5, bcv: 6, stock: 9, desc: "a" }, C89A: { id: "p2", usd: 2.29, bcv: 2.75, stock: 50, desc: "c" }, B7: { id: "p3", usd: 3, bcv: 4, stock: 9, desc: "b" } }) });
  H.notas[NID] = { id: NID, docNumber: "NE1", contact: "c1", contactName: "X", date: 1796166000, dueDate: 1798758000, desc: "d", notes: "", tags: ["elias"], currency: "usd", discount: opts.dd || 0, paymentsTotal: 0, paymentsDetail: [],
    products: [{ name: "A1", desc: "a", sku: "A1", price: 5, units: 10, discount: 0, tax: 0, productId: "p1", account: "ac" }, { name: "C89A", desc: "c", sku: "C89A", price: 2.19, units: 20, discount: 0, tax: 0, productId: "p2", account: "ac" }] };
  const t = Math.round(93.8 * (100 - (opts.dd || 0))) / 100; Object.assign(H.notas[NID], { total: t, subtotal: 93.8, paymentsPending: t });
  return { H, ctx, n: H.notas[NID] };
}
const pr = W => W.H.notas[NID].products.map(l => [l.sku || l.name, l.units, l.price]);
// 1) faltó una parte: la cantidad baja y el C89A sigue en $2,19 (hoy $2,29)
let W = mundo(), r = W.ctx.f4Corrige({ id: NID, l: [{ c: "A1", ped: 10, hay: 7 }] }); A.notEqual(r.ok, false, r.msg); A.deepEqual(pr(W), [["A1", 7, 5], ["C89A", 20, 2.19]]); A.equal(W.n.total, 78.8);
// 2) con descuento general
W = mundo({ dd: 15 }); r = W.ctx.f4Corrige({ id: NID, l: [{ c: "A1", ped: 10, hay: 0 }] }); A.notEqual(r.ok, false, r.msg); A.deepEqual(pr(W), [["C89A", 20, 2.19]]); A.equal(W.n.discount, 15);
// 3) si Holded cambia algo o rechaza, la nota queda como estaba
for (const o of [{ itemsRompe: true }, { rechaza: true }]) { W = mundo(o); r = W.ctx.f4Corrige({ id: NID, l: [{ c: "A1", ped: 10, hay: 7 }] }); A.equal(r.ok, false); A.match(r.msg, /quedó como estaba/); A.deepEqual(pr(W), [["A1", 10, 5], ["C89A", 20, 2.19]]); }
// 4) si no se puede leer por v2, no se toca
W = mundo({ v2Falla: true }); r = W.ctx.f4Corrige({ id: NID, l: [{ c: "A1", ped: 10, hay: 7 }] }); A.equal(r.ok, false); A.equal(W.H.puts.length, 0);
// 4b) el inventario se comprueba: si Holded no lo movió, avisa y no resta de más
W = mundo(); r = W.ctx.f4Corrige({ id: NID, inv: 1, l: [{ c: "A1", ped: 10, hay: 7 }] }); A.equal(W.H.aj, 1); A.doesNotMatch(JSON.stringify(r), /OJO/);
W = mundo({ stockQuieto: true }); r = W.ctx.f4Corrige({ id: NID, inv: 1, l: [{ c: "A1", ped: 10, hay: 7 }] }); A.equal(W.H.aj, undefined); A.match(JSON.stringify(r), /inventario de A1 no se movió/);
// 5) devoluciones: error del pedido en nota sin pagos (editar) y descuento en nota abierta (línea)
const dev = (o, c, q) => { const W = mundo(o); Object.assign(W.ctx, { dvHoja: () => ({}), dvCobroAnotado: () => false, dvDespActualiza(){}, dvAdm: () => ({}), fcDeTags: () => null,
    dvNotas: () => [{ id: NID, num: "NE1", c: "c1", cn: "X", f: 1, pen: W.n.total, tags: [] }], dvBusca: () => ({ f: { fila: 2 }, c: Object.assign({ id: "caso1", est: "a", rec: 1, cli: "X", cid: "c1", nota: "NE1", ok: [], mot: "", tag: "elias" }, c) }) });
  delete props.DVH_caso1; return [W, W.ctx.dvHacer(Object.assign({ id: "caso1" }, q)), W.ctx.dvPlanQ]; };
let x; [W, r] = dev({}, { tipo: "e", l: [["A1", 2]], ok: [["B7", 2]] }, {}); A.ok(r.ok, r.msg); A.deepEqual(pr(W), [["A1", 8, 5], ["C89A", 20, 2.19], ["B7", 2, 3]]); A.equal(W.H.puts[0].items[2].cost_price, 9); A.equal(W.H.puts[0].items[2].product_id, "p3");
[W, r] = dev({}, { tipo: "g", res: "d", l: [["C89A", 1]] }, {}); A.ok(r.ok, r.msg); A.deepEqual(pr(W), [["A1", 10, 5], ["C89A", 20, 2.19], ["GARANTÍA C89A", 1, -2.19]]); A.equal(W.n.total, 91.61);
for (const o of [{ itemsRompe: true }, { rechaza: true }, { v2Falla: true }]) { [W, r] = dev(o, { tipo: "g", res: "d", l: [["C89A", 1]] }, {}); A.equal(r.estado, "error"); A.match(r.msg, /quedó como estaba|no toqué/); A.deepEqual(pr(W), [["A1", 10, 5], ["C89A", 20, 2.19]]); A.equal(props.DVH_caso1, undefined); }
console.log("líneas con precio fijo: todo bien");
