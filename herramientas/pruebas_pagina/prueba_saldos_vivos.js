// (22 dic 2026, NE4212) Recargar datos.json no debe pisar los saldos al momento: un cobro ya registrado no vuelve a salir «por confirmar».
const vm = require("vm"), { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const vieja = () => [["n1", "NE4212", "c1", 1793660400, 1796425200, 804.01, 0, 804.01, "b", 15, 804.01, 945.89, [], null, "BAT-VEN"]];
const W = cargar(); W.ctx.S.clientes = []; W.ctx.S.nt = vieja(); W.ctx.S.fecha = "2026-12-21T20:02:40+00:00";
W.ctx.VIVO = null;
W.X.CB.cobros = [{ id: "k1", n: "n1", est: "confirmado", ab: 208.99, bv: 245.87, pg: [["p1", 208.99]], t: 1 }]; W.X.CB.cargado = true;
const ver = () => { const r = W.X.cbRows()[0]; return [r.saldo, r.pc]; };
eq("1 datos viejos: se descuenta como por confirmar", ver(), [700.02, 245.87]);
vm.runInContext('cbVivo({ n1:[804.01, 208.99, 595.02, 15, [["p1", 208.99, 1797980400, "CAJA CHICA", 0]], null] })', W.ctx);
eq("2 saldo al momento: nada por confirmar", ver(), [700.02, 0]);
W.ctx.S.nt = vieja(); vm.runInContext("cbVivoRepone()", W.ctx);
eq("3 tras recargar datos.json se conserva", ver(), [700.02, 0]);
W.ctx.S.nt = vieja(); W.ctx.S.fecha = "2099-01-01T00:00:00+00:00"; vm.runInContext("cbVivoRepone()", W.ctx);
eq("4 datos más nuevos mandan", W.ctx.S.nt[0][6], 0);
console.log(ok + " bien, " + mal + " mal"); process.exit(mal ? 1 : 0);
