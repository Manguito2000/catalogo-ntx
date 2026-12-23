// Acceso de dispositivos, versión 2 (4 dic 2026). Archivo «acceso» del proyecto del receptor (script.google.com). No tiene secretos:
var VER_acceso = "17e8ebd0";   // sello de versión: lo pone herramientas/sellos.py, no se edita a mano
// usa VENDEDORES, ADMIN y las utilidades (estado, guardar, buscar, sha, corto, fecha, url, aviso, esc, json, html) de
// receptor_apps_script.gs, y las llaves de avisos (avClaves, avJwt) de avisos_apps_script.gs. pdRuta (pedidos) lo llama primero.
// Reemplaza a entrar(), paginaRevisar() y decidir() del receptor (que quedan de respaldo), con tres cambios:
//  1) Mismo teléfono, otra puerta: en iPhone (y Android), Safari/Chrome y el ícono de la pantalla de inicio guardan sus datos por
//     separado, así que cuentan como dos dispositivos. Cuando el nuevo se parece a uno ya aprobado, el correo y la página lo dicen.
//  2) La página de aprobación tiene como botón principal «Aprobar como adicional»; «quitar los anteriores» queda como segunda opción
//     (solo si cambió o perdió el teléfono). Antes el botón principal sacaba al otro, y el otro volvía a pedir permiso.
//  3) Aviso al vendedor: el dispositivo que espera puede suscribirse (?a=espera) y recibe un push «Ya puedes entrar» (o el rechazo)
//     cuando Mango decide. El push va sin contenido: el service worker pide el texto con ?a=avlist&e=<huella> (lo responde acRuta).
// Ver herramientas/ACCESO.md.

function acRuta(q) {
  var a = String(q.a || "");
  if (a === "entrar") return json(acEntrar(q));
  if (a === "revisar") return acPaginaRevisar(q.r || "");
  if (a === "espera") return json(acEspera(q));
  if (a === "avlist" && q.e && !q.k) {                               // texto del aviso de acceso (una sola vez); si no es de acceso, sigue a avisos
    var props = PropertiesService.getScriptProperties(), e = String(q.e).replace(/[^a-f0-9]/g, ""), m = props.getProperty("ACM_" + e);
    if (m) { props.deleteProperty("ACM_" + e); return json({ estado: "ok", av: [JSON.parse(m)] }); }
  }
  return null;
}

/* «iPhone · Safari · ícono» y «iPhone · Safari» son el mismo teléfono por otra puerta (o, en iPhone, otro iPhone: no se distinguen) */
function acBase(et) { return String(et || "").replace(/\s*·\s*ícono$/, "").replace(/\s*·\s*(Safari|Chrome|Edge|Firefox|Samsung Internet|Navegador)$/, "").trim(); }
function acParecido(et, lista) { var b = acBase(et); return (lista || []).filter(function (x) { return acBase(x.et) === b; }); }
function acNota(et, lista) {
  var p = acParecido(et, lista); if (!p.length) return "";
  var ios = /^(iPhone|iPad)/.test(et), vago = /^(iPhone|iPad|Android|Mac|Windows|Linux|Otro)$/.test(acBase(et));
  return "Parece el mismo " + (ios ? "iPhone" : "teléfono") + " que ya tiene aprobado (" + p.map(function (x) { return x.et; }).join(", ") + "): " +
    "el navegador y el ícono de la pantalla de inicio guardan sus datos por separado y cuentan como dos dispositivos." +
    (vago ? " Ojo: " + (ios ? "el iPhone" : "este teléfono") + " no dice su modelo, así que también podría ser otro." : "") +
    " Si es él, apruébalo como ADICIONAL: así no se le cierra el otro.";
}

function acEntrar(q) {
  var cod = String(q.cod || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  var disp = String(q.d || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
  var etiqueta = String(q.e || "").replace(/[<>&"]/g, "").slice(0, 120) || "Dispositivo sin nombre";
  if (!cod || disp.length < 12) return { estado: "error", msg: "Solicitud incompleta" };
  var cache = CacheService.getScriptCache(), ck = "int_" + disp, n = Number(cache.get(ck) || 0);
  var h = sha(cod), tag = null;
  for (var t in VENDEDORES) if (VENDEDORES[t].h === h) tag = t;
  if (!tag) { cache.put(ck, String(n + 1), 3600); return { estado: "codigo" }; }
  var v = VENDEDORES[tag], ahora = new Date().toISOString();
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var st = estado(tag);
    if (st.bloq) return { estado: "bloqueado" };
    var d = buscar(st.disp, disp);
    if (!d && st.disp.length === 0 && !st.usado) {            // primer dispositivo: queda registrado solo
      st.disp.push({ id: disp, et: etiqueta, alta: ahora, visto: ahora, como: "primero" });
      st.usado = true; guardar(tag, st);
      aviso(v.nombre + " registró su primer dispositivo",
        v.nombre + " entró al portal de ventas NTX por primera vez.\n\nDispositivo: " + etiqueta + " (" + corto(disp) + ")\nFecha: " + fecha(ahora) +
        "\n\nDesde ahora, si entra desde otro dispositivo, te llegará un correo para aprobarlo.\n\nPara ver, quitar o bloquear equipos: abre la app › ADMIN › Hoy › Equipo.");
      return ok(v, tag, disp);
    }
    if (d) { d.visto = ahora; if (etiqueta && d.et !== etiqueta) d.et = etiqueta; guardar(tag, st); return ok(v, tag, disp); }
    // dispositivo desconocido
    if ((st.rech || []).indexOf(disp) >= 0) return { estado: "rechazado" };
    var props = PropertiesService.getScriptProperties(), pk = "PEND_" + tag + "_" + disp, rid = props.getProperty(pk);
    if (!rid) {
      rid = Utilities.getUuid().replace(/-/g, "");
      props.setProperty(pk, rid);
      props.setProperty("REQ_" + rid, JSON.stringify({ tag: tag, d: disp, et: etiqueta, fecha: ahora }));
      var nota = acNota(etiqueta, st.disp);
      aviso(v.nombre + (nota ? " pide entrar (¿mismo teléfono, otra puerta?)" : " pide entrar desde otro dispositivo"),
        v.nombre + " intentó entrar al portal de ventas NTX desde un dispositivo nuevo.\n\nDispositivo: " + etiqueta + " (" + corto(disp) + ")\nFecha: " + fecha(ahora) +
        "\nDispositivos ya aprobados: " + (st.disp.map(function (x) { return x.et + " (" + corto(x.id) + ")"; }).join(", ") || "ninguno") +
        (nota ? "\n\n" + nota : "") +
        "\n\nNo verá precios ni inventario hasta que lo apruebes. Aprobar o rechazar:\n" + url("revisar", "r=" + rid) +
        "\n\nSi no fue él, rechaza y considera bloquear su código: abre la app › ADMIN › Hoy › Equipo.");
    }
    var clave = ""; try { if (typeof avClaves === "function") clave = avClaves().pub; } catch (e) {}
    return { estado: "pendiente", nombre: v.nombre, push: clave };
  } finally { lock.releaseLock(); }
}

/* el dispositivo que espera deja su suscripción push para que le avisen cuando Mango decida */
function acEspera(q) {
  var cod = String(q.cod || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), disp = String(q.d || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
  var h = sha(cod), tag = null;
  for (var t in VENDEDORES) if (VENDEDORES[t].h === h) tag = t;
  if (!tag || disp.length < 12) return { estado: "no" };
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("PEND_" + tag + "_" + disp)) return { estado: "no", msg: "No hay una solicitud esperando" };
  var s = String(q.s || ""), o;
  try { while (s.length % 4) s += "="; o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(s)).getDataAsString("UTF-8")); } catch (e) { return { estado: "error", msg: "Suscripción ilegible" }; }
  var ep = String(o.endpoint || "");
  if (!/^https:\/\/[a-z0-9.-]+\//i.test(ep) || ep.length > 900) return { estado: "error", msg: "Suscripción no válida" };
  props.setProperty("ACE_" + tag + "_" + disp, JSON.stringify({ ep: ep, e: sha(ep).slice(0, 32) }));
  return { estado: "ok" };
}

function acPaginaRevisar(rid) {
  rid = String(rid).replace(/[^a-f0-9]/g, "");
  var raw = PropertiesService.getScriptProperties().getProperty("REQ_" + rid);
  if (!raw) return pagina("Solicitud atendida", "Esta solicitud ya fue aprobada o rechazada.");
  var r = JSON.parse(raw), st = estado(r.tag), nom = VENDEDORES[r.tag] ? VENDEDORES[r.tag].nombre : r.tag, nota = acNota(r.et, st.disp);
  var antes = st.disp.map(function (x) { return "<li>" + esc(x.et) + " <small>(" + corto(x.id) + ")</small></li>"; }).join("") || "<li>Ninguno</li>";
  return html('<h1>' + esc(nom) + ' pide entrar desde otro dispositivo</h1>' +
    '<p class="dato"><b>Dispositivo nuevo:</b> ' + esc(r.et) + ' <small>(' + corto(r.d) + ')</small><br><b>Pedido el:</b> ' + fecha(r.fecha) + '</p>' +
    '<p><b>Dispositivos aprobados hoy:</b></p><ul>' + antes + '</ul>' +
    (nota ? '<p class="dato" style="background:#FFF6DA">' + esc(nota) + '</p>' : '') +
    '<div class="bot"><button class="si" onclick="go(\'agregar\')">Aprobar como dispositivo adicional</button>' +
    '<button class="mas" onclick="go(\'reemplazar\')">Aprobar y quitar los anteriores<br><small style="color:#ccc;font-weight:400">solo si cambió de teléfono o lo perdió</small></button>' +
    '<button class="no" onclick="go(\'rechazar\')">Rechazar</button></div><p id="res"></p>' +
    '<script>function go(a){document.querySelectorAll("button").forEach(function(b){b.disabled=true});document.getElementById("res").textContent="Guardando…";' +
    'google.script.run.withSuccessHandler(function(m){document.querySelector(".bot").remove();document.getElementById("res").textContent=m}).acDecidir(' + JSON.stringify(rid) + ',a)}</script>');
}

/* decide con el decidir() del receptor y, si el dispositivo dejó su suscripción, le avisa */
function acDecidir(rid, accion) {
  rid = String(rid || "").replace(/[^a-f0-9]/g, "");
  if (["agregar", "reemplazar", "rechazar"].indexOf(accion) < 0) return "Acción no válida.";
  var props = PropertiesService.getScriptProperties(), raw = props.getProperty("REQ_" + rid), r = raw ? JSON.parse(raw) : null;
  var msg = decidir(rid, accion);
  if (!r) return msg;
  var sub = props.getProperty("ACE_" + r.tag + "_" + r.d);
  if (!sub) return msg + " Si tiene abierta la pantalla de espera, entra solo en unos segundos.";
  props.deleteProperty("ACE_" + r.tag + "_" + r.d);
  var s = JSON.parse(sub), si = accion !== "rechazar";
  props.setProperty("ACM_" + s.e, JSON.stringify({ n: 1, t: Math.floor(Date.now() / 1000), ir: "",
    ti: si ? "Ya puedes entrar al portal NTX" : "Acceso no autorizado",
    tx: si ? "Administración aprobó este equipo. Toca para entrar." : "Administración no aprobó este equipo. Si es tu teléfono nuevo, habla con ella." }));
  var enviado = false;
  try { enviado = acPush(s.ep); } catch (e) { Logger.log("acceso push: " + e); }
  return msg + (enviado ? " Ya le llegó el aviso a su teléfono." : " (No se pudo mandar el aviso a su teléfono; si tiene la pantalla de espera abierta, entra solo.)");
}
function acPush(ep) {
  if (typeof avClaves !== "function" || typeof avJwt !== "function") return false;
  var K = avClaves(), aud = ep.match(/^https:\/\/[^\/]+/i)[0];
  var r = UrlFetchApp.fetch(ep, { method: "post", payload: "", muteHttpExceptions: true,
    headers: { TTL: "86400", Urgency: "high", Authorization: "vapid t=" + avJwt(aud, K) + ", k=" + K.pub } });
  var c = r.getResponseCode(); if (c >= 300) Logger.log("acceso push " + c + ": " + r.getContentText().slice(0, 200));
  return c < 300;
}
