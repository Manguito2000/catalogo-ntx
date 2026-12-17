// (17 dic 2026) ADMIN › Cobros › Por registrar: el efectivo por recibir va plegado al final y no suma en el globo
const { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const si = (n, c) => { c ? ok++ : (mal++, console.log("FALLA", n)); };
const X = cargar().X, b = (id, o) => Object.assign({ id, rec:"R-" + id, ven:"elias", cn:"C" + id, nn:"NE" + id, n:"n" + id, t:Number(id), nom:100, ab:100, est:"cobrado", tb:"", partes:[{ k:"ef", cta:"CAJA CHICA", m:100 }], reg:[], ef:100, npen:100, nbase:100, nd:0 }, o || {});
const ze = { partes:[{ k:"ze", cta:"NUEVO ZELLE", m:50 }], ef:0, ze:50, nom:50 };
X.AD.cb.d = { cob:[b("1"), b("2", ze), b("3", { partes:[{ k:"ef", cta:"CAJA CHICA", m:60 }, { k:"us", cta:"USDT", m:40 }], ef:60, us:40 }), b("4", { dc:15, dcm:15, dce:"por aprobar" }), b("5")], arch:[], car:[], np:[], ivp:[] }; X.AD.cb.sub = "reg"; X.AD.fold = {};
let h = X.admCobros(); const t = i => h.indexOf("R-" + i + " ") >= 0 || new RegExp("R-" + i + "\\b").test(h);
si("plegado con total", /Efectivo por recibir · 2 cobros · \$200[.,]00/.test(h)); si("no estorba", !t(1) && !t(5)); si("Zelle, mixto y descuento por aprobar a la vista", t(2) && t(3) && t(4)); si("globo sin efectivo", X.admCobN() === 3);
X.AD.fold.regef = true; h = X.admCobros(); si("al abrir salen", t(1) && t(5));
X.AD.fold = {}; X.AD.cb.d.cob = [b("1")]; h = X.admCobros(); si("solo efectivo", /No hay pagos por banco, Zelle o USDT/.test(h) && X.admCobN() === 0);
console.log(ok + " bien, " + mal + " mal"); process.exit(mal ? 1 : 0);
