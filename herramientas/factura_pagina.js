/*FF*/
/* Factura fiscal pedida junto con el pedido (2 dic 2026). Solo en tarifa BCV (como «Pedir factura legal» en Cobranzas).
   El pedido lleva ff:1 y fc (instrucciones). El receptor lo anota en Holded y, cuando sale la nota, crea sola la solicitud de factura. */
if(S.ff == null) S.ff = false; if(S.ffc == null) S.ffc = "";
const ffOn = () => S.tarifa === "bcv" && !!S.ff;
function ffHtml(){
  if(S.tarifa !== "bcv") return "";
  return `<div class="box ffb${S.ff ? " on" : ""}"><label class="rifex"><input type="checkbox" id="ffk"${S.ff ? " checked" : ""}><span>Pedir factura fiscal (AdriMan)<small>Administración emite la nota y de una vez la factura con IVA. No hace falta pedirla después en Cobranzas.</small></span></label>
    ${S.ff ? `<label class="lbl" for="ffc" style="margin-top:10px">Instrucciones para la factura (opcional)</label><textarea class="fld" id="ffc" rows="2" maxlength="300" placeholder="Ej.: a nombre de la empresa del cliente; retiene IVA 75 %">${esc(S.ffc || "")}</textarea>` : ""}</div>`;
}
document.addEventListener("change", e => { if(e.target.id !== "ffk") return; S.ff = e.target.checked; save(); renderPed(); });
document.addEventListener("input", e => { if(e.target.id !== "ffc") return; S.ffc = e.target.value; save(); });
/*FIN-FF*/
