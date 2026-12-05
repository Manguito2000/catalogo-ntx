// MEDIDOR de llamadas a la API de Holded (5 dic 2026). Archivo aparte «medidor» dentro del mismo proyecto de Apps Script del receptor
// (usa sus funciones: pdHoja, destinatarios). No llama a Holded.
//
// Cada llamada que el receptor hace a Holded (pdHttp, holded, cobHttp, f3V2, adjuntar RIF) se cuenta con medCuenta.
// Al terminar cada ejecución (una petición de la app o una tarea automática) se guarda UNA fila en la hoja «Medidor API»:
//   origen (qué pantalla o tarea la pidió: «web:bandeja», «web:cobros», «auto:revisión notas»…), cuántas llamadas y el detalle por tipo.
// Cada noche, después de las 21:00 (en la revisión automática de cada 10 minutos), manda el correo «Medidor API Holded · AAAA-MM-DD»
// con el resumen del día. Al final del correo va una línea #MED1 con los mismos datos para leerlos con un programa.
// Para quitarlo: borra este archivo. Los demás archivos solo lo usan si existe (typeof medCuenta === "function").

var MED = { o: "", n: 0, r: {} };
var MED_COLS = ["Día", "Hora", "Origen", "Llamadas", "Detalle", "ts"];
var MED_TZ = "America/Caracas";

function medOrigen(o) { if (!MED.o) MED.o = String(o || "?").slice(0, 60); }
// cuenta una llamada: «get documents/invoice/#», «get products», «post documents/salesorder»… (sin ids ni filtros)
function medCuenta(metodo, ruta) {
  MED.n++;
  var k = String(metodo || "get").toLowerCase() + " " + String(ruta || "").replace(/\?.*$/, "").replace(/[a-f0-9]{24}/g, "#").slice(0, 70);
  MED.r[k] = (MED.r[k] || 0) + 1;
}
// guarda lo contado en esta ejecución (si hubo llamadas) y deja el contador en cero
function medGuarda() {
  if (!MED.n) return;
  var n = MED.n, r = MED.r; MED.n = 0; MED.r = {};
  try {
    var d = new Date();
    pdHoja("Medidor API", MED_COLS).appendRow([Utilities.formatDate(d, MED_TZ, "yyyy-MM-dd"), Utilities.formatDate(d, MED_TZ, "HH:mm"), MED.o || "?", n, JSON.stringify(r), String(Math.floor(d.getTime() / 1000))]);
  } catch (e) {}
}
// en una ejecución con varios pasos (revisión de cada 10 min): guarda lo del paso anterior y empieza a contar el siguiente
function medPaso(o) { medGuarda(); MED.o = String(o || "?").slice(0, 60); }

function medDia(ts) { return Utilities.formatDate(new Date(ts * 1000), MED_TZ, "yyyy-MM-dd"); }
function medDatos(dia) {
  var v = pdHoja("Medidor API", MED_COLS).getDataRange().getValues(), out = { d: dia, tot: 0, por: {}, ej: {}, horas: {}, tipos: {} };
  for (var i = 1; i < v.length; i++) {
    var ts = Number(v[i][5]) || 0; if (!ts || medDia(ts) !== dia) continue;
    var o = String(v[i][2]), n = Number(v[i][3]) || 0, hr = Utilities.formatDate(new Date(ts * 1000), MED_TZ, "HH");
    out.tot += n; out.por[o] = (out.por[o] || 0) + n; out.ej[o] = (out.ej[o] || 0) + 1; out.horas[hr] = (out.horas[hr] || 0) + n;
    try { var r = JSON.parse(v[i][4]); for (var k in r) out.tipos[k] = (out.tipos[k] || 0) + r[k]; } catch (e) {}
  }
  return out;
}
function medTexto(x) {
  var orden = function (m) { return Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }); };
  var L = ["Llamadas a Holded hechas por el receptor (Apps Script) el " + x.d + ": " + x.tot, "", "Por origen (llamadas · veces que corrió):"];
  orden(x.por).forEach(function (o) { L.push("  " + o + ": " + x.por[o] + " · " + x.ej[o] + (x.ej[o] === 1 ? " vez" : " veces")); });
  L.push("", "Por hora:"); Object.keys(x.horas).sort().forEach(function (h) { L.push("  " + h + ":00  " + x.horas[h]); });
  L.push("", "Por tipo de consulta (las 25 que más):"); orden(x.tipos).slice(0, 25).forEach(function (k) { L.push("  " + k + ": " + x.tipos[k]); });
  L.push("", "No incluye el refresco de datos de la app (corre fuera de Apps Script) ni las consultas directas de Claude.", "", "#MED1 " + JSON.stringify(x));
  return L.join("\n");
}
// la llama la revisión de cada 10 minutos: después de las 21:00, una vez por día
function medCorreoSiToca() {
  var d = new Date(), hoy = Utilities.formatDate(d, MED_TZ, "yyyy-MM-dd");
  if (Number(Utilities.formatDate(d, MED_TZ, "H")) < 21) return;
  var P = PropertiesService.getScriptProperties(); if (P.getProperty("MED_CORREO") === hoy) return;
  P.setProperty("MED_CORREO", hoy);
  MailApp.sendEmail(destinatarios(), "Medidor API Holded · " + hoy, medTexto(medDatos(hoy)));
  try { var h = pdHoja("Medidor API", MED_COLS); if (h.getLastRow() > 8000) h.deleteRows(2, 3000); } catch (e) {}   // la hoja no crece sin fin
}
// para probarlo desde el editor: manda ya el resumen de hoy
function medProbar() { MailApp.sendEmail(destinatarios(), "Medidor API Holded · prueba", medTexto(medDatos(Utilities.formatDate(new Date(), MED_TZ, "yyyy-MM-dd")))); }
