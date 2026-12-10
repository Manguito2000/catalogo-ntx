// (10 dic 2026, NE4279 Mariperez) Nota BCV con descuento global 23,5 % = 15 % de ajuste BCV y 10 % real por compra mayor:
// la base es la de la factura ($1.024,21 BCV), no $1.138,01; con el 75 % retenido el IVA del cliente ($40,97) sale primero del pago.
const { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const W = cargar(), X = W.X;
eq("factor 23,5 %", Math.round(X.FDN(23.5) * 100) / 100, 0.85); eq("factor 15 %", X.FDN(15), 0.85); eq("factor 0", X.FDN(0), 1); eq("factor 12 % (legado)", X.FDN(12), 0.88);
const fila = ["n1", "NE4279", "c1", 1795215600, 1795474800, 870.58, 0, 870.58, "b", 23.5, 870.58, null, [], ["000018", 163.87], "MARIPEREZ"];
const n = X.NT(fila); eq("neto BCV", X.cbNeto(n), 1024.21); eq("fila ADMIN", X.admFilaNota({ id: "n1", num: "NE4279", d: 23.5, pen: 870.58, tot: 870.58, pag: 0 }, "b")[11], 1024.21);
X.CB.ret = { n1: { rt: 75 } };
const c = X.cbCalc(n, { bs: "1051,21" }, 1024.21);
eq("IVA primero", [c.iv, c.bv, c.ab], [40.97, 1010.24, 858.7]);
const c2 = X.cbCalc(n, { bs: "500" }, 1024.21); eq("abono parcial: todo al neto", [c2.iv, c2.bv], [0, 500]);
const c3 = X.cbCalc(n, { bs: "1100" }, 1024.21); eq("pago de más: lo que pasa del neto es IVA", [c3.iv, c3.bv], [75.79, 1024.21]);
X.CB.ret = {}; const c4 = X.cbCalc(n, { bs: "1051,21" }, 1024.21); eq("sin retención: neto primero", [c4.iv, c4.bv], [27, 1024.21]);
console.log(mal ? mal + " mal, " + ok + " bien" : ok + " bien, 0 mal");
// retención municipal (comprobante subido): el cobro de $1.010,24 BCV salda además $12,79 BCV de retención → quedan $1,18 BCV (los $1,01 de la tasa)
{ const W2 = cargar(), Y = W2.X; const f2 = fila.slice(); W2.ctx.S.nt = [f2]; W2.ctx.S.clientes = [];
  Y.CB.otras = { n1: [{ tp: "mun" }] }; const m = Y.NT(f2);
  eq("municipal del abono", Y.cbMunBv(m, 1010.24), 12.79);
  Y.CB.cobros = [{ id: "k1", n: "n1", est: "confirmado", ab: 858.7, bv: 1010.24, iv: 40.97, nom: 1051.21, t: 1, pg: [["p1", 858.7]] }]; Y.CB.cargado = true;
  eq("saldo tras el cobro", Y.cbVisible(m).saldo, 1.18);
  const f3 = f2.slice(); f3[12] = [["p1", 858.7, 1, "BOLIVARES"], ["p2", 10.87, 1, "Retenciones municipales a favor"]]; f3[7] = 1.01; f3[11] = null;
  const m3 = Y.NT(f3); eq("ya en el sistema: no se cuenta dos veces", Y.cbMunBv(m3, 100), 0); }
// descuento de ADMIN en nota BCV (NE4321): $340,12 BCV, cobró $289,10 BCV en Bs + 15 % (−$51,02) → el recibo dice saldo 0, no $51,02
{ const W3 = cargar(), Z = W3.X; const f4 = ["n4", "NE4321", "c1", 1795215600, 1795474800, 289.1, 0, 289.1, "b", 15, 289.1, 340.12, [], null, "LUZ MARINA"]; W3.ctx.S.nt = [f4]; W3.ctx.S.clientes = [];
  const nb = Z.NT(f4); Z.CB.cobros = [{ id: "k4", n: "n4", est: "cobrado", ab: 245.74, bv: 289.1, nom: 289.1, t: 1, dc: 15, dcm: 51.02, dce: "aprobado" }]; Z.CB.cargado = true;
  eq("BCV: saldo del recibo con descuento", Z.cbSaldoRec({ n: "n4" }).saldo, 0);
  Z.CB.cobros[0].dch = "si"; f4[9] = 27.75; f4[7] = 245.74; f4[10] = 245.74; f4[11] = 289.1 / 0.85 * 0.85; const nb2 = Z.NT(f4);   // el sistema ya sumó el descuento y la nota ya lo trae
  Z.CB.cobros[0].est = "confirmado"; Z.CB.cobros[0].pg = [["p9", 245.74]]; f4[12] = [["p9", 245.74, 1, "BOLIVARES"]]; f4[7] = 0; f4[10] = 0; f4[11] = 0;
  eq("BCV: con el descuento ya en el sistema no se cuenta dos veces", Z.cbSaldoRec({ n: "n4" }).saldo, 0); }
console.log("municipal:", mal ? mal + " mal" : "bien");
