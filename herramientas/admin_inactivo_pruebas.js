// Prueba de la pausa de ADMIN sin toques (fuente/app.js, bloque «Ahorro de llamadas a Holded»). Uso: node herramientas/admin_inactivo_pruebas.js
const fs = require("fs"), assert = require("assert"), vm = require("vm");
const src = fs.readFileSync(__dirname + "/../fuente/app.js", "utf8");
const i = src.indexOf("/* Ahorro de llamadas a Holded: ADMIN solo"), j = src.indexOf("/* ---------- Mis recibos");
assert(i > 0 && j > i, "no encuentro el bloque");
let ahora = 1e12, cargas = 0, timers = [], oyentes = {};
const C = { Date: { now: () => ahora }, S: { adm: true }, AD: { t: 0 }, document: { hidden: false, addEventListener: (e, f) => { (oyentes[e] = oyentes[e] || []).push(f); } },
  admCarga: () => { cargas++; C.AD.t = ahora; }, setInterval: (f, ms) => timers.push([f, ms]) };
vm.createContext(C); vm.runInContext(src.slice(i, j), C);
const tic = () => timers.forEach(([f]) => f()), pasa = ms => { ahora += ms; }, toca = () => (oyentes.pointerdown || []).forEach(f => f());
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
pasa(300000); tic(); ok(cargas === 1, "con toques recientes (5 min) recarga");
pasa(300000); tic(); ok(cargas === 1, "a los 10 min sin tocar se pausa: no recarga");
pasa(300000); tic(); ok(cargas === 1, "15 min sin tocar: sigue pausada");
pasa(300000); tic(); ok(cargas === 1, "sigue pausada");
toca(); ok(cargas === 2, "al tocar la pantalla recarga de inmediato");
pasa(60000); toca(); ok(cargas === 2, "tocar de nuevo sin estar pausada no recarga");
C.document.hidden = true; pasa(300000); tic(); ok(cargas === 2, "pantalla oculta: no recarga");
C.document.hidden = false; C.S.adm = false; pasa(10000); toca(); tic(); ok(cargas === 2, "sin sesión de administración no recarga");
console.log("admin inactivo: " + n + " comprobaciones bien");
