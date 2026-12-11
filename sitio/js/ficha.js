(function(){
'use strict';
/* Vista de ficha de producto (#/p/ID). Usa el núcleo expuesto en window.DICOM (js/app.js).
   Estilos propios en css/ficha.css. */
var X=window.DICOM;if(!X)return;
var esc=X.esc,$m=X.$m,num=X.num;
var quieto=window.matchMedia('(prefers-reduced-motion: reduce)');

function mm(n){return num(n)+' mm';}

/* ---------- piezas relacionadas ----------
   Un solo recorrido del catálogo. El orden de preferencia es el de los listados (ORD): con existencia
   en CDMX primero, luego otras sucursales, y dentro de cada nivel el índice; se calcula igual que ORD
   sin depender de que el índice de búsqueda ya esté construido. */
var AUX=null;
function aux(){
 var D=X.datos;if(AUX&&AUX.d===D)return AUX;
 var tg=(D.tipos||[]).map(function(t){return t[0];});
 /* peso de cada dato de ficha al comparar piezas: lo que cambia la pieza pesa más que la jaula */
 var pw=(D.datos||[]).map(function(s){return /sello|tapa|cónico|hilera|agujero de|inoxidable|termopl/i.test(s)?4:/juego|precisión/i.test(s)?2:1;});
 /* datos que cambian la pieza (sellos o tapas, inoxidable, agujero cónico, hileras, caja termoplástica);
    "Sencilla" es la hilera por omisión y no cuenta. Juego interno, precisión y jaula pueden diferir. */
 var vr=(D.datos||[]).map(function(s){return /sello|tapa|inoxidable|cónico|hilera|termoplástica/i.test(s);});
 AUX={d:D,tg:tg,pw:pw,vr:vr};return AUX;
}
function varClave(dk,vr){return (dk||[]).filter(function(i){return vr[i];}).sort(function(a,b){return a-b;}).join(',');}
function textoVariante(dk,vr,D,grupo){
 var t=(dk||[]).filter(function(i){return vr[i];}).map(function(i){var s=D.datos[i];return s.charAt(0).toLowerCase()+s.slice(1);});
 if(!t.length)return (grupo==='bolas'||grupo==='oscilantes'||grupo==='angular')?'abierto, sin sellos ni tapas':'';
 return t.join(', ');
}
function dif(a,b,pw){
 var s=0,i;a=a||[];b=b||[];
 for(i=0;i<a.length;i++)if(b.indexOf(a[i])<0)s+=pw[a[i]]||1;
 for(i=0;i<b.length;i++)if(a.indexOf(b[i])<0)s+=pw[b[i]]||1;
 return s;
}
/* número base: letras iniciales y primer número (con sus medidas tipo 042X60X10), p. ej. UCP205, B58, GE35 */
function base(parte){var m=/^[A-Z]*\d+(?:[X\/.]\d+)*/.exec(String(parte).toUpperCase().replace(/[\s-]/g,''));return m&&m[0].length>=3?m[0]:'';}
function parecido(a,b){
 var n=Math.min(a.length,b.length),i=0,j=0;
 while(i<n&&a.charCodeAt(i)===b.charCodeAt(i))i++;
 while(j<n-i&&a.charCodeAt(a.length-1-j)===b.charCodeAt(b.length-1-j))j++;
 return i+j-Math.abs(a.length-b.length)*0.5;
}
function numero(k){var m=/\d+/.exec(k);return m?+m[0]:-1;}
function nivel(r){return r[4]>0?0:r[5]>0?1:2;}

function relacionadas(id){
 var t0=(window.performance||Date).now();
 var CAT=X.cat,r0=CAT[id],A=aux(),tg=A.tg,pw=A.pw;
 if(!r0)return {eq:[],sim:[],ms:0,modo:''};
 var g0=tg[r0[2]],m0=r0[1],ti0=r0[2],d0=r0[6]||0,D0=r0[7]||0,B0=r0[8]||0,dk0=r0[10]||[],vk0=varClave(dk0,A.vr);
 var lleno=d0>0&&D0>0&&B0>0,b0=lleno?'':base(r0[0]),modo=lleno?'medida':b0?'base':'';
 var k0=X.clave(r0[0]),n0=numero(k0);
 var porMarca={},sim=[],TOP=12;
 for(var i=0;i<CAT.length;i++){
  if(i===id)continue;
  var r=CAT[i];if(tg[r[2]]!==g0)continue;
  var tier=nivel(r);
  if(r[1]!==m0){
   /* la misma pieza en otra marca */
   if(!modo||r[2]!==ti0||(tier===2&&!r[11])||varClave(r[10],A.vr)!==vk0)continue;
   if(modo==='medida'){if(!(Math.abs((r[6]||0)-d0)<0.01&&Math.abs((r[7]||0)-D0)<0.01&&Math.abs((r[8]||0)-B0)<=0.3001))continue;}
   else{if((d0>0&&Math.abs((r[6]||0)-d0)>=0.01)||base(r[0])!==b0)continue;}
   var df=dif(dk0,r[10],pw),act=porMarca[r[1]];
   if(!act||df<act.df||(df===act.df&&tier<act.t))porMarca[r[1]]={i:i,df:df,t:tier};
  }else{
   /* similares de la misma marca: con existencia y con precio */
   if(r[11]||!(r[5]>0))continue;
   var k=X.clave(r[0]),s=parecido(k0,k)-dif(dk0,r[10],pw)*0.75+(r[2]===ti0?4:0);
   var n=numero(k);if(n0>0&&n>0)s+=3-Math.min(3,Math.abs(n-n0)/n0*10);
   if(lleno&&Math.abs((r[6]||0)-d0)<0.01&&Math.abs((r[7]||0)-D0)<0.01&&Math.abs((r[8]||0)-B0)<=0.3001)s+=6;
   else if(!lleno&&d0>0&&Math.abs((r[6]||0)-d0)<0.01)s+=2;
   if(sim.length<TOP||s>sim[sim.length-1].s||(s===sim[sim.length-1].s&&tier<sim[sim.length-1].t)){
    var c={i:i,s:s,t:tier},p=sim.length;
    while(p>0&&(sim[p-1].s<s||(sim[p-1].s===s&&sim[p-1].t>tier)))p--;
    sim.splice(p,0,c);if(sim.length>TOP)sim.pop();
   }
  }
 }
 /* exactas (o que solo cambian en la jaula) primero; luego por existencia */
 var eq=Object.keys(porMarca).map(function(k){return porMarca[k];}).sort(function(a,b){return (a.df>1)-(b.df>1)||a.t-b.t||a.i-b.i;}).slice(0,TOP).map(function(x){return x.i;});
 var ya={};eq.forEach(function(i){ya[i]=1;});ya[id]=1;
 var ms=(window.performance||Date).now()-t0;
 return {eq:eq,sim:sim.map(function(x){return x.i;}).filter(function(i){return !ya[i];}),ms:ms,modo:modo,base:b0,variante:textoVariante(dk0,A.vr,X.datos,g0)};
}

/* ---------- fotos de la pieza ---------- */
function variante(p){
 var g=p.grupo,dt=p.datos.join(' | '),k=X.clave(p.parte);
 if(g==='bolas'){
  if(/Sello de hule en un lado|Tapa metálica en un lado/.test(dt))return null;
  if(/Sellos de hule/.test(dt))return ['img/var-bolas-2rs.webp','con sellos de hule'];
  if(/Tapas metálicas/.test(dt))return ['img/var-bolas-2z.webp','con tapas metálicas'];
  if(/2RS|DDU|LLU|2RZ/.test(k))return ['img/var-bolas-2rs.webp','con sellos de hule'];
  if(/ZZ|2Z/.test(k))return ['img/var-bolas-2z.webp','con tapas metálicas'];
  return ['img/var-bolas-abierto.webp','abierto'];
 }
 if(g==='oscilantes')return ['img/var-bolas-autoalineable.webp','autoalineable'];
 if(g==='angular')return ['img/var-bolas-contacto.webp','de contacto angular'];
 if(g==='cilindricos'){
  if(/latón/.test(dt))return ['img/var-cil-laton.webp','con jaula de latón'];
  if(/poliamida/.test(dt))return ['img/var-cil-poliamida.webp','con jaula de poliamida'];
  return ['img/var-cil-acero.webp','con jaula de acero'];
 }
 if(g==='conicos'){
  if(/Cuádruple/.test(dt))return ['img/var-conico-par.webp','de varias hileras'];
  if(/Doble hilera/.test(dt))return ['img/var-conico-tdo.webp','de dos hileras'];
  return ['img/var-conico-sencillo.webp','cono y taza'];
 }
 if(g==='esfericos'){
  if(/latón/.test(dt))return ['img/var-esf-laton.webp','con jaula de latón'];
  return ['img/var-esf-acero.webp','con jaula de acero'];
 }
 if(g==='agujas'&&!/sueltas|Pista/.test(p.tipo))return ['img/var-agujas.webp','de agujas'];
 return null;
}
var PIE1='Foto de referencia del tipo de pieza',PIE2=PIE1;
function galeria(p,mv){
 var fs=[],vistas={},v=variante(p),fi=X.fotoInfo?X.fotoInfo(p):null,sola=X.fotoSola?X.fotoSola(p):null,cj=X.cajaDe?X.cajaDe(p):null;
 var propia=!!(sola&&sola.propia),lg=X.logo(p.marca);
 function img(src,alt){return '<img src="'+src+'" alt="'+esc(alt)+'" width="720" height="720" decoding="async">';}
 function mete(src,h,pie,alt){if(!src||vistas[src])return;vistas[src]=1;fs.push({h:h,pie:pie,alt:alt});}
 /* 1. la caja de la marca con la pieza enfrente (o la foto propia de la pieza) */
 if(fi){
  var conCaja=!!(fi.caja||fi.cj);
  mete(fi.src+(fi.cj?'|'+fi.cj:''),X.fotoHtml(p,p.tipo+' '+mv),propia?'Foto del producto':conCaja?(sola||fi.src!==cj?'Empaque de '+mv+' con la pieza. Foto de referencia':'Empaque de '+mv):PIE1,conCaja?(sola||fi.src!==cj?'Caja de marca con la pieza':'Caja de '+mv):p.tipo);
 }
 /* 2. la pieza sola */
 if(sola&&!propia&&fi&&(fi.caja||fi.cj))mete(sola.src,img(sola.src,p.tipo+', foto de referencia'),PIE1,p.tipo);
 /* 3. la variante (tapas, jaula, hileras) */
 if(v&&!(X.esCandado&&X.esCandado(p)))mete(v[0],img(v[0],p.tipo+' '+v[1]+', foto de referencia'),PIE2,p.tipo+' '+v[1]);
 if(!fs.length)mete('sin',X.fotoHtml(p,p.tipo+' '+mv),PIE1,p.tipo);
 /* 4. la caja sola, el logotipo de la marca y el de DICOM, hasta juntar tres */
 if(cj&&fs.length<3)mete(cj,img(cj,'Caja de '+mv),'Empaque de '+mv,'Caja de '+mv);
 if(lg&&fs.length<3)mete(lg,'<img class="gal-lg" src="'+lg+'" alt="'+esc('Logotipo de '+mv)+'" decoding="async">','Marca '+mv,'Logotipo de '+mv);
 if(fs.length<3)mete('img/ml-dicom-autorizados.webp',img('img/ml-dicom-autorizados.webp','DICOM, distribuidores autorizados'),'DICOM, distribuidores autorizados','DICOM');
 if(fs.length<3)mete('tx:'+mv,'<span class="gal-tx">'+esc(mv)+'</span>','Marca '+mv,'Marca '+mv);
 var f1=fs.length?fs[0].h:X.fotoHtml(p,p.tipo+' '+mv);
 if(!fs.length)return '<figure class="pf">'+f1+'<figcaption><b>Fig. 1</b><span>'+PIE1+'</span></figcaption></figure>';
 if(fs.length===1)return '<figure class="pf">'+fs[0].h+'<figcaption><b>Fig. 1</b><span>'+fs[0].pie+'</span></figcaption></figure>';
 return '<figure class="pf gal" role="region" aria-roledescription="carrusel" aria-label="Fotos de '+esc(p.parte)+'">'+
  '<div class="gal-v">'+fs.map(function(f,k){return '<div class="gal-s'+(k?'':' on')+'" role="group" aria-roledescription="foto" aria-label="'+(k+1)+' de '+fs.length+'"'+(k?' aria-hidden="true"':'')+' data-pie="'+esc(f.pie)+'">'+f.h+'</div>';}).join('')+'</div>'+
  '<div class="gal-k"><div class="gal-t" role="group" aria-label="Elegir foto">'+fs.map(function(f,k){return '<button type="button" class="gal-m" data-k="'+k+'"'+(k?'':' aria-current="true"')+' aria-label="Foto '+(k+1)+': '+esc(f.alt)+'">'+f.h.replace(/ alt="[^"]*"/,' alt=""')+'</button>';}).join('')+'</div>'+
  boton('gal-pa')+'</div>'+
  '<figcaption><b>Fig. 1</b><span class="gal-c">'+fs[0].pie+'</span></figcaption></figure>';
}
function boton(c){return '<button type="button" class="pa fx-pa '+c+'"><svg class="i-pa" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" fill="currentColor"><rect x="2" y="1" width="3" height="10"></rect><rect x="7" y="1" width="3" height="10"></rect></svg><svg class="i-re" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" fill="currentColor"><path d="M2.5 1v10l8-5z"></path></svg><span>Pausar</span></button>';}
var FL='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"><path d="M19 12H5M11 6l-6 6 6 6"></path></svg>',
    FR='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square"><path d="M5 12h14M13 6l6 6-6 6"></path></svg>';
function carrusel(hid,titulo,nota,ids){
 if(!ids.length)return '';
 return '<section class="fcr" role="region" aria-roledescription="carrusel" aria-labelledby="'+hid+'">'+
 '<div class="fcr-k"><div class="fcr-h"><h2 class="t" id="'+hid+'">'+esc(titulo)+'</h2><p>'+nota+'</p></div>'+
 '<div class="fcr-c">'+boton('fcr-pa')+'<p class="fcr-n" aria-hidden="true"><b>01</b> / '+(ids.length<10?'0':'')+ids.length+'</p>'+
 '<button type="button" class="fcr-b" data-dir="-1" aria-label="Pieza anterior">'+FL+'</button><button type="button" class="fcr-b" data-dir="1" aria-label="Pieza siguiente">'+FR+'</button></div></div>'+
 '<ul class="pd fcr-p">'+ids.map(X.tarjeta).join('')+'</ul><p class="vh fcr-st" aria-live="polite" aria-atomic="true"></p></section>';
}

/* ---------- cómo trabaja esta pieza: dibujo en corte, en línea técnica ---------- */
function an(nom,dur,o,extra){return ' style="animation:'+nom+' '+dur+' '+(extra||'ease-in-out infinite')+(o?';transform-origin:'+o:'')+'"';}
function txt(x,y,s,a){return '<text x="'+x+'" y="'+y+'"'+(a?' text-anchor="'+a+'"':'')+'>'+s+'</text>';}
function gu(x1,y1,x2,y2){return '<path class="g" d="M'+x1+' '+y1+'L'+x2+' '+y2+'"/>';}
function fl(d,ex){return '<path class="v" d="'+d+'" marker-end="url(#cmo-f)"'+(ex||'')+'/>';}
function par(m,y){return m+'<g transform="matrix(1 0 0 -1 0 '+(2*y)+')">'+m+'</g>';}
function circ(cx,cy,r,c){return '<circle class="'+(c||'k')+'" cx="'+cx+'" cy="'+cy+'" r="'+r+'"/>';}
function anillo(cx,cy,R,r,c){return '<path class="'+(c||'k')+'" fill-rule="evenodd" d="M'+(cx-R)+' '+cy+'a'+R+' '+R+' 0 1 0 '+2*R+' 0a'+R+' '+R+' 0 1 0 '+(-2*R)+' 0ZM'+(cx-r)+' '+cy+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z"/>';}
function f2(n){return Math.round(n*100)/100;}
function enCirculo(cx,cy,R,n,r,c,a0){var s='';for(var k=0;k<n;k++){var a=(a0||0)+k*2*Math.PI/n;s+=circ(f2(cx+R*Math.cos(a)),f2(cy+R*Math.sin(a)),r,c);}return s;}
var EJE=function(x1,x2,y){return '<path class="e" d="M'+x1+' '+y+'H'+x2+'"/>';};

var DIB={
oscilantes:function(){
 var o='240px 140px';
 return par('<path class="c" d="M200 40H280V73A78 78 0 0 0 200 73Z"/>',140)+
 '<g'+an('cm-osc','4.5s',o)+'><rect class="s" x="110" y="100" width="260" height="80"/>'+
 par('<path class="c" d="M202 100V87H278V100Z"/>'+circ(224,76,11)+circ(256,76,11),140)+
 '<path class="v" d="M96 140H384"/></g>'+EJE(60,420,140)+
 gu(276,46,318,22)+txt(322,26,'Aro exterior: pista esférica')+gu(213,72,200,62)+txt(196,66,'Dos hileras de bolas','end')+
 gu(360,150,400,196)+txt(404,200,'Eje')+txt(60,272,'Verde: eje del conjunto interior · gris: eje del aro exterior');
},
esfericos:function(){
 var o='240px 140px',rod=function(x,a){return '<rect class="k" x="-15" y="-8" width="30" height="16" rx="7" transform="translate('+x+' 71.8) rotate('+a+')"/>';};
 return par('<path class="c" d="M200 40H280V73A78 78 0 0 0 200 73Z"/>',140)+
 '<g'+an('cm-esf','5s',o)+'><rect class="s" x="110" y="100" width="260" height="80"/>'+
 par('<path class="c" d="M202 100V81H237V76H243V81H278V100Z"/>'+rod(224.3,-13)+rod(255.7,13),140)+
 '<path class="v" d="M96 140H384"/></g>'+EJE(60,420,140)+
 fl('M240 2V34',an('cm-pul','2.2s'))+txt(250,16,'Carga radial alta')+
 gu(278,50,318,40)+txt(322,44,'Pista esférica común')+gu(262,70,318,92)+txt(322,96,'Rodillos en forma de barril')+txt(60,272,'El conjunto interior se inclina con el eje sin dejar de rodar');
},
bolas:function(){
 var o='130px 140px';
 return anillo(130,140,100,82)+
 '<g'+an('cm-gir','12s',o,'linear infinite')+'>'+enCirculo(130,140,67,9,14)+'</g>'+
 '<g'+an('cm-gir','5s',o,'linear infinite')+'>'+anillo(130,140,52,36)+circ(130,140,36,'s')+'<rect class="k" x="125" y="104" width="10" height="9"/></g>'+
 txt(130,268,'Gira el aro interior; las bolas ruedan','middle')+
 '<rect class="s" x="322" y="108" width="96" height="64"/>'+par('<rect class="c" x="348" y="52" width="44" height="22"/><rect class="c" x="348" y="94" width="44" height="14"/>'+circ(370,84,11),140)+EJE(300,440,140)+
 fl('M370 6V46',an('cm-pul','3s'))+txt(380,20,'Radial')+
 fl('M318 140H286',an('cm-pul','3s','ease-in-out infinite 1.5s'))+fl('M422 140H454',an('cm-pul','3s','ease-in-out infinite 1.5s'))+
 txt(370,252,'Axial: en ambos sentidos','middle');
},
angular:function(){
 return '<rect class="s" x="120" y="112" width="280" height="56"/>'+
 '<g'+an('cm-emp','3s')+'>'+par('<path class="c" d="M206 112V88H222V100H274V112Z"/>',140)+'</g>'+
 par('<path class="c" d="M206 44H274V90H256V70H206Z"/>'+circ(240,84,16),140)+
 par('<path class="v" d="M262 58L193 140" style="stroke-dasharray:6 4;animation:cm-flu 1.2s linear infinite"/>',140)+EJE(60,430,140)+
 fl('M64 140H114',an('cm-pul','3s'))+txt(40,104,'Carga axial: un solo sentido')+
 fl('M240 2V40',an('cm-pul','3s'))+txt(250,16,'Radial')+
 gu(262,60,310,46)+txt(314,50,'Línea de contacto inclinada')+gu(270,52,310,26)+txt(314,30,'Hombro alto')+
 txt(60,272,'Las líneas de contacto se cruzan en el eje, a un lado del rodamiento');
},
conicos:function(){
 return '<rect class="s" x="90" y="112" width="340" height="56"/>'+
 par('<path class="c" d="M204 48H286V74L204 90Z"/>',140)+
 '<g'+an('cm-sep','7s')+'>'+par('<path class="c" d="M200 112V100.6L279 89.3V80H292V112Z"/><path class="k" d="M213 88.2L277 75.8L277 89.8L213 98.2Z"/>',140)+
 gu(226,96,150,74)+txt(146,78,'Cono con rodillos y jaula','end')+'</g>'+EJE(60,450,140)+
 '<g'+an('cm-sepf','7s',0,'linear infinite')+'>'+fl('M245 4V42')+txt(255,16,'Radial')+fl('M474 140H436')+txt(470,128,'Axial','end')+'</g>'+
 gu(230,56,180,30)+txt(176,34,'Taza (aro exterior)','end')+txt(60,272,'El cono sale de la taza: se montan por separado');
},
cilindricos:function(){
 var o='240px 140px';
 return '<g'+an('cm-des','5s',o)+'><rect class="s" x="90" y="114" width="300" height="52"/>'+par('<rect class="c" x="176" y="100" width="128" height="14"/>',140)+'</g>'+
 par('<path class="c" d="M196 48H284V92H274V78H206V92H196Z"/><rect class="k" x="208" y="78" width="64" height="22" rx="2"/>',140)+EJE(60,420,140)+
 fl('M220 4V42')+fl('M240 4V42')+fl('M260 4V42')+txt(270,16,'Carga radial alta')+
 '<path class="v" d="M40 262H96" marker-start="url(#cmo-f)" marker-end="url(#cmo-f)"/>'+
 gu(298,104,330,90)+txt(334,94,'Aro interior sin pestañas')+gu(268,84,330,62)+txt(334,66,'Rodillos en línea')+
 txt(104,266,'El aro interior se desliza a lo largo de los rodillos');
},
agujas:function(){
 var o='150px 140px';
 return anillo(150,140,92,84)+
 '<g'+an('cm-gir','14s',o,'linear infinite')+'>'+enCirculo(150,140,78,36,5.6)+'</g>'+
 '<g'+an('cm-gir','6s',o,'linear infinite')+'>'+anillo(150,140,72,62)+circ(150,140,62,'s')+'<rect class="k" x="145" y="78" width="10" height="9"/></g>'+
 '<path class="v" d="M212 140H242" marker-start="url(#cmo-f)" marker-end="url(#cmo-f)"/>'+gu(244,140,290,150)+txt(294,154,'Sección muy baja')+
 '<rect class="k" x="300" y="76" width="140" height="12" rx="6"/>'+txt(300,66,'Aguja: rodillo largo y delgado')+
 txt(20,268,'El diámetro exterior queda apenas mayor que el agujero');
},
axiales:function(){
 return '<g'+an('cm-empy','2.6s')+'><rect class="s" x="222" y="40" width="36" height="200"/>'+
 '<rect class="c" x="160" y="100" width="62" height="16"/><rect class="c" x="258" y="100" width="62" height="16"/>'+circ(190,130,14)+circ(290,130,14)+'</g>'+
 '<rect class="c" x="160" y="144" width="58" height="16"/><rect class="c" x="262" y="144" width="58" height="16"/>'+
 '<path class="c" d="M140 160H214V240H140Z"/><path class="c" d="M266 160H340V240H266Z"/>'+
 '<path class="e" d="M240 24V256"/>'+
 fl('M240 2V36',an('cm-pul','2.6s'))+txt(252,16,'Carga axial')+
 '<path class="v" d="M262 66A40 9 0 1 1 214 74" marker-end="url(#cmo-f)" style="stroke-dasharray:5 4;animation:cm-flu 1s linear infinite"/>'+txt(306,64,'Gira')+
 gu(320,108,352,82)+txt(356,86,'Arandela del eje')+gu(304,130,352,130)+txt(356,134,'Bolas')+gu(320,152,352,166)+txt(356,170,'Arandela del alojamiento')+
 txt(60,272,'La carga va a lo largo del eje; la radial la soporta mal');
},
chumacera:function(){
 var o='240px 130px';
 return '<path class="c" d="M200 82.6V60Q200 44 216 44H264Q280 44 280 60V82.6A62 62 0 0 0 200 82.6Z"/>'+
 '<path class="c" d="M130 236V216Q130 212 134 212H200V177.4A62 62 0 0 0 280 177.4V212H346Q350 212 350 216V236Z"/>'+
 '<rect class="k" x="145" y="200" width="10" height="50"/><rect class="k" x="139" y="194" width="22" height="8"/><rect class="k" x="325" y="200" width="10" height="50"/><rect class="k" x="319" y="194" width="22" height="8"/>'+
 '<path class="g" d="M100 250H380"/>'+
 '<g'+an('cm-cha','6s',o)+'><rect class="s" x="70" y="110" width="340" height="40"/>'+
 par('<path class="c" d="M204 79.5A62 62 0 0 1 276 79.5V88H204Z"/>'+circ(240,95,7)+'<path class="c" d="M204 110V102H280V94H302V110Z"/>',130)+
 '<rect class="k" x="287" y="84" width="9" height="26"/><path class="g" d="M287 88H296"/><path class="v" d="M70 130H410"/></g>'+EJE(40,440,130)+
 gu(272,48,318,30)+txt(322,34,'Caja')+gu(270,84,318,62)+txt(322,58,'Inserto con aro exterior esférico')+
 gu(296,88,330,96)+txt(334,100,'Prisionero')+gu(338,200,368,186)+txt(372,190,'A la base')+
 txt(40,272,'Al montar, el inserto se acomoda en su asiento y sigue al eje');
},
inserto:function(){
 var o='240px 140px';
 return circ(240,140,88,'e')+
 '<g'+an('cm-ins','6s',o)+'><rect class="s" x="60" y="112" width="380" height="56"/>'+
 par('<path class="c" d="M190 70A86 86 0 0 1 290 70V84H190Z"/>'+circ(240,94,10)+'<path class="c" d="M190 112V104H292V92H322V112Z"/>',140)+
 '<g'+an('cm-tor','4s',0,'ease-in-out infinite alternate')+'><rect class="k" x="302" y="78" width="10" height="34"/><path class="g" d="M302 83H312"/></g><path class="v" d="M60 140H440"/></g>'+EJE(30,460,140)+
 gu(282,60,330,22)+txt(334,26,'Aro exterior esférico')+gu(312,84,350,66)+txt(354,70,'Tornillo prisionero')+gu(318,180,350,200)+txt(354,204,'Collarín')+
 txt(30,272,'Punteado: asiento de la caja, donde el inserto se acomoda');
},
lineal:function(){
 var s='';for(var x=60;x<460;x+=80)s+='<path class="e" d="M'+x+' 178V208"/>';
 return '<rect class="k" x="20" y="176" width="440" height="34"/>'+s+'<path class="g" d="M20 226H460"/>'+
 '<g'+an('cm-lin','6s',0,'ease-in-out infinite alternate')+'><rect class="k" x="40" y="112" width="150" height="60" rx="2"/><rect class="c" x="34" y="116" width="6" height="56"/><rect class="c" x="190" y="116" width="6" height="56"/>'+
 '<path class="g" d="M64 150H166A11 11 0 0 1 166 172H64A11 11 0 0 1 64 150Z"/>'+
 '<path class="bl" d="M64 150H166A11 11 0 0 1 166 172H64A11 11 0 0 1 64 150Z"'+an('cm-bol','6s',0,'ease-in-out infinite alternate')+'/>'+
 gu(115,112,115,92)+txt(115,86,'Carro','middle')+'</g>'+
 txt(450,200,'Riel','end')+txt(20,30,'El carro corre a lo largo del riel;')+txt(20,48,'dentro, las bolas salen de la zona cargada y regresan por un canal')+
 txt(20,252,'Puntos: bolas que recirculan dentro del carro');
},
cadena:function(){
 var cx=330,cy=140,R=70,n=14,dl=360/n,p=f2(2*R*Math.sin(Math.PI/n)),T='1.4s',o=cx+'px '+cy+'px',dien='',k,a,b,pts=[];
 for(k=0;k<n;k++){a=(k*dl-90)*Math.PI/180;b=(k*dl-90+dl/2)*Math.PI/180;pts.push(f2(cx+63*Math.cos(a))+' '+f2(cy+63*Math.sin(a)),f2(cx+77*Math.cos(b))+' '+f2(cy+77*Math.sin(b)));}
 dien='<path class="k" d="M'+pts.join('L')+'Z"/>';
 function eslabones(P){var l='',c='';for(var j=0;j<P.length;j++){if(j)l+='M'+P[j-1][0]+' '+P[j-1][1]+'L'+P[j][0]+' '+P[j][1];c+=circ(P[j][0],P[j][1],7)+'<circle class="pn" cx="'+P[j][0]+'" cy="'+P[j][1]+'" r="2.2"/>';}return '<path class="pl" d="'+l+'"/><path class="pl2" d="'+l+'"/>'+c;}
 var arco=[],arr=[],aba=[];
 for(k=-1;k<=8;k++){a=(k*dl-90)*Math.PI/180;arco.push([f2(cx+R*Math.cos(a)),f2(cy+R*Math.sin(a))]);}
 for(k=0;k<=12;k++){arr.push([f2(cx-k*p),cy-R]);aba.push([f2(cx-k*p),cy+R]);}
 return '<defs><clipPath id="cm-d"><rect x="'+cx+'" y="0" width="200" height="280"/></clipPath><clipPath id="cm-i"><rect x="0" y="0" width="'+cx+'" height="280"/></clipPath></defs>'+
 '<g'+an('cm-cat',T,o,'linear infinite')+'>'+dien+circ(cx,cy,24)+circ(cx,cy,12,'s')+'<rect class="k" x="'+(cx-3)+'" y="'+(cy-16)+'" width="6" height="5"/></g>'+
 '<g clip-path="url(#cm-d)"><g'+an('cm-cat',T,o,'linear infinite')+'>'+eslabones(arco)+'</g></g>'+
 '<g clip-path="url(#cm-i)"><g'+an('cm-c1',T,0,'linear infinite')+'>'+eslabones(arr)+'</g><g'+an('cm-c2',T,0,'linear infinite')+'>'+eslabones(aba)+'</g></g>'+
 gu(150,58,150,36)+txt(150,30,'Cadena de rodillos','middle')+gu(cx+20,cy+16,420,226)+txt(424,230,'Catarina','end')+
 txt(20,272,'Los rodillos asientan entre los dientes y ruedan sobre ellos');
},
banda:function(){
 var bt='M123.7 84.4L339.6 54.7A76 76 0 1 1 339.6 205.3L123.7 175.6A46 46 0 0 1 123.7 84.4Z';
 function polea(cx,r,dur){var o=cx+'px 130px';return circ(cx,130,r)+circ(cx,130,r-8,'g')+'<g'+an('cm-gir',dur,o,'linear infinite')+'>'+enCirculo(cx,130,r/2,3,r/7,'g')+circ(cx,130,12,'s')+'<rect class="k" x="'+(cx-3)+'" y="114" width="6" height="5"/></g>';}
 return polea(130,46,'6.02s')+polea(350,76,'9.95s')+
 '<path class="bd" d="'+bt+'"/><path class="bd2" d="'+bt+'" style="animation:cm-ban 1s linear infinite"/>'+
 txt(130,26,'Polea motriz','middle')+txt(350,22,'Polea conducida','middle')+
 '<path class="c" d="M186 224H222L232 262H248L258 224H294V276H186Z"/><path class="k" d="M223 226H257L249 254H231Z"/>'+
 '<g'+an('cm-pul','2s')+'>'+fl('M236 240L224 236')+fl('M244 240L256 236')+'</g>'+
 txt(300,262,'Corte: la banda en V se acuña en la ranura');
},
reten:function(){
 var pol='';[[290,146,0],[304,156,.8],[296,160,1.6],[312,150,2.4]].forEach(function(q){pol+='<rect class="pv" x="'+q[0]+'" y="'+q[1]+'" width="4" height="4" style="animation:cm-pol 3.2s ease-in-out infinite '+q[2]+'s"/>';});
 var ac='';for(var x=70;x<196;x+=14)for(var y=104;y<164;y+=14)ac+='<circle class="ac" cx="'+(x+(y%28?7:0))+'" cy="'+y+'" r="1.6"/>';
 return '<path class="c" d="M150 40H340V92H150Z"/><rect class="s" x="40" y="168" width="420" height="100"/>'+ac+
 '<rect class="c" x="196" y="92" width="80" height="7"/><rect class="c" x="269" y="99" width="7" height="40"/>'+
 '<path class="hu" d="M204 99H266V128H214L204 112Z"/><path class="hu" d="M214 128H244L226 168H222L212 140Z"/><path class="hu" d="M250 128H262L266 166H262Z"/>'+
 circ(238,140,7)+'<circle class="g" cx="238" cy="140" r="4.5" style="stroke-dasharray:1.5 1.5"/>'+pol+
 '<path class="v" d="M420 178A12 40 0 0 1 420 258" marker-end="url(#cmo-f)" style="stroke-dasharray:5 4;animation:cm-flu 1s linear infinite"/>'+txt(400,206,'El eje gira','end')+
 gu(224,166,170,200)+txt(166,204,'Labio: toca el eje','end')+gu(245,140,352,126)+txt(356,130,'Resorte')+gu(276,96,352,104)+txt(356,108,'Caja metálica')+
 txt(110,90,'Lubricante','middle')+txt(440,160,'Polvo','middle')+txt(150,24,'Alojamiento');
},
rotula:function(){
 var o='190px 140px',th='';for(var x=334;x<428;x+=7)th+='M'+x+' 126L'+(x+4)+' 154';
 return '<path class="c" d="M130 116H162.5A36.5 36.5 0 0 0 162.5 164H130Z"/><path class="c" d="M217.5 116H250V164H217.5A36.5 36.5 0 0 0 217.5 116Z"/>'+
 '<rect class="k" x="250" y="124" width="180" height="32"/><path class="g" d="'+th+'"/>'+
 '<path class="e" d="M190 10V270"/>'+
 '<g'+an('cm-rot','4.5s',o)+'><path class="k" d="M167.4 112H212.6A36 36 0 0 1 212.6 168H167.4A36 36 0 0 1 167.4 112Z"/>'+
 '<rect class="s" x="180" y="30" width="20" height="220"/><rect class="k" x="168" y="20" width="44" height="12"/><rect class="k" x="170" y="246" width="40" height="12"/><path class="v" d="M190 34V246"/></g>'+
 gu(222,128,262,96)+txt(266,100,'Esfera en asiento esférico')+gu(380,156,400,186)+txt(404,200,'Vástago roscado','end')+gu(200,40,240,40)+txt(244,44,'Perno')+
 txt(40,272,'El perno se inclina además de girar');
},
seguidor:function(){
 /* el carro sube y baja según la leva: sus fotogramas (cm-seg) están en css/ficha.css, calculados con estas medidas */
 var cx=220,cy=196,e=20,Rc=56,r=22,L=Rc+r,y0=cy-e-L;
 var o=cx+'px '+cy+'px',ro=cx+'px '+y0+'px';
 return '<g'+an('cm-gir','4s',o,'linear infinite')+'>'+circ(cx,cy-e,Rc)+circ(cx,cy,10,'s')+'<rect class="k" x="'+(cx-3)+'" y="'+(cy-14)+'" width="6" height="5"/></g>'+
 '<g'+an('cm-seg','4s',0,'linear infinite')+'><rect class="s" x="'+(cx-8)+'" y="'+(y0-112)+'" width="16" height="112"/>'+
 '<g'+an('cm-gir','2.2s',ro,'linear infinite reverse')+'>'+anillo(cx,y0,r,15)+enCirculo(cx,y0,12.6,12,2.2)+'<path class="g" d="M'+cx+' '+(y0-22)+'V'+(y0-15)+'"/></g>'+circ(cx,y0,9,'s')+'</g>'+
 '<rect class="c" x="180" y="30" width="32" height="30"/><rect class="c" x="228" y="30" width="32" height="30"/>'+
 gu(260,40,300,40)+txt(304,44,'Guía')+gu(240,y0,300,96)+txt(304,92,'Rodillo seguidor: aro exterior grueso con agujas por dentro')+gu(270,200,300,214)+txt(304,218,'Leva');
}
};
var TXT={
oscilantes:{t:'Rodamiento de bolas autoalineable',f:['El aro exterior tiene una pista esférica: el aro interior, con el eje y las bolas, puede inclinarse respecto al exterior sin trabarse.','Así absorbe la desalineación entre el eje y el alojamiento, por ejemplo cuando el eje se flexiona o los apoyos no quedan alineados.','Está hecho para cargas radiales altas y cargas axiales bajas.'],u:['El eje es largo y se flexiona con la carga.','Los apoyos del eje no quedan bien alineados entre sí.','La carga axial es baja.']},
esfericos:{t:'Rodamiento de rodillos esféricos',f:['Dos hileras de rodillos en forma de barril ruedan sobre una pista esférica común en el aro exterior.','Igual que el autoalineable de bolas, deja que el eje se incline respecto al alojamiento; con rodillos en vez de bolas soporta cargas radiales muy altas y cargas axiales altas.'],u:['La carga es pesada y además hay desalineación o flexión del eje.','Junto con la carga radial hay una carga axial importante.']},
bolas:{t:'Rodamiento rígido de bolas',f:['Las bolas ruedan en ranuras profundas de los dos aros.','Por esas ranuras soporta carga radial y también carga axial en ambos sentidos.','En su versión de una hilera es adecuado para velocidades altas.'],u:['El eje gira a velocidad alta.','Hay carga radial con algo de carga axial, en uno u otro sentido.']},
angular:{t:'Rodamiento de bolas de contacto angular',f:['Las pistas de los aros están desplazadas: la línea de contacto de las bolas queda inclinada respecto al eje.','Así soporta cargas combinadas, radial y axial a la vez, pero la axial solo en un sentido.','Por eso casi siempre se monta en pares, uno contra otro.'],u:['Hay carga radial y axial al mismo tiempo.','Puede montar dos, uno frente al otro, para tomar la carga axial en ambos sentidos.']},
conicos:{t:'Rodamiento de rodillos cónicos',f:['Se separa en dos partes: la taza (aro exterior) y el cono, que lleva los rodillos y la jaula.','Los rodillos cónicos toman carga radial y axial combinadas; el de una hilera soporta la axial en un solo sentido.','Por eso se monta comúnmente en pares, ajustado contra otro.'],u:['Hay carga radial alta junto con carga axial.','Necesita montar el cono y la taza por separado.']},
cilindricos:{t:'Rodamiento de rodillos cilíndricos',f:['Los rodillos van en línea, paralelos al eje; un rodamiento de rodillos suele soportar más carga radial que uno de bolas.','En las series NU y N uno de los aros no tiene pestañas: se desliza a lo largo de los rodillos y deja que el eje se mueva a lo largo. Así trabaja como apoyo libre, solo con carga radial.'],u:['La carga radial es alta.','Necesita un apoyo libre: que el eje pueda alargarse sin cargar el rodamiento.']},
agujas:{t:'Rodamiento de agujas',f:['Sus rodillos son delgados y largos, como agujas.','Por eso su diámetro exterior queda apenas mayor que el agujero: la sección del rodamiento es muy baja.'],u:['El espacio alrededor del eje es reducido.','La carga es radial.']},
axiales:{t:'Rodamiento axial',f:['La carga entra en la dirección del eje: pasa de la arandela del eje a la arandela del alojamiento a través de las bolas o rodillos.','Está hecho para carga axial; la carga radial la soporta mal.'],u:['Hay un eje vertical o una fuerza que empuja a lo largo del eje.','La carga radial la toma otro rodamiento.']},
chumacera:{t:'Chumacera',f:['La caja se atornilla a la base o al bastidor y lleva dentro un inserto: un rodamiento con aro exterior esférico.','Al montar, el inserto se acomoda en su asiento y compensa la desalineación del eje.','Los tornillos prisioneros del aro interior lo fijan al eje.'],u:['Necesita apoyar un eje sobre una base o un bastidor.','Los apoyos pueden quedar un poco desalineados al montar.']},
inserto:{t:'Inserto para chumacera',f:['Es el rodamiento que va dentro de la chumacera; su aro exterior es esférico.','En el asiento de la caja se acomoda para compensar la desalineación del eje al montar.','Se fija al eje con tornillos prisioneros en el aro interior; otros modelos usan collarín excéntrico o manguito.'],u:['Va a reponer el rodamiento de una chumacera sin cambiar la caja.','El eje se fija con tornillos prisioneros.']},
lineal:{t:'Movimiento lineal',f:['El carro se desliza a lo largo del riel (o el buje a lo largo del eje) en una sola dirección.','En los carros de bolas recirculantes las bolas salen de la zona cargada y regresan por un canal: el recorrido solo lo limita el largo del riel.'],u:['Necesita mover una carga en línea recta con poca fricción.','El recorrido es largo.']},
cadena:{t:'Cadena de rodillos',f:['Cada eslabón une rodillos con placas, pernos y bujes; los rodillos entran entre los dientes de la catarina.','Como los rodillos ruedan sobre los dientes, la cadena y la catarina se desgastan menos.','Es una forma sencilla y confiable de transmitir potencia.'],u:['Necesita transmitir potencia entre flechas separadas con catarinas.','La transmisión debe aguantar carga y ser confiable.']},
banda:{t:'Banda en V',f:['La banda en V tiene sección trapezoidal y corre dentro de la ranura de la polea.','Mientras más carga lleva, más se acuña en la ranura: transmite el par con menos resbalamiento.'],u:['Transmite potencia de un motor a una máquina con poleas.','Quiere cambiar la velocidad con poleas de distinto tamaño.']},
reten:{t:'Retén',f:['Un labio de hule, apretado por un resorte, toca el eje en una línea fina mientras el eje gira.','Mantiene el lubricante adentro y deja fuera el polvo y la suciedad.','El resorte compensa el desgaste del labio.'],u:['Un eje que gira sale de una caja con aceite o grasa.','Debe proteger un rodamiento del polvo y la suciedad.']},
rotula:{t:'Rótula',f:['Una esfera trabaja dentro de un asiento esférico: el perno que la atraviesa puede inclinarse, no solo girar.','En la terminal de rótula ese asiento va en un cuerpo con vástago roscado, macho o hembra.'],u:['Une varillas o barras de control que cambian de ángulo al moverse.','La articulación debe admitir algo de desalineación.']},
seguidor:{t:'Seguidor de leva',f:['El rodillo rueda sobre el perfil de una leva o un riel y sigue su forma.','Su aro exterior es grueso porque toda la carga entra por un solo punto; por dentro suele llevar agujas.','Puede ser de perno, que se atornilla, o de yugo, que se monta sobre un eje.'],u:['Una leva debe mover una pieza.','Un carro o una guía corre sobre rodillos.']}
};
/* el dibujo de chumacera es de piso: solo las de pedestal lo usan; las de brida, tensoras y otras
   muestran el principio del inserto autoalineable */
TXT.chumacera_i={t:'Principio de funcionamiento del inserto',f:['El dibujo no es de su chumacera: muestra solo el principio del inserto, el rodamiento con aro exterior esférico que va dentro de la caja.','En el asiento de la caja el inserto se acomoda para compensar la desalineación del eje al montar.','Los tornillos prisioneros del aro interior lo fijan al eje; la forma de la caja (brida, tensora u otra) solo cambia cómo se monta.'],u:['Necesita apoyar un eje sobre una base o un bastidor.','Los apoyos pueden quedar un poco desalineados al montar.']};
function comoTrabaja(p){
 var k=p.grupo==='chumacera'&&!/pedestal/i.test(p.tipo)?'chumacera_i':p.grupo,d=DIB[k==='chumacera_i'?'inserto':k],x=TXT[k];if(!d||!x)return '';
 return '<div class="ficha cmo" data-g="'+p.grupo+'"><h2 class="t" id="h-cmo">Cómo trabaja esta pieza</h2><div class="cmo-c">'+
 '<figure class="cmo-f"><svg viewBox="0 0 480 280" role="img" aria-labelledby="cmo-tt"><title id="cmo-tt">'+esc(x.t)+': dibujo en corte de cómo trabaja</title>'+
 '<defs><pattern id="cmo-h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#fff"/><path d="M0 0V5" stroke="#161512" stroke-width=".7"/></pattern>'+
 '<marker id="cmo-f" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#11754D"/></marker></defs>'+
 d()+'</svg><figcaption><b>Fig. 2</b><span>Dibujo esquemático, sin escala.</span>'+boton('cmo-pa')+'</figcaption></figure>'+
 '<div class="cmo-tx">'+x.f.map(function(s){return '<p>'+esc(s)+'</p>';}).join('')+'<h3>Úselo cuando…</h3><ul>'+x.u.map(function(s){return '<li>'+esc(s)+'</li>';}).join('')+'</ul></div></div></div>';
}

/* ---------- la vista ---------- */
X.V.p=function(prm){
 var id=+prm.id,p=X.pieza(id);
 if(!p)return '<section class="sec pv" aria-labelledby="h-prod"><div class="w g">'+X.migas([['Pieza']])+'<div class="sh"><h1 class="t h1" id="h-prod" tabindex="-1" style="font-size:32px">Pieza no encontrada</h1></div><div class="sc"><div class="vacio"><p>Esta pieza ya no está en el catálogo en línea.</p><p>Búsquela por número de parte o escríbanos: la cotizamos el mismo día hábil.</p><p><a class="lk" href="#buscar">Buscar una pieza</a></p></div></div></div></section>';
 var e=X.entrega(p,1),lg=X.logo(p.marca),mv=X.marcaVis(p.marca),otros=Math.max(0,p.total-p.cdmx),rel=relacionadas(id);
 X.ficha.ultimo=rel;
 var termo=p.datos.indexOf('Caja termoplástica')>=0,pesada=X.pesada?X.pesada(p):(p.kg>30||p.kg<0);
 var hoy=e.t.indexOf('hoy')>0;
 /* cot 1: se cotiza con un asesor; cot 2: hay existencia pero el precio no está en línea (se pide por correo) */
 var cz1=p.cot&&p.cot!==2;
 var av=cz1?'<div><dt>Entrega</dt><dd>Le confirmamos precio y tiempo de entrega el mismo día hábil.</dd></div>'
  :'<div><dt>Existencia</dt><dd><b class="'+(p.total>0?'ok':'')+'">'+(p.total>0?p.total+(p.total===1?' pieza':' piezas'):'Sin existencia por ahora')+'</b></dd></div>'+(p.cdmx>0?'<div><dt>En CDMX</dt><dd>'+p.cdmx+(p.cot?'':' · '+(hoy?'<span data-cuenta>sale hoy si paga antes de las 2 p.m.</span>':'sale el siguiente día hábil'))+'</dd></div>':'')+(otros>0?'<div><dt>Otras sucursales</dt><dd>'+otros+(p.cot?'':' · entrega en 2 a 3 días hábiles')+'</dd></div>':'');
 var precio=p.cot?'<p class="pr cz">'+X.precioCot(p)+'</p>':'<p class="pr">'+$m(p.precio)+'<span>más IVA</span></p><p class="pr2">'+$m(X.r2(p.precio*(1+X.IVA)))+' con IVA · precio por pieza</p>';
 var compra=p.cot?'<div class="buy cz">'+X.cotiza(p)+'</div>'
  :e.k!=='ok'?'<div class="buy"><a class="bt" href="'+X.WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+mv+' '+p.parte)+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a></div>'
  :'<div class="buy"><div class="qty"><button type="button" data-q="-1" aria-label="Quitar una pieza">−</button><input type="number" inputmode="numeric" min="1" max="'+X.tope(id)+'" value="1" aria-label="Cantidad" id="pq"><button type="button" data-q="1" aria-label="Agregar una pieza">+</button></div><button type="button" class="bt" data-add="'+id+'" data-qty="#pq">Agregar al carrito</button></div><p class="msg" role="status" id="pmsg"></p>';
 var au=(window.DICOM_AUTO||{})[String(p.parte).toUpperCase().replace(/[^A-Z0-9]/g,'')]||null;
 var sp=[['Marca',esc(mv)],['Número de parte',esc(p.parte)],['Tipo',esc(au&&au.t?au.t:p.tipo)]];
 if(au){
  if(au.d)sp.push(['Descripción',esc(au.d)]);
  if(au.v)sp.push(['Vehículos en los que aplica','<ul class="dts">'+au.v.split(/;\s*/).map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>']);
  if(au.k)sp.push(['Contenido',esc(au.k)]);
  if(au.b===1||au.b===0)sp.push(['Bomba de agua',au.b?'Incluida':'No incluida']);
  if(au.a)sp.push(['Sensor ABS',au.a==='No'?'Sin ABS':esc(au.a.replace(/^Sí/,'Con ABS'))]);
  if(au.f)sp.push(['Equivalente Fersa',esc(au.f)]);
  (au.x||[]).forEach(function(m){sp.push([m[0],esc(m[1])]);});
 }
 if(termo)sp.push(['Caja','Termoplástica'],['Inserto','Acero inoxidable']);
 var dts=termo?p.datos.filter(function(x){return x!=='Caja termoplástica'&&x!=='Inserto de acero inoxidable';}):p.datos;
 if(p.otros.length)sp.push(['También se conoce como',esc(p.otros.join(', '))]);
 if(dts.length)sp.push(['Características','<ul class="dts">'+dts.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>']);
 if(p.d>0)sp.push(['Diámetro interior d',mm(p.d)]);
 if(p.D>0)sp.push(['Diámetro exterior D',mm(p.D)]);
 if(p.B>0)sp.push(['Ancho B',mm(p.B)]);
 if(p.kg>0)sp.push(['Peso aproximado',num(p.kg)+' kg']);
 var notaEq=(rel.modo==='medida'?num(p.d)+' × '+num(p.D)+' × '+num(p.B)+' mm':'Mismo número base: '+esc(rel.base))+(rel.variante?', '+esc(rel.variante):'')+'. Una por marca.';
 return '<section class="sec pv" aria-labelledby="h-prod"><div class="w g">'+X.migas([[X.grupoNom(p.grupo),'#/buscar?t='+p.grupo],[p.parte]])+
 galeria(p,mv)+
 '<div class="pi">'+(lg?'<img class="blg" src="'+lg+'" alt="'+esc(mv)+'">':'<p class="mk"><i aria-hidden="true" style="background:'+X.color(p.marca)+'"></i>'+esc(mv)+'</p>')+
 '<h1 class="h1" id="h-prod" tabindex="-1">'+esc(p.parte)+'</h1>'+(termo?'<p class="tpl">Caja termoplástica con inserto (rodamiento) de acero inoxidable</p>':'')+'<p class="de">'+esc(au&&au.v?(au.t||p.tipo)+' para '+au.v.split(/;\s*/).slice(0,2).join('; ')+(au.v.split(/;\s*/).length>2?' y otros':''):X.desc(p))+'</p>'+precio+'<dl class="av">'+av+'</dl>'+compra+
 '<ul class="gar">'+(p.cot?'':'<li>'+(pesada?'El envío de esta pieza se cotiza aparte; un asesor le confirma el costo.':(X.ENVIO_TXT||'Envío gratis en compras desde $2,000 antes de IVA.'))+'</li>')+'<li>Factura CFDI 4.0 con su pedido.</li><li>Pieza nueva, en su caja de marca.</li></ul></div>'+
 '<div class="ficha"><h2 class="t">Ficha técnica</h2><div><dl class="sp">'+sp.map(function(x){return '<div><dt>'+esc(x[0])+'</dt><dd>'+x[1]+'</dd></div>';}).join('')+'</dl></div></div>'+
 comoTrabaja(p)+
 carrusel('h-eq','La misma pieza en otras marcas',notaEq,rel.eq)+
 carrusel('h-sim','Productos similares','Otras medidas y variantes de '+esc(mv)+' en '+esc(X.grupoNom(p.grupo,1).toLowerCase())+'.',rel.sim)+
 '</div></section>';
};
X.ficha={relacionadas:relacionadas,ultimo:null};

document.addEventListener('click',function(ev){
 var b=ev.target.closest('[data-q]');if(!b)return;
 var i=X.$('#pq');if(i)i.value=Math.min(+i.max||999,Math.max(1,(parseInt(i.value,10)||1)+(+b.dataset.q)));
});

/* ---------- avance automático: mismas reglas que el carrusel de la portada ----------
   Se detiene con el cursor encima, con el foco dentro (salvo en el botón de pausa), con la pestaña
   oculta, fuera de pantalla, con el botón Pausar y siempre con movimiento reducido. */
var VIVOS=[];
function rotador(C,ms,avanza,pa){
 var porUsuario=false,encima=false,foco=false,visible=true,activo=true,t=0,io=null;
 var R={programa:programa,activo:function(v){activo=v;boton();programa();},boton:boton,vivo:function(){return C.isConnected;},apaga:apaga};
 function corre(){return activo&&!porUsuario&&!encima&&!foco&&visible&&!document.hidden&&!quieto.matches;}
 function programa(){clearTimeout(t);if(!C.isConnected){apaga();return;}if(corre())t=setTimeout(function(){if(!C.isConnected){apaga();return;}avanza();programa();},ms);}
 function apaga(){clearTimeout(t);if(io)io.disconnect();}
 function boton(){
  pa.hidden=quieto.matches||!activo;
  pa.classList.toggle('is-off',porUsuario);
  pa.querySelector('span').textContent=porUsuario?'Reanudar':'Pausar';
  pa.setAttribute('aria-label',(porUsuario?'Reanudar':'Pausar')+' el avance automático');
 }
 pa.addEventListener('click',function(){porUsuario=!porUsuario;boton();programa();});
 C.addEventListener('mouseenter',function(){encima=true;programa();});
 C.addEventListener('mouseleave',function(){encima=false;programa();});
 C.addEventListener('focusin',function(e){foco=e.target!==pa;programa();});
 C.addEventListener('focusout',function(e){if(!e.relatedTarget||!C.contains(e.relatedTarget)){foco=false;programa();}});
 if('IntersectionObserver' in window){visible=false;io=new IntersectionObserver(function(es){visible=es[es.length-1].isIntersecting;programa();},{threshold:.35});io.observe(C);}
 VIVOS.push(R);boton();programa();
 return R;
}
function todos(f){VIVOS=VIVOS.filter(function(r){if(!r.vivo()){r.apaga();return false;}return true;});VIVOS.forEach(f);}
document.addEventListener('visibilitychange',function(){todos(function(r){r.programa();});});
(function(){var f=function(){todos(function(r){r.boton();r.programa();});};if(quieto.addEventListener)quieto.addEventListener('change',f);else if(quieto.addListener)quieto.addListener(f);})();

function dos(n){return (n<10?'0':'')+n;}
function iniciaCarrusel(C){
 var ul=C.querySelector('.fcr-p'),li=ul.children,N=li.length,cnt=C.querySelector('.fcr-n b'),st=C.querySelector('.fcr-st'),pa=C.querySelector('.fcr-pa');
 function paso(){return li[1]?li[1].offsetLeft-li[0].offsetLeft:(li[0]?li[0].offsetWidth:1);}
 function tope(){return Math.max(0,ul.scrollWidth-ul.clientWidth);}
 function actual(){return Math.min(N-1,Math.round(ul.scrollLeft/paso()));}
 function ve(n,avisa){
  var m=tope(),x;
  if(n<0)x=ul.scrollLeft<=2?m:0;
  else{x=n*paso();if(x>m+2)x=ul.scrollLeft>=m-2?0:m;}
  ul.scrollTo({left:x,behavior:quieto.matches?'auto':'smooth'});
  if(avisa){var k=Math.min(N-1,Math.round(Math.min(x,m)/paso())),c=li[k],a=c&&c.querySelector('h3 a'),mk=c&&c.querySelector('.mk');st.textContent='Pieza '+(k+1)+' de '+N+(a?': '+(mk?mk.textContent+' ':'')+a.textContent:'')+'.';}
 }
 var R=rotador(C,5000,function(){var i=actual();ve(ul.scrollLeft>=tope()-2?N:i+1,false);},pa);
 C.querySelectorAll('.fcr-b').forEach(function(b){b.addEventListener('click',function(){var d=+b.dataset.dir,i=actual();ve(d<0&&ul.scrollLeft>2?i-1:d<0?-1:i+1,true);R.programa();});});
 /* flechas del teclado dentro de la lista: pasan el foco a la tarjeta vecina */
 ul.addEventListener('keydown',function(e){
  if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
  var c=e.target.closest('.pc');if(!c||e.target.matches('input,textarea'))return;
  var s=e.key==='ArrowRight'?c.nextElementSibling:c.previousElementSibling,a=s&&s.querySelector('h3 a');
  if(a){e.preventDefault();a.focus();}
 });
 /* quien desliza con el dedo, la rueda o la barra reinicia la cuenta */
 ['pointerdown','wheel','touchstart'].forEach(function(t){ul.addEventListener(t,function(){R.programa();},{passive:true});});
 var pend=0;
 ul.addEventListener('scroll',function(){if(!pend)pend=requestAnimationFrame(function(){pend=0;cnt.textContent=dos(actual()+1);});},{passive:true});
 function mide(){var fijo=ul.scrollWidth<=ul.clientWidth+2;C.classList.toggle('es-fijo',fijo);R.activo(!fijo);}
 mide();
 var ro=('ResizeObserver' in window)?new ResizeObserver(function(){if(!C.isConnected){ro.disconnect();return;}mide();}):null;if(ro)ro.observe(ul);
}
function iniciaGaleria(G){
 var sl=G.querySelectorAll('.gal-s'),th=G.querySelectorAll('.gal-m'),cp=G.querySelector('.gal-c'),i=0;
 function ve(k){
  i=(k+sl.length)%sl.length;
  for(var j=0;j<sl.length;j++){sl[j].classList.toggle('on',j===i);if(j===i)sl[j].removeAttribute('aria-hidden');else sl[j].setAttribute('aria-hidden','true');if(j===i)th[j].setAttribute('aria-current','true');else th[j].removeAttribute('aria-current');}
  cp.textContent=sl[i].dataset.pie;
 }
 var R=rotador(G,4000,function(){ve(i+1);},G.querySelector('.gal-pa'));
 /* deslizar con el dedo: izquierda = siguiente foto, derecha = anterior */
 var v=G.querySelector('.gal-v'),x0=0,y0=0,dn=false;
 v.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse')return;dn=true;x0=e.clientX;y0=e.clientY;});
 v.addEventListener('pointercancel',function(){dn=false;});
 v.addEventListener('pointerup',function(e){
  if(!dn)return;dn=false;
  var dx=e.clientX-x0,dy=e.clientY-y0;
  if(Math.abs(dx)>=40&&Math.abs(dx)>Math.abs(dy)*1.5){ve(i+(dx<0?1:-1));R.programa();}
 });
 th.forEach(function(b){b.addEventListener('click',function(){ve(+b.dataset.k);R.programa();});});
}
/* Los rótulos del dibujo miden 17 unidades en celular (≥ 12 px reales); los que no caben en el ancho
   del dibujo se parten en varias líneas. Los de la franja de abajo crecen hacia arriba. */
function ajustaTextos(F){
 var sv=F.querySelector('svg');if(!sv||!sv.getBBox)return;
 var W=480,H=280,M=4;
 sv.querySelectorAll('text').forEach(function(t){
  var o=t.getAttribute('data-o');if(o===null){o=t.textContent;t.setAttribute('data-o',o);}
  while(t.firstChild)t.removeChild(t.firstChild);t.appendChild(document.createTextNode(o));
  var x=+t.getAttribute('x'),y=+t.getAttribute('y'),an=t.getAttribute('text-anchor')||'start';
  var av=an==='end'?x-M:an==='middle'?2*Math.min(x-M,W-M-x):W-M-x;
  if(t.getComputedTextLength()<=av)return;
  var pal=o.split(' '),ls=[],cur='',k;
  for(k=0;k<pal.length;k++){
   var n=cur?cur+' '+pal[k]:pal[k];t.textContent=n;
   if(cur&&t.getComputedTextLength()>av){ls.push(cur);cur=pal[k];}else cur=n;
  }
  ls.push(cur);
  var lh=(parseFloat(getComputedStyle(t).fontSize)||12.5)*1.15,y0=y>=H-44?y-(ls.length-1)*lh:y;
  while(t.firstChild)t.removeChild(t.firstChild);
  ls.forEach(function(l,j){var ts=document.createElementNS('http://www.w3.org/2000/svg','tspan');ts.setAttribute('x',x);ts.setAttribute('y',f2(y0+j*lh));ts.textContent=l;t.appendChild(ts);});
 });
}
function iniciaDibujo(F){
 var pa=F.querySelector('.cmo-pa'),off=false;
 ajustaTextos(F);
 var mq=window.matchMedia('(max-width:520px)');
 if(mq.addEventListener)mq.addEventListener('change',function(){ajustaTextos(F);});
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){if(F.isConnected)ajustaTextos(F);});
 function boton(){pa.hidden=quieto.matches;pa.classList.toggle('is-off',off);pa.querySelector('span').textContent=off?'Reanudar':'Pausar';pa.setAttribute('aria-label',(off?'Reanudar':'Pausar')+' la animación');}
 pa.addEventListener('click',function(){off=!off;F.classList.toggle('is-pausa',off);boton();});
 boton();
}
function inicia(){
 X.$$('.fcr:not([data-ok])').forEach(function(c){c.setAttribute('data-ok','');iniciaCarrusel(c);});
 X.$$('.gal:not([data-ok])').forEach(function(c){c.setAttribute('data-ok','');iniciaGaleria(c);});
 X.$$('.cmo:not([data-ok])').forEach(function(c){c.setAttribute('data-ok','');iniciaDibujo(c);});
}
var vApp=document.getElementById('v-app');
if(vApp&&'MutationObserver' in window)new MutationObserver(inicia).observe(vApp,{childList:true});
})();
