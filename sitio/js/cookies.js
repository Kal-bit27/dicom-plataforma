/* Aviso y preferencias de cookies.
   La tienda no pone cookies de publicidad ni de medición. Guarda en el navegador solo lo necesario
   (carrito, datos de la visita y esta elección). La elección se guarda en localStorage con su fecha;
   window.DICOM_COOKIES.permite('medicion') es lo que debe consultar cualquier herramienta de medición
   que se agregue después: sin permiso expreso no se carga. */
(function(){
'use strict';
var CLAVE='dicom-cookies',VERSION=1,caja=null,opciones=null,casilla=null,ultimo=null;
function lee(){
 try{var o=JSON.parse(localStorage.getItem(CLAVE)||'null');
  if(o&&o.v===VERSION&&typeof o.medicion==='boolean')return {v:VERSION,medicion:o.medicion,fecha:String(o.fecha||'').slice(0,10)};}catch(e){}
 return null;
}
function guarda(medicion){
 var o={v:VERSION,medicion:!!medicion,fecha:new Date().toISOString().slice(0,10)};
 try{localStorage.setItem(CLAVE,JSON.stringify(o));}catch(e){}
 cierra();
 try{document.dispatchEvent(new CustomEvent('dicom:cookies',{detail:o}));}catch(e){}
}
function el(tag,cls,txt){var n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;}
function boton(txt,cls,fn){var b=el('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b;}
function arma(){
 caja=el('section','ck');caja.setAttribute('aria-label','Aviso de cookies');caja.hidden=true;
 var w=el('div','ck-w'),t=el('p','ck-t'),b=el('div','ck-b');
 t.appendChild(el('b','','Cookies y datos en su navegador'));
 t.appendChild(document.createTextNode('Usamos solo lo necesario para que funcionen el carrito y su pedido. No usamos cookies de publicidad. '));
 var a=el('a','','Aviso de privacidad');a.href='#/privacidad';t.appendChild(a);
 b.appendChild(boton('Aceptar todas','ck-p',function(){guarda(true);}));
 b.appendChild(boton('Solo las necesarias','',function(){guarda(false);}));
 var conf=boton('Configurar','',function(){opciones.hidden=!opciones.hidden;conf.setAttribute('aria-expanded',String(!opciones.hidden));if(!opciones.hidden)casilla.focus();});
 conf.setAttribute('aria-expanded','false');b.appendChild(conf);
 opciones=el('div','ck-o');opciones.hidden=true;
 opciones.appendChild(fila('Necesarias','Guardan su carrito, los datos de su pedido durante la visita y esta elección. Siempre activas.',true,true));
 var f=fila('Medición y mejora','Para saber qué se consulta más y mejorar la tienda. Hoy no usamos ninguna; si se agrega una, solo funcionará con su permiso.',false,false);
 casilla=f.querySelector('input');opciones.appendChild(f);
 opciones.appendChild(boton('Guardar mi elección','ck-p',function(){guarda(casilla.checked);}));
 w.appendChild(t);w.appendChild(b);w.appendChild(opciones);caja.appendChild(w);
 caja.addEventListener('keydown',function(e){if(e.key==='Escape'&&lee())cierra();});
 document.body.appendChild(caja);
}
function fila(titulo,texto,marcada,fija){
 var l=el('label',''),i=el('input',''),s=el('span','');i.type='checkbox';i.checked=marcada;i.disabled=fija;
 s.appendChild(el('b','',titulo));s.appendChild(document.createTextNode(texto));l.appendChild(i);l.appendChild(s);return l;
}
function abre(configurar){
 if(!caja)arma();
 var p=lee();casilla.checked=!!(p&&p.medicion);
 opciones.hidden=!configurar;caja.hidden=false;
 if(configurar){ultimo=document.activeElement;casilla.focus();}
}
function cierra(){if(caja)caja.hidden=true;if(ultimo&&ultimo.focus){try{ultimo.focus();}catch(e){}}ultimo=null;}
window.DICOM_COOKIES={
 permite:function(tipo){if(tipo==='necesarias')return true;var p=lee();return !!(p&&tipo==='medicion'&&p.medicion);},
 eleccion:lee,
 abrir:function(){abre(true);}
};
document.addEventListener('click',function(e){
 var t=e.target&&e.target.closest?e.target.closest('[data-cookies]'):null;
 if(t){e.preventDefault();abre(true);}
});
function inicio(){if(!lee())abre(false);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',inicio);else inicio();
})();
