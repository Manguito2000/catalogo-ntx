// Prueba del conteo que corrige el inventario (datos inventados, sin Holded): node herramientas/conteo_pruebas.js
const fs=require("fs"),vm=require("vm"),A=require("assert");
let hojas,props,cache,ahora,put,avisos,cfg,desp,prod,notas,modo="ok",caido=false;
const hoja=(n,c)=>hojas[n]||(hojas[n]={cols:c,f:[],appendRow(v){this.f.push(Object.fromEntries(c.map((k,i)=>[k,v[i]==null?"":v[i]])))},getRange:()=>({getValue:()=>"x",setValue(){}})});
const C={Logger:{log(){}},console,ADMIN:"K",VENDEDORES:{emerson:{nombre:"Emerson (almacén)"}},Utilities:{getUuid:()=>"u"+Math.random().toString(16).slice(2)+"abcdefabcdef",formatDate:(d,z,f)=>new Date(d.getTime()-4*36e5).toISOString().slice(0,10)},
 Date:class extends Date{constructor(...a){a.length?super(...a):super(ahora*1000)}static now(){return ahora*1000}},
 CacheService:{getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>{cache[k]=v},remove:k=>delete cache[k]})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>{props[k]=v}})},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},cfgPortal:()=>cfg,avEmite:l=>avisos.push(...l),f3Id:s=>String(s||"").replace(/[^a-f0-9]/g,""),
 pdHoja:hoja,pdFilas:h=>h.f.map((f,i)=>({...f,fila:i})),pdPon:(h,c,i,v)=>Object.assign(h.f[i],v),pdFila:(c,v)=>c.map(k=>k in v?v[k]:""),pdSku:p=>p.sku,
 pdProductos:()=>Object.fromEntries(Object.entries(prod).map(([k,v])=>[k,{id:v.id,usd:v.p}])),
 pdGet:r=>{if(caido)throw new Error("caído");if(r==="warehouses")return[{id:"w2",default:false},{id:"w1",default:true}];if(r.startsWith("warehouses/w1/stock"))return{warehouse:{products:Object.values(prod).map(v=>({product_id:v.id,stock:v.s}))}};if(r.startsWith("documents/invoice"))return notas;throw new Error(r)},
 f3V2:(m,r,b)=>{put.push([r,b]);const v=Object.values(prod).find(x=>r.includes(x.id));if(modo==="ok"){v.s+=b.stock_variation;return{codigo:200}}if(modo==="raro"){v.s+=1;return{codigo:200}}return{codigo:403}}};
vm.createContext(C);vm.runInContext(fs.readFileSync(__dirname+"/fase4_apps_script.gs","utf8"),C);
const id=n=>String(n).padStart(24,"a"),H=[["cod","x"]];
const ini=()=>{ahora=Date.parse("2026-12-17T14:00:00Z")/1000;hojas={};props={COB_HOJA:"x"};cache={F4_SINC:"1"};put=[];avisos=[];caido=false;modo="ok";
 prod={MT1:{id:id(1),p:25,s:10},MT2:{id:id(2),p:25,s:5},C1:{id:id(3),p:.5,s:200},C2:{id:id(4),p:.5,s:-4},R1:{id:id(5),p:3,s:50},R2:{id:id(6),p:3,s:2}};
 cfg={conteo:{id:"2026-12-17",codigos:["MT1","C1"],porque:{MT1:"Se vende mucho"}}};
 notas=[];for(let i=0;i<8;i++)notas.push({id:"n"+i,docNumber:"NE"+i,products:[{sku:"MT2",units:2},{sku:"R1",units:i<5?1:0}]});notas.push({docNumber:"NE9",products:[{sku:"R2",units:9}]});
 hoja("Despachos",vm.runInContext("F4_DESP",C)).f.push({Nota:"NE1",Estado:"por despachar","Líneas":'[["MT1",4]]',id:"z"},{Nota:"NE2",Estado:"salió","Líneas":'[["MT1",9]]',id:"y"});};
const g=(c,n)=>C.f4ContGuarda({cod:"CLAVEDEEMERSON",art:c,n:String(n)},"emerson");
// cuadra contando lo que está por despachar (10 en el sistema + 4 vendidas sin salir)
ini();let r=g("MT1",14);A.equal(r.hechos.MT1.est,"cuadra");A.equal(r.hechos.MT1.des,4);A.equal(r.conteo.pq.MT1,"Se vende mucho");A.equal(r.difs,undefined);
// no cuadra: primero confirma, no avisa; al confirmar avisa una vez
ini();r=g("MT1",12);A.equal(r.hechos.MT1.est,"confirmar");A.equal(avisos.length,0);A.ok(r.conteo.codigos.includes("MT1"));r=g("MT1",12);A.equal(r.hechos.MT1.est,"diferencia");A.equal(r.hechos.MT1.dif,-2);A.equal(avisos.length,1);g("MT1",11);A.equal(avisos.length,1);A.equal(hojas["Inventario contado"].f.length,1);
// corrige: variación relativa, con lo vendido entre medias
let d=C.f4ContLista({},"admin").difs[0];A.equal(d.dif,-3);prod.MT1.s=8;r=C.f4DifRes({id:d.id,r:"ok",mo:"Se dañaron"});A.equal(r.estado,"ok");A.equal(prod.MT1.s,5);A.equal(put[0][1].warehouse_id,"w1");A.match(put[0][1].description,/17\/12\/2026 \(Emerson\): contó 11; el sistema decía 10 y 4 de notas sin despachar. Diferencia -3. Se dañaron/);
A.equal(r.difs[0].est,"corregido");A.equal(C.f4DifRes({id:d.id,r:"ok"}).estado,"error");A.equal(put.length,1);                       // no se corrige dos veces
// el segundo conteo cuadra → no hay diferencia
ini();g("MT1",12);r=g("MT1",14);A.equal(r.hechos.MT1.est,"cuadra");A.equal(avisos.length,0);A.equal(C.f4ContLista({},"admin").difs.length,0);
// diferencia pequeña en algo barato: queda para administración sin sonar el teléfono
ini();g("C1",198);r=g("C1",198);A.equal(r.hechos.C1.est,"diferencia");A.equal(avisos.length,0);
// el sistema no acepta: no cambia nada y se puede reintentar; resultado raro → revisar; negativo → no corrige
ini();g("MT1",12);g("MT1",12);d=C.f4ContLista({},"admin").difs[0];modo="no";r=C.f4DifRes({id:d.id,r:"ok"});A.equal(r.estado,"error");A.equal(r.difs[0].est,"diferencia");modo="raro";r=C.f4DifRes({id:d.id,r:"ok"});A.equal(r.difs[0].est,"revisar");A.equal(C.f4DifRes({id:d.id,r:"ok"}).estado,"error");
ini();g("MT1",0);g("MT1",0);d=C.f4ContLista({},"admin").difs[0];prod.MT1.s=3;r=C.f4DifRes({id:d.id,r:"ok"});A.equal(put.length,0);A.match(r.msg,/negativo/);
// recontar vuelve a la lista; al contar otro día reemplaza a la diferencia vieja
r=C.f4DifRes({id:d.id,r:"rec"});A.ok(r.conteo.ext.includes("MT1"));A.equal(r.hechos.MT1,undefined);
ini();g("MT1",12);g("MT1",12);ahora+=86400*2;cache={F4_SINC:"1"};C.f4ContAgrega({pc:"mt1"});r=g("MT1",14);A.equal(r.hechos.MT1.est,"cuadra");A.equal(C.f4ContLista({},"admin").difs.length,0);
// sin conexión no se guarda nada
ini();C.f4Ids();caido=true;r=g("MT1",14);A.equal(r.estado,"error");A.ok(!hojas["Inventario contado"].f.length);
// sugeridos y «dame más»
ini();let L=C.f4Sugeridos(8,[]).map(x=>x.c);A.equal(L[0],"C2");A.ok(L.includes("MT2")&&L.includes("R2"));A.ok(!L.includes("MT1"));
r=C.f4ContMas({},"emerson");A.equal(r.estado,"error");g("MT1",14);g("C1",200);r=C.f4ContMas({},"emerson");A.equal(r.estado,"ok");A.ok(r.conteo.ext.length>=3&&r.conteo.ext.length<=5);A.ok(r.conteo.pq.C2);
// lo no contado queda pendiente; lo contado no vuelve
ini();g("MT1",14);ahora+=86400*5;cache={F4_SINC:"1"};cfg={conteo:{id:"2026-12-22",auto:3}};r=C.f4ContLista({},"emerson");A.deepEqual([...r.conteo.pend],["C1"]);A.ok(!r.conteo.codigos.includes("MT1"));A.ok(r.conteo.codigos.length>=3);
// códigos malos y quitar
r=C.f4ContAgrega({pc:"ZZ9"});A.match(r.msg,/ZZ9/);C.f4ContAgrega({pc:"MT2, R1"});r=C.f4ContQuita({pc:"R1"});A.ok(r.conteo.ext.includes("MT2")&&!r.conteo.ext.includes("R1"));
// tarea con fecha (la hoja la devuelve como fecha, no como texto)
C.SpreadsheetApp={openById:()=>({getSpreadsheetTimeZone:()=>"x"})};A.equal(C.f4DiaTxt(new Date("2026-12-17T04:00:00Z")),"2026-12-17");
console.log("conteo e inventario: todo bien");
