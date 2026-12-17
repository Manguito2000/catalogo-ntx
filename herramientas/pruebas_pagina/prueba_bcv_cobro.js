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
// estado de la factura y otros pagos de la nota
const pv = { id:"u0", rec:"E-0008", t:1, fp:"2026-12-02", nom:317.37, bs:317.37, iv:43.77, bsb:295801.36, est:"confirmado", cap:1 };
h = t({ fa:"000011", bsb:295801.36, fp:"2026-12-02", prev:[pv], dir:[] }); si("emitida", /Factura 000011 · emitida/.test(h)); si("otro pago con captura", /E-0008/.test(h) && /data-ad="cbcap" data-id="u0"/.test(h) && /incluye IVA/.test(h)); si("mismo pago", /Parece el mismo pago que E-0008/.test(h) && /misma fecha/.test(h)); si("solo neto", /no anotó IVA/.test(h));
h = t({ fa:"000011", bsb:100, fp:"2026-12-09", prev:[pv] }); si("otro monto: no avisa", !/Parece el mismo/.test(h));
h = t({ fa:"000011", bsb:0, fp:"2026-12-02", prev:[pv] }); si("sin monto Bs: avisa por la fecha", /Puede ser el mismo pago que E-0008/.test(h));
X.AD.cargado = false; si("sin cargar no afirma", !/factura pedida|Factura pedida/i.test(t({}))); X.AD.cargado = true; X.AD.sol = []; si("sin pedir", /Sin factura pedida/.test(t({})));
X.AD.sol = [{ n:"n1", est:"pendiente" }]; si("por emitir", /Factura pedida · por emitir/.test(t({}))); X.AD.sol = [];
si("directo en Holded", /Directo en Holded · CAJA/.test(t({ dir:[[50, 1796200000, "CAJA CHICA"]] })));
// saldo BCV sin el ajuste: total, pagado → fila de la nota
const fl = (tot, pag) => X.admFilaNota({ id:"n1", num:"NE4263", c:"c", f:1, v:1, tot, pag, pen:tot - pag, d:0, pg:[] }, "b").slice(10, 12);
si("pagada: $0", JSON.stringify(fl(273.6, 232.56)) === "[0,0]"); si("sin pagos: igual que antes", JSON.stringify(fl(273.6, 0)) === "[232.56,273.6]"); si("a medias: debe 173,60 BCV", JSON.stringify(fl(273.6, 85)) === "[147.56,173.6]");
console.log(ok + " bien, " + mal + " mal"); process.exit(mal ? 1 : 0);
