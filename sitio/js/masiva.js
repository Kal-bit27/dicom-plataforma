(function(){
'use strict';
/* Cotizaciones masivas (#/masiva): el cliente da su correo (obligatorio, para el seguimiento) y pega una clave por renglón,
   con la cantidad si la tiene; la página busca cada clave en el catálogo: exacta, equivalente (otra marca u otra designación
   de la misma pieza) o lo más cercano. Con <meta name="dicom-api"> la cotización se manda por correo desde ventas
   (POST /api/cotizaciones, sin precios: el servidor los pone); con el meta vacío, el cliente la envía a ventas con un mailto.
   La liga del correo (/?cot=…, js/app.js) abre aquí la misma cotización, sin pedir el correo otra vez.
   Usa el núcleo expuesto en window.DICOM (js/app.js). Estilos en css/masiva.css.
   Todos los textos al cliente van de usted.
   La cotización se pinta solo en cotizacion(): para usar el formato oficial de DICOM basta con cambiar esa función
   (y sus estilos .mv-cot en css/masiva.css); el texto para Excel y para el correo sale de los mismos renglones. */
var X=window.DICOM;if(!X)return;
var esc=X.esc,$m=X.$m,$=X.$,$$=X.$$,num=X.num,r2=X.r2;
var MAX=200,CORREO_MAX=1800;
var DICOM_DATOS={nombre:'DICOM, Distribuciones Industriales COM',dir:'Cañito 25, Col. San Diego, Coyoacán, Ciudad de México',tel:'Tel. 55 7129 3275 · WhatsApp 56 1129 4121',correo:X.CORREO};
/* estado de la vista: datos de contacto, texto pegado, última cotización (con el catálogo con que se calculó),
   renglones de la liga ?cot= si de ahí vino, aviso de liga vacía y estado del envío por correo */
var ST={txt:'',res:null,cat:null,correo:'',nombre:'',empresa:'',liga:null,vacia:false,envio:null,enviado:null};
var SS='dicom-masiva-correo';
/* el correo se recuerda solo durante la visita (sessionStorage) */
function recuerda(v){try{if(v===undefined)return sessionStorage.getItem(SS)||'';sessionStorage.setItem(SS,v);}catch(e){}return '';}
function api(){var m=document.querySelector('meta[name="dicom-api"]');return m?String(m.getAttribute('content')||'').trim().replace(/\/+$/,''):'';}
/* correo: la regla del pago (type=email del navegador, un solo correo) y además un dominio con punto, porque a@b no recibe correo */
function correoOk(i){var v=i.value.trim();return !!v&&v.length<=254&&i.checkValidity()&&/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(v);}

/* ---------- lectura de la lista ---------- */
var CANT=/^(?:x\s*)?(\d{1,5})(?:[.,]0+)?(?:\s*(?:pzas?|piezas?|pz|pcs|u|uds?)\.?)?$/i;
var MEDIDA=/^(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)$/i;
function lineas(txt){
 var ls=String(txt).split(/\r\n|\r|\n/).map(function(l){return l.trim();}).filter(function(l){return X.clave(l.split(/[\t,;]/)[0]);});
 return {ls:ls.slice(0,MAX),sobran:Math.max(0,ls.length-MAX)};
}
/* clave y cantidad de un renglón: después de tabulador, coma o punto y coma va la cantidad; con solo espacios, el último
   número es la cantidad salvo que forme parte de una clave del catálogo (UCP 205) */
function renglon(l){
 var c=l,q=1,m=/^([^\t,;]*)[\t,;]+(.*)$/.exec(l),mq;
 if(m){c=m[1].trim();mq=CANT.exec(m[2].split(/[\t,;]/)[0].trim());if(mq)q=+mq[1];}
 else if(!MEDIDA.test(l)){
  var t=l.split(/\s+/),u=t[t.length-1];mq=t.length>1&&CANT.exec(u);
  if(mq){var sin=t.slice(0,-1).join(' ');if(!(/^\d+$/.test(u)&&existe(X.clave(l))&&!existe(X.clave(sin)))){c=sin;q=+mq[1];}}
 }
 return {c:c,q:Math.min(99999,Math.max(1,q))};
}

/* ---------- índices del catálogo para la lista (perezosos; se rehacen si cambia el catálogo) ---------- */
var I=null;
function pon(m,k,i){var a=m.get(k);if(a)a.push(i);else m.set(k,[i]);}
/* designación normalizada: el mismo rodamiento con los sufijos de cada marca. Solo toca lo que va desde el primer número.
   Sellos de hule (2RS, 2RSR, 2RSH, 2RS1, DDU, LLU…) -> 2RS; tapas metálicas (2Z, ZZ, 2ZR) -> 2Z; E1 -> E; XL se ignora. */
function desig(k){
 var m=/^([A-Z]*)(\d.*)$/.exec(k);if(!m)return k;
 return m[1]+m[2].replace(/XL/g,'').replace(/2RS[RH1L]?|DDU|LLU|2RZ|2RD|2NSE/g,'2RS').replace(/2ZR|ZZ/g,'2Z').replace(/E1/g,'E');
}
function idx(){
 var C=X.cat;if(I&&I.c===C)return I;
 var Y=X.ix(),bk=new Map(),bo=new Map(),bd=new Map();
 for(var i=0;i<C.length;i++){
  var k=Y.KEY[i];pon(bk,k,i);pon(bd,desig(k),i);
  var ot=Y.OT[i];if(ot)for(var j=0;j<ot.length;j++)pon(bo,ot[j],i);
 }
 I={c:C,bk:bk,bo:bo,bd:bd,KEY:Y.KEY};return I;
}
function existe(k){var J=idx();return !!k&&(J.bk.has(k)||J.bo.has(k));}
function cot(i){return X.cat[i][11]||0;}
function vendible(i){var r=X.cat[i];return !!r&&!r[11]&&r[3]>0&&r[5]>0;}
/* preferencia: con precio y existencia en CDMX, luego en otra sucursal, luego sin existencia, luego por cotizar; y el menor precio */
function nivel(i){var r=X.cat[i];return r[11]||!(r[3]>0)?3:r[4]>0?0:r[5]>0?1:2;}
function ordena(ids){var C=X.cat,u={};return ids.filter(function(i){if(u[i])return false;u[i]=1;return true;}).sort(function(a,b){return nivel(a)-nivel(b)||(C[a][3]||0)-(C[b][3]||0)||a-b;});}
function marcas(ids,sin){var C=X.cat,vis={},out=[];ids.forEach(function(i){var m=X.marcaVis(X.marcas[C[i][1]]);if(C[i][1]!==sin&&!vis[m]){vis[m]=1;out.push(m);}});return out;}
/* la misma pieza en otra marca o con otra designación: nombres alternos del catálogo, designación normalizada
   y, para una pieza conocida, sus equivalentes de la ficha (misma medida o mismo número base, misma variante) */
function equivalentes(k,base){
 var J=idx(),out=[],Y=X.ix();
 (J.bo.get(k)||[]).forEach(function(i){out.push(i);});
 (J.bd.get(desig(k))||[]).forEach(function(i){if(J.KEY[i]!==k)out.push(i);});
 if(base!=null){
  (Y.OT[base]||[]).forEach(function(o){(J.bk.get(o)||[]).forEach(function(i){out.push(i);});});
  if(X.ficha&&X.ficha.relacionadas)X.ficha.relacionadas(base).eq.forEach(function(i){out.push(i);});
 }
 return ordena(out.filter(function(i){return J.KEY[i]!==k;}));
}
/* lo más cercano: el prefijo común más largo (4 caracteres o más); de esas piezas, las del tipo de la mejor */
function cercano(k){
 var KEY=idx().KEY,max=3,set=[];
 for(var i=0;i<KEY.length;i++){
  var key=KEY[i],n=Math.min(key.length,k.length),j=0;
  while(j<n&&key.charCodeAt(j)===k.charCodeAt(j))j++;
  if(j>max){max=j;set=[i];}else if(j===max&&j>=4)set.push(i);
 }
 if(!set.length)return null;
 var C=X.cat,t0=C[ordena(set)[0]][2];
 set=set.filter(function(i){return C[i][2]===t0;}).sort(function(a,b){return nivel(a)-nivel(b)||Math.abs(KEY[a].length-k.length)-Math.abs(KEY[b].length-k.length)||(C[a][3]||0)-(C[b][3]||0)||a-b;});
 return set[0];
}
/* un renglón de la lista -> {pide, q, t: exacta | equivalente | cercano | nada, id, nota, incl} */
function resuelve(l){
 var x=renglon(l),k=X.clave(x.c),J=idx(),R={pide:x.c,q:x.q,t:'nada',id:null,nota:'',incl:false};
 if(!k)return R;
 var med=MEDIDA.exec(x.c);
 if(med){
  var v=med.slice(1).map(function(s){return parseFloat(s.replace(',','.'));}),pm=ordena(X.porMedida(v[0],v[1],v[2]));
  if(pm.length){R.t='cercano';R.id=pm[0];R.nota='Por medida '+num(v[0])+' × '+num(v[1])+' × '+num(v[2])+' mm';}
  return R;
 }
 var ex=ordena(J.bk.get(k)||[]),eq;
 if(ex.length){
  var b=ex[0];
  if(vendible(b)||cot(b)){R.t='exacta';R.id=b;R.incl=true;var o=marcas(ex,X.cat[b][1]);if(o.length)R.nota='También en: '+o.join(', ');return R;}
  eq=equivalentes(k,b).filter(vendible);
  if(eq.length){R.t='equivalente';R.id=eq[0];R.incl=true;R.nota=X.marcaVis(X.marcas[X.cat[b][1]])+' '+X.cat[b][0]+' sin existencia';return R;}
  R.t='exacta';R.id=b;R.incl=true;R.nota='Sin existencia por ahora';return R;
 }
 eq=equivalentes(k,null);
 if(eq.length){R.t='equivalente';R.id=eq[0];R.incl=true;R.nota='Misma pieza con otra designación';return R;}
 var c=cercano(k);
 if(c!=null){R.t='cercano';R.id=c;}
 return R;
}
function cotizar(txt){
 var L=lineas(txt);
 return {rows:L.ls.map(resuelve),sobran:L.sobran,fecha:new Date()};
}
/* renglones de la liga ?cot= (ya con su forma revisada en js/app.js): solo los que existen en el catálogo, como coincidencia
   exacta; primero marca y número de parte tal cual, luego sin guiones ni espacios */
function idLiga(x){
 var id=X.idDe(x.parte,x.marca);if(id!=null)return id;
 var cm=X.clave(x.marca),ids=ordena((idx().bk.get(X.clave(x.parte))||[]).filter(function(i){return X.clave(X.marcas[X.cat[i][1]])===cm;}));
 return ids.length?ids[0]:null;
}
function deLiga(lig){
 var rows=[];
 lig.forEach(function(x){var id=idLiga(x);if(id==null)return;
  rows.push({pide:x.parte,q:x.q,t:id==null?'nada':'exacta',id:id,nota:id!=null&&!vendible(id)&&!cot(id)?'Sin existencia por ahora':'',incl:true});});
 return {rows:rows,sobran:0,fecha:new Date(),liga:true};
}

/* ---------- importes ---------- */
function precio(R){if(R.id==null||cot(R.id))return null;var p=X.cat[R.id][3]||0;return p>0?p:null;}
function importe(R){var p=precio(R);return p!=null&&R.incl?r2(p*R.q):null;}
function totales(res){var s=0;res.rows.forEach(function(R){var i=importe(R);if(i!=null)s+=i;});s=r2(s);var iv=r2(s*X.IVA);return {s:s,i:iv,t:r2(s+iv)};}
var TIPO={exacta:'Exacta',equivalente:'Equivalente',cercano:'Lo más cercano, por confirmar con ventas',nada:'Sin coincidencia, la cotizamos por correo'};
function fecha(d){try{return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Mexico_City'}).format(d);}catch(e){return d.toLocaleString();}}

/* ---------- la cotización (único lugar donde se arma su presentación) ---------- */
function cotizacion(res){
 var t=totales(res),C=X.cat;
 var filas=res.rows.map(function(R,n){
  var pide='<td data-l="Clave pedida" class="mv-pide">'+esc(R.pide)+'</td>';
  if(R.id==null)return '<tr class="mv-nada">'+pide+'<td data-l="Resultado" colspan="7">'+TIPO.nada+'</td></tr>';
  var p=X.pieza(R.id),pr=precio(R),im=importe(R),cz=cot(R.id);
  var tipo='<b>'+TIPO[R.t]+'</b>'+(R.nota?'<small>'+esc(R.nota)+'</small>':'')+
   (R.t==='cercano'?'<label class="mv-inc mv-noimp"><input type="checkbox" data-mv-inc="'+n+'"'+(R.incl?' checked':'')+'><span>Incluir en la cotización</span></label>':'');
  var exi=cz===1?'Por confirmar':num(p.cdmx)+' / '+num(p.total)+(R.q>p.total&&p.total>0?'<small>Solo hay '+num(p.total)+'</small>':'');
  return '<tr class="mv-'+R.t+'">'+pide+
   '<td data-l="Pieza que ofrecemos"><a href="#/p/'+R.id+'">'+esc(p.parte)+'</a><small>'+esc(p.tipo)+'</small></td>'+
   '<td data-l="Marca">'+esc(X.marcaVis(p.marca))+'</td>'+
   '<td data-l="Coincidencia" class="mv-tipo">'+tipo+'</td>'+
   '<td data-l="Existencia CDMX / total" class="nr">'+exi+'</td>'+
   '<td data-l="Precio unitario + IVA" class="nr">'+(cz?'Precio por cotizar':pr!=null?$m(pr):'Precio por cotizar')+'</td>'+
   '<td data-l="Cantidad" class="nr">'+num(R.q)+'</td>'+
   '<td data-l="Importe" class="nr">'+(im!=null?$m(im):pr!=null&&!R.incl?'No incluido':'—')+'</td></tr>';
 }).join('');
 return '<div class="mv-cot" id="mv-cot">'+
  '<div class="mv-enc"><div class="mv-imp"><p class="mv-dic">'+esc(DICOM_DATOS.nombre)+'</p><p>'+esc(DICOM_DATOS.dir)+'</p><p>'+esc(DICOM_DATOS.tel)+' · '+esc(DICOM_DATOS.correo)+'</p></div>'+
  '<h2 class="t" id="h-mv-res" tabindex="-1">Cotización</h2><p class="mv-fe"><span id="mv-folio">'+folioTxt()+'</span>'+esc(fecha(res.fecha))+' · '+(res.rows.length===1?'1 renglón':num(res.rows.length)+' renglones')+'</p></div>'+
  (res.liga?'<p class="mv-av mv-noimp">Esta es la cotización de la liga de su correo, con precios y existencias de hoy.</p>':'')+
  (res.sobran?'<p class="mv-av">Su lista tiene '+num(res.rows.length+res.sobran)+' renglones: cotizamos los primeros '+MAX+'. Envíe el resto en otra lista.</p>':'')+
  (res.rows.length>10?cta(res,true):'')+
  '<div class="mv-tw"><table class="mv-t"><thead><tr><th scope="col">Clave pedida</th><th scope="col">Pieza que ofrecemos</th><th scope="col">Marca</th><th scope="col">Coincidencia</th><th scope="col" class="nr">Existencia CDMX / total</th><th scope="col" class="nr">Precio unitario + IVA</th><th scope="col" class="nr">Cantidad</th><th scope="col" class="nr">Importe</th></tr></thead><tbody>'+filas+'</tbody></table></div>'+
  '<dl class="tot mv-tot"><div><dt>Subtotal</dt><dd>'+$m(t.s)+'</dd></div><div><dt>IVA 16 %</dt><dd>'+$m(t.i)+'</dd></div><div class="gt"><dt>Total</dt><dd>'+$m(t.t)+'</dd></div></dl>'+cta(res,false)+
  '<p class="mv-nt">Precios en pesos mexicanos. Envío se calcula en el carrito.<br>Precios sujetos a existencia; vigencia 24 horas.</p></div>';
}

/* ---------- la cotización en texto: para Excel (tabuladores) y para el correo ---------- */
function fila(R){
 if(R.id==null)return null;var p=X.pieza(R.id);
 return {parte:p.parte,marca:X.marcaVis(p.marca),cdmx:p.cdmx,total:p.total,pr:precio(R),im:importe(R)};
}
function tsv(res){
 var t=totales(res),f2=function(n){return n==null?'':n.toFixed(2);},L=[['Clave pedida','Pieza que ofrecemos','Marca','Coincidencia','Existencia CDMX','Existencia total','Precio unitario más IVA','Cantidad','Importe'].join('\t')];
 res.rows.forEach(function(R){var f=fila(R),lim=function(s){return String(s).replace(/[\t\r\n]+/g,' ');};
  L.push(f?[lim(R.pide),f.parte,f.marca,TIPO[R.t]+(R.nota?' ('+R.nota+')':''),f.cdmx,f.total,f.pr==null?'Precio por cotizar':f2(f.pr),R.q,f.im==null?(f.pr!=null?'No incluido':''):f2(f.im)].map(lim).join('\t'):[lim(R.pide),'','',TIPO.nada,'','','',R.q,''].join('\t'));});
 L.push('','Subtotal\t'+f2(t.s),'IVA 16 %\t'+f2(t.i),'Total\t'+f2(t.t),'','Cotización DICOM'+(folio()?' '+folio():'')+' del '+fecha(res.fecha)+'. Precios más IVA, sujetos a existencia; vigencia 24 horas. Envío se calcula en el carrito.');
 return L.join('\r\n');
}
/* cuerpo del correo a ventas, recortado a CORREO_MAX caracteres con un aviso si no cabe */
function correo(res){
 var t=totales(res),ini=(ST.correo?['Correo: '+ST.correo]:[]).concat(ST.nombre?['Nombre: '+ST.nombre]:[],ST.empresa?['Empresa: '+ST.empresa]:[],ST.correo||ST.nombre||ST.empresa?['']:[],['Hola, quiero esta cotización de la tienda en línea de DICOM.','']),fin=['','Subtotal: '+$m(t.s),'IVA 16 %: '+$m(t.i),'Total: '+$m(t.t)+' MXN','','Cotización del '+fecha(res.fecha)+'.'];
 var ls=res.rows.map(function(R){var f=fila(R);return R.q+' × '+R.pide+(f?' → '+f.marca+' '+f.parte+' · '+TIPO[R.t]+(f.pr!=null?' · '+$m(f.pr)+' c/u':' · precio por cotizar')+(R.t==='cercano'&&!R.incl?' · no incluido':''):' → sin coincidencia, cotizar');});
 var out=ini.slice(),usado=ini.join('\n').length+fin.join('\n').length+120,n=0;
 for(;n<ls.length&&usado+ls[n].length+1<=CORREO_MAX;n++){out.push(ls[n]);usado+=ls[n].length+1;}
 if(n<ls.length)out.push('','(La lista no cabe completa en el correo: faltan '+(ls.length-n)+' renglones. Los pego abajo desde la tienda con “Copiar para Excel”.)');
 return {body:out.concat(fin).join('\r\n'),cortado:n<ls.length};
}
function mailto(res){var c=correo(res);return {href:'mailto:'+X.VENTAS+'?subject='+encodeURIComponent('Cotización masiva DICOM')+'&body='+encodeURIComponent(c.body),cortado:c.cortado};}

/* ---------- envío por correo ---------- */
function folio(){return ST.envio&&ST.envio.k==='ok'?ST.envio.folio:'';}
function folioTxt(){return folio()?'Folio '+esc(folio())+' · ':'';}
/* renglones para /api/cotizaciones: lo que escribió el cliente (60 caracteres) y la pieza del catálogo que le ofrecemos;
   "lo más cercano" lleva su pieza solo si el cliente la incluyó. Sin precios: el servidor los pone. */
function renglonesApi(res){
 return res.rows.map(function(R){
  var o={pedida:Array.from(String(R.pide)).slice(0,60).join('')};
  if(R.id!=null&&(R.t!=='cercano'||R.incl)){o.marca=X.marcas[X.cat[R.id][1]];o.parte=X.cat[R.id][0];}
  o.cantidad=R.q;return o;
 });
}
/* con servidor: POST en segundo plano (la cotización ya está en pantalla); la misma cotización no se manda dos veces */
function envia(){
 var A=api();
 if(!A){ST.envio={k:'manual',correo:ST.correo};return;}
 var cuerpo={correo:ST.correo};if(ST.nombre)cuerpo.nombre=ST.nombre;if(ST.empresa)cuerpo.empresa=ST.empresa;
 cuerpo.renglones=renglonesApi(ST.res);
 var firma=JSON.stringify(cuerpo);
 if(ST.enviado&&ST.enviado.firma===firma){ST.envio={k:'ok',folio:ST.enviado.folio,correo:ST.correo};return;}
 var yo=ST.envio={k:'enviando',correo:ST.correo};
 if(!window.fetch){ST.envio={k:'error',correo:ST.correo};return;}
 var ctl=window.AbortController?new AbortController():null,tm=ctl?setTimeout(function(){ctl.abort();},20000):0;
 fetch(A+'/api/cotizaciones',{method:'POST',headers:{'Content-Type':'application/json'},body:firma,signal:ctl?ctl.signal:undefined})
  .then(function(r){return r.json().catch(function(){return {};}).then(function(d){if(r.status!==201||!d||d.enviado!==true)throw new Error(String(r.status));return d;});})
  .then(function(d){
   var f=typeof d.folio==='string'&&/^[A-Za-z0-9-]{1,32}$/.test(d.folio)?d.folio:'';
   ST.enviado={firma:firma,folio:f};
   if(ST.envio===yo){ST.envio={k:'ok',folio:f,correo:yo.correo};pintaEnvio();}
  },function(){if(ST.envio===yo){ST.envio={k:'error',correo:yo.correo};pintaEnvio();}})
  .then(function(){clearTimeout(tm);});
}
function envioHtml(){
 var E=ST.envio;if(!E||!ST.res)return '';
 var c='<b>'+esc(E.correo)+'</b>';
 if(E.k==='enviando')return '<p>Enviando la cotización a '+c+'…</p>';
 if(E.k==='ok')return '<p class="mv-ok">Le enviamos la cotización '+(E.folio?esc(E.folio)+' ':'')+'a '+c+'.</p><p>Un asesor de ventas le da seguimiento a este correo.</p>';
 var m=mailto(ST.res);
 return (E.k==='error'?'<p class="mv-mal">No pudimos enviar el correo en este momento.</p>':'')+
  '<p>Para recibirla por correo, envíela a ventas con un clic. Se abre su correo con la cotización lista; le respondemos a '+esc(ST.correo)+'.'+
  (m.cortado?' La lista es larga: el correo lleva solo los primeros renglones; use “Copiar para Excel” y péguela en el correo.':'')+'</p>'+
  '<a class="mv-b2" id="mv-mail" href="'+esc(m.href)+'">Enviar a ventas por correo</a>';
}
function pintaEnvio(){var e=$('#mv-envio'),f=$('#mv-folio');if(e)e.innerHTML=envioHtml();if(f)f.textContent=folio()?'Folio '+folio()+' · ':'';}

/* ---------- la vista ---------- */
function hayCarrito(res){return res.rows.some(function(R){return R.incl&&R.id!=null&&vendible(R.id);});}
/* el botón grande de compra (mismo efecto que el de la ficha: .bt[data-add], css/efectos.css), bajo los totales y,
   con más de 10 renglones, también arriba de la tabla en escritorio */
function cta(res,arriba){
 var hay=hayCarrito(res),s=arriba?'-arr':'';
 return '<div class="mv-cta mv-noimp'+(arriba?' mv-cta-arr':'')+'"><button type="button" class="bt" data-add="cotizacion" data-mv-car id="mv-carrito'+s+'"'+(hay?'':' disabled')+'>Agregar toda la cotización al carrito</button>'+
  (arriba?'':'<p class="mv-h">'+(hay?'Pasan al carrito las coincidencias exactas y equivalentes con precio y existencia, con su cantidad hasta lo que haya en existencia. Las de “lo más cercano” pasan solo si usted las marca.':'Ninguna pieza de la lista se puede comprar en línea todavía: envíela a ventas y se la cotizamos.')+'</p>')+
  '<div class="mv-cmsg" id="mv-cmsg'+s+'" role="status"></div></div>';
}
function acciones(res){
 return (res.liga?'':'<div class="mv-envio mv-noimp" id="mv-envio" role="status">'+envioHtml()+'</div>')+
  '<div class="mv-acc mv-noimp"><button type="button" class="lkb" id="mv-imprime">Imprimir o guardar PDF</button><button type="button" class="lkb" id="mv-copia">Copiar para Excel</button></div>'+
  '<p class="msg mv-noimp" id="mv-msg" role="status"></p>';
}
function resultado(res){
 if(!res)return ST.vacia?'<p class="mv-av" role="status">No encontramos piezas del catálogo en la liga de la cotización. Escriba su lista arriba para cotizarla de nuevo.</p>':'';
 return cotizacion(res)+acciones(res);
}
function campo(id,l,o){
 return '<label class="fld'+(o.w?' '+o.w:'')+'" for="'+id+'"><span>'+l+(o.req?'':' <span class="mv-opc">(opcional)</span>')+'</span><input id="'+id+'" name="'+id+'" type="'+(o.t||'text')+'" autocomplete="'+o.ac+'"'+(o.im?' inputmode="'+o.im+'"':'')+(o.req?' required':'')+' maxlength="'+o.mx+'" value="'+esc(o.v||'')+'"'+
  (o.req?' aria-describedby="'+id+'-h '+id+'-e"':'')+'>'+(o.h?'<small id="'+id+'-h">'+o.h+'</small>':'')+(o.req?'<small class="er" id="'+id+'-e" role="alert"></small>':'')+'</label>';
}
X.V.masiva=function(){
 var lig=X.ligaCot?X.ligaCot():null;
 if(lig){ST.liga=lig;ST.txt='';ST.envio=null;ST.res=deLiga(lig);ST.cat=X.cat;ST.vacia=!ST.res.rows.length;if(ST.vacia){ST.res=null;ST.liga=null;}}
 else if(ST.res&&ST.cat!==X.cat){ST.res=ST.liga?deLiga(ST.liga):ST.txt.trim()?cotizar(ST.txt):null;ST.cat=X.cat;}
 if(!ST.correo)ST.correo=recuerda();
 return '<section class="sec pv mv" aria-labelledby="h-masiva"><div class="w g">'+X.migas([['Cotizaciones masivas']])+
 '<div class="sh mv-noimp"><h1 class="t h1" id="h-masiva" tabindex="-1" style="font-size:32px">Cotizaciones masivas</h1><p class="n">Precios más IVA. También puede <a href="'+X.WA+'?text='+encodeURIComponent('Hola, quiero cotizar esta lista de piezas:')+'" target="_blank" rel="noopener">enviarnos la lista por WhatsApp</a>.</p></div>'+
 '<div class="sc mv-noimp"><form id="f-masiva" class="mv-f" novalidate>'+
 '<fieldset class="mv-dat"><legend>Sus datos</legend><div class="fg">'+
 campo('mv-correo','Correo electrónico',{w:'w6',t:'email',ac:'email',im:'email',req:1,mx:254,v:ST.correo,h:api()?'Le enviamos la cotización a este correo y un asesor de ventas le da seguimiento.':'Con este correo le damos seguimiento a su cotización.'})+
 campo('mv-nombre','Nombre',{ac:'name',mx:80,v:ST.nombre})+campo('mv-empresa','Empresa',{ac:'organization',mx:120,v:ST.empresa})+'</div></fieldset>'+
 '<label for="mv-lista">Escriba una clave por renglón y nosotros completamos el resto. Si lo desea, agregue la cantidad después de la clave.</label>'+
 '<textarea id="mv-lista" rows="10" spellcheck="false" autocomplete="off" aria-describedby="mv-ayuda mv-er" placeholder="6205-2RS, 4&#10;UCP205&#10;22214-E1-C3	2">'+esc(ST.txt)+'</textarea>'+
 '<p class="mv-ayuda" id="mv-ayuda">Puede pegar dos columnas desde Excel: clave y cantidad. La cantidad va después de un tabulador, una coma, un punto y coma o un espacio; si no la indica, contamos 1. Hasta '+MAX+' renglones. También acepta medidas, por ejemplo 25x52x15.</p>'+
 '<p class="er" id="mv-er" role="alert"></p><button type="submit" class="bt">Cotizar lista</button></form></div>'+
 '<p class="vh" id="mv-st" role="status" aria-live="polite"></p>'+
 '<div class="mv-r" id="mv-res">'+resultado(ST.res)+'</div></div></section>';
};
function pintaRes(){var r=$('#mv-res');if(r)r.innerHTML=resultado(ST.res);}
function resumen(res){
 var c={exacta:0,equivalente:0,cercano:0,nada:0},t=totales(res);res.rows.forEach(function(R){c[R.t]++;});
 var p=[];if(c.exacta)p.push(c.exacta+(c.exacta===1?' exacta':' exactas'));if(c.equivalente)p.push(c.equivalente+(c.equivalente===1?' equivalente':' equivalentes'));if(c.cercano)p.push(c.cercano+' por confirmar');if(c.nada)p.push(c.nada+' sin coincidencia');
 return 'Cotizamos '+(res.rows.length===1?'1 renglón':res.rows.length+' renglones')+': '+p.join(', ')+'. Total '+$m(t.t)+' con IVA.'+(res.sobran?' Solo los primeros '+MAX+' renglones.':'');
}

/* "Cotizar lista": sin un correo válido solo se marca el error; con él se cotiza, se pinta y se envía */
document.addEventListener('submit',function(ev){
 if(ev.target.id!=='f-masiva')return;ev.preventDefault();
 var ta=$('#mv-lista'),er=$('#mv-er'),ci=$('#mv-correo'),ce=$('#mv-correo-e'),mal=null;
 ST.txt=ta.value;ST.nombre=$('#mv-nombre').value.trim();ST.empresa=$('#mv-empresa').value.trim();
 if(!correoOk(ci)){ci.setAttribute('aria-invalid','true');ce.textContent=ci.value.trim()?'Escriba un correo válido, por ejemplo nombre@empresa.com.':'Escriba su correo electrónico para recibir la cotización.';mal=ci;}
 else{ci.removeAttribute('aria-invalid');ce.textContent='';}
 if(!lineas(ST.txt).ls.length){ta.setAttribute('aria-invalid','true');er.textContent='Escriba al menos una clave.';mal=mal||ta;}
 else{ta.removeAttribute('aria-invalid');er.textContent='';}
 if(mal){mal.focus();return;}
 ST.correo=ci.value.trim();recuerda(ST.correo);ST.liga=null;ST.vacia=false;
 ST.res=cotizar(ST.txt);ST.cat=X.cat;envia();pintaRes();
 var h=$('#h-mv-res');if(h){h.focus({preventScroll:true});h.scrollIntoView({block:'start'});}
 $('#mv-st').textContent=resumen(ST.res);
});
document.addEventListener('input',function(ev){
 var i=ev.target;if(i.id==='mv-correo'&&i.getAttribute('aria-invalid')==='true'&&correoOk(i)){i.removeAttribute('aria-invalid');$('#mv-correo-e').textContent='';}
});
document.addEventListener('change',function(ev){
 var b=ev.target;if(!b.dataset||b.dataset.mvInc==null||!ST.res)return;
 var n=+b.dataset.mvInc,R=ST.res.rows[n];if(!R)return;R.incl=b.checked;pintaRes();
 var nb=$('[data-mv-inc="'+n+'"]');if(nb)nb.focus({preventScroll:true});
 $('#mv-msg').textContent=(R.incl?'Incluimos ':'Quitamos ')+X.cat[R.id][0]+'. Total '+$m(totales(ST.res).t)+' con IVA.';
});
function copia(txt){
 if(navigator.clipboard&&window.isSecureContext)return navigator.clipboard.writeText(txt);
 return new Promise(function(ok,no){var t=document.createElement('textarea');t.value=txt;t.setAttribute('readonly','');t.className='vh';document.body.appendChild(t);t.select();var r=false;try{r=document.execCommand('copy');}catch(e){}t.remove();if(r)ok();else no();});
}
/* envío del carrito con los textos de usted (app.js los tiene de tú para el resto de la tienda) */
function envioTxt(){var e=X.totales().env;return e.k==='cotizar'?'El envío de este pedido se cotiza aparte.':e.k==='gratis'?'Su pedido ya tiene envío gratis.':'Le faltan '+$m(e.falta)+' para el envío gratis.';}
document.addEventListener('click',function(ev){
 var b=ev.target.closest('[data-mv-car],#mv-imprime,#mv-copia');if(!b||!ST.res)return;
 var msg=$('#mv-msg');
 if(b.id==='mv-imprime'){window.print();return;}
 if(b.id==='mv-copia'){copia(tsv(ST.res)).then(function(){msg.textContent='Copiamos la cotización. Péguela en Excel o en su correo.';},function(){msg.textContent='No pudimos copiar desde este navegador. Use “Imprimir o guardar PDF”.';});return;}
 var pz=0,ren=0,falt=[];
 ST.res.rows.forEach(function(R){
  if(!R.incl||R.id==null||!vendible(R.id))return;
  var n=X.agrega(R.id,R.q);pz+=n;if(n>0)ren++;
  if(n<R.q)falt.push(X.cat[R.id][0]+(n>0?': agregamos '+n:': su carrito ya tiene todas las piezas en existencia'));
 });
 var t=(pz?'Agregamos '+pz+(pz===1?' pieza':' piezas')+' de '+ren+(ren===1?' renglón':' renglones')+' a su carrito. ':'No agregamos piezas. ')+(falt.length?'Por existencia: '+falt.join('; ')+'. ':'')+envioTxt();
 $$('.mv-cmsg').forEach(function(m){m.innerHTML='';});
 var cm=b.parentNode.querySelector('.mv-cmsg');
 cm.innerHTML='<p>'+esc(t)+'</p><a class="mv-b2" href="#/carrito">Ir al carrito</a>';
});
/* para imprimir solo la cotización (css/masiva.css) */
var pg=document.querySelector('.pg');
function marca(){if(pg)pg.classList.toggle('en-masiva',!!document.getElementById('h-masiva'));}
X.alPintar(marca);window.addEventListener('hashchange',marca);
X.masiva={cotizar:cotizar,renglon:renglon,desig:desig,tsv:tsv,correo:correo};
})();
