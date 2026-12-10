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
