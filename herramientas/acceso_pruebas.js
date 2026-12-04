// Pruebas de acceso_apps_script.gs con el receptor real (receptor_apps_script.gs) y los servicios de Google simulados.
// node herramientas/acceso_pruebas.js
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const props = {}, cache = {}, correos = [], pushes = [];
const sbytes = buf => Array.from(buf, x => (x > 127 ? x - 256 : x));
const ctx = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; }, getProperties: () => ({ ...props }) }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
    computeDigest: (a, s) => sbytes(crypto.createHash("sha256").update(String(s), "utf8").digest()),
    base64DecodeWebSafe: s => sbytes(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64")),
    newBlob: b => ({ getDataAsString: () => Buffer.from(b.map(x => x & 255)).toString("utf8") }),
    formatDate: d => new Date(d).toISOString().slice(0, 16)
  },
  MailApp: { sendEmail: (to, asunto, cuerpo) => correos.push({ asunto, cuerpo }) },
  Session: { getEffectiveUser: () => ({ getEmail: () => "mango@ejemplo.com" }) },
  ScriptApp: { getService: () => ({ getUrl: () => "https://script.google.com/macros/s/X/exec" }) },
  HtmlService: { createHtmlOutput: s => ({ s, setTitle(){ return this; }, setXFrameOptionsMode(){ return this; } }), XFrameOptionsMode: { DEFAULT: 1 } },
  ContentService: { createTextOutput: s => ({ s, setMimeType(){ return this; } }), MimeType: { JSON: 1 } },
  UrlFetchApp: { fetch: (url, o) => { pushes.push({ url, o }); return { getResponseCode: () => 201, getContentText: () => "" }; } },
  Logger: { log(){} },
  avClaves: () => ({ pub: "BPUBLICA", d: [1] }), avJwt: () => "JWT"
};
vm.createContext(ctx);
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const V = { natasha: { nombre: "Natasha", h: sha("NATASHAAAAABBBBCCCC"), s: "S1" } };
let rec = fs.readFileSync(path.join(__dirname, "receptor_apps_script.gs"), "utf8").replace("__VENDEDORES__", JSON.stringify(V)).replace('"__ADMIN__"', '"ADM"');
vm.runInContext(rec + "\n" + fs.readFileSync(path.join(__dirname, "acceso_apps_script.gs"), "utf8"), ctx, { filename: "acceso" });
let bien = 0, mal = 0;
const ok = (c, t) => { c ? bien++ : (mal++, console.log("MAL:", t)); };
const J = r => JSON.parse(r.s);
const entra = (d, e) => J(ctx.acRuta({ a: "entrar", cod: "NATASHA-AAAA-BBBB-CCCC", d, e }));
const ICONO = "A".repeat(24), SAFARI = "B".repeat(24), TABLET = "C".repeat(24);
let r = entra(ICONO, "iPhone · Safari · ícono");
ok(r.estado === "ok" && r.s === "S1" && correos.length === 1 && /primer dispositivo/.test(correos[0].asunto), "primer dispositivo entra solo");
r = entra(ICONO, "iPhone · Safari · ícono"); ok(r.estado === "ok" && correos.length === 1, "mismo dispositivo: entra sin correo");
r = entra(SAFARI, "iPhone · Safari");
ok(r.estado === "pendiente" && r.push === "BPUBLICA", "Safari del mismo iPhone: espera aprobación y recibe la llave para avisos");
ok(correos.length === 2 && /mismo teléfono, otra puerta/.test(correos[1].asunto) && /Parece el mismo iPhone/.test(correos[1].cuerpo) && /otro iPhone|podría ser otro/.test(correos[1].cuerpo), "correo dice que parece el mismo iPhone (y que podría ser otro): " + correos[1].asunto);
r = entra(SAFARI, "iPhone · Safari"); ok(r.estado === "pendiente" && correos.length === 2, "reintentar no manda otro correo");
const rid = props["PEND_natasha_" + SAFARI];
const sub = Buffer.from(JSON.stringify({ endpoint: "https://web.push.apple.com/abc123" })).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
ok(J(ctx.acRuta({ a: "espera", cod: "OTRO-CODIGO-MALO", d: SAFARI, s: sub })).estado === "no", "suscribirse con código malo: no");
ok(J(ctx.acRuta({ a: "espera", cod: "NATASHAAAAABBBBCCCC", d: TABLET, s: sub })).estado === "no", "suscribirse sin solicitud pendiente: no");
ok(J(ctx.acRuta({ a: "espera", cod: "NATASHAAAAABBBBCCCC", d: SAFARI, s: sub })).estado === "ok" && props["ACE_natasha_" + SAFARI], "el dispositivo que espera deja su suscripción");
const pag = ctx.acRuta({ a: "revisar", r: rid }).s;
ok(pag.indexOf("Aprobar como dispositivo adicional") < pag.indexOf("Aprobar y quitar los anteriores") && /class="si" onclick="go\('agregar'\)/.test(pag), "botón principal: aprobar como adicional");
ok(/Parece el mismo iPhone/.test(pag) && /acDecidir/.test(pag), "la página explica el caso y decide con acDecidir");
const m = ctx.acDecidir(rid, "agregar");
ok(/Ya le llegó el aviso/.test(m) && pushes.length === 1 && /^vapid t=JWT, k=BPUBLICA$/.test(pushes[0].o.headers.Authorization) && pushes[0].url === "https://web.push.apple.com/abc123", "al aprobar se manda el push: " + m);
ok(!props["ACE_natasha_" + SAFARI] && !props["REQ_" + rid] && !props["PEND_natasha_" + SAFARI], "se limpia la solicitud y la suscripción");
const e = sha("https://web.push.apple.com/abc123").slice(0, 32);
r = J(ctx.acRuta({ a: "avlist", e }));
ok(r.estado === "ok" && r.av.length === 1 && r.av[0].ti === "Ya puedes entrar al portal NTX" && r.av[0].ir === "", "el service worker recibe el texto «Ya puedes entrar»");
ok(ctx.acRuta({ a: "avlist", e }) === null, "el texto se entrega una sola vez (después sigue a avisos)");
ok(entra(SAFARI, "iPhone · Safari").estado === "ok" && entra(ICONO, "iPhone · Safari · ícono").estado === "ok", "aprobado como adicional: entran los dos");
r = entra(TABLET, "Android KFTRWI · Chrome");
ok(r.estado === "pendiente" && correos.length === 3 && !/Parece el mismo/.test(correos[2].cuerpo) && /desde otro dispositivo/.test(correos[2].asunto), "tableta de otra marca: correo normal, sin «parece el mismo»");
const rid2 = props["PEND_natasha_" + TABLET], m2 = ctx.acDecidir(rid2, "rechazar");
ok(/Rechazado/.test(m2) && /pantalla de espera/.test(m2) && pushes.length === 1, "rechazar sin suscripción: no hay push");
ok(entra(TABLET, "Android KFTRWI · Chrome").estado === "rechazado", "rechazado queda rechazado");
ok(ctx.acDecidir("ffff", "borrar") === "Acción no válida.", "acción inválida");
ok(ctx.acRuta({ a: "cobro" }) === null && ctx.acRuta({ a: "avlist", e: "abc" }) === null, "otras rutas siguen de largo");
console.log(mal ? mal + " mal, " + bien + " bien" : "acceso: todo bien (" + bien + " comprobaciones)");
process.exitCode = mal ? 1 : 0;
