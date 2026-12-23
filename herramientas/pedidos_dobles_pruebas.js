// Pedidos sin duplicar y sin teléfonos ajenos, conversión con respuesta perdida y avisos (tanda 2). Datos inventados, sin red: node herramientas/pedidos_dobles_pruebas.js
const fs=require("fs"),vm=require("vm"),A=require("assert");
const ctx={console,Date,Logger:{log(){}},ADMIN:"x",VENDEDORES:{elias:{nombre:"Elías"}}};
vm.createContext(ctx);
for(const f of ["pedidos","fase3","avisos"]) vm.runInContext(fs.readFileSync(__dirname+"/"+f+"_apps_script.gs","utf8"),ctx);
let filas,libre,bloq,aprobado,creados,falla,correos,cache={};
const C=ctx;
C.LockService={getScriptLock:()=>({tryLock:()=>libre,releaseLock(){}})};
C.CacheService={getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=v,remove:k=>delete cache[k]})};
C.SpreadsheetApp={flush(){}};
C.pdDecodificar=p=>({id:"P1",k:"f",tp:"p",tf:"usd",ci:"c",nm:"CLIENTE",l:"MT1*4",pr:"1"});
C.pdOrden=d=>({id:d.id,ci:d.ci,cn:"",nm:d.nm,tipo:"pedido",tarifa:"usd",desc:0,contado:false,nota:"",lineas:[{c:"MT1",q:4}]});
C.pdTag=()=>"elias"; C.pdNombre=()=>"Elías"; C.fecha=x=>x;
C.estado=()=>({bloq}); C.vendedorDe=q=>aprobado&&q.d?"elias":null;
C.pdHoja=()=>({appendRow(r){if(falla==="anotar")throw new Error("hoja");const o={};C.PD_COLS.forEach((c,i)=>o[c]=r[i]);filas.push(o);}});
C.pdFilas=()=>filas.map((f,i)=>({...f,fila:i}));
C.pdPon=(h,c,i,v)=>{if(falla==="completar")throw new Error("hoja");Object.assign(filas[i],v);};
C.pdMisBorra=()=>{}; C.cgBorra=()=>{}; C.pdCorreo=()=>correos++;
C.pdProcesar=d=>{A.equal(filas.filter(f=>f.pid==="P1").length,1,"la fila se anota antes de crear en Holded");creados++;return {estado:"holded",doc:"SO1",docId:"abc",total:4,obs:"ok",tag:"elias",vend:"Elías",cliente:"CLIENTE"};};
const P="a".repeat(30),Q={cod:"X",d:"telefono-aprobado"};
const ini=()=>{filas=[];libre=true;bloq=false;aprobado=true;creados=0;falla="";correos=0;};
const manda=q=>C.pdRecibirJson(P,q);
ini();A.equal(manda(Q).estado,"holded");A.equal(manda(Q).estado,"holded");A.equal(creados,1);A.equal(filas.length,1);A.equal(filas[0].Documento,"SO1");A.equal(correos,1);
ini();falla="anotar";A.throws(()=>manda(Q));A.equal(creados,0);                                        // si no se puede anotar, no se crea
ini();falla="completar";A.equal(manda(Q).estado,"holded");A.equal(filas[0].Estado,"cola");falla="";A.equal(manda(Q).estado,"cola");A.equal(creados,1);
ini();manda(Q);libre=false;A.equal(manda(Q).estado,"holded");A.equal(filas.length,1);                    // ocupado: no se anota dos veces
ini();libre=false;A.equal(manda(Q).estado,"cola");A.equal(manda(Q).estado,"cola");A.equal(filas.length,1);
ini();bloq=true;let r=manda(Q);A.equal(r.estado,"revisar");A.ok(/bloqueado/.test(r.obs));A.equal(creados,0);A.equal(filas[0].Estado,"revisar");
ini();aprobado=false;A.equal(manda(Q).estado,"revisar");A.equal(creados,0);
ini();libre=false;aprobado=false;A.equal(manda(Q).estado,"revisar");
ini();A.equal(manda({}).estado,"holded");                                                               // app vieja antes del plazo
ini();const real=C.PD.exigeDisp;C.PD.exigeDisp=0;A.equal(manda({}).estado,"revisar");A.equal(creados,0);C.PD.exigeDisp=real;
ini();C.pdTag=()=>"rm";aprobado=false;C.pdProcesar=()=>({estado:"holded",doc:"SO2",tag:"rm"});A.equal(manda(Q).estado,"holded");C.pdTag=()=>"elias";

// Convertir: la respuesta se pierde
const so={id:"abc1",docNumber:"SO9",status:0,contact:"c",total:10,date:1,notes:"",products:[{sku:"MT1",units:1}]};
let notas,resp,crea,v2;
C.f3Id=x=>x;C.f3Hoy=()=>"2026-12-23";C.Utilities={sleep(){}};C.pdSku=p=>p.sku;C.pdProductos=()=>({MT1:{stock:9}});
C.pdGet=r=>{if(r.startsWith("documents/salesorder/"))return so;if(r.startsWith("documents/invoice?"))return notas;return {id:"n1",docNumber:"NE1",total:10,from:{id:"abc1"},contactName:"CLIENTE"};};
C.f3V2=()=>{v2++;if(crea)notas=[{id:"n1",docNumber:"NE1",from:{id:"abc1"}}];return {codigo:resp,datos:null};};
C.f3TextoTarifa=()=>"";C.pdRevisarNotas=()=>{};C.f4DespAlta=()=>{};
const conv=(c,cr)=>{notas=[];resp=c;crea=cr;v2=0;return C.f3Convertir({id:"abc1"});};
r=conv(0,true);A.equal(r.estado,"ok");A.equal(r.nota,"NE1");A.ok(r.avisos.some(a=>/se perdió/.test(a)));
r=conv(502,false);A.equal(r.estado,"error");A.ok(/NO la hagas a mano/.test(r.msg));
r=conv(400,false);A.equal(r.estado,"error");A.ok(/Conviértelo en Holded/.test(r.msg));

// Avisos: la lista de ya avisados no se pasa del tamaño
const p={};const props={getProperty:k=>p[k]||null,setProperty(k,v){A.ok(v.length<9000,"propiedad demasiado grande: "+v.length);p[k]=v;},deleteProperty(k){delete p[k];}};
const v={};for(let i=0;i<1000;i++)v["h"+String(i).padStart(9,"0")]=1766480000+i;
C.avVistosGuarda(props,v);A.equal(Object.keys(p).length,4);A.equal(Object.keys(C.avVistosLee(props)).length,1000);
C.avVistosGuarda(props,{a:1});A.deepEqual(Object.keys(p),["AV_VISTOS"]);
console.log("tanda 2: todo bien");
