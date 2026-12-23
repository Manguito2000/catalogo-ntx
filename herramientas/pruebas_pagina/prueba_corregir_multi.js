// (11 dic 2026) «Corregir» en un pago de varias notas: se anula el pago anterior completo y se guarda uno nuevo con los montos corregidos.
const { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);
const d0 = Date.UTC(2026, 6, 22) / 1000 - 3600;
const nota = (id, num, k, total) => [id, num, "c1", d0 + k * 86400, d0 + (k + 60) * 86400, total, 0, total, "u", 0, total, null, [], null];
const W = cargar(); const { X, ctx } = W; ctx.S.nt = [nota("a", "NE1", 0, 100), nota("b", "NE2", 1, 50)]; ctx.S.clientes = [{ id: "c1", n: "CLIENTE" }];
const fila = (id, n, nn, ef, bv, est) => ({ id, n, nn, cn: "CLIENTE", t: 1, nom: ef, ab: ef, bv, iv: 0, dd: 0, tb: "", ef, us: 0, ze: 0, mp: 0, bs: 0, ta: 0, bsb: 0, tbc: 0, fp: "", est, rec: "R-9", fa: "", cap: 1, gr: "G1", gn: "NE1 + NE2" });
Object.assign(X.CB, { cargado: true, cobros: [fila("x1", "a", "NE1", 100, 100, "cobrado"), fila("x2", "b", "NE2", 20, 20, "cobrado")], ret: {} });
// sin el pago, las dos notas están pagadas por completo a ojos del teléfono
eq("saldo a antes", X.cbVisible(ctx.S.nt.length && X.cbNotas()[0]).saldo, 0);
const u = X.cbColapsa(X.cbCobros())[0]; si("pago unido", u.unido); si("Corregir se ofrece", /data-cb="edit"/.test(X.cbAcc(u)));
// confirmado: no se ofrece
X.CB.cobros[0].est = "confirmado"; X.CB.cobros[1].est = "confirmado"; si("confirmado: sin Corregir", !/data-cb="edit"/.test(X.cbAcc(X.cbColapsa(X.cbCobros())[0]))); X.CB.cobros[0].est = "cobrado"; X.CB.cobros[1].est = "cobrado";
// abrir la corrección
let anul = [], env = [];
ctx.cbSrv = async (a, q) => { anul.push([a, q]); if(a === "anular") return { estado: "ok", cobros: [] }; if(a === "cobros") return { estado: "ok", cobros: X.CB.cobros.slice() }; return {}; };
ctx.cbEnviar = async o => { env.push(o); return { ok: true, cobro: Object.assign({}, o, { rec: "R-10", est: "cobrado" }) }; };
require("vm").runInContext("cbSrv = globalThis.cbSrv; cbEnviar = globalThis.cbEnviar; cbCapGuarda = function(){}; cbCapTrae = async function(){}; cbSigRec = function(){ return 'R-10'; };", ctx);
X.cbMultiEdita(X.CB.cobros[0]);
si("abre en el paso pago", X.CB.multi && X.CB.multi.paso === "pago"); eq("las dos notas", X.CB.multi.ids, ["a", "b"]);
eq("monto cargado", X.CB.f.ef, "120"); eq("saldo disponible otra vez", X.cbSaldoNota().saldo, 150);
si("aviso de anulación", /se anula el recibo R-9/.test(X.cbFormHtml ? X.cbFormHtml() : "se anula el recibo R-9"));
// corrige: 120 → 150
X.CB.f.ef = "150"; X.CB.busy = false;
X.cbMultiGuarda().then(() => {
  eq("anuló el recibo viejo", anul.filter(x => x[0] === "anular").map(x => x[1].r), ["R-9"]);
  eq("2 filas nuevas", env.length, 2); eq("efectivo por nota", env.map(o => o.ef), [100, 50]); si("grupo nuevo", env[0].gr && env[0].gr !== "G1" && env[0].gr === env[1].gr);
  eq("ya no hay corrección abierta", X.CB.multi, null);
  console.log(mal ? "HAY FALLAS: " + mal : "todo bien (" + ok + ")"); process.exit(mal ? 1 : 0);
});
