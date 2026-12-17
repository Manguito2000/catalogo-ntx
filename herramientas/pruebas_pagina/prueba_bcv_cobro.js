// Botón «Aplicar 15 % BCV» en la tarjeta del cobro por registrar (caso NE4263, 17 dic 2026)
const { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const si = (n, c) => { c ? ok++ : (mal++, console.log("FALLA", n)); };
const W = cargar(), X = W.X, b = { id:"u1", rec:"E-0026", ven:"elias", cn:"ELECTROPARTS", nn:"NE4263", n:"n1", t:1, nom:41.04, ab:34.88, bs:41.04, est:"cobrado", tb:"b", partes:[{ k:"bs", cta:"Bolivares Cuenta Juridica", m:34.88 }], reg:[], npen:41.04, nbase:273.6, nd:0, cap:1 };
const t = o => { const c = Object.assign({}, b, o); X.AD.cb.d = { cob:[c] }; return X.admRegCard(c); };
let h = t({}); si("NE4263: ya pagada", /ya está pagada/.test(h) && /puede estar repetido/.test(h)); si("botón", /data-ad="cbbcv" data-id="n1"/.test(h) && /APLICAR 15 % BCV/.test(h));
h = t({ npen:273.6 }); si("sin pagos: saldo nuevo", /debe \$232[.,]56 en vez de \$273[.,]60/.test(h) && /data-ad="cbbcv"/.test(h) && !/repetido/.test(h));
h = t({ npen:10 }); si("pagado de más: sin botón", !/data-ad="cbbcv"/.test(h) && /Revísala en Holded/.test(h));
h = t({ npen:0, nd:15 }); si("ya pagada: anular, no registrar", /ANULAR COBRO REPETIDO/.test(h) && !/data-ad="cbreg"/.test(h) && !/cbbcv/.test(h));
X.AD.cb.anular = "u1"; h = t({ npen:0, nd:15 }); si("confirma antes de anular", /data-ad="cbanusi"/.test(h)); X.AD.cb.anular = "";
h = t({ npen:232.56, nd:15 }); si("con ajuste puesto no sale", !/cbbcv/.test(h) && /data-ad="cbreg"/.test(h));
h = t({ tb:"u" }); si("nota USD no sale", !/cbbcv/.test(h));
X.AD.cb.busy = "n1"; h = t({ npen:273.6 }); si("mientras aplica, no se registra", /APLICANDO/.test(h) && /data-ad="cbreg"[^>]*disabled/.test(h)); X.AD.cb.busy = "";
console.log(ok + " bien, " + mal + " mal"); process.exit(mal ? 1 : 0);
