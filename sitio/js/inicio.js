(function(){
var pg=document.querySelector('.pg');
document.querySelectorAll('button[aria-pressed]').forEach(function(b){b.addEventListener('click',function(){var p=!pg.classList.contains('paused');pg.classList.toggle('paused',p);document.querySelectorAll('button[aria-pressed]').forEach(function(x){x.setAttribute('aria-pressed',p);x.childNodes.forEach(function(c){if(c.nodeType===3&&/giro/.test(c.textContent))c.textContent=p?'Reanudar giro':'Pausar giro';});var si=x.querySelector('.sc-interp');if(si&&/giro/.test(si.textContent))si.textContent=p?'Reanudar giro':'Pausar giro';});});});

var m=document.getElementById('mas-marcas');
document.querySelectorAll('button[aria-controls="mas-marcas"]').forEach(function(b){
 var t=b.querySelector('.sc-interp')||b; var set=function(o){m.style.display=o?'':'none';b.setAttribute('aria-expanded',o);t.textContent=o?'Ver menos marcas':'Ver las 17 marcas';};
 set(false); b.addEventListener('click',function(){set(m.style.display==='none');});});
var mm=document.getElementById('menu-movil');
document.querySelectorAll('button[aria-controls="menu-movil"]').forEach(function(b){var set=function(o){mm.style.display=o?'':'none';b.setAttribute('aria-expanded',o);};set(false);b.addEventListener('click',function(){set(mm.style.display==='none');});
 /* Escape cierra el menú abierto y devuelve el foco al botón */
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&b.getAttribute('aria-expanded')==='true'){set(false);b.focus();}});});
})();
