// (10 dic 2026) ADMIN › Cobros: buscador fijo que ignora el filtro de vendedor, y retención/comprobante en el formulario de cobro de administración.
const { cargar, CFG } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);
const sec = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 1000 - 3600;
(async () => {
  const urls = [];
  const W = cargar({ fetch: u => { urls.push(String(u)); return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify({ estado: "ok", ret: { n4: { n: "n4", rt: 75, cp: "whatsapp" } } })), json: () => Promise.resolve(CFG) }); } });
  W.ctx.localStorage.setItem("ntx-cod", "RM"); W.ctx.localStorage.setItem("ntx-disp", "dispositivo123456");
  const nota = (id, num, cn, ven, fac) => ({ id, num, c: "c" + id, cn, tag: ven.toLowerCase(), ven, f: sec("2026-11-27"), v: sec("2026-11-29"), tot: 870.58, pag: 0, pen: 870.58, d: 0, fac: fac || null, ln: null, pg: [], pc: [], ivr: 0, rt: 0 });
  W.ctx.S.adm = "ADM"; W.X.AD.ven = "gabriel";   // filtro de vendedor puesto en Gabriel
  W.X.AD.cb.d = { cob: [], arch: [], car: [], ivp: [], tasas: [["2026-12-10", 40]], nn: 6, nf: "2026-11-27", np: [nota("n4", "NE4279", "ESTACION DE SERVICIO MARIPEREZ CA", "Natasha", ["000019", 16387]), nota("n5", "NE4300", "TALLER SIN DUEÑO", "Sin vendedor"), nota("n6", "NE4001", "CLIENTE DE GABRIEL", "Gabriel")] };
  W.X.AD.cb.sub = "reg"; W.X.AD.cb.msg = [];
  let h = W.X.admCobros();
  si("1 buscador fijo arriba", /id="admQ2"/.test(h) && /Registrar un cobro/.test(h)); si("1 resto envuelto", /id="admResto"/.test(h) && /<\/div>$/.test(h.trim()));
  let p = W.X.admPicker("4279"); si("2 NE4279 de otra vendedora sale pese al filtro", /NE4279/.test(p) && /FACTURA 000019/.test(p));
  p = W.X.admPicker("mariperez"); si("2 por nombre", /NE4279/.test(p));
  p = W.X.admPicker("4300"); si("2 sin vendedor sale", /NE4300/.test(p));
  p = W.X.admPicker("9999"); si("3 sin resultado dice cuántas leyó", /Revisé 6 notas/.test(p) && /2026|nov|27/i.test(p));
  p = W.X.admPicker(""); si("4 sin búsqueda sí respeta el filtro", /NE4001/.test(p) && !/NE4279/.test(p));
  // formulario: nota con factura de otra vendedora
  W.ctx.VISTA = "admin"; W.X.admNotaAbre("n4"); const f = W.X.cbFormHtml();
  si("5 formulario trae retención", /Retención de IVA/.test(f) && /No retiene/.test(f) && /Factura AdriMan 000019/.test(f));
  si("5b otras retenciones en el formulario", /Otras retenciones/.test(f) && /data-tp="mun"/.test(f));
  si("5 llave de administración", W.X.cbK().k === "ADM");
  await W.X.cbRetSet("n4", 75, "whatsapp"); const u = urls.find(u => /a=ret/.test(u)); si("6 envía ret con k", u && new URL(u, "http://x").searchParams.get("k") === "ADM");
  si("6 conserva el resto de retenciones", W.X.CB.ret && W.X.CB.ret.n4 && W.X.CB.ret.n4.rt === 75);
  // retención municipal: 1,25 % del neto, aparte del IVA, cuando hay comprobante municipal subido
  W.X.CB.otras = { n4: [{ tp: "mun", url: "u", t: 1 }] }; W.X.admNotaAbre("n4"); const fm = W.X.cbFormHtml(); si("8 muestra retención municipal 1,25 %", /Retención municipal 1,25 % del neto/.test(fm) && /−\$10,88/.test(fm) && /\$859,70/.test(fm));
  W.X.CB.otras = {}; W.X.admNotaAbre("n4"); si("8 sin comprobante municipal no muestra el cálculo", !/Retención municipal 1,25/.test(W.X.cbFormHtml()));
  W.X.admNotaAbre("n5"); const f2 = W.X.cbFormHtml(); si("7 nota sin factura no muestra retención", !/Retención de IVA/.test(f2) && !/Solicitar factura/.test(f2));
  console.log(ok + " bien, " + mal + " mal"); if(mal) process.exit(1);
})();
