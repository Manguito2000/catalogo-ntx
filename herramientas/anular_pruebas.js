// Prueba de pdAnula (datos inventados, sin red): node herramientas/anular_pruebas.js
const fs=require("fs"),vm=require("vm"),A=require("assert");
let filas,so,notas,v2,correos,avisos,llam,libre=true,cae=null;
const C={Logger:{log(){}},console,ADMIN:"x",VENDEDORES:{v1:{nombre:"Uno"},v2:{nombre:"Dos"}},destinatarios:()=>"a@b",din:n=>"$"+n,fecha:x=>x,
 LockService:{getScriptLock:()=>({tryLock:()=>libre,releaseLock(){llam.push("suelta")}})},CacheService:{getScriptCache:()=>({get:()=>null,put(){},remove(){}})},
 PropertiesService:{getScriptProperties:()=>({deleteProperty:k=>llam.push(k)})},MailApp:{sendEmail:m=>correos.push(m)},avEmite:l=>avisos.push(...l)};
vm.createContext(C);vm.runInContext(fs.readFileSync(__dirname+"/pedidos_apps_script.gs","utf8"),C);
C.pdHoja=()=>({});C.pdFilas=()=>filas.map((f,i)=>({...f,fila:i}));C.pdPon=(h,c,i,v)=>Object.assign(filas[i],v);
C.pdHttp=(m,r)=>{llam.push(m+" "+r);if(cae&&cae(r))return{codigo:cae(r),datos:null};if(r.startsWith("documents/salesorder/"))return so?{codigo:200,datos:{...so}}:{codigo:404,datos:null};
 if(r.startsWith("documents/salesorder?"))return{codigo:200,datos:so?[{...so}]:[]};return{codigo:200,datos:notas}};
C.f3V2=(m,r)=>{llam.push("v2 "+m+" "+r);if(v2===200)so.status=-1;return{codigo:v2,datos:null}};
const ini=o=>{llam=[];correos=[];avisos=[];libre=true;cae=null;v2=200;notas=[];so={id:"abc1",docNumber:"SO260101",status:0,notes:"x · Ref P1"};
 filas=[Object.assign({pid:"P1",tag:"v1",Tipo:"pedido",Estado:"holded",Documento:"SO260101",docId:"abc1",Cliente:"CLI",Total:10,"Líneas":"2 MT1"},o)]};
const canc=()=>llam.filter(x=>x.startsWith("v2")).length;
ini();let r=C.pdAnula("v1","P1");A.equal(r.estado,"ok");A.deepEqual(llam.filter(x=>x.startsWith("v2")),["v2 post sales-orders/abc1/cancel"]);A.equal(filas[0].Estado,"anulado");A.equal(correos.length,1);A.equal(avisos.length,1);A.ok(llam.includes("FF_abc1"));A.ok(llam.includes("suelta"));
r=C.pdAnula("v1","P1");A.equal(r.estado,"ok");A.equal(canc(),1);A.equal(correos.length,1);                       // repetirlo no hace nada
ini();A.equal(C.pdAnula("v2","P1").estado,"error");A.equal(canc(),0);A.equal(filas[0].Estado,"holded");          // el de otro vendedor, no
ini();notas=[{docNumber:"NE1",from:{id:"abc1"}}];r=C.pdAnula("v1","P1");A.equal(r.estado,"nota");A.equal(canc(),0);A.equal(filas[0].Estado,"holded");
ini();notas=[{docNumber:"NE2",tags:["so260101"]}];A.equal(C.pdAnula("v1","P1").estado,"nota");A.equal(canc(),0);
ini();so.status=1;A.equal(C.pdAnula("v1","P1").estado,"error");A.equal(canc(),0);
ini({Tipo:"presupuesto"});A.equal(C.pdAnula("v1","P1").estado,"error");A.equal(canc(),0);
ini();v2=403;r=C.pdAnula("v1","P1");A.equal(r.estado,"error");A.equal(filas[0].Estado,"holded");A.equal(correos.length,0);   // sin permiso: nada cambia
ini();cae=x=>x.startsWith("documents/salesorder/")?500:0;A.equal(C.pdAnula("v1","P1").estado,"error");A.equal(canc(),0);A.equal(filas[0].Estado,"holded");
ini();cae=x=>x.startsWith("documents/invoice")?500:0;A.throws(()=>C.pdAnula("v1","P1"));A.equal(canc(),0);A.ok(llam.includes("suelta"));   // si no se puede comprobar la nota, no cancela
ini();so=null;A.equal(C.pdAnula("v1","P1").estado,"ok");A.equal(canc(),0);A.equal(filas[0].Estado,"anulado");
ini({Estado:"cola",docId:"",Documento:""});r=C.pdAnula("v1","P1");A.equal(r.estado,"ok");A.equal(canc(),1);A.equal(filas[0].docId,"abc1");       // en cola, pero sí se había creado
ini({Estado:"cola",docId:"",Documento:""});so=null;A.equal(C.pdAnula("v1","P1").estado,"ok");A.equal(canc(),0);A.equal(filas[0].Estado,"anulado");
ini({Estado:"revisar",docId:"",Documento:""});A.equal(C.pdAnula("v1","P1").estado,"ok");A.equal(canc(),0);
ini();libre=false;A.equal(C.pdAnula("v1","P1").estado,"error");A.equal(llam.length,0);
for(const [c,t] of [[404,/TODO BIEN/],[403,/FALTA PERMISO/],[500,/NO SE PUDO/]]){ini();v2=c;A.ok(t.test(C.probarAnular()))}
// desde administración
const ID="a".repeat(24),adm=()=>C.pdAnulaAdm(ID),ia=()=>{ini({docId:ID});so.id=ID};
ia();r=adm();A.equal(r.estado,"ok");A.equal(r.doc,"SO260101");A.equal(canc(),1);A.equal(filas[0].Estado,"anulado por administración");A.ok(llam.includes("suelta"));
filas[0].ts=Date.now()/1000-60;C.PD_REV=C.PD_REV||[];const f0=C.pdFilas;C.pdHoja=n=>n;C.pdFilas=h=>h==="Pedidos"?f0():[];r=C.pdMisPedidos("v1");A.equal(r.ped[0].est,"holded");A.equal(r.ped[0].bor,1);C.pdFilas=f0;C.pdHoja=()=>({});
r=adm();A.equal(r.estado,"ok");A.equal(canc(),1);                                                               // repetirlo no hace nada
ia();notas=[{docNumber:"NE1",from:{id:ID}}];A.equal(adm().estado,"nota");A.equal(canc(),0);
ia();notas=[{docNumber:"NE2",tags:["so260101"]}];A.equal(adm().estado,"nota");A.equal(canc(),0);
ia();so.status=1;A.equal(adm().estado,"error");A.equal(canc(),0);
ia();v2=403;A.equal(adm().estado,"error");
ia();cae=x=>x.startsWith("documents/salesorder/")?500:0;A.equal(adm().estado,"error");A.equal(canc(),0);
ia();cae=x=>x.startsWith("documents/invoice")?500:0;A.throws(adm);A.equal(canc(),0);A.ok(llam.includes("suelta"));
ia();libre=false;A.equal(adm().estado,"error");A.equal(llam.length,0);
ia();A.equal(C.pdAnulaAdm("P1").estado,"error");A.equal(C.pdAccion({k:"otra",h:ID,e:"anular"}).estado,"no");A.equal(canc(),0);
console.log("pdAnula: todo bien");
