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
