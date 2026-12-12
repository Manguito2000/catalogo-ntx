// (12 dic 2026) ADMIN › Cobros › Efectivo: todo el efectivo que trae un vendedor, en una lista, y recibirlo de una vez.
const { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);
const W = cargar(); const { X, ctx } = W;
const run = c => require("vm").runInContext(c, ctx);
// el bloque de «Efectivo» vive en FASE3 (fuera del bloque que carga el arnés): se carga aparte, con lo mínimo que necesita
const fs = require("fs"), app = fs.readFileSync(require("path").join(__dirname, "..", "..", "fuente", "app.js"), "utf8");
const a0 = app.indexOf("/* --- (12 dic 2026) ADMIN › Cobros › Efectivo"), a1 = app.indexOf("async function f3Acta(id){"); if(a0 < 0 || a1 < a0) throw new Error("no encuentro el bloque Efectivo");
run("var F3 = { entAdm:[], entUsados:[] };");
for(const f of ["admNorm", "admVenOk", "admVenTxt", "admAgrupa", "cbB64", "r2", "admCorrige", "admCobCarga"]) { try{ run("typeof " + f + " !== 'undefined'") || run("var " + f + " = globalThis." + f + " || function(){ return arguments[0]; }"); }catch(e){} }
run(app.slice(a0, a1).replace(/^const /gm, "var ").replace(/^function /gm, "function ").replace(/^async function /gm, "async function "));
const cob = (id, n, nn, cn, ef, extra) => Object.assign({ partes: [{ k: "ef", m: ef }], id, n, nn, cn, rec: "E-" + id, ven: "Elías", est: "cobrado", ef, nom: ef, ab: ef, bv: ef, ad: 0, reg: [], gr: "", tb: "", npen: 100 }, extra || {});
// notas: a = sin pagos antes (completo), b = ya tenía pagos (saldo), c = queda debiendo (abono), d y e = pago de dos notas
const np = (id, pen, pag) => ({ id, num: id, c: "c1", cn: "X", tag: "elias", pen, pag, tot: pen + pag });
run(`AD.cb.d = { cob: [], np: [] }; F3.entAdm = []; F3.entUsados = [];`);
run(`AD.cb.d.np = ${JSON.stringify([np("a", 100, 0), np("b", 40, 60), np("c", 200, 0), np("d", 30, 0), np("e", 20, 0), np("f", 50, 0)])};
AD.cb.d.cob = ${JSON.stringify([
  cob("1", "a", "NE4190", "AUTOMAX", 100, { npen: 100, bv: 100 }),
  cob("2", "b", "NE4180", "LA 5", 40, { npen: 40, bv: 40 }),
  cob("3", "c", "NE4185", "FRIO", 50, { npen: 200, bv: 50, partes: [{ k: "ef", m: 50 }, { k: "ze", m: 20 }] }),
  cob("4", "d", "NE4170", "DOS NOTAS", 30, { npen: 30, bv: 30, gr: "G1", rec: "E-9", nom: 50 }),
  cob("5", "e", "NE4171", "DOS NOTAS", 20, { npen: 20, bv: 20, gr: "G1", rec: "E-9", nom: 50 }),
  cob("6", "f", "NE4300", "ZELLE SOLO", 0, { npen: 50, bv: 50, ef: 0, ze: 50, nom: 50 }),
  cob("7", "a", "NE4301", "YA ESTA", 10, { reg: ["ef"] }),
  cob("8", "a", "NE4302", "DE ADMIN", 10, { ad: 1 }),
  cob("9", "a", "NE4303", "CONFIRMADO", 10, { est: "confirmado" }),
  cob("10", "a", "NE4181", "OTRO VENDEDOR", 70, { ven: "Gabriel", npen: 70, bv: 70 })])};`);
const V = run("efVendedores()");
eq("dos vendedores con efectivo", V.map(v => v.ven), ["Elías", "Gabriel"].sort((a, b) => V.find(v => v.ven === a).total < V.find(v => v.ven === b).total ? 1 : -1));
const e = V.find(v => v.ven === "Elías");
eq("total de Elías (100+40+50+30+20)", e.total, 240); eq("notas de Elías", e.nNotas, 6 - 1 /* 4 filas sueltas + un pago de 2 notas = 5 */);
eq("ordenadas por número de nota, de mayor a menor", e.items.map(i => i.nn), ["NE4190", "NE4185", "NE4180", "NE4170 + NE4171"]);
eq("tipos", e.items.map(i => i.k), ["completo", "abono", "saldo", "completo"]);
eq("el abono dice cuánto queda debiendo", e.items[1].falta, 150);
si("el zelle, el ya registrado, el de administración y el confirmado no cuentan", !e.items.some(i => /4300|4301|4302|4303/.test(i.nn)));
// lo ya recibido en otra entrega no vuelve a salir
run(`F3.entUsados = ["2"]`); eq("sin lo ya recibido", run("efVendedores()").find(v => v.ven === "Elías").total, 200); run(`F3.entUsados = []`);
// lo que el vendedor ya anotó para entregar se marca
run(`F3.entAdm = [{ id:"x", est:"pendiente", items:[{ c:"1" }], total:100 }]`); si("marca «ya lo anotó»", run("efItems()").find(i => i.key === "1").ya); run(`F3.entAdm = []`);
// pantalla
let h = run("efHtml()"); si("lista de vendedores con su total", /Elías/.test(h) && /\$240/.test(h) && /data-ad="efsel"/.test(h));
run(`AD.ef.ven = "elias"`); h = run("efHtml()");
si("total grande y cantidad de notas", /Efectivo que recibirás de Elías/.test(h) && /\$240/.test(h) && /5 notas/.test(h));
si("etiquetas", /Pago completo/.test(h) && /Saldo/.test(h) && /Abono/.test(h) && /Queda debiendo \$150/.test(h));
si("pago mixto lo aclara no, pago de varias notas no tiene Corregir", /Pago de varias notas/.test(h));
si("botón Recibí con el total", /RECIBÍ \$240/.test(h)); si("Corregir en los pagos de una sola nota", (h.match(/data-ad="efcorr"/g) || []).length === 3);
// corregir: pide confirmación
run(`AD.ef.corr = "3"`); si("confirma antes de corregir", /¿Corregir E-3\?/.test(run("efHtml()"))); run(`AD.ef.corr = ""`);
// recibir todo
let env = []; ctx.admSrv = async (a, q) => { env.push([a, q]); return a === "adreg" ? { estado: "ok", reg: { ok: true } } : { estado: "ok", ent: [], usados: ["1", "2", "3", "G1"] }; };
run("admSrv = globalThis.admSrv; admCobCarga = async function(){}; admRender = function(){}; window.scrollTo = function(){};");
run(`efRecibe({ dataset:{} })`).then(async () => {
  const x = JSON.parse(Buffer.from(env[0][1].x.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  eq("manda f3entadm", env[0][0], "f3entadm"); eq("con el total", x.total, 240); eq("con 4 cobros (el pago de dos notas va junto)", x.items.map(i => i.c), ["1", "3", "2", "G1"]);
  eq("vendedor", x.tag, "elias"); eq("monto recibido = total", x.m, "240");
  eq("registra en Holded los de solo efectivo (el del banco no)", env.filter(e => e[0] === "adreg").map(e => e[1].id), ["1", "2", "4", "5"]); eq("el del banco queda por registrar", run("AD.ef.ult.sin.length"), 1); eq("registrados", run("AD.ef.ult.reg"), ["NE4190", "NE4180", "NE4170 + NE4171"]);
  eq("queda el aviso del acta", run("AD.ef.ult.rec"), 240); eq("vuelve a la lista", run("AD.ef.ven"), "");
  // otro monto
  run(`AD.ef.ven = "gabriel"; AD.ef.otro = true; AD.ef.ult = null; $ = function(i){ return { efm:{ value:"60,50" }, efn:{ value:"faltaron 9,50" } }[i] || { value:"", dataset:{} }; };`);
  env = []; await run(`efRecibe({ dataset:{ otro:"1" } })`);
  const y = JSON.parse(Buffer.from(env[0][1].x.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  eq("otro monto", [y.m, y.n, y.total], ["60.50", "faltaron 9,50", 70]); si("con diferencia", run("AD.ef.ult.dif"));
  // corrección: «Listo» devuelve el efectivo corregido a la lista
  run(`AD.ef.from = { k:"elias", ven:"Elías", tag:"elias", n:"c", cn:"FRIO" }; CB.ok = { cobro:{ id:"N1", n:"c", ad:1, est:"cobrado", ef:75, rec:"A-0007", cn:"FRIO", nn:"NE4185" } }; AD.cb.d.cob = AD.cb.d.cob.filter(c => c.id !== "3"); AD.ef.lin = {}; F3.entUsados = [];`);
  si("efCierra devuelve true", run("efCierra()")); eq("sigue en Efectivo", run("AD.cb.sub"), "ef");
  const e2 = run("efVendedores()").find(v => v.ven === "Elías");
  eq("el cobro corregido cuenta en el total", e2.total, 240 - 50 + 75); eq("y se ve como corregido", e2.lin.map(l => l.nn), ["NE4185"]);
  si("se ve en pantalla", /Corregido/.test(run("efHtml()")));
  // si el cobro corregido ya se recibió, desaparece
  run(`F3.entUsados = ["N1"]`); eq("ya recibido: ya no sale", run("efVendedores()").find(v => v.ven === "Elías").lin.length, 0);
  console.log(mal ? "HAY FALLAS: " + mal : "todo bien (" + ok + ")"); process.exit(mal ? 1 : 0);
});
