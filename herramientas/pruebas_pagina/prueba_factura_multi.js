// (10 dic 2026) Un pago para varias notas de la MISMA factura AdriMan, e IVA marcado como cobrado por administración.
const { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);
const d0 = Date.UTC(2026, 6, 22) / 1000 - 3600;
// [id, número, cliente, fecha, vence, total, pagado, pendiente, tarifa, desc%, saldoReal, saldoBs, pagos, fac]
const nota = (id, num, k, total, tar, fac, pag = 0) => [id, num, "c1", d0 + k * 86400, d0 + (k + 60) * 86400, total, pag, total - pag, tar, 0, total - pag, tar === "b" ? total - pag : null, pag ? [["p" + id, pag, d0]] : [], fac];
function nuevo(notas, cobros = [], ret = {}){ const W = cargar(); W.ctx.S.nt = notas; W.ctx.S.clientes = [{ id: "c1", n: "2020 AUTO ELECTRIC" }]; Object.assign(W.X.CB, { cobros, cargado: true, ret }); return W; }
const F = o => Object.assign({ ef:"", us:"", ze:"", mp:"", bs:"", bsb:"", tb:"", ta:"", fp:"2026-12-09", rf:"", dd:"", dc:"", nv:"" }, o);

// 1) Las 4 notas de la factura 000015 (USD) entran juntas; una nota sin factura y una de otra factura no se mezclan
{ const L = [nota("a", "NE3965", 0, 433.70, "u", ["000015", 69.39]), nota("b", "NE3966", 0, 480.50, "u", ["000015", 76.88]), nota("c", "NE3989", 8, 199.75, "u", ["000015", 31.96]), nota("d", "NE4015", 21, 203.70, "u", ["000015", 32.59]),
    nota("e", "NE5000", 30, 100, "u", null), nota("f", "NE5001", 31, 50, "u", ["000020", 8])];
  const W = nuevo(L); eq("candidatas", W.X.cbMultiCand("c1").length, 6); eq("hay 4 de la misma factura", W.X.cbMultiHay("c1"), 4); eq("factura 15", W.X.cbMultiHay("c1", "f15"), 4);
  W.X.CB.multi = { cid: "c1", ids: ["a"], paso: "notas", bcv: null, man: false, ap: [] };
  const h = W.X.cbMultiNotasHtml(); si("sin factura bloqueada", /NE5000[\s\S]*?· sin factura/.test(h)); si("otra factura bloqueada", /NE5001[\s\S]*?· otra factura/.test(h)); si("aviso", /misma factura/.test(h));
  // pago global: neto 1317,65 + IVA 210,82 = 1528,47 en bolívares a tasa acordada
  W.X.CB.multi = { cid: "c1", ids: ["a", "b", "c", "d"], paso: "pago", bcv: false, k: "f15", man: false, ap: [] }; W.X.CB.f = F({ bs: "1528,47", bsb: "611388", ta: "400" });
  const m = W.X.cbMultiCalc(); eq("saldo neto", m.x.saldo, 1317.65); eq("IVA esperado", m.x.ivaP, 210.82); eq("IVA del pago", m.R.iv, 210.82);
  eq("neto a cada nota", m.R.filas.map(f => f.bv), [433.70, 480.50, 199.75, 203.70]); eq("IVA a cada nota", m.R.ivs, [69.39, 76.88, 31.96, 32.59]); eq("sin sobrante", m.R.sobraV, 0);
  // lo que se manda al receptor
  const env = []; W.X.CB.busy = false; W.ctx.cbEnviar = async o => { env.push(o); return { ok: true, cobro: Object.assign({}, o, { rec: "R-0001", est: "cobrado" }) }; };
  // cbEnviar es una función del bloque: se reemplaza en el contexto
  require("vm").runInContext("cbEnviar = globalThis.cbEnviar; cbCapGuarda = function(){}; cbSigRec = function(){ return 'R-0001'; };", W.ctx);
  W.X.cbMultiGuarda().then(() => {
    eq("4 filas", env.length, 4); eq("iv por fila", env.map(o => o.iv), [69.39, 76.88, 31.96, 32.59]); eq("bs incluye IVA", env.map(o => o.bs), [503.09, 557.38, 231.71, 236.29]);
    eq("ab sin IVA", env.map(o => o.ab), [433.70, 480.50, 199.75, 203.70]); eq("factura en cada fila", env.map(o => o.fa), ["000015", "000015", "000015", "000015"]);
    eq("Bs repartidos al centavo", Math.round(env.reduce((s, o) => s + o.bsb, 0) * 100) / 100, 611388); eq("mismo grupo", new Set(env.map(o => o.gr)).size, 1);
    fin();
  });
}
let pend = 1; function fin(){ if(--pend) return;
  // 2) Neto ya pagado en Holded, IVA sin anotar → «Falta IVA»; con la marca de administración (ivc) desaparece
  { const L = [nota("a", "NE3965", 0, 433.70, "u", ["000015", 69.39], 433.70), nota("b", "NE3966", 0, 480.50, "u", ["000015", 76.88], 480.50)];
    const W = nuevo(L); eq("sigue en pendientes por IVA", W.X.cbRows().length, 2); eq("falta IVA", W.X.cbIvaFalta(W.X.cbNotas()[0]), 69.39);
    eq("solo-IVA también se juntan", W.X.cbMultiHay("c1", "f15"), 2);
    const W2 = nuevo(L, [], { a: { rt: 0, ivc: "10/12/2026 · administración" }, b: { rt: 0, ivc: "10/12/2026 · administración" } });
    eq("marcado: sale de pendientes", W2.X.cbRows().length, 0); eq("falta 0", W2.X.cbIvaFalta(W2.X.cbNotas()[0]), 0); si("ivaOk", W2.X.cbIvaOk(W2.X.cbNotas()[0]));
    // solo IVA en un pago para las dos
    W.X.CB.multi = { cid: "c1", ids: ["a", "b"], paso: "pago", bcv: false, k: "f15", man: false, ap: [] }; W.X.CB.f = F({ bs: "146,27", bsb: "58508", ta: "400" });
    const m = W.X.cbMultiCalc(); eq("solo IVA: neto 0", m.x.saldo, 0); eq("solo IVA: todo es IVA", m.R.iv, 146.27); eq("reparto IVA", m.R.ivs, [69.39, 76.88]); }
  // 3) BCV: notas de la misma factura en tasa BCV, pago en bolívares con IVA
  { const L = [nota("a", "NE4300", 0, 850, "b", ["000030", 160]), nota("b", "NE4301", 1, 425, "b", ["000030", 80])];
    L.forEach(r => { r[11] = r[5] / 0.85; });
    const W = nuevo(L); W.X.CB.multi = { cid: "c1", ids: ["a", "b"], paso: "pago", bcv: true, k: "f30", man: false, ap: [] }; W.X.CB.f = F({ bs: "1740" });
    const m = W.X.cbMultiCalc(); eq("BCV saldo", m.x.saldo, 1500); eq("BCV IVA", m.R.iv, 240); eq("BCV neto", m.R.filas.map(f => f.bv), [1000, 500]); eq("BCV IVA notas", m.R.ivs, [160, 80]); }
  // 4) ADMIN: la tarjeta de IVA por confirmar
  { const W = cargar(); const h = W.X.admIvaCard({ fa: "000015", cn: "2020 AUTO ELECTRIC C.A.", ven: "Reinhard", iva: 210.82, rec: 0, rt: 0, nts: [["a", "NE3965"], ["b", "NE3966"], ["c", "NE3989"], ["d", "NE4015"]] });
    si("tarjeta", /FACTURA 000015/.test(h) && /NE3965 \+ NE3966 \+ NE3989 \+ NE4015/.test(h) && /\$210,82/.test(h) && /data-k="completo"/.test(h) && /data-k="r75"/.test(h));
    W.X.AD.cb.busy = "iva000015"; W.X.AD.cb.ivaK = "completo"; const h2 = W.X.admIvaCard({ fa: "000015", cn: "X", ven: "R", iva: 1, rec: 0, rt: 0, nts: [["a", "NE1"], ["b", "NE2"]] });
    si("marcando visible", /MARCANDO…/.test(h2) && /no hace falta tocar de nuevo/.test(h2) && /aria-busy="true"/.test(h2) && (h2.match(/disabled/g) || []).length === 3); }
  console.log(ok + " bien, " + mal + " mal"); if(mal) process.exit(1);
}
