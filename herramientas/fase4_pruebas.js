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
