// Receptor: listas de precios (?a=f4listas). Datos inventados; no llama a Holded.
const fs = require("fs"), path = require("path"), vm = require("vm");
const src = fs.readFileSync(path.join(__dirname, "..", "fase4_apps_script.gs"), "utf8");
let falla = 0; const ok = (c, t) => { console.log((c ? "   ✔ " : "   ✘ ") + t); if(!c) falla++; };
const props = {}, cache = {}, mails = []; let ahora = 1.8e12, lee = 0, idx = {}, cae = false;
const D = class extends Date { constructor(...a){ a.length ? super(...a) : super(ahora); } static now(){ return ahora; } };
const P = { getProperty:k => k in props ? props[k] : null, setProperty:(k, v) => { props[k] = String(v); }, setProperties:o => { for(const k in o){ if(String(o[k]).length > 9000) throw new Error("propiedad muy larga"); props[k] = String(o[k]); } }, getProperties:() => ({ ...props }) };
const g = { Date:D, console, ADMIN:"ADM", vendedorDe:q => q.cod === "BIEN" ? "gabriel" : null, json:o => o, pdSeguro:f => { try{ return f(); }catch(e){ return { estado:"error", msg:e.message }; } }, aviso:(a, b) => mails.push([a, b]),
  PropertiesService:{ getScriptProperties:() => P }, CacheService:{ getScriptCache:() => ({ get:k => cache[k] && cache[k][1] > ahora ? cache[k][0] : null, put:(k, v, s) => { cache[k] = [v, ahora + s * 1000]; }, remove:k => { delete cache[k]; } }) },
  Utilities:{ sleep(){}, formatDate:d => d.toISOString().slice(0, 10) }, pdProductos:() => { lee++; if(cae) throw new Error("Holded respondió 503"); return idx; } };
vm.createContext(g); vm.runInContext(src, g); const pide = q => g.f4Ruta({ a:"f4listas", cod:"BIEN", ...q }), H = 3600e3;
const arma = n => { const o = {}; for(let i = 0; i < n; i++){ const u = Math.round((1 + i * .37) * 100) / 100; o["COD" + i] = { usd:u, bcv:Math.round(u * 120) / 100, stock:i % 5 }; } return o; };
ok(pide({ cod:"MAL" }).estado === "no" && lee === 0, "sin código válido no entrega nada ni gasta llamadas");
cae = true; ok(pide().estado === "error", "sin copia y con el sistema caído: error claro"); ok(mails.length === 1, "avisa por correo"); pide(); ok(lee === 1, "no insiste enseguida");
cae = false; ahora += .2 * H; idx = arma(860); let r = pide(); ok(r.estado === "ok" && Object.keys(r.p).length === 860 && r.p.COD10[1] === idx.COD10.bcv, "entrega los 860 artículos"); const t1 = r.t;
lee = 0; for(let i = 0; i < 50; i++) pide(); ok(lee === 0, "50 aperturas seguidas: 0 lecturas");
ahora += 2.1 * H; cae = true; r = pide(); ok(r.estado === "ok" && r.t === t1, "sistema caído: sigue la copia buena con su hora");
cae = false; ahora += .2 * H; idx = arma(500); r = pide(); ok(r.t === t1 && Object.keys(r.p).length === 860, "lectura incompleta: no reemplaza la buena");
ahora += .2 * H; idx = arma(860); Object.keys(idx).slice(0, 200).forEach(k => { idx[k].usd *= 1.1; }); r = pide(); ok(r.t === t1, "tarifas a medio cambiar: no reemplaza la buena");
ahora += .2 * H; idx = arma(860); idx.COD6.bcv = 1; idx.COD7.usd = 0; r = pide(); ok(r.t > t1 && !r.p.COD6 && !r.p.COD7 && r.p.COD8, "un precio que no cuadra: solo ese artículo queda fuera"); ok(/COD6/.test(mails[mails.length - 1][1]) && /COD7/.test(mails[mails.length - 1][1]), "y lo avisa con su código");
const m = mails.length; ahora += 26 * H; pide(); ok(mails.length === m, "los mismos artículos fuera no se avisan otra vez");
const n = Number(props.LS_N.split(":")[0]); delete props["LS_" + (n - 1)]; cae = false; ahora += .2 * H; r = pide(); ok(r.estado === "ok" && Object.keys(r.p).length === 858, "copia dañada: se rehace sola");
if(process.argv[2]){ const real = JSON.parse(fs.readFileSync(process.argv[2])), B = "6a230ac4aac0c5474e02901d"; idx = {}; real.forEach(p => { const s = String(p.sku || "").trim().toUpperCase(); if(s) idx[s] = { usd:Number(p.price) || 0, bcv:Number(((p.rates || []).find(x => x.id === B) || {}).subtotal) || 0, stock:Number(p.stock) || 0 }; });
  for(const k in props) delete props[k]; for(const k in cache) delete cache[k]; cae = false; const q = pide(); console.log("   datos reales:", q.estado, Object.keys(q.p).length, "artículos · propiedades", Object.keys(props).length, "·", JSON.stringify(q).length, "bytes · avisos", mails.slice(m + 1).map(x => x[1])); fs.writeFileSync("/home/claude/w/ls.json", JSON.stringify(q)); }
console.log("RESULTADO:", falla ? falla + " fallas" : "todo bien"); process.exit(falla ? 1 : 0);
