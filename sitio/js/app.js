(function(){
'use strict';
var pg=document.querySelector('.pg');
var $=function(s,r){return (r||document).querySelector(s);};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
var D=JSON.parse($('#datos').textContent);
// Catálogo: [número de parte, marca, descripción, precio sin IVA, existencia CDMX, existencia total]
var CAT=D.cat, DEMO=D.demo, IVA=0.16;
var KEY=CAT.map(function(r){return clave(r[0]);});
var WA='https://wa.me/525611294121';

/* ---------- utilidades ---------- */
function clave(s){return String(s).toUpperCase().replace(/[^A-Z0-9]/g,'');}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var fm=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
function $m(n){return fm.format(n);}
function r2(n){return Math.round((n+Number.EPSILON)*100)/100;}
var COL={FAG:'#E3000F',INA:'#00893D',SKF:'#0F58A8',TIMKEN:'#F47B20',FERSA:'#3AA8E0',NKE:'#004B87',SNR:'#FFD100',NTN:'#0085CA',ISB:'#7AC943',TRANSLINK:'#C8102E','LINK-BELT':'#B5121B',NB:'#A8C81E',NBI:'#E4002B',OPTIBELT:'#161512','MC GILL':'#B5121B',MARTIN:'#1B2A6B'};
var AC={RIGIDO:'rígido',CONICO:'cónico',CONICOS:'cónicos',CILINDRICO:'cilíndrico',CILINDRICOS:'cilíndricos',ESFERICO:'esférico',ESFERICOS:'esféricos',BALIN:'balín',TRANSMISION:'transmisión',SECCION:'sección',GUIA:'guía',ROTULA:'rótula',RETEN:'retén',CONEXION:'conexión',PRECISION:'precisión',LUBRICACION:'lubricación'};
var SIG={MM:'mm',CM:'cm',M:'m',KG:'kg',X:'×'};
function desc(s){var t=String(s).replace(/(\d)\s+CONICO$/i,'$1 agujero conico').replace(/(\d)\s*[xX]\s*(?=\d)/g,'$1 × ').split(/\s+/).map(function(w){var u=w.toUpperCase();if(AC[u])return AC[u];if(SIG[u])return SIG[u];if(/\d/.test(w)||(/^[A-Z]{1,4}$/.test(w)&&!/^(DE|DEL|LA|EL|CON|SIN|PARA|POR|Y|EN|A|PISO|TAZA|CONO|CAJA|PASO|BUJE|TIPO|BOLA)$/.test(u)))return w;return w.toLowerCase();}).join(' ');return t.charAt(0).toUpperCase()+t.slice(1);}
function marcaVis(m){return m==='MC GILL'?'McGILL':m;}
function logo(m){var i=$('#marcas img[data-b="'+m+'"]');return i?i.src:null;}

/* tipo de pieza a partir de la descripción (para la foto y la ficha) */
var TIPOS=[
 [/CHUMACERA|SOPORTE|\bUC[PFT]|\bUCFL|\bBLOCK\b/,'chumacera','Chumacera'],
 [/INSERTO|\bUC2|\bSA2|\bSB2/,'inserto','Inserto para chumacera'],
 [/CADENA|CANDADO/,'cadena','Cadena de rodillos'],
 [/LINEAL|\bLM[EK]?\d|CARRO|GUIA/,'lineal','Movimiento lineal'],
 [/AGUJAS|\bNK\b|\bHK\b|\bNA\d/,'agujas','Rodamiento de agujas'],
 [/AXIAL|\b51\d{3}\b/,'axiales','Rodamiento axial'],
 [/ESFERIC|\b2[23]\d{3}\b/,'esfericos','Rodamiento de rodillos esféricos'],
 [/CONIC|\bCONO\b|\bTAZA\b|\b3[02]\d{3}\b/,'conicos','Rodamiento de rodillos cónicos'],
 [/CILINDRIC|\bNU\d|\bNJ\d|\bNUP\d/,'cilindricos','Rodamiento de rodillos cilíndricos'],
 [/ANGULAR|\b7[023]\d{2}\b|\b3[23]\d{2}\b/,'angular','Rodamiento de contacto angular'],
 [/OSCILANTE|AUTOALINEABLE|\b[12][23]\d{2}\b/,'oscilantes','Rodamiento oscilante de bolas'],
 [/BOLAS|RIGIDO|\b6[0-4]\d{2}/,'bolas','Rodamiento rígido de bolas']
];
function tipo(r){var t=(r[2]+' '+r[0]).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'');for(var i=0;i<TIPOS.length;i++)if(TIPOS[i][0].test(t))return TIPOS[i];return [null,null,null];}
function foto(r){var k=tipo(r)[1],i=$('img[data-k="'+r[1]+'/'+k+'"]')||$('img[data-k="'+k+'"]');return i?i.src:null;}
function fotoHtml(r,alt){var s=foto(r);return s?'<img src="'+s+'" alt="'+esc(alt||'')+'" decoding="async">':'<span class="nofoto">Foto en preparación</span>';}

/* medidas estándar d × D × B (mm) de las series más comunes */
var MED={};
(function(){
 function add(serie,ini,lista){lista.forEach(function(v,i){var n=ini+i;MED[serie+(n<10?'0':'')+n]=[n<4?[10,12,15,17][n]:n*5,v[0],v[1]];});}
 add('60',0,[[26,8],[28,8],[32,9],[35,10],[42,12],[47,12],[55,13],[62,14],[68,15],[75,16],[80,16]]);
 add('62',0,[[30,9],[32,10],[35,11],[40,12],[47,14],[52,15],[62,16],[72,17],[80,18],[85,19],[90,20],[100,21],[110,22],[120,23],[125,24],[130,25],[140,26]]);
 add('63',0,[[35,11],[37,12],[42,13],[47,14],[52,15],[62,17],[72,19],[80,21],[90,23],[100,25],[110,27],[120,29],[130,31]]);
 add('222',5,[[52,18],[62,20],[72,23],[80,23],[85,23],[90,23],[100,25],[110,28],[120,31],[125,31],[130,31],[140,33],[150,36],[160,40]]);
 add('302',3,[[40,13.25],[47,15.25],[52,16.25],[62,17.25],[72,18.25],[80,19.75],[85,20.75],[90,21.75]]);
})();
function medidas(r){var k=clave(r[0]),m=k.match(/^(222\d\d|302\d\d|6[023]\d\d)/);return m&&MED[m[1]]?MED[m[1]]:null;}

/* entrega: misma regla que el núcleo de la tienda (corte 2 p.m., días hábiles, hora de México) */
function horaMx(){try{var p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',weekday:'short',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date());var v=function(t){return p.filter(function(x){return x.type===t;})[0].value;};return {d:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(v('weekday')),h:+v('hour')};}catch(e){var n=new Date();return {d:n.getDay(),h:n.getHours()};}}
function entrega(r,q){
 q=q||1;
 if(r[1]==='MARTIN')return {k:'c',t:'Consultar tiempo de entrega'};
 if(r[5]==null)return {k:'c',t:'Existencia por confirmar'};
 if(r[5]<1)return {k:'n',t:'Sin existencia por ahora'};
 if(q>r[5])return {k:'n',t:'Solo hay '+r[5]+' en existencia'};
 if(q<=r[4]){var h=horaMx();return (h.d>=1&&h.d<=5&&h.h<14)?{k:'ok',t:'En CDMX · sale hoy'}:{k:'ok',t:'En CDMX · sale el siguiente día hábil'};}
 return {k:'ok',t:'En otra sucursal · 2 a 3 días'};
}

/* ---------- carrito ---------- */
var cart={};
try{cart=JSON.parse(localStorage.getItem('dicom-carrito')||'{}')||{};}catch(e){}
Object.keys(cart).forEach(function(k){if(!CAT[k]||clave(CAT[k][0])!==cart[k].k)delete cart[k];});
function guardar(){try{localStorage.setItem('dicom-carrito',JSON.stringify(cart));}catch(e){}pintaCuenta();}
function piezas(){return Object.keys(cart).reduce(function(a,k){return a+cart[k].q;},0);}
function pintaCuenta(){var n=piezas();$$('.ic .ct').forEach(function(c){c.textContent=n?n:'';});$$('.ic[data-cart]').forEach(function(a){a.setAttribute('aria-label','Carrito, '+n+(n===1?' pieza':' piezas'));});}
function tope(id){var r=CAT[id];return r[5]==null?999:Math.max(1,r[5]);}
function agrega(id,q){var c=cart[id]||{q:0,k:clave(CAT[id][0])},a=c.q;c.q=Math.min(tope(id),c.q+(q||1));if(c.q>0)cart[id]=c;guardar();return c.q-a;}
function totales(){var s=0;Object.keys(cart).forEach(function(k){s+=CAT[k][3]*cart[k].q;});s=r2(s);var i=r2(s*IVA);return {s:s,i:i,t:r2(s+i)};}

/* ---------- búsqueda ---------- */
function buscar(q,marca){
 var k=clave(q),out=[];if(!k)return out;
 var pal=q.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'').split(/\s+/).filter(Boolean);
 for(var i=0;i<CAT.length;i++){
  var r=CAT[i];if(marca&&r[1]!==marca)continue;
  var p=KEY[i].indexOf(k),sc=-1;
  if(p===0)sc=KEY[i].length===k.length?0:1;else if(p>0)sc=2;
  else{var t=(r[0]+' '+r[1]+' '+r[2]).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g,'');if(pal.every(function(w){return t.indexOf(w)>=0;}))sc=3;}
  if(sc>=0)out.push([sc,(r[5]>0?0:1),KEY[i].length,i]);
 }
 out.sort(function(a,b){return a[0]-b[0]||a[1]-b[1]||a[2]-b[2]||a[3]-b[3];});
 return out.map(function(x){return x[3];});
}
function porMedida(d,De,B){var cs=Object.keys(MED).filter(function(c){var m=MED[c];return m[0]===d&&m[1]===De&&Math.abs(m[2]-B)<0.3;});var ids=[];cs.forEach(function(c){CAT.forEach(function(r,i){if(KEY[i].indexOf(c)===0)ids.push(i);});});return {cs:cs,ids:ids};}

/* ---------- plantillas ---------- */
function tarjeta(id){
 var r=CAT[id],e=entrega(r,1),h='#/p/'+id;
 return '<li class="pc"><a href="'+h+'" tabindex="-1" aria-hidden="true">'+fotoHtml(r)+'</a><div class="tx"><p class="mk"><i aria-hidden="true" style="background:'+(COL[r[1]]||'#57534B')+'"></i>'+esc(marcaVis(r[1]))+'</p><h3><a href="'+h+'">'+esc(r[0])+'</a></h3><p class="de">'+esc(desc(r[2]))+'</p><p class="pr">'+$m(r[3])+'<span>más IVA</span></p><p class="ex '+e.k+'">'+esc(e.t)+'</p>'+
 (e.k==='ok'?'<button type="button" class="bt" data-add="'+id+'">Agregar<span class="vh">&nbsp;'+esc(r[0])+' al carrito</span></button>':'<a class="bt" href="'+h+'">Ver pieza<span class="vh">&nbsp;'+esc(r[0])+'</span></a>')+'</div></li>';
}
function migas(a){return '<nav class="bc" aria-label="Ruta"><a href="#/">Inicio</a>'+a.map(function(x,i){return '<span aria-hidden="true">/</span>'+(x[1]?'<a href="'+x[1]+'">'+esc(x[0])+'</a>':'<span aria-current="page">'+esc(x[0])+'</span>');}).join('')+'</nav>';}
function aviso(){return DEMO?'<p class="demo">Datos de ejemplo: estos precios y existencias son de muestra. En la tienda real se actualizan con el inventario de DICOM.</p>':'';}
function resumen(conBoton){
 var t=totales(),n=piezas();
 return '<dl class="tot"><div><dt>Subtotal ('+n+(n===1?' pieza':' piezas')+')</dt><dd>'+$m(t.s)+'</dd></div><div><dt>IVA 16 %</dt><dd>'+$m(t.i)+'</dd></div><div><dt>Envío</dt><dd>Gratis</dd></div><div class="gt"><dt>Total</dt><dd>'+$m(t.t)+'</dd></div></dl>'+(conBoton||'');
}

/* ---------- vistas ---------- */
var V={};
V.buscar=function(p){
 var q=p.q||'',marca=p.m||'',ids,titulo,sub='';
 if(p.todo){ids=CAT.map(function(r,i){return i;}).sort(function(x,y){return (CAT[y][5]>0)-(CAT[x][5]>0)||x-y;});titulo='Catálogo';if(marca)ids=ids.filter(function(i){return CAT[i][1]===marca;});}
 else if(p.l){ids=[];titulo=p.l;}
 else if(!q&&!p.t&&!p.d&&marca){ids=[];CAT.forEach(function(r,i){if(r[1]===marca)ids.push(i);});titulo=marcaVis(marca);}
 else if(p.t){var TL=TIPOS.filter(function(x){return x[1]===p.t;})[0]||[null,p.t,p.t];ids=[];CAT.forEach(function(r,i){if(tipo(r)[1]===p.t)ids.push(i);});ids.sort(function(x,y){return (CAT[y][5]>0)-(CAT[x][5]>0)||x-y;});titulo=TL[2];if(marca)ids=ids.filter(function(i){return CAT[i][1]===marca;});}
 else if(p.d){var pm=porMedida(+p.d,+p.D,+p.B);ids=pm.ids;titulo=p.d+' × '+p.D+' × '+p.B+' mm';sub=pm.cs.length?'Corresponde a '+pm.cs.join(', ')+'.':'';if(marca)ids=ids.filter(function(i){return CAT[i][1]===marca;});}
 else{ids=buscar(q,marca);titulo='«'+q+'»';}
 var soloMarca=!q&&!p.t&&!p.d&&!p.todo&&!p.l&&marca;
 var todos=p.todo?CAT.map(function(r,i){return i;}):(p.l||soloMarca)?[]:p.t?CAT.map(function(r,i){return i;}).filter(function(i){return tipo(CAT[i])[1]===p.t;}):p.d?porMedida(+p.d,+p.D,+p.B).ids:buscar(q,'');
 var ms={};todos.forEach(function(i){ms[CAT[i][1]]=(ms[CAT[i][1]]||0)+1;});
 var base=p.todo?'#/buscar?todo=1':p.t?'#/buscar?t='+p.t:p.d?'#/buscar?d='+p.d+'&D='+p.D+'&B='+p.B:'#/buscar?q='+encodeURIComponent(q);
 var chips=Object.keys(ms).length>1?'<div class="fl" role="group" aria-label="Filtrar por marca"><button type="button" aria-pressed="'+(!marca)+'" data-go="'+base+'">Todas ('+todos.length+')</button>'+Object.keys(ms).sort().map(function(m){return '<button type="button" aria-pressed="'+(m===marca)+'" data-go="'+base+'&m='+encodeURIComponent(m)+'">'+esc(marcaVis(m))+' ('+ms[m]+')</button>';}).join('')+'</div>':'';
 var n=+p.n||24,lista=ids.slice(0,n);
 var cuerpo=ids.length?chips+'<ul class="pd r3">'+lista.map(tarjeta).join('')+'</ul>'+(ids.length>n?'<button type="button" class="vm" data-go="'+base+(marca?'&m='+encodeURIComponent(marca):'')+'&n='+(n+24)+'" data-keep>Mostrar más piezas</button>':'')
  :(p.l||soloMarca)?'<div class="vacio"><p>'+(p.l?'La línea de '+esc(p.l.toLowerCase()):'Las piezas de '+esc(marcaVis(marca)))+' se cotiza'+(p.l?'':'n')+' directo con un asesor.</p><p>Mándanos el número de parte o la placa de tu equipo y te respondemos con precio y tiempo de entrega el mismo día hábil.</p><p><a class="lk" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+(p.l||marcaVis(marca))+': ')+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a></p></div>'
  :'<div class="vacio"><p>No encontramos esa pieza en el catálogo en línea.</p><p>Revisa el número de parte o escríbenos: la cotizamos el mismo día hábil.</p><p><a class="lk" href="'+WA+'" target="_blank" rel="noopener">Preguntar por WhatsApp</a></p></div>';
 var cuenta=(p.l||(soloMarca&&!ids.length))?'Sobre cotización.':(ids.length===1?'1 pieza':ids.length+' piezas')+(marca&&!soloMarca?' de '+esc(marcaVis(marca)):'')+'. '+esc(sub)+' Precios más IVA.';
 return '<section class="sec pv" aria-labelledby="h-res"><div class="w g">'+migas([['Búsqueda']])+aviso()+'<div class="sh"><h1 class="t h1" id="h-res" tabindex="-1" style="font-size:32px">'+esc(titulo)+'</h1><p class="n">'+cuenta+'</p><a class="lk" href="#buscar">Buscar otra pieza</a></div><div class="sc">'+cuerpo+'</div></div></section>';
};
V.p=function(p){
 var id=+p.id,r=CAT[id];if(!r)return V.buscar({q:''});
 var e=entrega(r,1),tp=tipo(r),md=medidas(r),lg=logo(r[1]),otros=r[5]==null?0:Math.max(0,r[5]-r[4]),k=KEY[id];
 var base=k.match(/^[A-Z]*\d+/);base=base?base[0]:k;
 var eq=[];CAT.forEach(function(x,i){if(i!==id&&x[1]!==r[1]&&KEY[i].indexOf(base)===0&&tipo(x)[1]===tp[1]&&eq.length<8)eq.push(i);});
 var av=r[1]==='MARTIN'?'<div><dt>Entrega</dt><dd>Se surte sobre pedido. Te confirmamos el tiempo de entrega el mismo día hábil.</dd></div>'
  :r[5]==null?'<div><dt>Existencia</dt><dd>Por confirmar. Escríbenos y te respondemos el mismo día hábil.</dd></div>'
  :'<div><dt>Existencia</dt><dd><b class="'+(r[5]>0?'ok':'')+'">'+(r[5]>0?r[5]+(r[5]===1?' pieza':' piezas'):'Sin existencia por ahora')+'</b></dd></div>'+(r[4]>0?'<div><dt>En CDMX</dt><dd>'+r[4]+' · '+(e.t.indexOf('hoy')>0?'sale hoy si pagas antes de las 2 p.m.':'sale el siguiente día hábil')+'</dd></div>':'')+(otros>0?'<div><dt>Otras sucursales</dt><dd>'+otros+' · entrega en 2 a 3 días hábiles</dd></div>':'');
 var compra=r[1]==='MARTIN'||e.k!=='ok'?'<div class="buy"><a class="bt" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+r[1]+' '+r[0])+'" target="_blank" rel="noopener">'+(r[1]==='MARTIN'?'Consultar tiempo de entrega':'Cotizar por WhatsApp')+'</a></div>'
  :'<div class="buy"><div class="qty"><button type="button" data-q="-1" aria-label="Quitar una pieza">−</button><input type="number" inputmode="numeric" min="1" max="'+tope(id)+'" value="1" aria-label="Cantidad" id="pq"><button type="button" data-q="1" aria-label="Agregar una pieza">+</button></div><button type="button" class="bt" data-add="'+id+'" data-qty="#pq">Agregar al carrito</button></div><p class="msg" role="status" id="pmsg"></p>';
 var sp=[['Marca',marcaVis(r[1])],['Número de parte',r[0]],['Tipo',tp[2]||'Refacción industrial'],['Descripción',desc(r[2])]];
 if(md)sp.push(['Diámetro interior d',md[0]+' mm'],['Diámetro exterior D',md[1]+' mm'],['Ancho B',md[2]+' mm']);
 return '<section class="sec pv" aria-labelledby="h-prod"><div class="w g">'+migas((tp[1]?[[tp[2],'#/buscar?t='+tp[1]]]:[]).concat([[r[0]]]))+aviso()+
 '<figure class="pf">'+fotoHtml(r,tp[2]?tp[2]+' '+marcaVis(r[1]):'')+'<figcaption><b>Fig. 1</b><span>Foto de referencia del tipo de pieza y su caja de marca.</span></figcaption></figure>'+
 '<div class="pi">'+(lg?'<img class="blg" src="'+lg+'" alt="'+esc(marcaVis(r[1]))+'">':'<p class="mk"><i aria-hidden="true" style="background:'+(COL[r[1]]||'#57534B')+'"></i>'+esc(marcaVis(r[1]))+'</p>')+
 '<h1 class="h1" id="h-prod" tabindex="-1">'+esc(r[0])+'</h1><p class="de">'+esc(desc(r[2]))+'</p><p class="pr">'+$m(r[3])+'<span>más IVA</span></p><p class="pr2">'+$m(r2(r[3]*(1+IVA)))+' con IVA · precio por pieza</p><dl class="av">'+av+'</dl>'+compra+
 '<ul class="gar"><li>Envío gratis en esta pieza a todo México.</li><li>Factura CFDI 4.0 con tu pedido.</li><li>Pieza nueva, en su caja de marca.</li></ul></div>'+
 '<div class="ficha"><h2 class="t">Ficha técnica</h2><div><dl class="sp">'+sp.map(function(x){return '<div><dt>'+esc(x[0])+'</dt><dd>'+esc(x[1])+'</dd></div>';}).join('')+'</dl></div></div>'+
 (eq.length?'<div class="ficha"><h2 class="t">La misma pieza en otras marcas</h2><div><table class="eq"><thead><tr><th>Marca</th><th>Número de parte</th><th>Entrega</th><th class="nr">Precio más IVA</th></tr></thead><tbody>'+eq.map(function(i){var x=CAT[i];return '<tr><td><b>'+esc(marcaVis(x[1]))+'</b></td><td><a href="#/p/'+i+'">'+esc(x[0])+'</a></td><td>'+esc(entrega(x,1).t)+'</td><td class="nr">'+$m(x[3])+'</td></tr>';}).join('')+'</tbody></table></div></div>':'')+
 '</div></section>';
};
V.carrito=function(){
 var ks=Object.keys(cart);
 if(!ks.length)return '<section class="sec pv" aria-labelledby="h-car"><div class="w g">'+migas([['Carrito']])+'<div class="sh"><h1 class="t h1" id="h-car" tabindex="-1">Carrito</h1></div><div class="sc"><div class="vacio"><p>Tu carrito está vacío.</p><p>Busca por número de parte o por medida y agrega las piezas que necesitas.</p><p><a class="lk" href="#buscar">Buscar una pieza</a></p></div></div></div></section>';
 return '<section class="sec pv" aria-labelledby="h-car"><div class="w g">'+migas([['Carrito']])+aviso()+'<div class="sh"><h1 class="t h1" id="h-car" tabindex="-1">Carrito</h1><p class="n">Precios más IVA. Revisa cantidades y tiempos de entrega antes de pagar.</p><a class="lk" href="#buscar">Seguir comprando</a></div>'+
 '<div class="main2"><ul class="cis">'+ks.map(function(k){var r=CAT[k],c=cart[k],e=entrega(r,c.q);return '<li class="ci">'+fotoHtml(r)+'<div><p class="mk2">'+esc(marcaVis(r[1]))+'</p><h3><a href="#/p/'+k+'">'+esc(r[0])+'</a></h3><p class="ex">'+esc(e.t)+'</p></div><p class="im">'+$m(r2(r[3]*c.q))+'<small>'+$m(r[3])+' c/u</small></p><div class="ac"><div class="qty sm"><button type="button" data-cq="-1" data-id="'+k+'" aria-label="Quitar una pieza de '+esc(r[0])+'">−</button><input type="number" inputmode="numeric" min="1" max="'+tope(k)+'" value="'+c.q+'" data-cid="'+k+'" aria-label="Cantidad de '+esc(r[0])+'"><button type="button" data-cq="1" data-id="'+k+'" aria-label="Agregar una pieza de '+esc(r[0])+'">+</button></div><button type="button" class="lkb" data-del="'+k+'">Quitar<span class="vh"> '+esc(r[0])+'</span></button></div></li>';}).join('')+'</ul></div>'+
 '<aside class="side" aria-label="Resumen del pedido" aria-live="polite"><h2>Resumen</h2>'+resumen('<a class="bt" href="#/pago">Continuar al pago</a><p class="nt">Pago seguro con Mercado Pago. Puedes comprar sin crear cuenta.</p>')+'</aside></div></section>';
};
V.pago=function(){
 if(!Object.keys(cart).length){setTimeout(function(){location.replace('#/carrito');},0);return '';}
 function f(id,l,o){o=o||{};return '<label class="fld '+(o.w||'')+'" for="'+id+'"><span>'+l+(o.opt?' <small style="display:inline">(opcional)</small>':'')+'</span><input id="'+id+'" name="'+id+'" type="'+(o.t||'text')+'"'+(o.im?' inputmode="'+o.im+'"':'')+(o.ac?' autocomplete="'+o.ac+'"':'')+(o.opt?'':' required')+(o.pat?' pattern="'+o.pat+'"':'')+(o.mx?' maxlength="'+o.mx+'"':'')+' aria-describedby="'+id+'-e">'+(o.h?'<small>'+o.h+'</small>':'')+'<small class="er" id="'+id+'-e" role="alert"></small></label>';}
 var edos='Aguascalientes,Baja California,Baja California Sur,Campeche,Chiapas,Chihuahua,Ciudad de México,Coahuila,Colima,Durango,Estado de México,Guanajuato,Guerrero,Hidalgo,Jalisco,Michoacán,Morelos,Nayarit,Nuevo León,Oaxaca,Puebla,Querétaro,Quintana Roo,San Luis Potosí,Sinaloa,Sonora,Tabasco,Tamaulipas,Tlaxcala,Veracruz,Yucatán,Zacatecas'.split(',');
 return '<section class="sec pv" aria-labelledby="h-pago"><div class="w g">'+migas([['Carrito','#/carrito'],['Pago']])+aviso()+'<div class="sh"><h1 class="t h1" id="h-pago" tabindex="-1">Pago</h1><p class="n">Sin crear cuenta. Tus datos de contacto y de entrega, y pagas en Mercado Pago.</p><a class="lk" href="#/carrito">Volver al carrito</a></div>'+
 '<form class="main2" id="f-pago" novalidate>'+
 '<fieldset class="fs"><legend><span>1</span>Contacto</legend><p class="hint">A este correo y teléfono te enviamos la confirmación del pedido, la guía de envío y la factura. También te avisamos ahí si hay algún problema, una cancelación o una devolución.</p><div class="fg">'+f('correo','Correo electrónico',{t:'email',ac:'email',im:'email'})+f('tel','Teléfono a 10 dígitos',{t:'tel',ac:'tel-national',im:'tel'})+'</div></fieldset>'+
 '<fieldset class="fs"><legend><span>2</span>Entrega</legend><div class="fg">'+f('nombre','Nombre de quien recibe',{w:'w6',ac:'name'})+f('calle','Calle y número',{w:'w4',ac:'address-line1'})+f('cp','Código postal',{w:'w2',im:'numeric',pat:'[0-9]{5}',mx:5,ac:'postal-code'})+f('colonia','Colonia',{ac:'address-line2'})+f('ciudad','Ciudad o municipio',{ac:'address-level2'})+
 '<label class="fld" for="estado">Estado<select id="estado" name="estado" required autocomplete="address-level1" aria-describedby="estado-e"><option value="">Elige un estado</option>'+edos.map(function(x){return '<option>'+x+'</option>';}).join('')+'</select><small class="er" id="estado-e" role="alert"></small></label>'+f('ref','Referencias',{opt:1})+'</div></fieldset>'+
 '<fieldset class="fs"><legend><span>3</span>Factura</legend><label class="ck"><input type="checkbox" id="fact" aria-controls="fact-d" aria-expanded="false"><span>Necesito factura CFDI 4.0 a nombre de una empresa o persona</span></label><div class="fg" id="fact-d" hidden>'+f('rfc','RFC',{w:'w2',pat:'[A-Za-zÑñ&]{3,4}[0-9]{6}[A-Za-z0-9]{3}',mx:13})+f('razon','Nombre o razón social',{w:'w4',h:'Como aparece en tu constancia de situación fiscal.'})+
 '<label class="fld" for="regimen">Régimen fiscal<select id="regimen" name="regimen"><option value="">Elige un régimen</option><option>601 General de Ley Personas Morales</option><option>603 Personas Morales con Fines no Lucrativos</option><option>605 Sueldos y Salarios</option><option>612 Personas Físicas con Actividades Empresariales y Profesionales</option><option>616 Sin obligaciones fiscales</option><option>621 Incorporación Fiscal</option><option>626 Régimen Simplificado de Confianza</option></select><small class="er" id="regimen-e" role="alert"></small></label>'+
 '<label class="fld" for="uso">Uso del CFDI<select id="uso" name="uso"><option>G03 Gastos en general</option><option>G01 Adquisición de mercancías</option><option>I04 Equipo de cómputo y accesorios</option><option>I01 Construcciones</option><option>S01 Sin efectos fiscales</option></select></label>'+f('cpf','Código postal fiscal',{w:'w2',im:'numeric',pat:'[0-9]{5}',mx:5})+'</div><p class="hint" style="margin:8px 0 0">Si no la pides, emitimos la factura a público en general.</p></fieldset>'+
 '<fieldset class="fs"><legend><span>4</span>Forma de pago</legend><p class="hint">El cobro lo procesa Mercado Pago. DICOM no ve ni guarda los datos de tu tarjeta.</p><label class="op"><input type="radio" name="fp" value="tarjeta" checked><span><b>Tarjeta de crédito o débito</b><small>Visa, Mastercard y American Express. Meses sin intereses según tu banco.</small></span></label><label class="op"><input type="radio" name="fp" value="spei"><span><b>Transferencia SPEI</b><small>Recibes la CLABE al confirmar. El pedido se libera al acreditarse el pago.</small></span></label><label class="op"><input type="radio" name="fp" value="efectivo"><span><b>Efectivo</b><small>Pago en tiendas de conveniencia con una ficha de Mercado Pago.</small></span></label>'+
 '<label class="ck" style="margin-top:16px"><input type="checkbox" id="acepto" required aria-describedby="acepto-e"><span>Leí y acepto el <a href="#/privacidad" target="_blank">aviso de privacidad</a>.</span></label><small class="er" id="acepto-e" role="alert" style="color:#A4261D;font-size:13px"></small></fieldset></form>'+
 '<aside class="side" aria-label="Resumen del pedido"><h2>Tu pedido</h2>'+Object.keys(cart).map(function(k){var r=CAT[k],c=cart[k];return '<p class="si"><span>'+c.q+' × '+esc(r[0])+'</span><span>'+$m(r2(r[3]*c.q))+'</span><small>'+esc(marcaVis(r[1]))+' · '+esc(entrega(r,c.q).t)+'</small></p>';}).join('')+resumen('<button type="submit" form="f-pago" class="bt">Pagar con Mercado Pago</button><p class="nt">Al pagar te llevamos a Mercado Pago y regresas aquí con tu confirmación.</p>')+'</aside></div></section>';
};
V.gracias=function(p){
 var c='';try{c=sessionStorage.getItem('dicom-correo')||'';}catch(e){}
 return '<section class="sec pv" aria-labelledby="h-ok"><div class="w g">'+migas([['Pedido recibido']])+'<div class="sh"><p class="n">Demostración del diseño: no se realizó ningún cobro.</p></div><div class="ok1"><h1 class="h1" id="h-ok" tabindex="-1">Recibimos tu pedido.</h1><p><b>Pedido '+esc(p.f||'')+'</b></p><p>En la tienda real, aquí regresas de Mercado Pago con el pago comprobado. Te enviamos la confirmación a <b>'+esc(c||'tu correo')+'</b> y, cuando salga el paquete, la guía para rastrearlo.</p><p>Si pagaste antes de las 2 p.m. en día hábil y las piezas están en CDMX, salen hoy.</p><p class="acc"><a class="bt" href="#/">Volver al inicio</a><a class="lk" href="'+WA+'" target="_blank" rel="noopener">Dudas por WhatsApp</a></p></div></div></section>';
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
 (a[1]||'').split('&').forEach(function(kv){if(!kv)return;var x=kv.split('=');p[x[0]]=decodeURIComponent((x[1]||'').replace(/\+/g,' '));});
 if(!seg[0]){muestraInicio();if(!ruta.keep)window.scrollTo(0,0);return;}
 if(seg[0]==='p')p.id=seg[1];
 var fn=V[seg[0]]||V.buscar;
 vApp.innerHTML=fn(p);vInicio.hidden=true;vApp.hidden=false;pg.classList.add('interior');pg.classList.toggle('en-pago',seg[0]==='pago');
 var t={buscar:'Búsqueda',p:(CAT[+p.id]||[''])[0],carrito:'Carrito',pago:'Pago',gracias:'Pedido recibido',privacidad:'Aviso de privacidad',cuenta:'Mi cuenta',terminos:'Términos y condiciones'}[seg[0]]||'';
 document.title=(t?t+' · ':'')+'DICOM';
 if(!ruta.keep){window.scrollTo(0,0);var h1=$('h1',vApp);if(h1)h1.focus({preventScroll:true});}
 ruta.keep=false;
}
function muestraInicio(){pg.classList.remove('en-pago');vApp.hidden=true;vApp.innerHTML='';vInicio.hidden=false;pg.classList.remove('interior');document.title='DICOM · Rodamientos y transmisión industrial';}
window.addEventListener('hashchange',ruta);
var mm=$('#menu-movil'),mb=$('button[aria-controls="menu-movil"]');if(mm&&mb)mm.addEventListener('click',function(e){if(e.target.closest('a')){mm.style.display='none';mb.setAttribute('aria-expanded','false');}});

/* ---------- eventos ---------- */
document.addEventListener('click',function(ev){
 var b=ev.target.closest('[data-add]');
 if(b){var q=1;if(b.dataset.qty){q=Math.max(1,parseInt($(b.dataset.qty).value,10)||1);}var n=agrega(b.dataset.add,q),hay=CAT[b.dataset.add][5];
  if(b.dataset.qty){$('#pmsg').innerHTML=(n===q?'Agregado al carrito. ':n>0?'Solo hay '+hay+' en existencia: agregamos '+n+'. ':'Solo hay '+hay+' en existencia y ya están en tu carrito. ')+'<a href="#/carrito">Ver carrito</a>';}
  else{var o=b.firstChild.textContent;b.firstChild.textContent=n>0?'Agregado':'Sin más piezas';b.setAttribute('data-ok','');setTimeout(function(){b.firstChild.textContent=o;b.removeAttribute('data-ok');},1600);}
  return;}
 b=ev.target.closest('[data-q]');if(b){var i=$('#pq');i.value=Math.min(+i.max||999,Math.max(1,(parseInt(i.value,10)||1)+(+b.dataset.q)));return;}
 b=ev.target.closest('[data-cq]');if(b){var c=cart[b.dataset.id];c.q=Math.min(tope(b.dataset.id),Math.max(1,c.q+(+b.dataset.cq)));guardar();ruta.keep=true;ruta();var nb=$('[data-cq="'+b.dataset.cq+'"][data-id="'+b.dataset.id+'"]');if(nb)nb.focus({preventScroll:true});return;}
 b=ev.target.closest('[data-del]');if(b){delete cart[b.dataset.del];guardar();ruta.keep=true;ruta();var h1=$('h1',vApp);if(h1)h1.focus({preventScroll:true});return;}
 b=ev.target.closest('[data-go]');if(b){if(b.hasAttribute('data-keep'))ruta.keep=true;location.hash=b.dataset.go;return;}
 if(!ev.target.closest('.bus'))cierraSug();
});
document.addEventListener('change',function(ev){
 var t=ev.target;
 if(t.dataset&&t.dataset.cid){var c=cart[t.dataset.cid];c.q=Math.min(tope(t.dataset.cid),Math.max(1,parseInt(t.value,10)||1));guardar();ruta.keep=true;ruta();var ni=$('[data-cid="'+t.dataset.cid+'"]');if(ni)ni.focus({preventScroll:true});}
 if(t.id==='fact'){var d=$('#fact-d');d.hidden=!t.checked;t.setAttribute('aria-expanded',t.checked);['rfc','razon','regimen','cpf'].forEach(function(n){$('#'+n).required=t.checked;});}
});
var MSG={correo:'Escribe un correo válido, por ejemplo nombre@empresa.com.',tel:'Escribe un teléfono de 10 dígitos.',cp:'El código postal tiene 5 dígitos.',cpf:'El código postal tiene 5 dígitos.',rfc:'Revisa el RFC: 12 o 13 caracteres.',estado:'Elige un estado.',regimen:'Elige un régimen fiscal.',acepto:'Acepta el aviso de privacidad para continuar.'};
document.addEventListener('submit',function(ev){
 var f=ev.target;ev.preventDefault();
 if(f.id==='f-pago'){
  var mal=null;$$('input,select',f).forEach(function(i){var e=$('#'+i.id+'-e');if(!e)return;var ok=i.closest('[hidden]')||i.checkValidity();if(ok&&i.id==='tel'){ok=i.value.replace(/\D/g,'').replace(/^52(?=\d{10}$)/,'').length===10;}i.setAttribute('aria-invalid',!ok);e.textContent=ok?'':(i.validity.valueMissing&&!i.value.trim()&&i.type!=='checkbox'&&i.tagName!=='SELECT'?'Este dato es necesario.':(MSG[i.id]||'Revisa este dato.'));if(!ok&&!mal)mal=i;});
  if(mal){mal.focus();return;}
  var folio='D-'+String(Date.now()).slice(-6);try{sessionStorage.setItem('dicom-correo',$('#correo').value);}catch(e){}cart={};guardar();location.replace('#/gracias?f='+folio);return;
 }
 if(f.classList.contains('bus')){var q=$('#q-parte').value.trim();cierraSug();if(q)location.hash='#/buscar?q='+encodeURIComponent(q);return;}
 if(f.classList.contains('mf')){var v=$$('input',f).map(function(i){return parseFloat(String(i.value).replace(',','.'));});if(v.every(function(x){return x>0;}))location.hash='#/buscar?d='+v[0]+'&D='+v[1]+'&B='+v[2];else $$('input',f).filter(function(i){return !(parseFloat(i.value)>0);})[0].focus();return;}
},true);

/* sugerencias mientras escribes */
var inp=$('#q-parte'),sg=$('#sug'),sel=-1;
function cierraSug(){if(sg){sg.hidden=true;sg.innerHTML='';inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant');sel=-1;}}
function pintaSug(){
 var q=inp.value.trim();if(clave(q).length<2){cierraSug();return;}
 var ids=buscar(q,'');if(!ids.length){cierraSug();return;}
 sg.innerHTML=ids.slice(0,6).map(function(i){var r=CAT[i];return '<a role="option" id="sug-'+i+'" aria-selected="false" href="#/p/'+i+'"><span><b>'+esc(r[0])+'</b> · '+esc(marcaVis(r[1]))+'<small>'+esc(desc(r[2]))+'</small></span><i>'+$m(r[3])+'</i></a>';}).join('')+(ids.length>6?'<a role="option" id="sug-all" aria-selected="false" class="all" href="#/buscar?q='+encodeURIComponent(q)+'">Ver las '+ids.length+' piezas</a>':'');
 sg.hidden=false;inp.setAttribute('aria-expanded','true');sel=-1;
}
if(inp){inp.addEventListener('input',pintaSug);inp.addEventListener('focus',pintaSug);
 inp.addEventListener('keydown',function(e){var as=$$('a',sg);if(e.key==='Escape'){cierraSug();return;}if(sg.hidden||!as.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();sel=(sel+(e.key==='ArrowDown'?1:-1)+as.length)%as.length;as.forEach(function(a,i){a.classList.toggle('on',i===sel);a.setAttribute('aria-selected',i===sel);});inp.setAttribute('aria-activedescendant',as[sel].id);as[sel].scrollIntoView({block:'nearest'});}
  else if(e.key==='Enter'&&sel>=0){e.preventDefault();location.hash=as[sel].getAttribute('href');cierraSug();}});
 sg.addEventListener('click',function(){setTimeout(cierraSug,0);});
 $('.bus').addEventListener('focusout',function(e){if(!e.relatedTarget||!e.relatedTarget.closest('.bus'))setTimeout(cierraSug,120);});}

/* ejemplos de medida y “lo más pedido” con datos del catálogo */
$$('.ej button').forEach(function(b){b.addEventListener('click',function(){var v=b.textContent.split('×').map(function(x){return x.trim();});$$('.mf input').forEach(function(i,k){i.value=v[k];});location.hash='#/buscar?d='+v[0]+'&D='+v[1]+'&B='+v[2];});});
var ped=$('#pedido .pd');if(ped&&D.top&&D.top.length)ped.innerHTML=D.top.map(tarjeta).join('');
var up=$('.fb .up');if(up&&D.fecha)up.textContent='Existencias actualizadas el '+D.fecha+'.';
pintaCuenta();ruta();
})();
