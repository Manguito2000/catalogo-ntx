// Prueba de f4DespSinc (datos inventados): node herramientas/fase4_pruebas.js
const fs=require("fs"),vm=require("vm"),A=require("assert");
let filas,notas,llamadas,cache,falla=false;
const C={Logger:{log(){}},console,CacheService:{getScriptCache:()=>({get:k=>cache[k],put:(k,v)=>{cache[k]=v}})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 pdHoja:()=>({getRange:()=>({getValue:()=>"x",setValue(){}})}),pdFilas:()=>filas.map((f,i)=>({...f,fila:i})),pdPon:(h,c,i,v)=>Object.assign(filas[i],v),
 pdGet:()=>{llamadas++;if(falla)throw new Error("caído");return notas},pdSku:p=>p.sku};
vm.createContext(C);vm.runInContext(fs.readFileSync(__dirname+"/fase4_apps_script.gs","utf8"),C);
const ini=()=>{llamadas=0;cache={};const t=Math.floor(Date.now()/1000);
 filas=[{id:"a",Nota:"NE1",Estado:"por despachar","Líneas":'[["MT1",1],["C1",8]]',"Total $":10,ts:t,listo:5,corr:""},{id:"b",Nota:"NE2",Estado:"por despachar","Líneas":'[["MT2",2]]',ts:t,listo:5,corr:""},
 {id:"c",Nota:"NE3",Estado:"salió","Líneas":'[["MT3",1]]',ts:t},{id:"d",Nota:"NE4",Estado:"por despachar","Líneas":'[["C4",8]]',ts:t,listo:5,corr:""}];
 notas=[{id:"a",total:38.7,products:[{sku:"MT1",units:1},{sku:"C1",units:8},{sku:"FIL34",units:10}]},{id:"b",total:5,products:[{sku:"MT2",units:1},{sku:"MT2",units:1}]},{id:"c",total:1,products:[{sku:"MT3",units:9}]},{id:"d",total:2,products:[{sku:"C4",units:4}]}]};
ini();C.f4DespSinc();
A.equal(filas[0]["Líneas"],'[["MT1",1],["C1",8],["FIL34",10]]');A.equal(filas[0]["Total $"],38.7);A.equal(filas[0].listo,"");A.ok(filas[0].corr>0);
A.equal(filas[1]["Líneas"],'[["MT2",2]]');A.equal(filas[1].corr,"");A.equal(filas[1].listo,5);
A.equal(filas[2]["Líneas"],'[["MT3",1]]');A.equal(filas[3]["Líneas"],'[["C4",4]]');A.equal(filas[3].listo,5);
C.f4DespSinc();A.equal(llamadas,1);
ini();falla=true;const b=JSON.stringify(filas);C.f4DespSinc();A.equal(JSON.stringify(filas),b);falla=false;
ini();filas=filas.filter(f=>f.Estado==="salió");C.f4DespSinc();A.equal(llamadas,0);
console.log("f4DespSinc: todo bien");
// «Ya lo retiré» (18 dic 2026): solo sus notas; deshacer solo lo suyo y dentro de 2 horas; si no estaba en la cola, se anota
{ let mis,borra=0; C.fecha=x=>x;C.vendedorDe=()=>"v1";C.pdMisPedidos=()=>({ped:mis});C.pdMisBorra=()=>{borra++};C.f4Nombre=t=>({v1:"Vendedor Uno",v2:"Vendedor Dos"})[t];C.pdFila=(c,o)=>o;
 C.pdHoja=()=>({appendRow:o=>filas.push(o)});
 const t=Math.floor(Date.now()/1000);filas=[{Nota:"NE10",Estado:"por despachar",tag:"v1"},{Nota:"NE11",Estado:"por despachar",tag:"v2"}];mis=[{nota:"NE10",cliente:"X",lin:"4 MT1",total:5},{nota:"NE12",cliente:"Y",lin:"4 MT1, 8 C251A",total:9}];
 let r=C.f4Retira({num:"ne10"},"v1");A.equal(r.estado,"ok");A.ok(r.ret>=t);A.equal(filas[0].Estado,"salió");A.ok(/Vendedor Uno/.test(filas[0].quien));A.equal(borra,1);
 A.equal(C.f4Retira({num:"NE11"},"v1").estado,"error");A.equal(filas[1].Estado,"por despachar");
 A.equal(C.f4Retira({num:"NE10",m:"0"},"v1").ret,0);A.equal(filas[0].Estado,"por despachar");
 C.f4Retira({num:"NE10"},"v1");filas[0].tss=t-9000;A.equal(C.f4Retira({num:"NE10",m:"0"},"v1").estado,"error");A.equal(filas[0].Estado,"salió");
 filas[0].tss=t;filas[0].quien="administración";A.equal(C.f4Retira({num:"NE10",m:"0"},"v1").estado,"error");
 r=C.f4Retira({num:"NE12"},"v1");A.equal(r.estado,"ok");A.equal(filas[2].Nota,"NE12");A.equal(filas[2]["Líneas"],'[["MT1",4],["C251A",8]]');A.equal(filas[2].Estado,"salió");
 A.equal(C.f4Retira({num:"NE99"},"v1").estado,"error");A.equal(filas.length,3);
 const l=C.f4Listos("v1");A.equal(l.estado,"ok");A.ok(l.sal.NE12>=t);A.ok(!("NE11" in l.sal));
 console.log("f4Retira: todo bien"); }
// Deshacer «Salió» (30 dic 2026) y aviso de «lista» para las notas de Reinhard (29 dic 2026)
{ const t=Math.floor(Date.now()/1000);let borra="",emi=[],equipo=0;C.pdMisBorra=x=>{borra=x};C.VENDEDORES={rm:{},v1:{}};C.avEmite=l=>emi.push(...l);C.avSubs=()=>[1];C.avEnviaEquipo=()=>{equipo++;return{llego:1}};C.pdHoja=()=>({getRange:()=>({getValue:()=>"x",setValue(){}})});
 filas=[{id:"a",Nota:"NE1",Estado:"por despachar",tag:"v1",listo:7,"Líneas":"[]",ts:t}];
 C.f4DespSale({id:"a",n:"Pedro"},"v1");A.equal(filas[0].Estado,"salió");
 let r=C.f4DespNoSale({id:"a"},"v1");A.equal(r.estado,"ok");A.equal(r.desp[0].est,"por despachar");A.equal(filas[0].listo,7);A.equal(filas[0].tss,"");A.equal(filas[0].Retira,"");A.equal(filas[0].quien,"");A.equal(borra,"v1");
 A.equal(C.f4DespNoSale({id:"a"},"v1").estado,"ok","repetirlo no daña nada");A.equal(C.f4DespNoSale({id:"z"},"v1").estado,"error");
 C.f4DespSale({id:"a"},"admin");A.equal(C.f4DespNoSale({id:"a"},"v1").estado,"ok","lo de administración también");
 Object.assign(filas[0],{Estado:"salió",tss:t,quien:"Vendedor Uno (al retirar)"});A.equal(C.f4DespNoSale({id:"a"},"v1").estado,"error");A.equal(filas[0].Estado,"salió");A.equal(C.f4DespNoSale({id:"a"},"admin").estado,"ok");
 Object.assign(filas[0],{Estado:"salió",tss:t-11*86400,quien:"x"});A.equal(C.f4DespNoSale({id:"a"},"admin").estado,"error");
 filas=[{id:"r",Nota:"NE2",Cliente:"ONICE",Estado:"por despachar",tag:"rm","Líneas":"[]",ts:t},{id:"s",Nota:"NE3",Estado:"por despachar",tag:"rm","Líneas":"[]",ts:t},{id:"u",Nota:"NE4",Estado:"por despachar",tag:"v1","Líneas":"[]",ts:t}];
 A.equal(C.f4DespListo({id:"r"},"v1").avisados,1);A.equal(emi.length,1);A.equal(emi[0].tx,"NE2 · ONICE");C.f4DespListo({id:"s"},"admin");A.equal(emi.length,1,"si la marcó él, no se avisa");
 C.f4DespListo({id:"u"},"v1");A.equal(equipo,1);A.equal(emi.length,1);
 console.log("deshacer «Salió» y aviso a Reinhard: todo bien"); }
// Notas creadas fuera del portal (24 dic 2026, NE4347): entran solas a «Por despachar», una sola vez, sin llamadas de más
{ const D=vm.createContext({console,Logger:{log(){}},ADMIN:"adm",VENDEDORES:{rm:{nombre:"Reinhard"},gabriel:{nombre:"Gabriel"}},fecha:x=>x,Utilities:{formatDate:()=>"4 12 00"},MailApp:{sendEmail(){}}});
 for(const f of ["pedidos","fase4"]) vm.runInContext(fs.readFileSync(__dirname+"/"+f+"_apps_script.gs","utf8"),D);
 let hoja,props={},ch={},gets,lista,candado=0,hojaRota=false; const T=Math.floor(Date.now()/1000);
 D.F4_FUERA.desde=T-86400;                                                              // la prueba no depende del día en que se corra
 D.LockService={getScriptLock:()=>({waitLock(){candado++},tryLock(){candado++;return true},releaseLock(){candado--}})};
 D.CacheService={getScriptCache:()=>({get:k=>ch[k]||null,put:(k,v)=>{ch[k]=v},remove:k=>{delete ch[k]}})};
 D.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>{props[k]=v}})};
 D.pdHoja=n=>{if(hojaRota)throw new Error("hoja");return n==="Despachos"?{appendRow:o=>hoja.push(o),deleteRow:i=>hoja.splice(i,1),getRange:()=>({getValue:()=>"x",setValue(){}})}:{appendRow(){}}};
 D.pdFilas=(h,c)=>c===D.F4_DESP?hoja.map((f,i)=>({...f,fila:i})):[]; D.pdFila=(c,o)=>o; D.pdPon=(h,c,i,v)=>Object.assign(hoja[i],v);
 D.pdSkus=()=>({}); D.pdReintentar=()=>"cola vacía"; D.pdRifPendientes=()=>"rif"; D.pdFacturasPedidas=()=>"fac";
 D.pdGet=r=>{gets.push(r);return /^documents\/invoice\?/.test(r)?lista:lista.filter(n=>r.endsWith(n.id))[0]};
 let k=0; const nota=(num,edad,o)=>({id:(T-edad).toString(16)+String(++k).padStart(16,"0"),docNumber:num,contactName:"CLIENTE",total:10,tags:["rm"],draft:null,products:[{sku:"MT3",name:"MT3",units:1,price:5,productId:"p"},{sku:"MT510",name:"MT510",units:2,price:5,productId:"q"}],...o});
 const ini=l=>{hoja=[];props={};ch={};gets=[];lista=l;hojaRota=false;}, nums=()=>hoja.map(f=>f.Nota).join();
 ini([nota("NE1",3600)]); let m=D.pdCiclo(true); A.equal(nums(),"NE1"); A.ok(/a Por despachar: NE1/.test(m)); A.equal(hoja[0].Estado,"por despachar"); A.equal(hoja[0].Vendedor,"Reinhard"); A.equal(hoja[0]["Líneas"],'[["MT3",1],["MT510",2]]');
 A.equal(gets.length,1,"solo la lectura que ya hacía la revisión");
 D.pdCiclo(true);D.pdCiclo(true);A.equal(nums(),"NE1","no se repite"); hoja[0].Estado="salió"; D.pdCiclo(true); A.equal(hoja.length,1,"si ya salió, no vuelve");
 ini([nota("NE2",60)]); D.pdCiclo(true); A.equal(nums(),"","recién creada: espera, puede ser de «Convertir»"); D.F4_FUERA.espera=30; D.pdCiclo(true); A.equal(nums(),"NE2"); D.F4_FUERA.espera=420;
 ini([nota("NE3",2*86400),nota("NE4",3600,{draft:true}),nota("",3600),nota("NE5",3600,{products:[]}),nota("NE6",3600,{products:[{name:"Ajuste por Garantia 1 MT1",units:1,price:-5}]}),{id:"raro",docNumber:"NE7",products:[{sku:"MT1",units:1,productId:"p"}]}]);
 D.pdCiclo(true); A.equal(nums(),"","viejas, borradores, sin número, sin mercancía o con id raro: no");
 ini([nota("NE8",3600)]); hoja=[{id:"rNE8",Nota:"NE8",Estado:"salió"}]; D.pdCiclo(true); A.equal(hoja.length,1,"el vendedor ya la marcó retirada");
 ini([nota("NE9",3600)]); D.pdCiclo(true); D.f4DespQuita({id:hoja[0].id}); A.equal(nums(),""); D.pdCiclo(true); A.equal(nums(),"","sacada por administración: no vuelve sola"); D.f4DespAgrega({num:"ne9"}); A.equal(nums(),"NE9","pero se puede agregar a mano");
 ini([nota("NE10",3600,{products:[{sku:"MT3",units:2,price:5,productId:"p"},{name:"Ajuste por Garantia 1 MT1206",units:1,price:-5},{name:"Ajuste por redondeo",units:1,price:0.1}]})]); D.pdCiclo(true); A.equal(hoja[0]["Líneas"],'[["MT3",2]]',"los ajustes no se despachan");
 D.f4DespSinc(); A.ok(!hoja[0].corr,"y no la marcan «Corregida»");
 ini([nota("NE11",3600),nota("NE12",1800)]); hoja=[{id:lista[0].id,Nota:"NE11",Estado:"por despachar","Líneas":'[["MT3",1],["MT510",2]]',ts:T}]; D.f4DespSinc(); A.equal(nums(),"NE11,NE12","al abrir la cola también entra"); A.equal(gets.length,1);
 ini([nota("NE13",3600)]); D.pdRevisarNotas(false); A.equal(nums(),"","la revisión que llama «Convertir» con el candado tomado no toca la cola");
 ini([nota("NE14",3600)]); const pr=D.pdRevisarNotas0; D.pdRevisarNotas=()=>{throw new Error("Holded respondió 500")}; m=D.pdCiclo(true); A.ok(/500/.test(m)); A.ok(/rif/.test(m)); A.equal(nums(),"","si Holded falla, sigue con lo demás y se reintenta después");
 D.pdRevisarNotas=()=>{D.PD_LEIDAS=lista;return "0 notas corregidas"}; hojaRota=true; m=D.pdCiclo(true); A.ok(/por despachar: hoja/.test(m)); A.ok(/fac/.test(m)); hojaRota=false; D.pdCiclo(true); A.equal(nums(),"NE14","si la hoja falla, entra en la próxima vuelta");
 A.equal(candado,0,"todos los candados se sueltan"); A.equal(new Date(vm.runInContext("1798084800",D)*1000).toISOString(),"2026-12-24T04:00:00.000Z");
 console.log("notas de fuera: todo bien"); }
