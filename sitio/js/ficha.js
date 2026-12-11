(function(){
'use strict';
/* Vista de ficha de producto (#/p/ID). Usa el núcleo expuesto en window.DICOM (js/app.js). */
var X=window.DICOM;if(!X)return;
var esc=X.esc,$m=X.$m,num=X.num;

function mm(n){return num(n)+' mm';}
/* la misma pieza en otras marcas: mismo grupo, mismas medidas y mismos datos de ficha; una por marca */
function equivalentes(p){
 if(!(p.d>0&&p.D>0&&p.B>0))return [];
 var CAT=X.cat,O=X.ix().ORD,r0=CAT[p.id],dk=(r0[10]||[]).slice().sort().join(','),ya={},out=[];ya[r0[1]]=1;
 for(var j=0;j<O.length&&out.length<8;j++){
  var i=O[j],r=CAT[i];
  if(ya[r[1]]||r[6]!==p.d||r[7]!==p.D||r[8]!==p.B||r[2]!==r0[2])continue;
  if((r[10]||[]).slice().sort().join(',')!==dk)continue;
  ya[r[1]]=1;out.push(i);
 }
 return out;
}
X.V.p=function(prm){
 var id=+prm.id,p=X.pieza(id);
 if(!p)return '<section class="sec pv" aria-labelledby="h-prod"><div class="w g">'+X.migas([['Pieza']])+'<div class="sh"><h1 class="t h1" id="h-prod" tabindex="-1" style="font-size:32px">Pieza no encontrada</h1></div><div class="sc"><div class="vacio"><p>Esta pieza ya no está en el catálogo en línea.</p><p>Búscala por número de parte o escríbenos: la cotizamos el mismo día hábil.</p><p><a class="lk" href="#buscar">Buscar una pieza</a></p></div></div></div></section>';
 var e=X.entrega(p,1),lg=X.logo(p.marca),mv=X.marcaVis(p.marca),otros=Math.max(0,p.total-p.cdmx),eq=equivalentes(p);
 var av=p.cot?'<div><dt>Entrega</dt><dd>Te confirmamos precio y tiempo de entrega el mismo día hábil.</dd></div>'
  :'<div><dt>Existencia</dt><dd><b class="'+(p.total>0?'ok':'')+'">'+(p.total>0?p.total+(p.total===1?' pieza':' piezas'):'Sin existencia por ahora')+'</b></dd></div>'+(p.cdmx>0?'<div><dt>En CDMX</dt><dd>'+p.cdmx+' · '+(e.t.indexOf('hoy')>0?'sale hoy si pagas antes de las 2 p.m.':'sale el siguiente día hábil')+'</dd></div>':'')+(otros>0?'<div><dt>Otras sucursales</dt><dd>'+otros+' · entrega en 2 a 3 días hábiles</dd></div>':'');
 var precio=p.cot?'<p class="pr cz">Se cotiza con un asesor</p>':'<p class="pr">'+$m(p.precio)+'<span>más IVA</span></p><p class="pr2">'+$m(X.r2(p.precio*(1+X.IVA)))+' con IVA · precio por pieza</p>';
 var compra=p.cot?'<div class="buy cz">'+X.cotiza(p)+'</div>'
  :e.k!=='ok'?'<div class="buy"><a class="bt" href="'+X.WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+mv+' '+p.parte)+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a></div>'
  :'<div class="buy"><div class="qty"><button type="button" data-q="-1" aria-label="Quitar una pieza">−</button><input type="number" inputmode="numeric" min="1" max="'+X.tope(id)+'" value="1" aria-label="Cantidad" id="pq"><button type="button" data-q="1" aria-label="Agregar una pieza">+</button></div><button type="button" class="bt" data-add="'+id+'" data-qty="#pq">Agregar al carrito</button></div><p class="msg" role="status" id="pmsg"></p>';
 var sp=[['Marca',esc(mv)],['Número de parte',esc(p.parte)],['Tipo',esc(p.tipo)]];
 if(p.otros.length)sp.push(['También se conoce como',esc(p.otros.join(', '))]);
 if(p.datos.length)sp.push(['Características','<ul class="dts">'+p.datos.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>']);
 if(p.d>0)sp.push(['Diámetro interior d',mm(p.d)]);
 if(p.D>0)sp.push(['Diámetro exterior D',mm(p.D)]);
 if(p.B>0)sp.push(['Ancho B',mm(p.B)]);
 if(p.kg>0)sp.push(['Peso aproximado',num(p.kg)+' kg']);
 return '<section class="sec pv" aria-labelledby="h-prod"><div class="w g">'+X.migas([[X.grupoNom(p.grupo),'#/buscar?t='+p.grupo],[p.parte]])+
 '<figure class="pf">'+X.fotoHtml(p,p.tipo+' '+mv)+'<figcaption><b>Fig. 1</b><span>Foto de referencia del tipo de pieza y su caja de marca.</span></figcaption></figure>'+
 '<div class="pi">'+(lg?'<img class="blg" src="'+lg+'" alt="'+esc(mv)+'">':'<p class="mk"><i aria-hidden="true" style="background:'+X.color(p.marca)+'"></i>'+esc(mv)+'</p>')+
 '<h1 class="h1" id="h-prod" tabindex="-1">'+esc(p.parte)+'</h1><p class="de">'+esc(X.desc(p))+'</p>'+precio+'<dl class="av">'+av+'</dl>'+compra+
 '<ul class="gar"><li>Envío gratis en esta pieza a todo México.</li><li>Factura CFDI 4.0 con tu pedido.</li><li>Pieza nueva, en su caja de marca.</li></ul></div>'+
 '<div class="ficha"><h2 class="t">Ficha técnica</h2><div><dl class="sp">'+sp.map(function(x){return '<div><dt>'+esc(x[0])+'</dt><dd>'+x[1]+'</dd></div>';}).join('')+'</dl></div></div>'+
 (eq.length?'<div class="ficha"><h2 class="t">La misma pieza en otras marcas</h2><div><table class="eq"><thead><tr><th>Marca</th><th>Número de parte</th><th>Entrega</th><th class="nr">Precio más IVA</th></tr></thead><tbody>'+eq.map(function(i){var x=X.pieza(i);return '<tr><td><b>'+esc(X.marcaVis(x.marca))+'</b></td><td><a href="#/p/'+i+'">'+esc(x.parte)+'</a></td><td>'+esc(X.entrega(x,1).t)+'</td><td class="nr">'+(x.cot?'Se cotiza':$m(x.precio))+'</td></tr>';}).join('')+'</tbody></table></div></div>':'')+
 '</div></section>';
};
document.addEventListener('click',function(ev){
 var b=ev.target.closest('[data-q]');if(!b)return;
 var i=X.$('#pq');if(i)i.value=Math.min(+i.max||999,Math.max(1,(parseInt(i.value,10)||1)+(+b.dataset.q)));
});
})();
