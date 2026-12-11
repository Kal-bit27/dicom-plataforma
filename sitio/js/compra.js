(function(){
'use strict';
/* Vistas de carrito, pago y gracias, con la validación y el envío del formulario de pago.
   Usa el núcleo expuesto en window.DICOM (js/app.js).
   Pago: con <meta name="dicom-api" content="https://…"> se crea el pedido en el servidor y se cobra en Mercado Pago;
   con el meta vacío (sin servidor todavía) el pedido se manda a ventas por correo o WhatsApp, sin cobro en línea. */
var X=window.DICOM;if(!X)return;
var esc=X.esc,$m=X.$m,$=X.$,$$=X.$$,cart=X.cart;
var COPIA='dist.ind.com@gmail.com';
function api(){var m=document.querySelector('meta[name="dicom-api"]');return m?String(m.getAttribute('content')||'').trim().replace(/\/+$/,''):'';}
function ss(k,v){try{if(v===undefined)return sessionStorage.getItem(k)||'';if(v===null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v);}catch(e){}return '';}
function pl(n,uno,varios){return n+' '+(n===1?uno:varios);}
function addable(i){var r=X.cat[i];return !!r&&!r[11]&&r[5]>0&&r[3]>0;}

/* ---------- carrito ---------- */
/* de dónde sale: la promesa de "sale hoy" solo vale para renglones con la cantidad completa en CDMX */
function salida(ks){
 var hoy=0,otra=0;ks.forEach(function(k){var p=X.pieza(k),q=cart[k].q;if(q<=p.cdmx)hoy+=q;else otra+=q;});
 if(!hoy)return '<p class="hoy"><span>'+(otra===1?'Su pieza viene de otra sucursal: tarda':'Sus piezas vienen de otra sucursal: tardan')+' 2 a 3 días hábiles en salir.</span></p>';
 return '<p class="hoy"><b data-cuenta></b>'+(otra?'<span>'+pl(hoy,'pieza sale','piezas salen')+' de CDMX; '+pl(otra,'tarda','tardan')+' 2 a 3 días hábiles porque '+(otra===1?'viene':'vienen')+' de otra sucursal.</span>':'')+'</p>';
}
/* "Suelen pedirse juntas": la misma medida en otra marca y lo más pedido del mismo grupo, con existencia y fuera del carrito */
function juntas(ks){
 var C=X.cat,en={},vis={},out=[];ks.forEach(function(k){en[k]=1;});
 function toma(i){if(out.length>=6||en[i]||vis[i]||!addable(i))return false;vis[i]=1;out.push(+i);return true;}
 ks.slice(0,5).forEach(function(k){
  var p=X.pieza(k),mk={},n=0;if(!p.d)return;mk[C[k][1]]=1;
  X.porMedida(p.d,p.D,p.B).some(function(i){if(!mk[C[i][1]]&&toma(i)){mk[C[i][1]]=1;n++;}return n>=2||out.length>=6;});
 });
 var gr={},top=(X.datos.top||[]).filter(function(i){return C[i];});ks.forEach(function(k){gr[X.pieza(k).grupo]=1;});
 top.forEach(function(i){if(gr[X.pieza(i).grupo])toma(i);});
 if(out.length<4){var O=X.ix().ORD;for(var j=0;j<O.length&&out.length<4&&C[O[j]][4]>0;j++){if(gr[X.pieza(O[j]).grupo])toma(O[j]);}}
 top.forEach(function(i){if(out.length<4)toma(i);});
 return out;
}
function compacta(i){
 var p=X.pieza(i),e=X.entrega(p,1);
 return '<li class="sj">'+X.fotoHtml(p)+'<div><p class="mk2">'+esc(X.marcaVis(p.marca))+'</p><h3><a href="#/p/'+i+'">'+esc(p.parte)+'</a></h3><p class="de">'+esc(X.desc(p))+'</p></div><p class="pr">'+$m(p.precio)+'<span>más IVA</span></p><p class="ex"'+X.sale(e)+'>'+esc(e.t)+'</p><button type="button" class="bt" data-add="'+i+'" data-car>Agregar<span class="vh">&nbsp;'+esc(X.marcaVis(p.marca)+' '+p.parte)+' al carrito</span></button></li>';
}
function agregaHtml(vacio){
 return '<div class="agr"><label for="q-agr">'+(vacio?'Busque una pieza':'Agregue otra pieza')+'</label><div class="agr-c"><input id="q-agr" type="search" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-controls="sug-agr" aria-autocomplete="list" aria-describedby="agr-h" placeholder="Número de parte, por ejemplo 6204"><div class="agr-l" id="sug-agr" role="listbox" aria-label="Piezas con existencia" hidden></div></div>'+
 '<p class="agr-h" id="agr-h">Elija con las flechas y Enter: la pieza entra directo a su carrito.</p><p class="agr-m" id="agr-m" role="status"></p></div>';
}
/* orden: piezas, resumen con el botón de pago, agregar otra pieza y sugerencias; en escritorio el resumen va a la derecha.
   En celular, una barra fija con el total y "Continuar al pago" mientras el botón del resumen no está a la vista. */
X.V.carrito=function(){
 var ks=Object.keys(cart);
 if(!ks.length)return '<section class="sec pv" aria-labelledby="h-car"><div class="w g">'+X.migas([['Carrito']])+'<div class="sh"><h1 class="t h1" id="h-car" tabindex="-1">Carrito</h1></div><div class="sc"><div class="vacio"><p>Su carrito está vacío.</p><p>Busque por número de parte o por medida y agregue las piezas que necesita.</p></div>'+agregaHtml(true)+'</div></div></section>';
 var sj=juntas(ks),t=X.totales();
 return '<section class="sec pv car" aria-labelledby="h-car"><div class="w g">'+X.migas([['Carrito']])+'<div class="sh"><h1 class="t h1" id="h-car" tabindex="-1">Carrito</h1><p class="n">Precios más IVA. Revise cantidades y tiempos de entrega antes de pagar.</p><a class="lk" href="#buscar">Seguir comprando</a></div>'+
 '<div class="main2">'+salida(ks)+'<ul class="cis">'+ks.map(function(k){var p=X.pieza(k),c=cart[k],e=X.entrega(p,c.q);return '<li class="ci">'+X.fotoHtml(p)+'<div><p class="mk2">'+esc(X.marcaVis(p.marca))+'</p><h3><a href="#/p/'+k+'">'+esc(p.parte)+'</a></h3><p class="ex"'+X.sale(e)+'>'+esc(e.t)+'</p></div><p class="im">'+$m(X.r2(p.precio*c.q))+'<small>'+$m(p.precio)+' c/u</small></p><div class="ac"><div class="qty sm"><button type="button" data-cq="-1" data-id="'+k+'" aria-label="Quitar una pieza de '+esc(p.parte)+'">−</button><input type="number" inputmode="numeric" min="1" max="'+X.tope(k)+'" value="'+c.q+'" data-cid="'+k+'" aria-label="Cantidad de '+esc(p.parte)+'"><button type="button" data-cq="1" data-id="'+k+'" aria-label="Agregar una pieza de '+esc(p.parte)+'">+</button></div><button type="button" class="lkb" data-del="'+k+'">Quitar<span class="vh"> '+esc(p.parte)+'</span></button></div></li>';}).join('')+'</ul></div>'+
 '<aside class="side" aria-label="Resumen del pedido"><h2>Resumen</h2>'+X.resumen('<a class="bt" id="car-pagar" href="#/pago">Continuar al pago</a><p class="nt">'+(api()?'Pago seguro con Mercado Pago. Puede comprar sin crear cuenta.':'Sin crear cuenta. Ventas confirma su pedido y le manda la liga de pago de Mercado Pago.')+'</p>')+'</aside>'+
 '<div class="main2 car-mas">'+agregaHtml(false)+
 (sj.length?'<section class="sjs" aria-labelledby="h-sj"><h2 id="h-sj">Suelen pedirse juntas</h2><ul>'+sj.map(compacta).join('')+'</ul></section>':'')+'</div>'+
 '<div class="barc" id="barc"><p><span>'+(t.env.k==='cotizar'?'Total sin envío':'Total')+'</span><b>'+$m(t.t)+'</b></p><a class="bt" href="#/pago">Continuar al pago</a></div></div></section>';
};
/* barra fija del carrito: visible mientras el botón del resumen no está a la vista (por encima de la barra) */
var obsBarra=null;
X.alPintar(function(){
 if(obsBarra){obsBarra.disconnect();obsBarra=null;}
 var bar=$('#barc'),bt=$('#car-pagar');if(!bar||!bt||!('IntersectionObserver' in window))return;
 obsBarra=new IntersectionObserver(function(es){bar.classList.toggle('on',!es[es.length-1].isIntersecting);},{rootMargin:'0px 0px -88px 0px'});
 obsBarra.observe(bt);
});

/* buscador "Agrega otra pieza": combobox con lista de hasta 6 piezas que se pueden comprar */
var asel=-1;
function opcionesAgr(q){var out=[];if(X.clave(q).length<2)return out;var ids=X.buscar(q);for(var j=0;j<ids.length&&out.length<6;j++)if(addable(ids[j]))out.push(ids[j]);return out;}
function cierraAgr(){var inp=$('#q-agr'),lb=$('#sug-agr');if(!lb)return;lb.hidden=true;lb.innerHTML='';inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant');asel=-1;}
function pintaAgr(){
 var inp=$('#q-agr'),lb=$('#sug-agr'),q=inp.value.trim(),ids=opcionesAgr(q);
 cierraAgr();
 if(!ids.length){if(X.clave(q).length>=3)$('#agr-m').textContent='No encontramos piezas con existencia con ese número.';return;}
 $('#agr-m').textContent='';
 lb.innerHTML=ids.map(function(i){var p=X.pieza(i);return '<div role="option" id="agr-'+i+'" aria-selected="false" data-agr="'+i+'"><span><b>'+esc(p.parte)+'</b> · '+esc(X.marcaVis(p.marca))+'<small>'+esc(X.entrega(p,1).t)+(cart[i]?' · ya está en su carrito':'')+'</small></span><i>'+$m(p.precio)+'</i></div>';}).join('');
 lb.hidden=false;inp.setAttribute('aria-expanded','true');
}
function marcaAgr(n){var os=$$('#sug-agr [role="option"]');if(!os.length)return;asel=(n+os.length)%os.length;os.forEach(function(o,i){o.setAttribute('aria-selected',i===asel);o.classList.toggle('on',i===asel);});$('#q-agr').setAttribute('aria-activedescendant',os[asel].id);os[asel].scrollIntoView({block:'nearest'});}
/* tras agregar: repinta, devuelve el foco a donde estaba y anuncia el cambio en el mensaje de estado */
function trasAgregar(id,n,foco){
 var p=X.pieza(id),nom=X.marcaVis(p.marca)+' '+p.parte;
 X.repinta();
 var f=foco();if(f)f.focus({preventScroll:true});
 var msg=n>0?'Agregó '+nom+'. Subtotal: '+$m(X.totales().s)+' más IVA. '+X.envioCorto():'Ya tiene en su carrito todas las piezas en existencia de '+nom+'.';
 setTimeout(function(){var m=$('#agr-m');if(m)m.textContent=msg;},80);
}
function agregaOpcion(id){var n=X.agrega(id,1);trasAgregar(id,n,function(){return $('#q-agr');});}
document.addEventListener('input',function(ev){if(ev.target.id==='q-agr')pintaAgr();});
document.addEventListener('keydown',function(ev){
 if(ev.target.id!=='q-agr')return;
 var lb=$('#sug-agr'),os=$$('[role="option"]',lb);
 if(ev.key==='Escape'){if(!lb.hidden){ev.preventDefault();cierraAgr();}return;}
 if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();if(lb.hidden)pintaAgr();marcaAgr(asel<0&&ev.key==='ArrowUp'?-1:asel+(ev.key==='ArrowDown'?1:-1));return;}
 if(ev.key==='Enter'){
  ev.preventDefault();if(lb.hidden||!os.length)return;
  if(asel>=0){agregaOpcion(+os[asel].dataset.agr);return;}
  var k=X.clave(ev.target.value),ex=os.filter(function(o){return X.clave(X.cat[o.dataset.agr][0])===k;});
  if(ex.length===1)agregaOpcion(+ex[0].dataset.agr);else marcaAgr(0);
 }
});
document.addEventListener('mousedown',function(ev){if(ev.target.closest('#sug-agr'))ev.preventDefault();});
document.addEventListener('focusout',function(ev){if(ev.target.id==='q-agr')setTimeout(function(){if(document.activeElement&&document.activeElement.id!=='q-agr')cierraAgr();},120);});

/* ---------- pago ---------- */
X.V.pago=function(){
 if(!Object.keys(cart).length){setTimeout(function(){location.replace('#/carrito');},0);return '';}
 var ks=Object.keys(cart),hay=ks.some(function(k){return cart[k].q<=X.pieza(k).cdmx;}),A=api();
 function f(id,l,o){o=o||{};return '<label class="fld '+(o.w||'')+'" for="'+id+'"><span>'+l+(o.opt?' <small style="display:inline">(opcional)</small>':'')+'</span><input id="'+id+'" name="'+id+'" type="'+(o.t||'text')+'"'+(o.im?' inputmode="'+o.im+'"':'')+(o.ac?' autocomplete="'+o.ac+'"':'')+(o.opt?'':' required')+(o.pat?' pattern="'+o.pat+'"':'')+(o.mx?' maxlength="'+o.mx+'"':'')+' aria-describedby="'+id+'-e">'+(o.h?'<small>'+o.h+'</small>':'')+'<small class="er" id="'+id+'-e" role="alert"></small></label>';}
 var edos='Aguascalientes,Baja California,Baja California Sur,Campeche,Chiapas,Chihuahua,Ciudad de México,Coahuila,Colima,Durango,Estado de México,Guanajuato,Guerrero,Hidalgo,Jalisco,Michoacán,Morelos,Nayarit,Nuevo León,Oaxaca,Puebla,Querétaro,Quintana Roo,San Luis Potosí,Sinaloa,Sonora,Tabasco,Tamaulipas,Tlaxcala,Veracruz,Yucatán,Zacatecas'.split(',');
 return '<section class="sec pv" aria-labelledby="h-pago"><div class="w g">'+X.migas([['Carrito','#/carrito'],['Pago']])+'<div class="sh"><h1 class="t h1" id="h-pago" tabindex="-1">Pago</h1><p class="n">'+(api()?'Sin crear cuenta: llene sus datos de contacto y de entrega, y pague en Mercado Pago.':'Sin crear cuenta: llene sus datos de contacto y de entrega. Ventas confirma la existencia y le manda la liga de pago de Mercado Pago.')+'</p><a class="lk" href="#/carrito">Volver al carrito</a></div>'+
 '<form class="main2" id="f-pago" novalidate>'+
 '<fieldset class="fs"><legend><span>1</span>Contacto</legend><p class="hint">A este correo y teléfono le enviamos la confirmación del pedido, la guía de envío y la factura. También le avisamos ahí si hay algún problema, una cancelación o una devolución.</p><div class="fg">'+f('correo','Correo electrónico',{t:'email',ac:'email',im:'email'})+f('tel','Teléfono a 10 dígitos',{t:'tel',ac:'tel-national',im:'tel'})+'</div></fieldset>'+
 '<fieldset class="fs"><legend><span>2</span>Entrega</legend><div class="fg">'+f('nombre','Nombre de quien recibe',{w:'w6',ac:'name'})+f('calle','Calle y número',{w:'w4',ac:'address-line1'})+f('cp','Código postal',{w:'w2',im:'numeric',pat:'[0-9]{5}',mx:5,ac:'postal-code'})+f('colonia','Colonia',{ac:'address-line2'})+f('ciudad','Ciudad o municipio',{ac:'address-level2'})+
 '<label class="fld" for="estado">Estado<select id="estado" name="estado" required autocomplete="address-level1" aria-describedby="estado-e"><option value="">Seleccione un estado</option>'+edos.map(function(x){return '<option>'+x+'</option>';}).join('')+'</select><small class="er" id="estado-e" role="alert"></small></label>'+f('ref','Referencias',{opt:1})+'</div></fieldset>'+
 '<fieldset class="fs"><legend><span>3</span>Factura</legend><label class="ck"><input type="checkbox" id="fact" aria-controls="fact-d" aria-expanded="false"><span>Necesito factura CFDI 4.0 a nombre de una empresa o persona</span></label><div class="fg" id="fact-d" hidden>'+f('rfc','RFC',{w:'w2',pat:'[A-Za-zÑñ&]{3,4}[0-9]{6}[A-Za-z0-9]{3}',mx:13})+f('razon','Nombre o razón social',{w:'w4',h:'Como aparece en su constancia de situación fiscal.'})+
 '<label class="fld" for="regimen">Régimen fiscal<select id="regimen" name="regimen"><option value="">Seleccione un régimen</option><option>601 General de Ley Personas Morales</option><option>603 Personas Morales con Fines no Lucrativos</option><option>605 Sueldos y Salarios</option><option>612 Personas Físicas con Actividades Empresariales y Profesionales</option><option>616 Sin obligaciones fiscales</option><option>621 Incorporación Fiscal</option><option>626 Régimen Simplificado de Confianza</option></select><small class="er" id="regimen-e" role="alert"></small></label>'+
 '<label class="fld" for="uso">Uso del CFDI<select id="uso" name="uso"><option>G03 Gastos en general</option><option>G01 Adquisición de mercancías</option><option>I04 Equipo de cómputo y accesorios</option><option>I01 Construcciones</option><option>S01 Sin efectos fiscales</option></select></label>'+f('cpf','Código postal fiscal',{w:'w2',im:'numeric',pat:'[0-9]{5}',mx:5})+'</div><p class="hint" style="margin:8px 0 0">Si no la solicita, emitimos la factura a público en general.</p></fieldset>'+
 '<fieldset class="fs"><legend><span>4</span>Forma de pago</legend><p class="hint">El cobro lo procesa Mercado Pago. DICOM no ve ni guarda los datos de su tarjeta.</p><label class="op"><input type="radio" name="fp" value="tarjeta" checked><span><b>Tarjeta de crédito o débito</b><small>Visa, Mastercard y American Express.</small></span></label><label class="op"><input type="radio" name="fp" value="spei"><span><b>Transferencia SPEI</b><small>Recibirá la CLABE al confirmar. El pedido se libera al acreditarse el pago.</small></span></label><label class="op"><input type="radio" name="fp" value="efectivo"><span><b>Efectivo</b><small>Pago en tiendas de conveniencia con una ficha de Mercado Pago.</small></span></label>'+
 '<label class="ck" style="margin-top:16px"><input type="checkbox" id="acepto" required aria-describedby="acepto-e"><span>Leí y acepto el <a href="#/privacidad" target="_blank">aviso de privacidad</a>.</span></label><small class="er" id="acepto-e" role="alert" style="color:#A4261D;font-size:13px"></small></fieldset></form>'+
 '<aside class="side" aria-label="Resumen del pedido"><h2>Su pedido</h2>'+ks.map(function(k){var p=X.pieza(k),c=cart[k];return '<p class="si"><span>'+c.q+' × '+esc(p.parte)+'</span><span>'+$m(X.r2(p.precio*c.q))+'</span><small>'+esc(X.marcaVis(p.marca))+' · <span'+X.sale(X.entrega(p,c.q))+'>'+esc(X.entrega(p,c.q).t)+'</span></small></p>';}).join('')+
 (hay?'<p class="hoy sm"><b data-cuenta></b></p>':'')+
 X.resumen((A?'':'<p class="avs">Todavía no cobramos en línea. Su pedido llega a ventas por correo; confirmamos la existencia y le mandamos la liga de pago de Mercado Pago.</p>')+
  '<div class="avp" id="pago-av" role="alert"></div>'+
  (A?'<button type="submit" form="f-pago" class="bt">Pagar con Mercado Pago</button><p class="nt">Le llevamos a Mercado Pago para pagar y regresa aquí con su confirmación.</p>'
    :'<button type="submit" form="f-pago" class="bt" value="correo">Enviar pedido a ventas</button><button type="submit" form="f-pago" class="lkb wab" value="wa">Enviar por WhatsApp</button><p class="nt">Se abre su correo con el pedido listo para enviar a ventas.</p>'))+'</aside></div></section>';
};

/* ---------- gracias: regreso de Mercado Pago (aprobado, pendiente, rechazado) o pedido enviado a ventas ---------- */
function mailto(txt){return 'mailto:'+X.CORREO+'?cc='+COPIA+'&subject='+encodeURIComponent('Pedido DICOM')+'&body='+encodeURIComponent(txt.replace(/\r?\n/g,'\r\n'));}
function waUrl(txt){return X.WA+'?text='+encodeURIComponent(txt);}
/* folio con la forma que da el servidor; cualquier otro texto de la dirección se descarta */
function folioOk(f){return /^D-[2-9A-HJKMNP-Z]{8}$/.test(f||'');}
/* el pedido en texto y el correo se leen una vez y se borran de sessionStorage (llevan datos personales);
   quedan en memoria para repintar esta vista en la misma visita. Al recargar, la vista sigue sin ellos. */
var grac={txt:'',c:''};
X.V.gracias=function(p){
 var t0=ss('dicom-pedido-txt'),c0=ss('dicom-correo');
 if(t0)grac.txt=t0;if(c0)grac.c=c0;ss('dicom-pedido-txt',null);ss('dicom-correo',null);
 /* f: solo el folio que guardamos al crear el pedido en esta ventana (con o sin él en la dirección); uno ajeno se trata como si no hubiera folio */
 var est=/^(aprobado|pendiente|rechazado|enviado)$/.test(p.estado||'')?p.estado:'',sf=ss('dicom-folio'),
  f=folioOk(sf)&&(!p.f||p.f===sf)?sf:'',c=grac.c,ped=f?'<p><b>Pedido '+esc(f)+'</b></p>':'',
  acc='<a class="lk" href="'+X.WA+'" target="_blank" rel="noopener">Dudas por WhatsApp</a>',h1,cuerpo;
 var a=function(t){return '<a class="bt" href="'+t[0]+'">'+t[1]+'</a>';};
 if(est==='enviado'){
  var txt=grac.txt;
  h1='Falta un paso: envíe su pedido.';
  cuerpo=txt?'<p>Abrimos su correo con el pedido listo para Ventas DICOM. Revíselo y envíelo; si no se abrió, use uno de estos botones.</p><p class="acc"><a class="bt" id="env-correo" href="'+esc(mailto(txt))+'">Enviar por correo</a><a class="lk" href="'+esc(waUrl(txt))+'" target="_blank" rel="noopener">Enviar por WhatsApp</a></p>'+
   '<h2 class="ok2">Qué sigue</h2><p>Ventas confirma que haya existencia de cada pieza y le manda la liga de pago de Mercado Pago'+(c?' a <b>'+esc(c)+'</b>':' a su correo')+', el mismo día hábil. El pedido se aparta al acreditarse el pago.</p><p>Su carrito sigue guardado en este navegador por si desea cambiar algo.</p>'
   :'<p>No encontramos el pedido en esta ventana. Regrese al carrito para enviarlo de nuevo.</p><p class="acc">'+a(['#/carrito','Ir al carrito'])+'</p>';
  if(txt)cuerpo+='<p class="acc">'+a(['#/','Volver al inicio'])+acc+'</p>';
 }else if(est==='aprobado'&&api()&&p.f&&f){
  /* solo con el folio que guardamos al crear el pedido en esta ventana: la dirección sola no prueba el pago */
  X.vaciar();ss('dicom-folio',null);
  h1='Pago aprobado. Gracias por su compra.';
  cuerpo=ped+'<p>Mercado Pago confirmó su pago. Le enviamos la confirmación'+(c?' a <b>'+esc(c)+'</b>':' a su correo')+' y, cuando salga el paquete, la guía para rastrearlo.</p><p>Si pagó antes de las 2 p.m. en día hábil y las piezas están en CDMX, salen hoy.</p><p class="acc">'+a(['#/','Volver al inicio'])+acc+'</p>';
 }else if(est==='aprobado'){
  h1='Gracias. Estamos confirmando su pago.';
  cuerpo='<p>Si ya pagó, le llegará la confirmación por correo en cuanto Mercado Pago acredite el pago, con la guía para rastrear su paquete cuando salga.</p><p>Si no le llega en un día hábil, escríbanos con su folio y lo revisamos.</p><p class="acc">'+a(['#/','Volver al inicio'])+acc+'</p>';
 }else if(est==='pendiente'){
  h1='Su pago está pendiente.';
  cuerpo=ped+'<p>Mercado Pago todavía no acredita el pago. Si eligió transferencia o efectivo, el pedido se libera en cuanto se acredite; le avisamos'+(c?' a <b>'+esc(c)+'</b>':' por correo')+'.</p><p>No hace falta que vuelva a pedir: su pedido ya está registrado.</p><p class="acc">'+a(['#/','Volver al inicio'])+acc+'</p>';
 }else if(est==='rechazado'&&!(api()&&f)){
  h1='No pudimos confirmar este pago.';
  cuerpo='<p>Si intentó pagar un pedido, escríbanos con su folio y lo revisamos con usted.</p><p class="acc"><a class="lk" href="mailto:'+X.CORREO+'">'+X.CORREO+'</a>'+acc+'</p>';
 }else if(est==='rechazado'){
  h1='No se completó el pago.';
  cuerpo=ped+'<p>Mercado Pago no aprobó el cobro. No se le cobró nada y su carrito sigue intacto. Puede intentar con otra tarjeta o con otra forma de pago.</p><div class="avp" id="grac-av" role="alert"></div><p class="acc">'+
   '<button type="button" class="bt" data-repagar="'+esc(f)+'">Reintentar el pago</button><a class="lk" href="#/carrito">Revisar el carrito</a>'+acc+'</p>';
 }else{
  h1='Recibimos su pedido.';
  cuerpo=ped+'<p>Le escribimos'+(c?' a <b>'+esc(c)+'</b>':' a su correo')+' para confirmarlo.</p><p class="acc">'+a(['#/','Volver al inicio'])+acc+'</p>';
 }
 return '<section class="sec pv" aria-labelledby="h-ok"><div class="w g">'+X.migas([['Su pedido']])+'<div class="ok1 ok-'+(est||'x')+'"><h1 class="h1" id="h-ok" tabindex="-1">'+esc(h1)+'</h1>'+cuerpo+'</div></div></section>';
};

/* ---------- eventos del carrito y del pago ---------- */
document.addEventListener('click',function(ev){
 var b=ev.target.closest('[data-cq]');if(b){var c=cart[b.dataset.id];if(!c)return;c.q=Math.min(X.tope(b.dataset.id),Math.max(1,c.q+(+b.dataset.cq)));X.guardar();X.repinta();var nb=$('[data-cq="'+b.dataset.cq+'"][data-id="'+b.dataset.id+'"]');if(nb)nb.focus({preventScroll:true});return;}
 b=ev.target.closest('[data-del]');if(b){delete cart[b.dataset.del];X.guardar();X.repinta();var h1=$('#v-app h1');if(h1)h1.focus({preventScroll:true});return;}
 /* "Suelen pedirse juntas": js/app.js ya la agregó (data-add); aquí se repinta y el foco pasa a la tarjeta que ocupa su lugar */
 b=ev.target.closest('[data-add][data-car]');if(b){var id=+b.dataset.add,ix=$$('.sjs [data-add]').indexOf(b),n=X.cart[id]?1:0;
  trasAgregar(id,n,function(){var bs=$$('.sjs [data-add]');return bs[Math.min(ix,bs.length-1)]||$('#q-agr');});return;}
 b=ev.target.closest('[data-agr]');if(b){agregaOpcion(+b.dataset.agr);return;}
 b=ev.target.closest('[data-repagar]');if(b){repagar(b);return;}
});
document.addEventListener('change',function(ev){
 var t=ev.target;
 if(t.dataset&&t.dataset.cid){var c=cart[t.dataset.cid];if(!c)return;c.q=Math.min(X.tope(t.dataset.cid),Math.max(1,parseInt(t.value,10)||1));X.guardar();X.repinta();var ni=$('[data-cid="'+t.dataset.cid+'"]');if(ni)ni.focus({preventScroll:true});}
 if(t.id==='fact'){var d=$('#fact-d');d.hidden=!t.checked;t.setAttribute('aria-expanded',t.checked);['rfc','razon','regimen','cpf'].forEach(function(n){$('#'+n).required=t.checked;});}
});

/* datos del formulario con la forma del contrato de /api/pedidos (sin precios: el servidor los calcula) */
function tel10(s){return s.replace(/\D/g,'').replace(/^52(?=\d{10}$)/,'');}
function val(id){var e=$('#'+id);return e?e.value.trim():'';}
function pedido(){
 var fac=$('#fact').checked;
 return {cliente:{nombre:val('nombre'),correo:val('correo'),telefono:tel10(val('tel'))},
  direccion:{calle:val('calle'),colonia:val('colonia'),ciudad:val('ciudad'),estado:val('estado'),codigo_postal:val('cp'),referencias:val('ref')},
  factura:fac?{rfc:val('rfc').toUpperCase(),razon_social:val('razon'),regimen:val('regimen'),uso_cfdi:val('uso'),codigo_postal:val('cpf')}:null,
  renglones:Object.keys(cart).map(function(k){var r=X.cat[k];return {numero_de_parte:r[0],marca:X.marcas[r[1]],cantidad:cart[k].q};})};
}
/* el mismo pedido en texto, para el correo o WhatsApp a ventas */
function texto(d){
 var t=X.totales(),e=t.env,L=['Hola, quiero hacer este pedido desde la tienda en línea de DICOM.','','PIEZAS'];
 Object.keys(cart).forEach(function(k){var p=X.pieza(k),q=cart[k].q;L.push(q+' × '+X.marcaVis(p.marca)+' '+p.parte+' · '+$m(p.precio)+' c/u · '+$m(X.r2(p.precio*q))+' · '+(q<=p.cdmx?'en CDMX':'de otra sucursal'));});
 L.push('','Subtotal: '+$m(t.s),'Envío: '+(e.k==='cotizar'?'por cotizar':e.costo?$m(e.costo)+' (IVA incluido)':'gratis'),'IVA 16 %: '+$m(t.i),(e.k==='cotizar'?'Total sin envío: ':'Total: ')+$m(t.t)+' MXN');
 L.push('','CONTACTO','Nombre: '+d.cliente.nombre,'Correo: '+d.cliente.correo,'Teléfono: '+d.cliente.telefono);
 var r=d.direccion;L.push('','ENTREGA','Calle y número: '+r.calle,'Colonia: '+r.colonia,'Código postal: '+r.codigo_postal,'Ciudad o municipio: '+r.ciudad,'Estado: '+r.estado);if(r.referencias)L.push('Referencias: '+r.referencias);
 var f=d.factura;L.push('','FACTURA');if(f)L.push('RFC: '+f.rfc,'Nombre o razón social: '+f.razon_social,'Régimen fiscal: '+val('regimen'),'Uso del CFDI: '+val('uso'),'Código postal fiscal: '+f.codigo_postal);else L.push('No la necesito (público en general).');
 var fp=$('input[name="fp"]:checked');if(fp)L.push('','Forma de pago preferida: '+fp.closest('label').querySelector('b').textContent);
 return L.join('\n');
}

/* conexión con el servidor */
function post(ruta,cuerpo){
 return fetch(api()+ruta,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cuerpo)}).then(function(r){
  return r.json().catch(function(){return {};}).then(function(d){if(!r.ok){var e=new Error(d&&d.error||'');e.status=r.status;e.datos=d||{};throw e;}return d;});
 });
}
/* solo se sale a Mercado Pago: https y uno de sus dominios exactos */
var MP=['www.mercadopago.com.mx','sandbox.mercadopago.com.mx','www.mercadopago.com','sandbox.mercadopago.com'];
function ligaMP(u){try{var x=new URL(u);return x.protocol==='https:'&&MP.indexOf(x.hostname)>=0?x.href:'';}catch(e){return '';}}
function aPago(folio){
 return post('/api/pagos/crear',{folio:folio}).then(function(d){var u=typeof d.urlPago==='string'?ligaMP(d.urlPago):'';if(!u)throw new Error('Respuesta sin liga de pago');location.assign(u);});
}
function mensajeError(e){
 if(e.status===409&&e.datos&&Array.isArray(e.datos.renglones)&&e.datos.renglones.length){
  return '<p>Mientras llenaba sus datos cambió la existencia de:</p><ul>'+e.datos.renglones.map(function(r){var n=+r.disponible||0,m=r.motivo==='NO_EXISTE'?'ya no está en el catálogo en línea':r.motivo==='SOLO_COTIZAR'?'ahora se cotiza con un asesor':n>0?'solo quedan '+n:'ya no hay existencia';return '<li><b>'+esc((r.marca?X.marcaVis(r.marca)+' ':'')+(r.numero_de_parte||''))+'</b>: '+esc(m)+'</li>';}).join('')+'</ul><p><a href="#/carrito">Ajuste su carrito</a> e intente de nuevo.</p>';
 }
 if(!e.status)return '<p>No pudimos conectar con la tienda. Revise su conexión e intente de nuevo.</p>';
 return '<p>'+esc(e.message||'No pudimos preparar su pago.')+'</p>';
}
var previo=null,enCurso=false;
function pagaConServidor(bt){
 var d=pedido(),firma=JSON.stringify(d),av=$('#pago-av'),txt=bt.textContent;
 enCurso=true;bt.disabled=true;bt.setAttribute('aria-busy','true');bt.textContent='Preparando su pago…';av.innerHTML='';
 ss('dicom-correo',d.cliente.correo);
 var listo=previo&&previo.firma===firma?Promise.resolve(previo.folio):post('/api/pedidos',d).then(function(r){
  if(!r||!r.folio)throw new Error('El servidor no regresó el folio del pedido.');
  previo={firma:firma,folio:String(r.folio)};ss('dicom-folio',previo.folio);return previo.folio;});
 listo.then(aPago).catch(function(e){
  enCurso=false;bt.disabled=false;bt.removeAttribute('aria-busy');bt.textContent=txt;
  av.innerHTML='<div>'+mensajeError(e)+'<p>Sus datos y su carrito siguen aquí.</p><button type="submit" form="f-pago" class="lkb">Reintentar</button></div>';
 });
}
function repagar(b){
 var av=$('#grac-av'),txt=b.textContent;b.disabled=true;b.textContent='Preparando su pago…';av.innerHTML='';
 aPago(b.dataset.repagar).catch(function(e){b.disabled=false;b.textContent=txt;av.innerHTML='<div>'+mensajeError(e)+'</div>';});
}
function enviaAVentas(via){
 var d=pedido(),txt=texto(d);
 ss('dicom-correo',d.cliente.correo);ss('dicom-pedido-txt',txt);
 if(via==='wa')window.open(waUrl(txt),'_blank','noopener');
 location.replace('#/gracias?estado=enviado');
 if(via!=='wa'){var a=document.createElement('a');a.href=mailto(txt);a.click();}
}

var MSG={correo:'Escriba un correo válido, por ejemplo nombre@empresa.com.',tel:'Escriba un teléfono de 10 dígitos.',cp:'El código postal tiene 5 dígitos.',cpf:'El código postal tiene 5 dígitos.',rfc:'Revise el RFC: 12 o 13 caracteres.',estado:'Seleccione un estado.',regimen:'Seleccione un régimen fiscal.',acepto:'Acepte el aviso de privacidad para continuar.'};
document.addEventListener('submit',function(ev){
 var f=ev.target;if(f.id!=='f-pago')return;ev.preventDefault();
 if(enCurso)return;
 var mal=null;$$('input,select',f).forEach(function(i){var e=$('#'+i.id+'-e');if(!e)return;var ok=i.closest('[hidden]')||i.checkValidity();if(ok&&i.id==='tel'){ok=tel10(i.value).length===10;}i.setAttribute('aria-invalid',!ok);e.textContent=ok?'':(i.validity.valueMissing&&!i.value.trim()&&i.type!=='checkbox'&&i.tagName!=='SELECT'?'Este dato es necesario.':(MSG[i.id]||'Revise este dato.'));if(!ok&&!mal)mal=i;});
 if(mal){mal.focus();return;}
 if(api())pagaConServidor($('button.bt[form="f-pago"]'));
 else enviaAVentas(ev.submitter&&ev.submitter.value);
},true);
})();
