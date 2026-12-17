// Pruebas de entrega y recibo de piezas (devoluciones_apps_script.gs, 17 dic 2026) con hoja y avisos simulados.
const fs = require("fs"), vm = require("vm"), path = require("path");
let ok = 0, mal = 0; const t = (n, c) => { c ? ok++ : (mal++, console.log("FALLA:", n)); };
const filas = [], emitidos = [], pushAlm = [];
const hoja = { getDataRange: () => ({ getValues: () => filas.map(r => r.slice()) }), appendRow: r => filas.push(r.slice()), getLastColumn: () => 99,
  getRange: (f, c) => ({ setValue: v => { filas[f - 1][c - 1] = v; return { setFontWeight() {} }; }, getValue: () => filas[f - 1][c - 1] }) };
const ctx = { console, Math, JSON, Date, ADMIN: "ADM", VENDEDORES: { ga: { nombre: "Gabriel" }, em: { nombre: "Emerson (almacén)" } },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  vendedorDe: q => ({ g: "ga", e: "em" })[q.cod] || "", cfgPortal: () => ({ almacen: ["em"] }), json: o => o, pdSeguro: f => f(),
  pdHoja: () => hoja, pdFilas: (h, cols) => filas.slice(1).map((r, i) => { const o = { fila: i + 2 }; cols.forEach((c, k) => o[c] = r[k]); return o; }),
  pdPon: (h, cols, fila, v) => { for (const k in v) if (cols.indexOf(k) >= 0) filas[fila - 1][cols.indexOf(k)] = v[k]; },
  pdFila: (cols, v) => cols.map(c => v.hasOwnProperty(c) ? v[c] : ""), fcLee: x => JSON.parse(x), fecha: s => s, aviso() {},
  avEmite: l => emitidos.push(...l), avEnviaA: (tags, av) => { pushAlm.push({ tags, av }); return { llego: 1 }; }, dvAdm: () => ({ adm: 1 }) };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "devoluciones_apps_script.gs"), "utf8"), ctx);
const C = vm.runInContext("DV_COLS", ctx); filas.push(C.slice());
const ejec = q => ctx.dvRuta(q);
const nueva = (id) => ejec({ a: "dvnueva", cod: "g", x: JSON.stringify({ id, cli: "ELECTRIASIA", nota: "NE1", t: "g", mot: "No enciende", l: [["MT1203", 1]], prop: "d" }) });
let r = nueva("caso0001"); t("nueva", r.estado === "ok" && r.dev.length === 1);
t("campos nuevos vacíos", r.dev[0].ent === 0 && r.dev[0].rm === 0 && r.dev[0].gu === 0);
r = ejec({ a: "dvent", cod: "g", id: "caso0001", a2: "xx" }); t("destino inválido", r.estado === "error");
r = ejec({ a: "dvent", cod: "e", id: "caso0001", a2: "emerson" }); t("almacén no entrega", r.estado === "no");
r = ejec({ a: "dvrecordar", cod: "g", id: "caso0001" }); t("no recuerda si no entregó", r.estado === "error");
r = ejec({ a: "dvent", cod: "g", id: "caso0001", a2: "emerson" }); t("entrega a emerson", r.estado === "ok" && r.dev[0].ent > 0 && r.dev[0].ea === "emerson");
r = ejec({ a: "dvpor", cod: "e" }); t("almacén ve la pieza", r.estado === "ok" && r.dadas.length === 1 && r.dadas[0].cli === "ELECTRIASIA");
r = ejec({ a: "dvpor", cod: "g" }); t("vendedor no usa dvpor", r.estado === "no");
r = ejec({ a: "dvrecordar", cod: "g", id: "caso0001" }); t("recordar emerson → push al almacén", r.estado === "ok" && r.llego === 1 && pushAlm.length === 1 && pushAlm[0].tags[0] === "em" && /Gabriel/.test(pushAlm[0].av[0].ti));
r = ejec({ a: "dvrecordar", cod: "g", id: "caso0001" }); t("un recordatorio por día", r.estado === "error" && /mañana/.test(r.msg));
r = ejec({ a: "dvnodada", cod: "e", id: "caso0001" }); t("no me la han dado", r.estado === "ok" && r.dadas.length === 0 && r.otras.length === 1);
r = ejec({ a: "dvmias", cod: "g" }); t("vuelve a la lista del vendedor", r.dev[0].ent === 0 && r.dev[0].en > 0);
ejec({ a: "dvent", cod: "g", id: "caso0001", a2: "reinhard" });
t("entrega a reinhard avisa al admin", emitidos.some(x => /te entregó/.test(x.ti)));
r = ejec({ a: "dvpor", cod: "e" }); t("emerson no ve la de reinhard", r.dadas.length === 0);
r = ejec({ a: "dvpor", k: "ADM" }); t("admin ve todas", r.dadas.length === 1);
ejec({ a: "dvent", cod: "g", id: "caso0001", a2: "enc" });
r = ejec({ a: "dvrecibe", cod: "e", id: "caso0001", v: "1" }); t("emerson recibe encomienda", r.estado === "ok" && r.dadas.length === 0 && r.otras.length === 0);
r = ejec({ a: "dvmias", cod: "g" }); t("vendedor ve recibida", r.dev[0].rec > 0 && r.dev[0].rp === "Emerson");
r = ejec({ a: "dvent", cod: "g", id: "caso0001", a2: "emerson" }); t("ya recibida no cambia", r.dev[0].ent > 0 && r.dev[0].rec > 0);
r = ejec({ a: "dvrecibe", cod: "e", id: "caso0001", v: "0" }); t("deshacer recibo", r.estado === "ok" && r.dadas.length === 1);
r = ejec({ a: "dvrecibe", k: "ADM", id: "caso0001", v: "1" }); t("admin recibe", r.estado === "ok" && r.adm);
// pieza sin marcar entregada: el almacén también puede recibirla directo
nueva("caso0002"); r = ejec({ a: "dvrecibe", cod: "e", id: "caso0002", v: "1" }); t("recibe sin marca previa", r.estado === "ok");
t("pendientes por vendedor", (() => { nueva("caso0003"); return vm.runInContext("dvPendientesPorTag()", ctx).ga === 1; })());
console.log(`${ok} bien, ${mal} mal`); process.exit(mal ? 1 : 0);
