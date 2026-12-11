(function(){
'use strict';
/* Automotriz (#/automotriz): refacciones automotrices por vehículo o por número de parte.
   Datos: window.DICOM_AUTO (js/auto-datos.js, generado por gen-automotriz.py), por clave sin símbolos. Solo se muestran
   las piezas que están en el catálogo con existencia; las demás claves de DICOM_AUTO se ignoran.
   Estado en la liga: #/automotriz?q=…&m=marca del vehículo&t=familia de pieza&n=cuántas mostrar.
   Mientras el cliente escribe (o elige un filtro) los resultados se repintan en su lugar y la liga se actualiza sin repintar
   la vista: la primera vez agrega una entrada al historial y mientras sigue escribiendo la reemplaza, para que "atrás"
   regrese a la búsqueda anterior. Atrás, adelante y recargar pasan por la ruta normal (js/app.js).
   Búsqueda: cada palabra debe aparecer (sin acentos ni mayúsculas) en la marca y modelo de algún vehículo, en el tipo o
   la descripción de la pieza o en su número de parte. Un año (2012 o 12; 30-99 son 19xx y 00-29 son 20xx) filtra por los
   años del modelo que coincidió: si ese modelo tiene años y ninguno incluye el año, la pieza sale; si no tiene años, se
   queda pero va después. Estilos en css/automotriz.css. Todos los textos al cliente van de usted. */
var X=window.DICOM;if(!X)return;
var esc=X.esc,$=X.$,num=X.num,POR_PAG=24,MUESTRA=4;

/* familias de pieza para el filtro t: [clave, nombre, regla sobre el tipo de DICOM_AUTO]; gana la primera que coincide */
var FAM=[['otros','Otros',/grasa/i],['distribucion','Distribución',/distribuci|banda de tiempo|balanceadores/i],['accesorios','Banda de accesorios',/accesorios|alternador/i],
 ['bomba','Bomba de agua',/^bomba de agua/i],['embrague','Embrague',/embrague|collar|piloto/i],['transmision','Transmisión',/homocin|eje de transmisi/i],
 ['frenos','Frenos',/fren|zapata|pastilla|cilindro/i],['rueda','Rodamientos y mazas de rueda',/rueda|maza|rodamientos/i]];
function familia(t){for(var i=0;i<FAM.length;i++)if(FAM[i][2].test(t))return FAM[i][0];return 'otros';}
function famNom(k){for(var i=0;i<FAM.length;i++)if(FAM[i][0]===k)return FAM[i][1];return 'Otros';}

/* ---------- vehículos: "Chevrolet Aveo 04-18, Aveo5 06-08; Daewoo Lanos 99-02" ---------- */
function anio(s){var n=+s;return s.length===2?(n>=30?1900+n:2000+n):n;}
var ANOS=/^(.*?)\s+(\d{2}(?:-\d{2})?(?:\/\d{2}(?:-\d{2})?)*)$/;
/* -> [{mk, mod, txt: "Aveo 04-18", anos: [[2004,2018]], n: texto normalizado, k: clave}]; un "N/A" u otra marca que no es
   palabra se descarta */
function vehiculos(v){
 var out=[];if(!v)return out;
 String(v).split(';').forEach(function(seg){
  var m=/^(\S+)\s+(.+)$/.exec(seg.trim());if(!m||!/^[A-Za-z][A-Za-z-]+$/.test(m[1]))return;
  m[2].split(',').forEach(function(x){
   x=x.trim();if(!x)return;var y=ANOS.exec(x),mod=y?y[1]:x,rs=[];
   if(y)y[2].split('/').forEach(function(r){var a=r.split('-');rs.push([anio(a[0]),anio(a[1]||a[0])]);});
   out.push({mk:m[1],mod:mod,txt:x,anos:rs,n:X.norm(m[1]+' '+mod),k:X.clave(m[1]+' '+mod)});
  });
 });
 return out;
}

/* ---------- índice (perezoso; se rehace si cambia el catálogo) ---------- */
var I=null;
function idx(){
 var C=X.cat,A=window.DICOM_AUTO||{};if(I&&I.c===C)return I;
 var L=[];
 for(var i=0;i<C.length;i++){
  var r=C[i];if(!(r[5]>0))continue;
  var k=X.clave(r[0]),au=Object.prototype.hasOwnProperty.call(A,k)?A[k]:null;if(!au)continue;
  var t=au.t||X.pieza(i).tipo,tx=[t,au.d||'',au.k||''].join(' ');
  L.push({i:i,k:k,au:au,vs:vehiculos(au.v),fam:familia(t),n:X.norm(tx),kt:X.clave(tx),st:r[5]});
 }
 I={c:C,L:L};return I;
}

/* ---------- búsqueda ---------- */
function consulta(q){
 var ws=X.norm(q).split(/[\s,;]+/).filter(Boolean),pal=[],an=null;
 ws.forEach(function(w){if(an==null&&/^(?:19[3-9]\d|20[0-3]\d|\d{2})$/.test(w))an=anio(w);else pal.push({n:w,k:X.clave(w)});});
 return {pal:pal,an:an,k:X.clave(q)};
}
function tiene(n,k,w){return n.indexOf(w.n)>=0||(!!w.k&&k.indexOf(w.k)>=0);}
function enAnos(v,a){return v.anos.some(function(r){return a>=r[0]&&a<=r[1];});}
/* una pieza contra la consulta: null si no coincide; si coincide {s: nivel (menor va antes), h: palabras en el mejor
   vehículo, vm: vehículos que coincidieron} */
function evalua(e,Q){
 if(Q.k&&e.k===Q.k)return {s:0,h:0,vm:[]};
 var vs=e.vs,hit=vs.map(function(){return 0;}),pnum=false,ok=true;
 Q.pal.forEach(function(w){
  var en=false;
  for(var j=0;j<vs.length;j++)if(tiene(vs[j].n,vs[j].k,w)){hit[j]++;en=true;}
  if(!!w.k&&e.k.indexOf(w.k)>=0){en=true;pnum=true;}
  if(!en&&tiene(e.n,e.kt,w))en=true;
  if(!en)ok=false;
 });
 if(!ok)return null;
 var best=Math.max.apply(null,[0].concat(hit)),vm=best?vs.filter(function(v,j){return hit[j]===best;}):[];
 var s=pnum&&!vm.length?1:vm.length?2:4;
 if(Q.an!=null){
  var cand=vm.length?vm:vs,conAnos=cand.filter(function(v){return v.anos.length;});
  if(conAnos.some(function(v){return enAnos(v,Q.an);}))vm=vm.length?vm.filter(function(v){return !v.anos.length||enAnos(v,Q.an);}):cand.filter(function(v){return enAnos(v,Q.an);});
  else if(conAnos.length)return null;
  else s=Math.max(s,3);
 }
 return {s:s,h:best,vm:vm};
}
function deMarca(e,m){var c=X.clave(m);return e.vs.some(function(v){return X.clave(v.mk)===c;});}
/* -> {ids: [{e, r}], cm: {marca: piezas}, ct: {familia: piezas}} con los filtros de marca (m) y familia (t) */
function resultados(st){
 var L=idx().L,Q=consulta(st.q||''),hay=!!(Q.pal.length||Q.an!=null||Q.k),out=[],cm={},ct={};
 L.forEach(function(e){
  var r=hay?evalua(e,Q):{s:0,h:0,vm:[]};if(!r)return;
  var okm=!st.m||deMarca(e,st.m),okt=!st.t||e.fam===st.t;
  if(okt){var vis={};e.vs.forEach(function(v){if(!vis[v.mk]){vis[v.mk]=1;cm[v.mk]=(cm[v.mk]||0)+1;}});}
  if(okm)ct[e.fam]=(ct[e.fam]||0)+1;
  if(okm&&okt)out.push({e:e,r:r});
 });
 out.sort(function(a,b){return a.r.s-b.r.s||b.r.h-a.r.h||b.e.st-a.e.st||a.e.i-b.e.i;});
 return {ids:out,cm:cm,ct:ct,hay:hay};
}

/* ---------- pintado ---------- */
var ST={q:'',m:'',t:'',n:0},escribiendo=false,reloj=0;
function liga(o){
 var s=['q','m','t','n'].filter(function(k){return o[k];}).map(function(k){return k+'='+encodeURIComponent(o[k]);});
 return '#/automotriz'+(s.length?'?'+s.join('&'):'');
}
/* "Aplica en": primero la marca elegida o la de los vehículos que coincidieron, y dentro de ella esos modelos */
function aplica(e,vm,m){
 if(!e.vs.length)return '';
 var cm=m?X.clave(m):'',pri={};vm.forEach(function(v){pri[v.mk]=1;});
 var mks=[];e.vs.forEach(function(v){if(mks.indexOf(v.mk)<0)mks.push(v.mk);});
 mks.sort(function(a,b){var pa=X.clave(a)===cm?0:pri[a]?1:2,pb=X.clave(b)===cm?0:pri[b]?1:2;return pa-pb||mks.indexOf(a)-mks.indexOf(b);});
 var orden=[];mks.forEach(function(mk){var g=e.vs.filter(function(v){return v.mk===mk;});orden=orden.concat(g.filter(function(v){return vm.indexOf(v)>=0;}),g.filter(function(v){return vm.indexOf(v)<0;}));});
 var ver=orden.slice(0,MUESTRA),txt='',prev=null;
 ver.forEach(function(v){txt+=(prev==null?'':v.mk===prev?', ':'; ')+(v.mk===prev?'':v.mk+' ')+v.txt;prev=v.mk;});
 var resto=orden.length-ver.length;
 return '<p class="am-ap"><b>Aplica en:</b> '+esc(txt)+(resto?' y '+num(resto)+' más':'')+'</p>';
}
function sellos(au){
 var s=[];if(au.b===1)s.push('Con bomba de agua');
 if(au.a){if(/^S[ií]/.test(au.a))s.push('Con ABS');else if(au.a==='No')s.push('Sin ABS');}
 return s.length?'<p class="am-tg">'+s.map(function(x){return '<span>'+esc(x)+'</span>';}).join('')+'</p>':'';
}
/* la tarjeta del listado de la tienda (js/app.js tarjeta) con la línea "Aplica en" y los sellos */
function tarjeta(x,m){
 var e=x.e,p=X.pieza(e.i);if(!p)return '';var en=X.entrega(p,1),h='#/p/'+p.id;
 return '<li class="pc am-pc'+(p.cot?' cz':'')+'"><a href="'+h+'" tabindex="-1" aria-hidden="true">'+X.fotoHtml(p)+'</a><div class="tx"><p class="mk"><i aria-hidden="true" style="background:'+X.color(p.marca)+'"></i>'+esc(X.marcaVis(p.marca))+'</p><h3><a href="'+h+'">'+esc(p.parte)+'</a></h3><p class="de">'+esc(p.tipo)+'</p>'+
  sellos(e.au)+aplica(e,x.r.vm,m)+
  (p.cot?'<p class="pr cz">'+X.precioCot(p)+'</p>'+X.cotiza(p)
   :'<p class="pr">'+X.$m(p.precio)+'<span>más IVA</span></p><p class="ex '+en.k+'"'+X.sale(en)+'>'+esc(en.t)+'</p>'+
   (en.k==='ok'?'<button type="button" class="bt" data-add="'+p.id+'">Agregar<span class="vh">&nbsp;'+esc(p.parte)+' al carrito</span></button>':'<a class="bt" href="'+h+'">Ver pieza<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>'))+'</div></li>';
}
/* filtros con chips (mismo marcado que los de la búsqueda, .fl): las 12 opciones con más piezas y "Más marcas" */
function chips(lab,cnt,sel,nom,campo,todas,mas){
 var ks=Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a]||(nom(a)<nom(b)?-1:1);});
 if(ks.length<2&&!sel)return '';
 var vis=ks.slice(0,12),resto=ks.slice(12).filter(function(k){return k!==sel;});if(sel&&vis.indexOf(sel)<0)vis.push(sel);
 var b=function(k,n,txt){return '<button type="button" aria-pressed="'+(k===sel)+'" data-am-f="'+campo+'" data-am-v="'+esc(k)+'">'+esc(txt)+' ('+num(n)+')</button>';};
 return '<div class="fl" role="group" aria-label="Filtrar por '+lab+'"><span class="fll">'+lab.charAt(0).toUpperCase()+lab.slice(1)+'</span><div class="flb">'+
  '<button type="button" aria-pressed="'+(!sel)+'" data-am-f="'+campo+'" data-am-v="">'+todas+'</button>'+vis.map(function(k){return b(k,cnt[k]||0,nom(k));}).join('')+
  (resto.length?'<span class="flm" hidden>'+resto.map(function(k){return b(k,cnt[k],nom(k));}).join('')+'</span><button type="button" class="flx" aria-expanded="false" data-mas="'+mas+'">Más '+mas+' ('+resto.length+')</button>':'')+'</div></div>';
}
function cuenta(R,st){
 var n=R.ids.length,q=(st.q||'').trim();
 if(R.hay&&!n)return 'Sin resultados para «'+q+'»'+(st.m?' en '+st.m:'')+'.';
 var t=(n===1?'1 refacción':num(n)+' refacciones')+(R.hay?' para «'+q+'»':st.m||st.t?'':' con existencia')+(st.m?(R.hay?' en ':' para ')+st.m:'')+(st.t?' · '+famNom(st.t):'')+'.';
 return t;
}
function vacio(st){
 var q=(st.q||'').trim(),wa=X.WA+'?text='+encodeURIComponent('Hola, busco refacciones automotrices para: '+q),
  co='mailto:'+X.CORREO+'?subject='+encodeURIComponent('Cotización de refacciones automotrices')+'&body='+encodeURIComponent('Hola, busco refacciones para: '+q+'\r\n\r\nMarca, modelo y año del vehículo: \r\nPieza: \r\n');
 return '<div class="vacio am-vacio"><p>Podemos cotizarle la pieza aunque no aparezca en el catálogo en línea.</p><p>Revise el modelo o el número de parte, o envíenos la marca, el modelo y el año de su vehículo: le respondemos el mismo día hábil.</p>'+
  '<p class="am-acc"><a class="lk" href="'+esc(wa)+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a><a class="lk" href="'+esc(co)+'">Cotizar por correo</a></p></div>';
}
/* las tres partes que cambian: filtros, renglón de cuenta (región aria-live, fuera de lo que se reemplaza) y tarjetas */
function partes(st){
 var R=resultados(st),n=Math.max(POR_PAG,+st.n||0),pag=R.ids.slice(0,n);
 var fl=chips('marca del vehículo',R.cm,st.m&&Object.keys(R.cm).filter(function(k){return X.clave(k)===X.clave(st.m);})[0]||st.m,function(k){return k;},'m','Todas','marcas')+
  chips('tipo de pieza',R.ct,st.t,famNom,'t','Todos','tipos');
 var lista=pag.length?'<ul class="pd r3 am-pd">'+pag.map(function(x){return tarjeta(x,st.m);}).join('')+'</ul>'+
   (R.ids.length>n?'<p class="vmn">Mostrando '+num(n)+' de '+num(R.ids.length)+'.</p><button type="button" class="vm" data-am-n="'+(n+POR_PAG)+'">Mostrar más refacciones</button>':'')
  :R.hay?vacio(st):'<div class="vacio am-vacio"><p>No hay refacciones con ese filtro.</p><p><button type="button" class="vm" data-am-f="m" data-am-v="">Ver todas las marcas</button></p></div>';
 return {fl:fl,n:cuenta(R,st),lista:lista};
}
function lee(p){return {q:String(p.q||'').slice(0,80),m:String(p.m||'').slice(0,40),t:FAM.some(function(f){return f[0]===p.t;})?p.t:'',n:Math.min(2000,Math.max(0,parseInt(p.n,10)||0))};}
X.V.automotriz=function(p){
 ST=lee(p);escribiendo=false;clearTimeout(reloj);
 var P=partes(ST);
 return '<section class="sec pv am" aria-labelledby="h-am"><div class="w g">'+X.migas([['Automotriz']])+
  '<div class="sh"><h1 class="t h1" id="h-am" tabindex="-1" style="font-size:32px">Automotriz</h1><p class="n">Kits de distribución, embragues LuK, mazas y rodamientos de rueda y frenos para auto y camioneta. Precios más IVA.</p><a class="lk" href="#/masiva">Cotizar una lista de piezas</a></div>'+
  '<div class="sc"><form class="am-f" role="search"><label for="am-q">Vehículo o número de parte</label><div class="row"><input id="am-q" type="search" name="q" autocomplete="off" spellcheck="false" maxlength="80" placeholder="Ej. Aveo 2012, Jetta, 530033230" value="'+esc(ST.q)+'" aria-describedby="am-ay"><button type="submit" class="bt">Buscar</button></div>'+
  '<p class="am-ay" id="am-ay">Escriba la marca, el modelo y el año de su vehículo, o el número de parte.</p></form>'+
  '<div class="am-fl" id="am-fl">'+P.fl+'</div><p class="am-n" id="am-n" aria-live="polite">'+esc(P.n)+'</p><div class="am-r" id="am-r" role="region" aria-label="Refacciones encontradas">'+P.lista+'</div></div></div></section>';
};
/* repinta en su lugar y deja la liga al día: push agrega una entrada al historial, si no la reemplaza */
function aplicaEstado(push,foco){
 var h=liga(ST);
 if(h!==location.hash){try{history[push?'pushState':'replaceState'](null,'',h);}catch(e){}}
 var P=partes(ST),fl=$('#am-fl'),n=$('#am-n'),r=$('#am-r');if(!fl||!n||!r)return;
 fl.innerHTML=P.fl;r.innerHTML=P.lista;if(n.textContent!==P.n)n.textContent=P.n;
 X.pintaCuentas();
 if(foco){var b=foco();if(b)b.focus();}
}
function enVista(){return !!document.getElementById('h-am');}

/* ---------- eventos ---------- */
document.addEventListener('submit',function(ev){
 var f=ev.target;
 if(f.classList.contains('am-bus')){var v=$('input',f).value.trim();location.hash=liga({q:v});return;}
 if(f.classList.contains('am-f')&&enVista()){
  clearTimeout(reloj);var q=$('#am-q').value.trim();
  if(q!==ST.q||ST.n){ST.q=q;ST.n=0;aplicaEstado(!escribiendo);}
  escribiendo=false;
 }
});
document.addEventListener('input',function(ev){
 if(ev.target.id!=='am-q'||!enVista())return;
 clearTimeout(reloj);
 reloj=setTimeout(function(){var q=$('#am-q').value.trim();if(q===ST.q)return;ST.q=q;ST.n=0;aplicaEstado(!escribiendo);escribiendo=true;},300);
});
document.addEventListener('click',function(ev){
 if(!enVista())return;
 var b=ev.target.closest('[data-am-f]');
 if(b){var c=b.dataset.amF,v=b.dataset.amV;ST[c]=v;ST.n=0;escribiendo=false;
  aplicaEstado(true,function(){return $('#am-fl [data-am-f="'+c+'"][aria-pressed="true"]');});return;}
 b=ev.target.closest('[data-am-n]');
 if(b){var antes=Math.max(POR_PAG,ST.n||0);ST.n=+b.dataset.amN;escribiendo=false;
  aplicaEstado(true,function(){return $('#am-r .am-pd>li:nth-child('+(antes+1)+') h3 a');});}
});
})();
