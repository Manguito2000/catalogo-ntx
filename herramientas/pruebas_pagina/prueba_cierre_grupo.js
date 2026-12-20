// Tarjeta de un pago para varias notas con factura: dice si quedan saldadas y si el IVA está cubierto (NE4219 + NE4235, 20 dic 2026)
const { cargar } = require("./arnes.js");
let ok = 0, mal = 0; const si = (n, c) => { c ? ok++ : (mal++, console.log("FALLA", n)); };
const { X } = cargar(), T = h => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const base = { rec:"G-0020", ven:"gabriel", cn:"ELECTROAMPER", gr:"g1", gn:"NE4219 + NE4235", t:1, est:"cobrado", tb:"b", fa:"000021", nd:15, reg:[], dir:[] };
const mk = (a = {}, b = {}) => [Object.assign({}, base, { id:"a", n:"n1", nn:"NE4219", bs:230.64, nom:230.64, iv:91.85, ab:117.97, npen:117.97, nbase:574.08, partes:[{ k:"bs", cta:"J", m:117.97 }], prev:[{ id:"p", rec:"G-0011", t:1, nom:200, iv:0, est:"confirmado" }] }, a),
  Object.assign({}, base, { id:"b", n:"n2", nn:"NE4235", bs:213, nom:213, iv:30.12, ab:155.45, npen:155.45, nbase:182.88, partes:[{ k:"bs", cta:"J", m:155.45 }], prev:[] }, b)];
const t = L => { X.AD.cb.d = { cob:L, np:[] }; return T(X.admRegGrupo(L)); };
let L = mk(), h = t(L); si("saldadas", /NE4219: queda saldada en \$0,00/.test(h) && /NE4235: queda saldada en \$0,00/.test(h)); si("IVA " + h, /IVA de la factura 000021: cubierto · entraron \$121,97 BCV de \$121,1\d BCV/.test(h));
h = t(mk({}, { iv:0 })); si("IVA falta", /faltan \$29,2\d BCV/.test(h));
h = t(mk({ npen:130 })); si("queda saldo", /NE4219: quedan \$12,03 por cobrar/.test(h));
X.AD.ret = [{ n:"n1", rt:75 }, { n:"n2", rt:75 }]; h = t(mk({ iv:22.96 }, { iv:7.32 })); si("retuvo 75", /cubierto .*el cliente retuvo/.test(h)); X.AD.ret = [];
L = mk(); X.AD.cb.d = { cob:[L[1]], np:[] }; h = T(X.admRegCard(Object.assign({}, L[1], { gr:"" }))); si("una nota: IVA", /IVA de la factura 000021: cubierto/.test(h));
h = T(X.admRegCard(Object.assign({}, L[1], { gr:"", fa:"", iv:0 }))); si("sin factura no sale", !/IVA de la factura/.test(h));
console.log(ok + " bien, " + mal + " mal"); process.exit(mal ? 1 : 0);
