(function(){
'use strict';
/* Cotizaciones masivas (#/masiva): el cliente pega una clave por renglón, con la cantidad si quiere, y la página
   busca cada clave en el catálogo: exacta, equivalente (otra marca u otra designación de la misma pieza) o lo más cercano.
   Usa el núcleo expuesto en window.DICOM (js/app.js). Estilos en css/masiva.css.
   La cotización se pinta solo en cotizacion(): para usar el formato oficial de DICOM basta con cambiar esa función
   (y sus estilos .mv-cot en css/masiva.css); el texto para Excel y para el correo sale de los mismos renglones. */
var X=window.DICOM;if(!X)return;
var esc=X.esc,$m=X.$m,$=X.$,num=X.num,r2=X.r2;
var MAX=200,CORREO_MAX=1800;
var DICOM_DATOS={nombre:'DICOM, Distribuciones Industriales COM',dir:'Cañito 25, Col. San Diego, Coyoacán, Ciudad de México',tel:'Tel. 55 7129 3275 · WhatsApp 56 1129 4121',correo:X.CORREO};
/* estado de la vista: texto pegado y última cotización (con el catálogo con que se calculó) */
var ST={txt:'',res:null,cat:null};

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

/* ---------- importes ---------- */
function precio(R){if(R.id==null||cot(R.id))return null;var p=X.cat[R.id][3]||0;return p>0?p:null;}
function importe(R){var p=precio(R);return p!=null&&R.incl?r2(p*R.q):null;}
function totales(res){var s=0;res.rows.forEach(function(R){var i=importe(R);if(i!=null)s+=i;});s=r2(s);var iv=r2(s*X.IVA);return {s:s,i:iv,t:r2(s+iv)};}
var TIPO={exacta:'Exacta',equivalente:'Equivalente',cercano:'Lo más cercano, confirma con ventas',nada:'Sin coincidencia, la cotizamos por correo'};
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
  '<h2 class="t" id="h-mv-res" tabindex="-1">Cotización</h2><p class="mv-fe">'+esc(fecha(res.fecha))+' · '+(res.rows.length===1?'1 renglón':num(res.rows.length)+' renglones')+'</p></div>'+
  (res.sobran?'<p class="mv-av">Tu lista tiene '+num(res.rows.length+res.sobran)+' renglones: cotizamos los primeros '+MAX+'. Manda el resto en otra lista.</p>':'')+
  '<div class="mv-tw"><table class="mv-t"><thead><tr><th scope="col">Clave pedida</th><th scope="col">Pieza que ofrecemos</th><th scope="col">Marca</th><th scope="col">Coincidencia</th><th scope="col" class="nr">Existencia CDMX / total</th><th scope="col" class="nr">Precio unitario + IVA</th><th scope="col" class="nr">Cantidad</th><th scope="col" class="nr">Importe</th></tr></thead><tbody>'+filas+'</tbody></table></div>'+
  '<dl class="tot mv-tot"><div><dt>Subtotal</dt><dd>'+$m(t.s)+'</dd></div><div><dt>IVA 16 %</dt><dd>'+$m(t.i)+'</dd></div><div class="gt"><dt>Total</dt><dd>'+$m(t.t)+'</dd></div></dl>'+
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
 L.push('','Subtotal\t'+f2(t.s),'IVA 16 %\t'+f2(t.i),'Total\t'+f2(t.t),'','Cotización DICOM del '+fecha(res.fecha)+'. Precios más IVA, sujetos a existencia; vigencia 24 horas. Envío se calcula en el carrito.');
 return L.join('\r\n');
}
/* cuerpo del correo a ventas, recortado a CORREO_MAX caracteres con un aviso si no cabe */
function correo(res){
 var t=totales(res),ini=['Hola, quiero esta cotización de la tienda en línea de DICOM.',''],fin=['','Subtotal: '+$m(t.s),'IVA 16 %: '+$m(t.i),'Total: '+$m(t.t)+' MXN','','Cotización del '+fecha(res.fecha)+'.'];
 var ls=res.rows.map(function(R){var f=fila(R);return R.q+' × '+R.pide+(f?' → '+f.marca+' '+f.parte+' · '+TIPO[R.t]+(f.pr!=null?' · '+$m(f.pr)+' c/u':' · precio por cotizar')+(R.t==='cercano'&&!R.incl?' · no incluido':''):' → sin coincidencia, cotizar');});
 var out=ini.slice(),usado=ini.join('\n').length+fin.join('\n').length+120,n=0;
 for(;n<ls.length&&usado+ls[n].length+1<=CORREO_MAX;n++){out.push(ls[n]);usado+=ls[n].length+1;}
 if(n<ls.length)out.push('','(La lista no cabe completa en el correo: faltan '+(ls.length-n)+' renglones. Los pego abajo desde la tienda con “Copiar para Excel”.)');
 return {body:out.concat(fin).join('\r\n'),cortado:n<ls.length};
}
function mailto(res){var c=correo(res);return {href:'mailto:'+X.VENTAS+'?subject='+encodeURIComponent('Cotización masiva DICOM')+'&body='+encodeURIComponent(c.body),cortado:c.cortado};}

/* ---------- la vista ---------- */
function acciones(res){
 var m=mailto(res),hay=res.rows.some(function(R){return R.incl&&R.id!=null&&vendible(R.id);});
 return '<div class="mv-acc mv-noimp"><button type="button" class="bt" id="mv-carrito"'+(hay?'':' disabled')+'>Agregar todo al carrito</button>'+
  '<button type="button" class="lkb" id="mv-imprime">Imprimir o guardar PDF</button><button type="button" class="lkb" id="mv-copia">Copiar para Excel</button>'+
  '<a class="lk" href="'+esc(m.href)+'">Enviar a ventas por correo</a></div>'+
  '<p class="mv-h mv-noimp">'+(hay?'Al carrito pasan las coincidencias exactas y equivalentes con precio y existencia, con su cantidad hasta lo que haya en existencia. Las de “lo más cercano” pasan solo si las marcas para incluirlas.':'Ninguna pieza de la lista se puede comprar en línea todavía: envíala a ventas y te la cotizamos.')+
  (m.cortado?' La lista es larga: el correo lleva solo los primeros renglones; usa “Copiar para Excel” y pégala en el correo.':'')+'</p>'+
  '<p class="msg mv-noimp" id="mv-msg" role="status"></p>';
}
function resultado(res){return res?cotizacion(res)+acciones(res):'';}
X.V.masiva=function(){
 if(ST.res&&ST.cat!==X.cat){ST.res=ST.txt.trim()?cotizar(ST.txt):null;ST.cat=X.cat;}
 return '<section class="sec pv mv" aria-labelledby="h-masiva"><div class="w g">'+X.migas([['Cotizaciones masivas']])+
 '<div class="sh mv-noimp"><h1 class="t h1" id="h-masiva" tabindex="-1" style="font-size:32px">Cotizaciones masivas</h1><p class="n">Precios más IVA. También puedes <a href="'+X.WA+'?text='+encodeURIComponent('Hola, quiero cotizar esta lista de piezas:')+'" target="_blank" rel="noopener">mandarnos la lista por WhatsApp</a>.</p></div>'+
 '<div class="sc mv-noimp"><form id="f-masiva" class="mv-f" novalidate><label for="mv-lista">Coloca una clave por renglón y te damos el resto. Si quieres, agrega la cantidad después de la clave.</label>'+
 '<textarea id="mv-lista" rows="10" spellcheck="false" autocomplete="off" aria-describedby="mv-ayuda mv-er" placeholder="6205-2RS, 4&#10;UCP205&#10;22214-E1-C3	2">'+esc(ST.txt)+'</textarea>'+
 '<p class="mv-ayuda" id="mv-ayuda">Puedes pegar dos columnas desde Excel: clave y cantidad. La cantidad va después de un tabulador, una coma, un punto y coma o un espacio; si no la pones, contamos 1. Hasta '+MAX+' renglones. También acepta medidas, por ejemplo 25x52x15.</p>'+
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

document.addEventListener('submit',function(ev){
 if(ev.target.id!=='f-masiva')return;ev.preventDefault();
 var ta=$('#mv-lista'),er=$('#mv-er');ST.txt=ta.value;
 if(!lineas(ST.txt).ls.length){ta.setAttribute('aria-invalid','true');er.textContent='Escribe al menos una clave.';ta.focus();return;}
 ta.removeAttribute('aria-invalid');er.textContent='';
 ST.res=cotizar(ST.txt);ST.cat=X.cat;pintaRes();
 var h=$('#h-mv-res');if(h){h.focus({preventScroll:true});h.scrollIntoView({block:'start'});}
 $('#mv-st').textContent=resumen(ST.res);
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
document.addEventListener('click',function(ev){
 var b=ev.target.closest('#mv-carrito,#mv-imprime,#mv-copia');if(!b||!ST.res)return;
 var msg=$('#mv-msg');
 if(b.id==='mv-imprime'){window.print();return;}
 if(b.id==='mv-copia'){copia(tsv(ST.res)).then(function(){msg.textContent='Copiamos la cotización. Pégala en Excel o en tu correo.';},function(){msg.textContent='No pudimos copiar desde este navegador. Usa “Imprimir o guardar PDF”.';});return;}
 var pz=0,ren=0,falt=[];
 ST.res.rows.forEach(function(R){
  if(!R.incl||R.id==null||!vendible(R.id))return;
  var n=X.agrega(R.id,R.q);pz+=n;if(n>0)ren++;
  if(n<R.q)falt.push(X.cat[R.id][0]+(n>0?': agregamos '+n:': ya tienes en tu carrito todas las piezas en existencia'));
 });
 msg.innerHTML=(pz?'Agregamos '+pz+(pz===1?' pieza':' piezas')+' de '+ren+(ren===1?' renglón':' renglones')+' a tu carrito. ':'No agregamos piezas. ')+
  (falt.length?esc('Por existencia: '+falt.join('; ')+'. '):'')+esc(X.envioCorto())+' <a href="#/carrito">Ver carrito</a>';
});
/* para imprimir solo la cotización (css/masiva.css) */
var pg=document.querySelector('.pg');
function marca(){if(pg)pg.classList.toggle('en-masiva',!!document.getElementById('h-masiva'));}
X.alPintar(marca);window.addEventListener('hashchange',marca);
X.masiva={cotizar:cotizar,renglon:renglon,desig:desig,tsv:tsv,correo:correo};
})();
