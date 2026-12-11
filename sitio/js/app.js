(function(){
'use strict';
/* regreso de Mercado Pago: /?f=FOLIO&estado=aprobado -> #/gracias?f=FOLIO&estado=aprobado */
(function(){try{var q=new URLSearchParams(location.search),f=q.get('f'),e=q.get('estado');if(f&&/^(aprobado|pendiente|rechazado)$/.test(e||''))history.replaceState(null,'',location.pathname+'#/gracias?f='+encodeURIComponent(f)+'&estado='+e);}catch(x){}})();
/* Núcleo de la tienda: catálogo, búsqueda, listados, carrito y rutas.
   Las vistas de ficha (js/ficha.js) y de compra (js/compra.js) se registran en DICOM.V. */
var pg=document.querySelector('.pg');
var $=function(s,r){return (r||document).querySelector(s);};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
var IVA=0.16, WA='https://wa.me/525611294121', CORREO='Ventas_Dicom@distind.com.mx';
/* envío: gratis desde ENVIO_MINIMO antes de IVA; abajo cuesta ENVIO_COSTO más IVA; con una pieza de más de ENVIO_PESO_MAX kg se cotiza.
   Corte de salida: CORTE horas (hora de Ciudad de México), lunes a viernes. Misma regla que src/nucleo/entrega.ts. */
var ENVIO_MINIMO=2000, ENVIO_COSTO=199, ENVIO_PESO_MAX=30, CORTE=14;

/* ---------- catálogo v2 ----------
   cat: [parte, marca, tipo, precio sin IVA, existencia CDMX, existencia total, d, D, B, kg, [datos], cot, [otros nombres]]
   marca y tipo son índices de D.marcas y D.tipos ([grupo, nombre]); datos son índices de D.datos.
   Las posiciones finales vacías se omiten: lo que falte vale 0 o []. */
var D={}, CAT=[], MARCAS=[], TIPOS=[], TG=[], DATOS=[], IX=null, BYK=null, cargando=false;
function valido(d){return !!(d&&d.v===2&&Array.isArray(d.cat)&&d.cat.length);}
function usa(d){D=d;CAT=d.cat;MARCAS=d.marcas||[];TIPOS=d.tipos||[];TG=TIPOS.map(function(t){return t[0];});DATOS=d.datos||[];IX=null;BYK=null;}
(function(){var d={};try{d=JSON.parse($('#datos').textContent);}catch(e){}usa(valido(d)?d:{cat:[]});})();

/* ---------- utilidades ---------- */
function clave(s){return String(s).toUpperCase().replace(/[^A-Z0-9]/g,'');}
function norm(s){return String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'');}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var fm=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}),fn=new Intl.NumberFormat('es-MX',{maximumFractionDigits:3});
function $m(n){return fm.format(n);}
function num(n){return fn.format(n);}
function r2(n){return Math.round((n+Number.EPSILON)*100)/100;}
var COL={FAG:'#E3000F',INA:'#00893D',SKF:'#0F58A8',TIMKEN:'#F47B20',FERSA:'#3AA8E0',NKE:'#004B87',SNR:'#FFD100',NTN:'#0085CA',ISB:'#7AC943',TRANSLINK:'#C8102E',LINKBELT:'#B5121B',NB:'#A8C81E',NBI:'#E4002B',OPTIBELT:'#161512',MCGILL:'#B5121B',MARTIN:'#1B2A6B'};
var MVIS={MCGILL:'McGILL',LINKBELT:'LINK-BELT',SEWEURODRIVE:'SEW-EURODRIVE'};
function marcaVis(m){return MVIS[clave(m)]||m;}
function color(m){return COL[clave(m)]||'#57534B';}
var LOGOS=null;
function logo(m){if(!LOGOS){LOGOS={};$$('#marcas img[data-b]').forEach(function(i){LOGOS[clave(i.dataset.b)]=i.src;});}return LOGOS[clave(m)]||null;}

/* grupos de tipo: [título del listado, nombre corto del filtro] */
var GN={bolas:['Rodamientos rígidos de bolas','Rígidos de bolas'],conicos:['Rodamientos de rodillos cónicos','Rodillos cónicos'],cilindricos:['Rodamientos de rodillos cilíndricos','Rodillos cilíndricos'],esfericos:['Rodamientos de rodillos esféricos','Rodillos esféricos'],oscilantes:['Rodamientos de bolas autoalineables','Autoalineables'],angular:['Rodamientos de contacto angular','Contacto angular'],agujas:['Rodamientos de agujas','Agujas'],axiales:['Rodamientos axiales','Axiales'],chumacera:['Chumaceras','Chumaceras'],inserto:['Insertos para chumacera','Insertos'],cadena:['Cadenas','Cadenas'],lineal:['Movimiento lineal','Lineal'],banda:['Bandas','Bandas'],reten:['Retenes','Retenes'],rotula:['Rótulas','Rótulas'],manguito:['Manguitos','Manguitos'],soporte:['Soportes','Soportes'],seguidor:['Seguidores de leva y rodillos de apoyo','Seguidores'],polea:['Poleas','Poleas'],catarina:['Catarinas','Catarinas'],buje:['Bujes','Bujes'],cople:['Coples','Coples'],lubricante:['Lubricantes','Lubricantes'],accesorio:['Accesorios y herramientas','Accesorios'],otros:['Otros productos','Otros']};
function grupoNom(g,corto){return (GN[g]||[g,g])[corto?1:0];}
/* líneas de la portada (?l=) que ya tienen piezas en el catálogo */
var LIN={SELLADO:'reten'};

/* una pieza como objeto (solo para pintar; los recorridos usan las filas) */
function pieza(id){
 var r=CAT[id];if(!r)return null;var t=TIPOS[r[2]]||['otros','Refacción industrial'];
 return {id:+id,parte:r[0],marca:MARCAS[r[1]]||'',grupo:t[0],tipo:t[1],precio:r[3]||0,cdmx:r[4]||0,total:r[5]||0,d:r[6]||0,D:r[7]||0,B:r[8]||0,kg:r[9]||0,
  datos:(r[10]||[]).map(function(k){return DATOS[k];}).filter(Boolean),cot:!!r[11],otros:r[12]||[]};
}
function desc(p){return [p.tipo].concat(p.datos).join(' · ');}

/* fotos por grupo: primero las de index.html (data-k="MARCA/grupo" o "grupo"), luego estas */
var FOTO={banda:'img/tipo-banda.webp',reten:'img/tipo-reten.webp',polea:'img/tipo-polea.webp',catarina:'img/tipo-catarina.webp',cople:'img/tipo-cople.webp'};
var FC={};
function foto(p){var k=p.marca+'/'+p.grupo;if(!(k in FC)){var i=$('img[data-k="'+k+'"]')||$('img[data-k="'+p.grupo+'"]');FC[k]=i?i.src:(FOTO[p.grupo]||null);}return FC[k];}
function fotoHtml(p,alt){var s=foto(p);return s?'<img src="'+s+'" alt="'+esc(alt||'')+'" decoding="async">':'<span class="nofoto">Foto en preparación</span>';}

/* entrega: misma regla que el núcleo de la tienda (corte 2 p.m., días hábiles, hora de México) */
function horaMx(){try{var p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',weekday:'short',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(new Date());var v=function(t){return p.filter(function(x){return x.type===t;})[0].value;};return {d:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(v('weekday')),h:+v('hour'),m:+v('minute')};}catch(e){var n=new Date();return {d:n.getDay(),h:n.getHours(),m:n.getMinutes()};}}
var DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
/* cuenta regresiva al corte: {saleHoy, min, cuando: 'hoy' | 'mañana' | 'el lunes', texto} */
function corte(){
 var h=horaMx(),min=CORTE*60-(h.h*60+h.m);
 if(h.d>=1&&h.d<=5&&min>0){var hh=Math.floor(min/60),mm=min%60;return {saleHoy:true,min:min,cuando:'hoy',texto:'Sale hoy si pagas dentro de '+(hh?hh+' h'+(mm?' '+mm+' min':''):mm+' min')};}
 var n=1;while((h.d+n)%7===0||(h.d+n)%7===6)n++;
 var c=n===1?'mañana':'el '+DIAS[(h.d+n)%7];
 return {saleHoy:false,min:0,cuando:c,texto:'Sale '+c};
}
/* cualquier elemento con data-cuenta recibe el texto del corte; se refresca cada 30 s y tras cada repintado */
function pintaCuentas(){var c=null;$$('[data-cuenta]').forEach(function(el){c=c||corte();if(el.textContent!==c.texto)el.textContent=c.texto;});}
setInterval(pintaCuentas,30000);
function entrega(p,q){
 q=q||1;
 if(p.cot)return {k:'c',t:'Se cotiza con un asesor'};
 if(p.total<1)return {k:'n',t:'Sin existencia por ahora'};
 if(q>p.total)return {k:'n',t:'Solo hay '+p.total+' en existencia'};
 if(q<=p.cdmx)return {k:'ok',t:'En CDMX · sale '+corte().cuando};
 return {k:'ok',t:'En otra sucursal · 2 a 3 días'};
}
function cotiza(p){
 return '<a class="bt" href="mailto:'+CORREO+'?subject='+encodeURIComponent('Cotización '+marcaVis(p.marca)+' '+p.parte)+'">Cotizar esta pieza<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>'+
 '<a class="lk wz" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+marcaVis(p.marca)+' '+p.parte)+'" target="_blank" rel="noopener">O por WhatsApp<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>';
}

/* ---------- índice de búsqueda (perezoso, un solo recorrido) ---------- */
function ix(){
 if(IX)return IX;
 var n=CAT.length,KEY=new Array(n),TIER=new Uint8Array(n),OT={},c=[0,0,0],i,r;
 for(i=0;i<n;i++){r=CAT[i];KEY[i]=clave(r[0]);TIER[i]=r[4]>0?0:r[5]>0?1:2;c[TIER[i]]++;if(r[12]&&r[12].length)OT[i]=r[12].map(clave);}
 /* orden de los listados: con existencia en CDMX, luego en otras sucursales, luego sin existencia */
 var ORD=new Int32Array(n),st=[0,c[0],c[0]+c[1]];for(i=0;i<n;i++)ORD[st[TIER[i]]++]=i;
 IX={KEY:KEY,TIER:TIER,OT:OT,ORD:ORD,MN:MARCAS.map(norm),TN:TIPOS.map(function(t){return norm(t[1]);}),DN:DATOS.map(norm)};
 return IX;
}
function idDe(parte,marca){
 if(!BYK){BYK=new Map();for(var i=0;i<CAT.length;i++)BYK.set(CAT[i][0]+'\u0001'+MARCAS[CAT[i][1]],i);}
 var v=BYK.get(parte+'\u0001'+marca);return v==null?null:v;
}
function buscar(q){
 var k=clave(q);if(!k)return [];
 var X=ix(),KEY=X.KEY,TIER=X.TIER,OT=X.OT,MN=X.MN,TN=X.TN,DN=X.DN,n=CAT.length,S=131072;
 var pal=norm(q).split(/\s+/).filter(Boolean),pk=pal.map(clave),np=pal.length;
 var sc=new Float64Array(n),c=0;
 for(var i=0;i<n;i++){
  var key=KEY[i],p=key.indexOf(k),s=-1;
  if(p===0)s=key.length===k.length?0:1;else if(p>0)s=2;
  if(s<0&&OT[i]){for(var o=0;o<OT[i].length;o++){var po=OT[i][o].indexOf(k),so=po===0?(OT[i][o].length===k.length?0:1):po>0?2:-1;if(so>=0&&(s<0||so<s))s=so;}}
  if(s<0){
   var r=CAT[i],ok=true;
   for(var w=0;w<np&&ok;w++){
    var pw=pal[w];
    if((pk[w]&&key.indexOf(pk[w])>=0)||MN[r[1]].indexOf(pw)>=0||(TN[r[2]]||'').indexOf(pw)>=0)continue;
    var dd=r[10],en=false;if(dd)for(var j=0;j<dd.length;j++)if((DN[dd[j]]||'').indexOf(pw)>=0){en=true;break;}
    ok=en;
   }
   if(ok)s=3;
  }
  if(s>=0)sc[c++]=((s*3+TIER[i])*64+Math.min(key.length,63))*S+i;
 }
 var a=sc.subarray(0,c).sort(),out=new Array(c);
 for(i=0;i<c;i++)out[i]=a[i]%S;
 return out;
}
/* por medida: d y D exactos, B con tolerancia de 0.3 mm; primero con existencia y el número de parte más corto (el modelo base de cada marca) */
function porMedida(d,De,B){
 var X=ix(),out=[];
 for(var i=0;i<CAT.length;i++){var r=CAT[i];if(r[6]&&Math.abs(r[6]-d)<0.01&&Math.abs((r[7]||0)-De)<0.01&&Math.abs((r[8]||0)-B)<=0.3001)out.push(i);}
 return out.sort(function(a,b){return X.TIER[a]-X.TIER[b]||X.KEY[a].length-X.KEY[b].length||a-b;});
}

/* ---------- carrito ----------
   En memoria: {id: {q}}. Guardado: [{clave: número de parte, marca, q}], porque el índice cambia en cada actualización. */
var cart={},GUARD='dicom-carrito';
function leeGuardado(){try{var a=JSON.parse(localStorage.getItem(GUARD)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}}
function lista(){return Object.keys(cart).map(function(id){return {clave:CAT[id][0],marca:MARCAS[CAT[id][1]],q:cart[id].q};});}
function resuelve(l){
 Object.keys(cart).forEach(function(k){delete cart[k];});
 l.forEach(function(x){if(!x||typeof x.clave!=='string')return;var id=idDe(x.clave,x.marca);if(id==null||CAT[id][11])return;var q=Math.max(1,parseInt(x.q,10)||1);cart[id]={q:Math.min(tope(id),(cart[id]?cart[id].q:0)+q)};});
}
function guardar(){if(CAT.length){try{localStorage.setItem(GUARD,JSON.stringify(lista()));}catch(e){}}pintaCuenta();}
function vaciar(){Object.keys(cart).forEach(function(k){delete cart[k];});guardar();}
function piezas(){return Object.keys(cart).reduce(function(a,k){return a+cart[k].q;},0);}
function pintaCuenta(){var n=piezas();$$('.ic .ct').forEach(function(c){c.textContent=n?n:'';});$$('.ic[data-cart]').forEach(function(a){a.setAttribute('aria-label','Carrito, '+n+(n===1?' pieza':' piezas'));});}
function tope(id){var r=CAT[id];return Math.max(1,r&&r[5]||0);}
function agrega(id,q){id=+id;var r=CAT[id];if(!r||r[11])return 0;var c=cart[id]||{q:0},a=c.q;c.q=Math.min(tope(id),c.q+(q||1));if(c.q>0)cart[id]=c;guardar();return c.q-a;}
/* envío del pedido (subtotal antes de IVA): k 'gratis' | 'cobrado' | 'cotizar' (alguna pieza de gran peso; el total no lo incluye) */
function envio(s,pesado,vacio){
 var av=Math.min(1,Math.max(0,s/ENVIO_MINIMO));
 if(pesado)return {k:'cotizar',costo:0,falta:0,avance:av};
 if(s>=ENVIO_MINIMO)return {k:'gratis',costo:0,falta:0,avance:1};
 return {k:'cobrado',costo:vacio?0:ENVIO_COSTO,falta:r2(ENVIO_MINIMO-s),avance:av};
}
function totales(){
 var s=0,pes=false,ks=Object.keys(cart);
 ks.forEach(function(k){s+=(CAT[k][3]||0)*cart[k].q;if((CAT[k][9]||0)>ENVIO_PESO_MAX)pes=true;});
 s=r2(s);var e=envio(s,pes,!ks.length),i=r2((s+e.costo)*IVA);
 return {s:s,e:e.costo,env:e,i:i,t:r2(s+e.costo+i)};
}
if(CAT.length)resuelve(leeGuardado());

/* ---------- plantillas ---------- */
function tarjeta(id){
 var p=pieza(id);if(!p)return '';var e=entrega(p,1),h='#/p/'+p.id;
 return '<li class="pc'+(p.cot?' cz':'')+'"><a href="'+h+'" tabindex="-1" aria-hidden="true">'+fotoHtml(p)+'</a><div class="tx"><p class="mk"><i aria-hidden="true" style="background:'+color(p.marca)+'"></i>'+esc(marcaVis(p.marca))+'</p><h3><a href="'+h+'">'+esc(p.parte)+'</a></h3><p class="de">'+esc(desc(p))+'</p>'+
 (p.cot?'<p class="pr cz">Se cotiza con un asesor</p>'+cotiza(p)
  :'<p class="pr">'+$m(p.precio)+'<span>más IVA</span></p><p class="ex '+e.k+'">'+esc(e.t)+'</p>'+
  (e.k==='ok'?'<button type="button" class="bt" data-add="'+p.id+'">Agregar<span class="vh">&nbsp;'+esc(p.parte)+' al carrito</span></button>':'<a class="bt" href="'+h+'">Ver pieza<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>'))+'</div></li>';
}
function migas(a){return '<nav class="bc" aria-label="Ruta"><a href="#/">Inicio</a>'+a.map(function(x,i){return '<span aria-hidden="true">/</span>'+(x[1]?'<a href="'+x[1]+'">'+esc(x[0])+'</a>':'<span aria-current="page">'+esc(x[0])+'</span>');}).join('')+'</nav>';}
/* barra de avance hacia el envío gratis; con piezas de gran peso, el aviso de envío por cotizar */
function tramo(e){var f=$m(e.falta);return e.k==='gratis'?'Ya tienes envío gratis':e.avance>=0.9?'Estás a punto: solo '+f+' más':e.avance>=0.7?'Ya casi: te faltan '+f:'Te faltan '+f+' para el envío gratis';}
function envioCorto(){var e=totales().env;return e.k==='cotizar'?'El envío de este pedido se cotiza aparte.':tramo(e)+'.';}
var avPrev=null;
function barra(e){
 if(e.k==='cotizar')return '<div class="envb cz"><p><b>Envío por cotizar.</b> Tu pedido lleva piezas de gran peso: un asesor te confirma el costo del envío antes de despachar. El total no lo incluye.</p></div>';
 var pc=Math.round(e.avance*100),t=tramo(e),de=avPrev==null?e.avance:avPrev;
 return '<div class="envb'+(e.k==='gratis'?' ok':'')+'"><p id="envb-t">'+esc(t)+'</p><div class="envb-b" role="progressbar" aria-labelledby="envb-t" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pc+'" aria-valuetext="'+esc(pc+' %. '+t)+'"><i style="transform:scaleX('+de+')" data-a="'+e.avance+'"></i></div>'+
  (e.k==='gratis'?'':'<p class="envb-n">Envío gratis en pedidos desde '+$m(ENVIO_MINIMO)+' más IVA.</p>')+'</div>';
}
function animaBarras(){
 var bs=$$('.envb-b i[data-a]');if(!bs.length)return;
 avPrev=+bs[bs.length-1].dataset.a;
 requestAnimationFrame(function(){requestAnimationFrame(function(){bs.forEach(function(i){i.style.transform='scaleX('+i.dataset.a+')';});});});
}
function resumen(conBoton){
 var t=totales(),n=piezas(),e=t.env;
 return barra(e)+'<dl class="tot"><div><dt>Subtotal ('+n+(n===1?' pieza':' piezas')+')</dt><dd>'+$m(t.s)+'</dd></div><div><dt>Envío</dt><dd>'+(e.k==='cotizar'?'Por cotizar':e.costo?$m(e.costo):'Gratis')+'</dd></div><div><dt>IVA 16 %</dt><dd>'+$m(t.i)+'</dd></div><div class="gt"><dt>'+(e.k==='cotizar'?'Total sin envío':'Total')+'</dt><dd>'+$m(t.t)+'</dd></div></dl>'+(conBoton||'');
}
function trasPintar(){pintaCuentas();animaBarras();}
function seccion(id,mig,h1,sub,cuerpo){return '<section class="sec pv" aria-labelledby="'+id+'"><div class="w g">'+migas(mig)+'<div class="sh"><h1 class="t h1" id="'+id+'" tabindex="-1" style="font-size:32px">'+esc(h1)+'</h1><p class="n">'+sub+'</p><a class="lk" href="#buscar">Buscar otra pieza</a></div><div class="sc">'+cuerpo+'</div></div></section>';}

/* ---------- vistas ---------- */
var V={};
/* filtros con chips: las 12 opciones con más piezas y un botón para ver el resto */
function chips(lab,cnt,esSel,nom,go,todas){
 var ks=Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a]||(nom(a)<nom(b)?-1:1);});
 var sel=ks.filter(esSel);if(ks.length<2&&!sel.length)return '';
 var vis=ks.slice(0,12),mas=ks.slice(12).filter(function(k){return !esSel(k);});sel.forEach(function(k){if(vis.indexOf(k)<0)vis.push(k);});
 var tot=0;ks.forEach(function(k){tot+=cnt[k];});
 var b=function(k){return '<button type="button" aria-pressed="'+esSel(k)+'" data-go="'+go(k)+'">'+esc(nom(k))+' ('+num(cnt[k])+')</button>';};
 return '<div class="fl" role="group" aria-label="Filtrar por '+lab+'"><span class="fll">'+lab.charAt(0).toUpperCase()+lab.slice(1)+'</span><div class="flb"><button type="button" aria-pressed="'+(!sel.length)+'" data-go="'+go(null)+'">'+todas+' ('+num(tot)+')</button>'+vis.map(b).join('')+
 (mas.length?'<span class="flm" hidden>'+mas.map(b).join('')+'</span><button type="button" class="flx" aria-expanded="false" data-mas="'+(lab==='marca'?'marcas':'tipos')+'">Más '+(lab==='marca'?'marcas':'tipos')+' ('+mas.length+')</button>':'')+'</div></div>';
}
function url(p,ch){
 var o={};['q','d','D','B','m','t'].forEach(function(k){if(p[k])o[k]=p[k];});
 Object.keys(ch).forEach(function(k){if(ch[k]==null)delete o[k];else o[k]=ch[k];});
 var s=['q','d','D','B','m','t','n'].filter(function(k){return o[k]!=null&&o[k]!=='';}).map(function(k){return k+'='+encodeURIComponent(o[k]);});
 if(!o.q&&!o.d&&!o.m&&!o.t)s.unshift('todo=1');
 return '#/buscar?'+s.join('&');
}
V.buscar=function(p){
 if(!CAT.length)return seccion('h-res',[['Búsqueda']],cargando?'Cargando el catálogo…':'Catálogo no disponible',cargando?'Un momento, estamos trayendo las existencias.':'',
  cargando?'':'<div class="vacio"><p>No pudimos cargar el catálogo.</p><p>Recarga la página o escríbenos: cotizamos el mismo día hábil.</p><p><a class="lk" href="'+WA+'" target="_blank" rel="noopener">Preguntar por WhatsApp</a></p></div>');
 p=Object.assign({},p);
 if(p.l&&LIN[clave(p.l)]){p.t=p.t||LIN[clave(p.l)];delete p.l;}
 var q=p.q||'';
 if(p.l&&!q&&!p.d){
  return seccion('h-res',[['Búsqueda']],p.l,'Sobre cotización.','<div class="vacio"><p>La línea de '+esc(p.l.toLowerCase())+' se cotiza directo con un asesor.</p><p>Mándanos el número de parte o la placa de tu equipo y te respondemos con precio y tiempo de entrega el mismo día hábil.</p><p><a class="lk" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+p.l+': ')+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a></p></div>');
 }
 var base=q?buscar(q):p.d?porMedida(+p.d,+p.D,+p.B):ix().ORD;
 var MS=null,mq=p.m||'';if(mq){MS={};var cm0=clave(mq);MARCAS.forEach(function(m,i){if(clave(m)===cm0)MS[i]=1;});}
 var t=p.t||'',cm={},ct={},ids=[];
 for(var j=0;j<base.length;j++){var i=base[j],r=CAT[i],g=TG[r[2]],okm=!MS||MS[r[1]],okt=!t||g===t;if(okt)cm[r[1]]=(cm[r[1]]||0)+1;if(okm)ct[g]=(ct[g]||0)+1;if(okm&&okt)ids.push(i);}
 var mnom=mq?marcaVis(MARCAS[Object.keys(MS)[0]]||mq):'';
 var titulo=q?'«'+q+'»':p.d?p.d+' × '+p.D+' × '+p.B+' mm':t?grupoNom(t):mq?mnom:'Catálogo';
 var soloMarca=mq&&!q&&!p.d&&!t;
 var fil=chips('marca',cm,function(k){return !!(MS&&MS[k]);},function(k){return marcaVis(MARCAS[k]);},function(k){return url(p,{m:k==null?null:MARCAS[k],n:null});},'Todas')+
  chips('tipo',ct,function(k){return k===t;},function(k){return grupoNom(k,1);},function(k){return url(p,{t:k,n:null});},'Todos');
 var n=Math.max(24,+p.n||24),pag=ids.slice(0,n);
 var cuerpo=ids.length?fil+'<ul class="pd r3">'+pag.map(tarjeta).join('')+'</ul>'+(ids.length>n?'<p class="vmn">Mostrando '+num(n)+' de '+num(ids.length)+'.</p><button type="button" class="vm" data-go="'+url(p,{n:n+24})+'" data-keep>Mostrar más piezas</button>':'')
  :soloMarca?'<div class="vacio"><p>Las piezas de '+esc(mnom)+' se cotizan directo con un asesor.</p><p>Mándanos el número de parte o la placa de tu equipo y te respondemos con precio y tiempo de entrega el mismo día hábil.</p><p><a class="lk" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+mnom+': ')+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a></p></div>'
  :fil+'<div class="vacio"><p>No encontramos esa pieza en el catálogo en línea.</p><p>Revisa el número de parte o escríbenos: la cotizamos el mismo día hábil.</p><p><a class="lk" href="'+WA+'" target="_blank" rel="noopener">Preguntar por WhatsApp</a></p></div>';
 var cuenta=(soloMarca&&!ids.length)?'Sobre cotización.':(ids.length===1?'1 pieza':num(ids.length)+' piezas')+(mq&&!soloMarca?' de '+esc(mnom):'')+'. Precios más IVA.';
 return seccion('h-res',[['Búsqueda']],titulo,cuenta,cuerpo);
};
V.cuenta=function(){return pronto('Mi cuenta','Tu historial de pedidos, el seguimiento de tus envíos y tus perfiles fiscales para facturar van a estar aquí.','Mientras tanto puedes comprar sin crear cuenta: la confirmación y la factura te llegan por correo.');};
V.terminos=function(){return pronto('Términos y condiciones','Las condiciones de venta, envíos, devoluciones y garantías se publican aquí antes de abrir la tienda.','Si tienes una duda sobre un pedido, escríbenos y te respondemos el mismo día hábil.');};
function pronto(t,a,b){return '<section class="sec pv" aria-labelledby="h-pr"><div class="w g">'+migas([[t]])+'<div class="sh"><p class="n">Sección en preparación.</p></div><div class="ok1"><h1 class="h1" id="h-pr" tabindex="-1">'+esc(t)+'</h1><p>'+esc(a)+'</p><p>'+esc(b)+'</p><p class="acc"><a class="bt" href="#/">Volver al inicio</a><a class="lk" href="'+WA+'" target="_blank" rel="noopener">Escribir por WhatsApp</a></p></div></div></section>';}
V.privacidad=function(){return $('#tpl-privacidad').innerHTML;};

/* ---------- navegación ---------- */
var vInicio=$('#v-inicio'),vApp=$('#v-app');
function ruta(){
 var h=location.hash||'#/';
 if(h.indexOf('#/')!==0){muestraInicio();var el=document.getElementById(decodeURIComponent(h.slice(1)));if(el)requestAnimationFrame(function(){el.scrollIntoView();if(el.id==='buscar')$('#q-parte').focus({preventScroll:true});});return;}
 var a=h.slice(2).split('?'),seg=a[0].split('/'),p={};
 (a[1]||'').split('&').forEach(function(kv){if(!kv)return;var x=kv.split('=');try{p[x[0]]=decodeURIComponent((x[1]||'').replace(/\+/g,' '));}catch(e){p[x[0]]=x[1]||'';}});
 if(!seg[0]){muestraInicio();if(!ruta.keep)window.scrollTo(0,0);ruta.keep=false;return;}
 if(seg[0]==='p')p.id=seg[1];
 var fn=V[seg[0]]||V.buscar;
 vApp.innerHTML=fn(p);trasPintar();vInicio.hidden=true;vApp.hidden=false;pg.classList.add('interior');pg.classList.toggle('en-pago',seg[0]==='pago');
 var t={buscar:'Búsqueda',p:(CAT[+p.id]||[''])[0],carrito:'Carrito',pago:'Pago',gracias:'Tu pedido',privacidad:'Aviso de privacidad',cuenta:'Mi cuenta',terminos:'Términos y condiciones'}[seg[0]]||'';
 document.title=(t?t+' · ':'')+'DICOM';
 if(!ruta.keep){window.scrollTo(0,0);var h1=$('h1',vApp);if(h1)h1.focus({preventScroll:true});}
 ruta.keep=false;
}
function repinta(){ruta.keep=true;ruta();}
function muestraInicio(){pg.classList.remove('en-pago');vApp.hidden=true;vApp.innerHTML='';vInicio.hidden=false;pg.classList.remove('interior');document.title='Baleros, rodamientos y chumaceras en CDMX | DICOM';}
window.addEventListener('hashchange',ruta);
var mm=$('#menu-movil'),mb=$('button[aria-controls="menu-movil"]');if(mm&&mb)mm.addEventListener('click',function(e){if(e.target.closest('a')){mm.style.display='none';mb.setAttribute('aria-expanded','false');}});

/* ---------- eventos ---------- */
document.addEventListener('click',function(ev){
 var b=ev.target.closest('[data-add]');
 if(b){var q=1;if(b.dataset.qty){q=Math.max(1,parseInt($(b.dataset.qty).value,10)||1);}var n=agrega(b.dataset.add,q),hay=tope(b.dataset.add);
  if(b.dataset.qty){$('#pmsg').innerHTML=(n===q?'Agregado al carrito. ':n>0?'Solo hay '+hay+' en existencia: agregamos '+n+'. ':'Solo hay '+hay+' en existencia y ya están en tu carrito. ')+esc(envioCorto())+' <a href="#/carrito">Ver carrito</a>';}
  else{var o=b.firstChild.textContent;b.firstChild.textContent=n>0?'Agregado':'Sin más piezas';b.setAttribute('data-ok','');setTimeout(function(){b.firstChild.textContent=o;b.removeAttribute('data-ok');},1600);}
  return;}
 b=ev.target.closest('[data-mas]');if(b){var m=b.previousElementSibling,ab=m.hidden;m.hidden=!ab;b.setAttribute('aria-expanded',ab);b.textContent=ab?'Menos '+b.dataset.mas:'Más '+b.dataset.mas+' ('+m.children.length+')';return;}
 b=ev.target.closest('[data-go]');if(b){if(b.hasAttribute('data-keep'))ruta.keep=true;location.hash=b.dataset.go;return;}
 if(!ev.target.closest('.bus'))cierraSug();
});
document.addEventListener('submit',function(ev){
 var f=ev.target;ev.preventDefault();
 if(f.classList.contains('bus')){var q=$('#q-parte').value.trim();cierraSug();if(q)location.hash='#/buscar?q='+encodeURIComponent(q);return;}
 if(f.classList.contains('mf')){var v=$$('input',f).map(function(i){return parseFloat(String(i.value).replace(',','.'));});if(v.every(function(x){return x>0;}))location.hash='#/buscar?d='+v[0]+'&D='+v[1]+'&B='+v[2];else $$('input',f).filter(function(i){return !(parseFloat(i.value)>0);})[0].focus();return;}
},true);

/* sugerencias mientras escribes */
var inp=$('#q-parte'),sg=$('#sug'),sel=-1;
function cierraSug(){if(sg){sg.hidden=true;sg.innerHTML='';inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant');sel=-1;}}
function pintaSug(){
 var q=inp.value.trim();if(clave(q).length<2||!CAT.length){cierraSug();return;}
 var ids=buscar(q);if(!ids.length){cierraSug();return;}
 sg.innerHTML=ids.slice(0,6).map(function(i){var p=pieza(i);return '<a role="option" id="sug-'+i+'" aria-selected="false" href="#/p/'+i+'"><span><b>'+esc(p.parte)+'</b> · '+esc(marcaVis(p.marca))+'<small>'+esc(desc(p))+'</small></span><i>'+(p.cot?'Cotizar':$m(p.precio))+'</i></a>';}).join('')+(ids.length>6?'<a role="option" id="sug-all" aria-selected="false" class="all" href="#/buscar?q='+encodeURIComponent(q)+'">Ver las '+num(ids.length)+' piezas</a>':'');
 sg.hidden=false;inp.setAttribute('aria-expanded','true');sel=-1;
}
if(inp){inp.addEventListener('input',pintaSug);inp.addEventListener('focus',pintaSug);
 inp.addEventListener('keydown',function(e){var as=$$('a',sg);if(e.key==='Escape'){cierraSug();return;}if(sg.hidden||!as.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+as.length)%as.length;as.forEach(function(a,i){a.classList.toggle('on',i===sel);a.setAttribute('aria-selected',i===sel);});inp.setAttribute('aria-activedescendant',as[sel].id);as[sel].scrollIntoView({block:'nearest'});}
  else if(e.key==='Enter'&&sel>=0){e.preventDefault();location.hash=as[sel].getAttribute('href');cierraSug();}});
 sg.addEventListener('click',function(){setTimeout(cierraSug,0);});
 $('.bus').addEventListener('focusout',function(e){if(!e.relatedTarget||!e.relatedTarget.closest('.bus'))setTimeout(cierraSug,120);});}

/* ejemplos de medida, “lo más pedido” y fecha de existencias */
$$('.ej button').forEach(function(b){b.addEventListener('click',function(){var v=b.textContent.split('×').map(function(x){return x.trim();});$$('.mf input').forEach(function(i,k){i.value=v[k];});location.hash='#/buscar?d='+v[0]+'&D='+v[1]+'&B='+v[2];});});
function pintaPortada(){
 var ped=$('#pedido .pd');if(ped)ped.innerHTML=(D.top||[]).filter(function(i){return CAT[i];}).map(tarjeta).join('');
 var up=$('.fb .up');if(up)up.textContent=D.fecha?'Existencias actualizadas el '+String(D.fecha).replace(/\.$/,'')+'.':'';
}
function enReposo(f){(window.requestIdleCallback||function(g){setTimeout(g,200);})(f);}

/* datos frescos: con http(s) se pide datos.json sin caché y, si es v2, sustituye al incrustado */
function cambia(d){
 var l=CAT.length?lista():leeGuardado(),h=location.hash,mp=/^#\/p\/(\d+)/.exec(h),prev=mp&&CAT[+mp[1]]?[CAT[+mp[1]][0],MARCAS[CAT[+mp[1]][1]]]:null;
 usa(d);cargando=false;resuelve(l);guardar();pintaPortada();
 if(prev){var nid=idDe(prev[0],prev[1]);if(nid!=null&&nid!==+mp[1])history.replaceState(null,'','#/p/'+nid+h.slice(mp[0].length));}
 if(/^#\/[a-z]/.test(location.hash)&&!/^#\/(pago|gracias)/.test(location.hash))repinta();
 enReposo(ix);
}
function frescos(){
 if(!/^https?:$/.test(location.protocol)||!window.fetch)return;
 cargando=true;
 fetch('datos.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
  .then(function(d){if(!valido(d))throw new Error('formato');cambia(d);})
  .catch(function(){if(cargando){cargando=false;if(!CAT.length&&/^#\/[a-z]/.test(location.hash))repinta();}});
}

/* API para las demás vistas (js/ficha.js, js/compra.js) */
window.DICOM={
 get cat(){return CAT;},get datos(){return D;},get marcas(){return MARCAS;},
 pieza:pieza,idDe:idDe,ix:ix,buscar:buscar,porMedida:porMedida,
 $:$,$$:$$,clave:clave,norm:norm,esc:esc,$m:$m,num:num,r2:r2,
 desc:desc,marcaVis:marcaVis,grupoNom:grupoNom,color:color,logo:logo,fotoHtml:fotoHtml,entrega:entrega,horaMx:horaMx,corte:corte,pintaCuentas:pintaCuentas,cotiza:cotiza,
 cart:cart,agrega:agrega,guardar:guardar,vaciar:vaciar,totales:totales,piezas:piezas,tope:tope,envio:envio,envioCorto:envioCorto,barra:barra,
 ENVIO_MINIMO:ENVIO_MINIMO,ENVIO_COSTO:ENVIO_COSTO,ENVIO_PESO_MAX:ENVIO_PESO_MAX,
 tarjeta:tarjeta,migas:migas,resumen:resumen,V:V,ruta:ruta,repinta:repinta,
 WA:WA,IVA:IVA,CORREO:CORREO
};

pintaCuenta();pintaPortada();frescos();
/* la primera ruta espera a que ficha.js y compra.js se registren */
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){ruta();enReposo(ix);});else{ruta();enReposo(ix);}
})();
