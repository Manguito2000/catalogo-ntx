// Para las pruebas: saca del código de la app (fuente/app.js) el bloque entre dos marcas, p. ej. /*COBRANZAS*/ … /*FIN-COBRANZAS*/.
const fs = require("fs"), path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "..", "fuente", "app.js"), "utf8");
module.exports = (ini, fin) => { const a = APP.indexOf(ini), b = APP.indexOf(fin, a + 1); if(a < 0 || b < 0) throw new Error("no encontré " + ini + " en fuente/app.js"); return APP.slice(a + ini.length, b); };
