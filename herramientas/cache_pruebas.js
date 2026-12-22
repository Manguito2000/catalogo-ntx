// Pruebas de la copia en trozos (cgPon / cgLee / cgBorra), de la lectura única de la lista en conciliarCobros0 y de pdProductos con copia.
// Uso: node herramientas/cache_pruebas.js
const fs = require("fs"), vm = require("vm"), assert = require("assert");
function sandbox(extra) {
  const mem = {}, ca = { get: k => (k in mem ? mem[k] : null), put: (k, v) => { assert(String(v).length <= 100000, "clave > 100 KB: " + k); mem[k] = v; },
    putAll: o => Object.keys(o).forEach(k => ca.put(k, o[k])), getAll: ks => { const r = {}; ks.forEach(k => { if (k in mem) r[k] = mem[k]; }); return r; },
    remove: k => { delete mem[k]; }, removeAll: ks => ks.forEach(k => delete mem[k]) };
  const llamadas = []; const C = Object.assign({ console, Logger: { log() {} }, CacheService: { getScriptCache: () => ca }, mem, llamadas }, extra || {});
  vm.createContext(C); return C;
}
const carga = (C, f) => vm.runInContext(fs.readFileSync(__dirname + "/" + f, "utf8"), C);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// 1) trozos: valor de 250 KB va y viene entero; al borrar no queda nada; sin copia devuelve null
let C = sandbox(); carga(C, "cobranzas_apps_script.gs");
const grande = { a: "x".repeat(250000), b: [1, 2, 3] };
vm.runInContext("cgPon", C)("K1", grande, 60);
ok(Object.keys(C.mem).filter(k => k.indexOf("K1#") === 0).length === 4, "250 KB = 3 trozos + contador");
ok(JSON.stringify(vm.runInContext("cgLee", C)("K1")) === JSON.stringify(grande), "vuelve igual");
vm.runInContext("cgBorra", C)("K1"); ok(Object.keys(C.mem).length === 0, "borrado completo");
ok(vm.runInContext("cgLee", C)("K1") === null, "sin copia: null");
vm.runInContext("cgPon", C)("K2", { z: 1 }, 60); delete C.mem["K2#0"]; ok(vm.runInContext("cgLee", C)("K2") === null, "trozo perdido: null (se vuelve a pedir a Holded)");

// 2) pdProductos: la segunda vez sale de la copia; con true va a Holded
C = sandbox(); let pg = 0;
C.pdGet = r => { C.llamadas.push(r); return r === "products?page=1" ? [{ id: "i1", sku: "ab1", price: 5, stock: 3, rates: [], tags: [] }] : []; };
carga(C, "cobranzas_apps_script.gs"); carga(C, "pedidos_apps_script.gs"); C.pdGet = r => { C.llamadas.push(r); return r === "products?page=1" ? [{ id: "i1", sku: "ab1", price: 5, stock: 3, rates: [], tags: [] }] : []; };
let a = vm.runInContext("pdProductos()", C); ok(a.AB1 && a.AB1.stock === 3, "lee productos"); const l1 = C.llamadas.length;
vm.runInContext("pdProductos()", C); ok(C.llamadas.length === l1, "segunda lectura sin llamadas");
vm.runInContext("pdProductos(true)", C); ok(C.llamadas.length > l1, "fresco = vuelve a Holded");

// 3) conciliarCobros0: con más de 3 notas lee la lista una vez; con 2 usa llamadas sueltas
function conc(nNotas) {
  const X = sandbox(), filas = []; for (let i = 0; i < nNotas; i++) filas.push({ notaId: "n" + i, estado: "cobrado" });
  X.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; X.MailApp = { sendEmail() {} };
  carga(X, "cobranzas_apps_script.gs");
  X.hojaCobros = () => ({}); X.leerCobros = () => filas; X.cobrosRevisarCuentas = () => {}; X.fcMarcarEmitidas = () => {}; X.tasaBcvAlDia = () => {}; X.aviso = () => {};
  X.conciliarNota = () => 1; X.holded = r => { X.llamadas.push(r); if (r.indexOf("starttmp") > 0) return filas.map(f => ({ id: f.notaId })); return { id: r.split("/").pop() }; };
  const res = vm.runInContext("conciliarCobros0()", X); return { res, ll: X.llamadas };
}
let r = conc(10); ok(r.ll.length === 1 && r.ll[0].indexOf("starttmp") > 0 && /10 confirmados/.test(r.res), "10 notas: 1 llamada de lista, 10 confirmadas");
r = conc(2); ok(r.ll.length === 2 && r.ll.every(x => /invoice\/n\d$/.test(x)), "2 notas: una llamada por nota");

// 4) las tres revisiones comparten una sola lectura; pocas notas = sueltas
{
  const X = sandbox(); carga(X, "cobranzas_apps_script.gs");
  X.holded = r => { X.llamadas.push(r); return r.indexOf("starttmp") > 0 ? Array.from({ length: 12 }, (_, i) => ({ id: "n" + i })) : { id: r.split("/").pop() }; };
  let leer = vm.runInContext("lectorNotas(0)", X);
  for (let i = 0; i < 12; i++) ok(leer("n" + i).id === "n" + i, "nota correcta");
  ok(X.llamadas.length === 4, "12 notas: 3 sueltas + 1 lista");
  leer("vieja"); ok(X.llamadas.length === 5, "la que no está en la lista se pide suelta");
  X.llamadas.length = 0; leer = vm.runInContext("lectorNotas(10)", X); leer("n1"); leer("n2"); ok(X.llamadas.length === 1, "muchas previstas: solo la lista");
}

// 5) ciclo: el mapa número→pedido solo se pide si hay una nota por revisar que lo necesite, y queda en copia
{
  const X = sandbox(); carga(X, "cobranzas_apps_script.gs"); carga(X, "pedidos_apps_script.gs");
  const nota = { id: "n1", docNumber: "NE1", tags: ["so260001"], date: 1 };
  let fila = { notaId: "n1", visto: "x" };
  X.pdHoja = () => ({ appendRow() {} }); X.pdFilas = () => [fila]; X.pdSkus = () => ({}); X.pdPon = () => {};
  X.pdGet = r => { X.llamadas.push(r); return r.indexOf("documents/invoice?") === 0 ? [nota] : []; };
  vm.runInContext("pdRevisarNotas(false)", X); ok(X.llamadas.length === 1, "nota ya revisada: solo la lista de notas");
  fila = { notaId: "otra" }; X.llamadas.length = 0;
  vm.runInContext("pdRevisarNotas(false)", X); ok(X.llamadas.length === 3, "nota por revisar: lista + mapa (2)");
  X.llamadas.length = 0; vm.runInContext("pdRevisarNotas(false)", X); ok(X.llamadas.length === 1, "segunda corrida: mapa de la copia");
}
console.log("cache: " + n + " comprobaciones bien");
