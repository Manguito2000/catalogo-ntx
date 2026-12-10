// (10 dic 2026) La app reconoce sola el comprobante de retención de IVA entre las capturas: lo aparta del pago y lo sube a la nota.
const { cargar, CFG } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);
const sec = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 1000 - 3600;
const COMP75 = "COMPROBANTE DE RETENCIÓN DEL IMPUESTO AL VALOR AGREGADO\nProvidencia Administrativa Nº SNAT/2005/0056\nNúmero de Comprobante: 20261200001234  Período Fiscal: 2026/12\nAgente de Retención: INVERSIONES LA 23, C.A.  RIF J-12345678-9\nSujeto Retenido: ADRIMAN SOLUTIONS, C.A.\nFactura Nº 000019  Base 1.024,00  Alícuota 16,00 %  Impuesto 163,87  % Retención 75,00 %  IVA retenido 122,90";
const COMPSIN = "COMPROBANTE DE RETENC1ON DE IVA\nAGENTE DE RETENC1ON: TALLER Y.\nFACTURA 000019   IVA RETENIDO 163,87\nPERIODO FISCAL 12/2026";
const COMPAMBOS = COMP75 + "\nRetención 100 %";
const ZELLE = "Zelle\nSu pago fue enviado\nPara: AdriMan Solutions LLC\n$ 850.00\nConfirmación: ABC123";
const FACTURA = "FACTURA\nADRIMAN SOLUTIONS, C.A.\nImpuesto al Valor Agregado 16 %  163,87\nTotal a pagar 1.187,87";
(async () => {
  const W0 = cargar();
  const L = t => W0.X.lxRetencion(t);
  let r = L(COMP75); si("1 comprobante reconocido", r.es); eq("1 porcentaje 75", r.pct, 75);
  r = L(COMPSIN); si("2 con OCR sucio también", r.es); eq("2 sin porcentaje → pregunta", r.pct, 0);
  r = L(COMPAMBOS); si("3 con 75 y 100 → pregunta", r.es && r.pct === 0);
  si("4 un pago Zelle no", !L(ZELLE).es); si("4 una factura sola no", !L(FACTURA).es); si("4 texto vacío no", !L("").es);
  si("5 lxLee trae ret", W0.X.lxLee([COMP75], "2026-12-10").ret.es);
  // --- flujo
  const reqs = [];
  const W = cargar({ FileReader: function(){ this.readAsDataURL = f => { this.result = "data:application/pdf;base64,QUJD"; setTimeout0(() => this.onload()); }; }, fetch: (u, o) => { reqs.push({ u:String(u), o });
      const post = o && o.method === "POST", bad = globalThis.__falla;
      const b = post ? JSON.parse(o.body) : null;
      return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify(bad ? { estado: "error", msg: "No se pudo subir el comprobante." } : { estado: "ok", ret: { n4: { n: "n4", rt: post ? b.x.rt : 0, cp: "adjunto", url: "https://drive/x" } } })), json: () => Promise.resolve(CFG) }); } });
  function setTimeout0(f){ Promise.resolve().then(f); } W.ctx.setTimeout = setTimeout0;
  W.ctx.localStorage.setItem("ntx-cod", "RM"); W.ctx.localStorage.setItem("ntx-disp", "dispositivo123456"); W.ctx.S.adm = "ADM"; W.ctx.VISTA = "admin";
  const nota = (id, fac) => ({ id, num: "NE4279", c: "c1", cn: "ESTACION MARIPEREZ", tag: "natasha", ven: "Natasha", f: sec("2026-11-27"), v: sec("2026-11-29"), tot: 870.58, pag: 0, pen: 870.58, d: 0, fac, ln: null, pg: [], pc: [], ivr: 0, rt: 0 });
  W.X.AD.cb.d = { cob: [], arch: [], car: [], ivp: [], tasas: [], np: [nota("n4", ["000019", 163.87]), nota("n5", null)] }; W.X.AD.cb.msg = [];
  const pdf = { size: 500, type: "application/pdf", name: "ret.pdf" }, cap = (txt, i) => ({ f: pdf, url: "blob:x" + i, est: "listo", lec: W.X.lxLee([txt], "2026-12-10"), av: [] });
  // A) porcentaje legible → se sube solo
  W.X.admNotaAbre("n4"); let n = W.X.cbNotas().find(x => x.id === "n4"), c = cap(COMP75, 1); W.X.CB.caps = [c]; reqs.length = 0;
  eq("A consumida", await W.X.cbCapRet(c, n), true); eq("A ya no es captura de pago", W.X.CB.caps.length, 0);
  const p = reqs.find(q => q.o && q.o.method === "POST"); si("A subió por POST", p); const b = JSON.parse(p.o.body); eq("A manda a, rt, k", [b.a, b.x.rt, b.k, b.x.n], ["ret", 75, "ADM", "n4"]);
  eq("A estado ok", W.X.CB.retDet.est, "ok"); si("A cartel", /Comprobante de retención de IVA/.test(W.X.cbCapHtml()) && /retiene 75 %/.test(W.X.cbCapHtml())); si("A la factura aparece en la foto", W.X.CB.retDet.fac);
  // B) sin porcentaje → pregunta y sube al elegir
  W.X.admNotaAbre("n4"); n = W.X.cbNotas().find(x => x.id === "n4"); c = cap(COMPSIN, 2); W.X.CB.caps = [c]; reqs.length = 0;
  await W.X.cbCapRet(c, n); eq("B pregunta", W.X.CB.retDet.est, "pide"); si("B botones 75/100", /data-p="75"/.test(W.X.cbCapHtml()) && /data-p="100"/.test(W.X.cbCapHtml())); si("B aún no subió", !reqs.some(q => q.o && q.o.method === "POST"));
  await W.X.cbRetDetSube(100); eq("B subió con 100", [W.X.CB.retDet.est, JSON.parse(reqs.find(q => q.o && q.o.method === "POST").o.body).x.rt], ["ok", 100]);
  // C) falla la subida → botones para reintentar
  W.X.admNotaAbre("n4"); n = W.X.cbNotas().find(x => x.id === "n4"); c = cap(COMP75, 3); W.X.CB.caps = [c]; globalThis.__falla = true; await W.X.cbCapRet(c, n); eq("C falla", W.X.CB.retDet.est, "falla"); si("C reintento", /data-cb="retdet"/.test(W.X.cbCapHtml())); globalThis.__falla = false;
  // D) nota sin factura: no se aparta, avisa
  W.X.admNotaAbre("n5"); n = W.X.cbNotas().find(x => x.id === "n5"); c = cap(COMP75, 4); W.X.CB.caps = [c]; W.X.CB.retDet = null;
  eq("D no consumida", await W.X.cbCapRet(c, n), false); eq("D sigue como captura", W.X.CB.caps.length, 1); si("D avisa", c.av.some(a => /no tiene factura/.test(a)));
  console.log(ok + " bien, " + mal + " mal"); if(mal) process.exit(1);
})();
