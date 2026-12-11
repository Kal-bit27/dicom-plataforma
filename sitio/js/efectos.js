(function(){
/* Efectos de la portada: parallax de la foto de fondo y carrusel de cajas de marca. */
var pg=document.querySelector('.pg');if(!pg)return;
var quieto=window.matchMedia('(prefers-reduced-motion: reduce)');
function alCambiar(mq,fn){if(mq.addEventListener)mq.addEventListener('change',fn);else if(mq.addListener)mq.addListener(fn);}

/* ---------- 1. parallax de la portada ----------
   La foto baja más lento que la página. Mientras la portada está fija (desarme del rodamiento)
   la foto sube despacio; cuando la portada se va, la foto se queda atrás. La escala crece solo
   lo necesario para que nunca se vea un borde de la foto que en reposo no se ve. */
(function(){
 var hero=document.querySelector('.hero'),stg=hero&&hero.querySelector('.stg'),img=stg&&stg.querySelector('.fondo img');
 if(!img)return;
 var pend=0;
 function limpia(){img.style.removeProperty('--py');img.style.removeProperty('--ps');}
 function cuadro(){
  pend=0;
  if(quieto.matches){limpia();return;}
  var hr=hero.getBoundingClientRect(),vh=window.innerHeight;
  if(!hero.offsetHeight||hr.bottom<=0||hr.top>=vh)return;
  var sr=stg.getBoundingClientRect(),H=stg.offsetHeight,ih=img.offsetHeight;if(!H||!ih)return;
  var fija=getComputedStyle(stg).position==='sticky';
  var k=fija?0.2:0.7;                         /* velocidad de la foto respecto al scroll */
  var s=Math.max(0,window.pageYOffset||document.documentElement.scrollTop);
  var rel=(1-k)*s-(sr.top-hr.top);            /* desplazamiento de la foto dentro de su marco */
  var yc=H/2+rel,arr=Math.max(0,-sr.top),aba=Math.min(H,vh-sr.top);
  var t0=Math.max(arr,(H-ih)/2),b0=Math.min(aba,(H+ih)/2);
  var esc=Math.max(1,2*(yc-t0)/ih,2*(b0-yc)/ih);
  img.style.setProperty('--py',rel.toFixed(1)+'px');
  img.style.setProperty('--ps',esc.toFixed(4));
 }
 function pide(){if(!pend)pend=requestAnimationFrame(cuadro);}
 window.addEventListener('scroll',pide,{passive:true});
 window.addEventListener('resize',pide);
 alCambiar(quieto,pide);
 cuadro();
})();

/* ---------- 2. carrusel de cajas de marca ---------- */
(function(){
 var C=document.querySelector('.crr');if(!C)return;
 var vp=C.querySelector('.crr-v'),tr=C.querySelector('.crr-p'),sl=[].slice.call(tr.children),N=sl.length;
 var ind=C.querySelector('.crr-i'),pa=C.querySelector('.crr-pa'),paT=pa.querySelector('span'),cnt=C.querySelector('.crr-n b'),st=C.querySelector('.crr-st');
 var i=0,v=1,dots=[],espera=0;
 var porUsuario=false,encima=false,foco=false,visible=true;
 function dos(n){return (n<10?'0':'')+n;}
 function porVista(){return Math.max(1,parseInt(getComputedStyle(C).getPropertyValue('--v'),10)||1);}
 function tope(){return Math.max(0,N-v);}
 function puntos(){
  ind.innerHTML='';dots=[];
  for(var k=0;k<=tope();k++){var b=document.createElement('button');b.type='button';b.className='crr-d';b.setAttribute('aria-label','Ir a la foto '+(k+1));b.dataset.k=k;ind.appendChild(b);dots.push(b);}
 }
 function coloca(anima){
  tr.style.transition=anima&&!quieto.matches?'':'none';
  tr.style.transform='translate3d('+(-sl[i].offsetLeft)+'px,0,0)';
  if(!anima)tr.offsetWidth;
  sl.forEach(function(s,k){var ve=k>=i&&k<i+v;s.inert=!ve;if(ve)s.removeAttribute('aria-hidden');else s.setAttribute('aria-hidden','true');});
  dots.forEach(function(d,k){if(k===i)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current');});
  cnt.textContent=dos(i+1);
  C.setAttribute('data-activo',i);
 }
 function ve(n,avisa,sinVuelta){
  var m=tope();
  if(sinVuelta)n=Math.min(m,Math.max(0,n));else n=n>m?0:n<0?m:n;
  i=n;coloca(true);
  if(avisa){var c=sl[i].querySelector('.crr-c');st.textContent='Foto '+(i+1)+' de '+N+': '+c.querySelector('b').textContent+', '+c.querySelector('span').firstChild.textContent+'.';}
  programa();
 }
 function corre(){return !porUsuario&&!encima&&!foco&&visible&&!document.hidden&&!quieto.matches;}
 function programa(){clearTimeout(espera);if(corre())espera=setTimeout(function(){ve(i+1,false);},4000);}
 function botonPausa(){
  pa.hidden=quieto.matches;
  pa.classList.toggle('is-off',porUsuario);
  paT.textContent=porUsuario?'Reanudar':'Pausar';
  pa.setAttribute('aria-label',porUsuario?'Reanudar el carrusel':'Pausar el carrusel');
 }
 function mide(){
  var nv=porVista();
  if(nv!==v||!dots.length){v=nv;puntos();}
  if(i>tope())i=tope();
  coloca(false);
 }

 pa.addEventListener('click',function(){porUsuario=!porUsuario;botonPausa();programa();});
 C.querySelectorAll('.crr-b').forEach(function(b){b.addEventListener('click',function(){ve(i+(+b.dataset.dir),true);});});
 ind.addEventListener('click',function(e){var d=e.target.closest('.crr-d');if(d)ve(+d.dataset.k,true);});
 C.addEventListener('mouseenter',function(){encima=true;programa();});
 C.addEventListener('mouseleave',function(){encima=false;programa();});
 /* el foco detiene el avance, salvo en el botón de pausa: ahí la persona decide */
 C.addEventListener('focusin',function(e){foco=e.target!==pa;programa();});
 C.addEventListener('focusout',function(e){if(!e.relatedTarget||!C.contains(e.relatedTarget)){foco=false;programa();}});
 document.addEventListener('visibilitychange',programa);
 if('IntersectionObserver' in window){
  visible=false;
  new IntersectionObserver(function(es){visible=es[es.length-1].isIntersecting;programa();},{threshold:.35}).observe(vp);
 }
 alCambiar(quieto,function(){botonPausa();coloca(false);programa();});

 /* arrastre con el dedo */
 var x0=null,y0=0,dx=0,arrastra=false,recien=false,pid=null;
 vp.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse')return;x0=e.clientX;y0=e.clientY;dx=0;arrastra=false;pid=e.pointerId;});
 vp.addEventListener('pointermove',function(e){
  if(x0===null||e.pointerId!==pid)return;
  dx=e.clientX-x0;
  if(!arrastra&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(e.clientY-y0)){arrastra=true;clearTimeout(espera);tr.style.transition='none';}
  if(arrastra)tr.style.transform='translate3d('+(dx-sl[i].offsetLeft)+'px,0,0)';
 });
 function suelta(){
  if(x0===null)return;x0=null;
  if(!arrastra){programa();return;}
  arrastra=false;recien=true;setTimeout(function(){recien=false;},0);
  var w=sl[0].offsetWidth||1,pasos=Math.abs(dx)>40?Math.max(1,Math.round(Math.abs(dx)/w)):0;
  ve(i+(dx<0?pasos:-pasos),pasos>0,true);
 }
 vp.addEventListener('pointerup',suelta);
 vp.addEventListener('pointercancel',suelta);
 vp.addEventListener('click',function(e){if(recien){e.preventDefault();e.stopPropagation();}},true);

 var tRes=0;
 window.addEventListener('resize',function(){clearTimeout(tRes);tRes=setTimeout(mide,120);});
 botonPausa();mide();programa();
})();
})();
