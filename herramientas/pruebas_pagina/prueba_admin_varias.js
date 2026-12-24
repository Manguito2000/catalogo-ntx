// (21 dic 2026) ADMIN › Registrar un cobro: marcar varias notas y cobrarlas con un solo pago (serie A, registro en Holded por nota)
const { cargar, CFG } = require("./arnes.js");
let ok = 0, mal = 0; const eq = (n, a, b) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : mal++; if(!s) console.log("FALLA", n, "→", JSON.stringify(a), "esperaba", JSON.stringify(b)); };
const si = (n, c) => eq(n, !!c, true);
(async () => {
  const env = [];
  const W = cargar({ VISTA: "admin", taPend: () => [], f5Pend: () => 0, fetch: u => { if(/config\.json/.test(u)) return Promise.resolve({ json: () => Promise.resolve(CFG) });
    const q = new URL(u, "http://x").searchParams, x = q.get("x") ? JSON.parse(Buffer.from(q.get("x"), "base64url").toString("utf8")) : {}; env.push({ x, k: q.get("k") });
    return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify({ estado: "ok", cobro: { rec: "A-0101", id: x.id, est: "registrado", n: x.n, nom: x.ef + x.ze, ab: x.ab, bv: x.bv, gr: x.gr }, reg: { ok: true, msg: "pagado" } })) }); } });
  W.ctx.cobRender = () => {}; W.ctx.admRender = () => {};
  W.ctx.localStorage.setItem("ntx-cod", "RM"); W.ctx.localStorage.setItem("ntx-disp", "dispositivo123456");
  W.ctx.S.adm = "LLAVE"; W.ctx.S.ntar = { a1: "u", a2: "u", a3: "b", a4: "u" };
  const np = [ { id: "a1", num: "NE4300", c: "cX", cn: "TALLER X", ven: "gabriel", f: 3, tot: 100, pag: 0, pen: 100, pc: [], ln: [] },
               { id: "a2", num: "NE4301", c: "cX", cn: "TALLER X", ven: "gabriel", f: 2, tot: 50, pag: 0, pen: 50, pc: [], ln: [] },
               { id: "a3", num: "NE4302", c: "cX", cn: "TALLER X", ven: "gabriel", f: 1, tot: 80, pag: 0, pen: 80, pc: [], ln: [] },
               { id: "a4", num: "NE4303", c: "cY", cn: "OTRO", ven: "elias", f: 4, tot: 70, pag: 0, pen: 70, pc: [], ln: [] } ];
  W.X.AD.cb.d = { np }; W.X.CB.cobros = []; W.X.CB.cargado = true;
  let h = W.ctx.admPicker("taller"); si("círculos para marcar", (h.match(/data-ad="cbsel"/g) || []).length === 3); si("pista", /Marca el círculo/.test(h));
  W.X.AD.cb.sel = ["a1"]; h = W.ctx.admPicker("");
  si("barra con 1", /1 nota( marcada| ·)/.test(h) && /Marca otra/.test(h)); si("BCV deshabilitada", /data-id="a3"[^>]*disabled/.test(h) && /otra tarifa/.test(h)); si("otro cliente deshabilitado", /data-id="a4"[^>]*disabled/.test(h));
  W.X.AD.cb.sel = ["a1", "a2"]; h = W.ctx.admPicker(""); si("barra con 2 y total", /2 notas( marcadas| ·)/.test(h) && /\$150,00/.test(h) && /data-ad="cbjunt"(?![^>]*disabled)/.test(h));
  W.ctx.admMultiAbre();
  eq("abre el pago (paso 2)", [W.X.CB.multi && W.X.CB.multi.paso, W.X.CB.multi && W.X.CB.multi.ids], ["pago", ["a2", "a1"]]);
  const el = { innerHTML: "" }; si("formulario en ADMIN", W.ctx.admCobForm(el) && /NE4301 \+ NE4300/.test(el.innerHTML));
  W.X.CB.f = Object.assign({ ef:"", us:"", ze:"", mp:"", bs:"", bsb:"", tb:"", ta:"", fp:"", rf:"", dd:"", dc:"", nv:"" }, { ze: "150" });
  W.ctx.cbMultiVa(); eq("reparto", W.X.CB.multi && W.X.CB.multi.paso, "reparto"); si("reparto en ADMIN", W.ctx.admCobForm(el));
  await W.ctx.cbMultiGuarda(); console.log(JSON.stringify(env.map(e => [e.x.n, e.x.rec, e.x.bv, e.x.ad]))); env.splice(0, env.length, ...env.filter(e => e.x.n && e.x.gr));
  eq("dos filas, llave admin, serie A", [env.length, env.every(e => e.k === "LLAVE"), env.every(e => /^A-/.test(e.x.rec)), env.map(e => e.x.bv)], [2, true, true, [50, 100]]);
  si("mismo grupo", env[0].x.gr && env[0].x.gr === env[1].x.gr);
  eq("queda el recibo y Holded ok", [!!W.X.CB.ok, W.X.CB.ok && W.X.CB.ok.reg && W.X.CB.ok.reg.ok, W.X.AD.cb.sel.length, W.X.CB.multi], [true, true, 0, null]);
  console.log(mal ? mal + " mal, " + ok + " bien" : "todo bien (" + ok + ")"); process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
