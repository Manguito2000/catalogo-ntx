// Tanda 3A: sellos de versión, vigilante de datos, copia diaria y correos sin llave. Datos inventados, sin red: node herramientas/vigila_pruebas.js
const fs=require("fs"),vm=require("vm"),A=require("assert"),cp=require("child_process");
// los sellos de los .gs y versiones.json están al día (si falla: python3 herramientas/sellos.py)
A.equal(cp.execSync("python3 -B -c \"import sys;sys.path.insert(0,'"+__dirname+"');import sellos;print(sellos.sellar(False)[1])\"").toString().trim(),"[]","sellos atrasados");
const gs=n=>fs.readFileSync(__dirname+"/"+n+"_apps_script.gs","utf8");
A.ok(!/url\("admin"/.test(gs("acceso")),"ningún correo lleva la llave de administración");
const props={},cache={},mails=[];let datos,copias,falla=false;
const C={console,Date,Logger:{log(){}},ADMIN:"x",VENDEDORES:{}};vm.createContext(C);
for(const n of ["pedidos","acceso","avisos"]) vm.runInContext(gs(n),C);
C.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]||null,setProperty:(k,v)=>props[k]=v,deleteProperty:k=>delete props[k]})};
C.CacheService={getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=v})};
C.Utilities={formatDate(d,z,f){const x=new Date(d.getTime()-4*3600e3),p=n=>String(n).padStart(2,"0"),dia=x.toISOString().slice(0,10),u=x.getUTCDay()||7;
  return f==="u HH mm yyyy-MM-dd"?`${u} ${p(x.getUTCHours())} ${p(x.getUTCMinutes())} ${dia}`:f==="yyyy-MM-dd HH"?`${dia} ${p(x.getUTCHours())}`:f==="yyyy-MM-dd"?dia:dia+" hora";}};
C.UrlFetchApp={fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify({fecha:datos})})};
C.Session={getEffectiveUser:()=>({getEmail:()=>"a@b"})};C.MailApp={sendEmail:(...a)=>mails.push(a)};

// sellos: el receptor dice qué tiene
const v=C.pdVersiones(),esp=JSON.parse(fs.readFileSync(__dirname+"/../versiones.json","utf8"));
for(const n of ["pedidos","acceso","avisos"]) A.equal(v[n],esp[n],n);
C.json=x=>x;A.equal(C.pdRuta0({a:"version",k:"mala"}).estado,"no");A.equal(C.pdRuta0({a:"version",k:"x"}).estado,"ok");

// vigilante
const vistos={},avisos=[];const mira=(k,a)=>{if(vistos[k])return;vistos[k]=1;avisos.push(a);return true;};
const ve=(ahora,fecha)=>{datos=fecha;delete cache.AV_DATOS;C.avVigila(mira,new Date(ahora));};
ve("2026-12-23T15:00:00Z","2026-12-23T13:40:00Z");A.equal(avisos.length,0);                 // 11:00, datos de las 9:40
ve("2026-12-23T19:00:00Z","2026-12-23T13:40:00Z");A.equal(avisos.length,1);A.equal(mails.length,1);   // 15:00, falló el de las 12:40
ve("2026-12-23T20:00:00Z","2026-12-23T13:40:00Z");A.equal(avisos.length,1);A.equal(mails.length,1);   // una vez al día
ve("2026-12-24T13:00:00Z","2026-12-23T22:40:00Z");A.equal(avisos.length,1);                 // 9:00: todavía no toca
ve("2026-12-27T19:00:00Z","2026-12-26T13:40:00Z");A.equal(avisos.length,1);                 // domingo
ve("2026-12-28T14:45:00Z","2026-12-26T22:40:00Z");A.equal(avisos.length,2);                 // lunes 10:45 sin el de las 9:40

// copia diaria
copias=[];const dir={getFiles(){let i=0;return{hasNext:()=>i<copias.length,next:()=>copias[i++]}}};
const arch=n=>({getName:()=>n,borrado:false,setTrashed(){this.borrado=true}});
C.DriveApp={createFolder:()=>({getId:()=>"d",...dir}),getFolderById:()=>dir,getFileById:()=>({makeCopy:n=>{if(falla)throw new Error("drive");copias.push(arch(n))}})};
props.COB_HOJA="h";const corre=t=>C.avCopiaDiaria(false,new Date(t));
A.equal(corre("2026-12-23T18:00:00Z"),"");A.equal(copias.length,0);                                  // 2 pm: todavía no
copias.push(arch("Copia Cobranzas NTX 2026-10-01"),arch("Copia Cobranzas NTX 2026-11-02"),arch("otra cosa"));
A.ok(corre("2026-12-24T00:30:00Z"));A.equal(copias.length,4);A.equal(corre("2026-12-24T01:00:00Z"),"");A.equal(copias.length,4);
A.deepEqual(copias.map(c=>c.borrado),[false,true,false,false]);                                       // la del día 1 se queda
falla=true;A.throws(()=>corre("2026-12-25T00:30:00Z"));A.equal(props.COPIA_DIA,"2026-12-23");falla=false;A.ok(corre("2026-12-25T00:35:00Z"));
console.log("tanda 3A: todo bien");
