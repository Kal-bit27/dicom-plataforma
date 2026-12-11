(function(){
'use strict';
/* regreso de Mercado Pago: /?f=FOLIO&estado=aprobado -> #/gracias?f=FOLIO&estado=aprobado (un folio con otra forma se descarta);
   búsqueda de 404.html y error.html: /?q=6205 -> #/buscar?q=6205 */
/* liga de la cotización que el servidor manda por correo: /?cot=MARCA~PARTE~CANTIDAD;… -> #/masiva con esos renglones.
   Aquí solo la forma (hasta 4,000 caracteres y 60 renglones de tres campos, cantidad entera de 1 a 99,999); js/masiva.js
   descarta los que no estén en el catálogo. Una liga sin renglones válidos abre la vista vacía con un aviso. */
var COT=null;
function ligaCot(s){
 if(typeof s!=='string'||s.length>4000)return [];
 return s.split(';').slice(0,60).map(function(r){var x=r.split('~');if(x.length!==3)return null;var m=x[0].trim(),p=x[1].trim(),c=x[2].trim();
  return m&&p&&/^\d{1,5}$/.test(c)&&+c>=1?{marca:m,parte:p,q:+c}:null;}).filter(Boolean);
}
(function(){try{var q=new URLSearchParams(location.search),f=q.get('f'),e=q.get('estado'),b=q.get('q'),c=q.get('cot');
 if(c!=null){COT=ligaCot(c);history.replaceState(null,'',location.pathname+'#/masiva');}
 else if(/^(aprobado|pendiente|rechazado)$/.test(e||''))history.replaceState(null,'',location.pathname+'#/gracias?'+(/^D-[2-9A-HJKMNP-Z]{8}$/.test(f||'')?'f='+f+'&':'')+'estado='+e);
 else if(b!=null&&!location.hash){b=b.trim();history.replaceState(null,'',location.pathname+(b?'#/buscar?q='+encodeURIComponent(b):''));}}catch(x){}})();
/* Núcleo de la tienda: catálogo, búsqueda, listados, carrito y rutas.
   Las vistas de ficha (js/ficha.js) y de compra (js/compra.js) se registran en DICOM.V. */
var pg=document.querySelector('.pg');
var $=function(s,r){return (r||document).querySelector(s);};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
var IVA=0.16, WA='https://wa.me/525611294121', CORREO='Ventas_Dicom@distind.com.mx', VENTAS=CORREO+',dist.ind.com@gmail.com';
/* envío: gratis desde ENVIO_MINIMO antes de IVA; abajo cuesta ENVIO_COSTO con IVA incluido (el IVA se calcula solo sobre las piezas); con una pieza de más de ENVIO_PESO_MAX kg se cotiza.
   Corte de salida: CORTE horas (hora de Ciudad de México), lunes a viernes. Misma regla que src/nucleo/entrega.ts. */
var ENVIO_MINIMO=2000, ENVIO_COSTO=199, ENVIO_PESO_MAX=30, CORTE=14;

/* ---------- catálogo v2 ----------
   cat: [parte, marca, tipo, precio sin IVA, existencia CDMX, existencia total, d, D, B, kg, [datos], cot, [otros nombres]]
   cot: 0 se vende en línea; 1 familia que se cotiza con un asesor; 2 sin precio en línea pero con existencia (se pide la cotización por correo).
   marca y tipo son índices de D.marcas y D.tipos ([grupo, nombre]); datos son índices de D.datos.
   Las posiciones finales vacías se omiten: lo que falte vale 0 o []. */
var D={}, CAT=[], MARCAS=[], TIPOS=[], TG=[], DATOS=[], IX=null, BYK=null, cargando=false;
function valido(d){return !!(d&&d.v===2&&Array.isArray(d.cat)&&d.cat.length);}
function usa(d){D=d;CAT=d.cat;MARCAS=d.marcas||[];TIPOS=d.tipos||[];TG=TIPOS.map(function(t){return t[0];});DATOS=d.datos||[];IX=null;BYK=null;ORDT=null;}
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
 var r=CAT[id];if(!r)return null;var t=TIPOS[r[2]]||['otros','Refacción industrial'],au=window.DICOM_AUTO&&window.DICOM_AUTO[clave(r[0])];
 return {id:+id,parte:r[0],marca:MARCAS[r[1]]||'',grupo:t[0],tipo:au&&au.t?au.t:t[1],precio:r[3]||0,cdmx:r[4]||0,total:r[5]||0,d:r[6]||0,D:r[7]||0,B:r[8]||0,kg:r[9]||0,
  datos:(r[10]||[]).map(function(k){return DATOS[k];}).filter(Boolean),cot:r[11]||0,otros:r[12]||[]};
}
function desc(p){return [p.tipo].concat(p.datos).join(' · ');}

/* fotos: primero la caja de marca de index.html (#fotos, data-k="MARCA/grupo"), luego la del grupo (data-k="grupo"), luego estas.
   Una foto con data-v solo se usa si muestra la misma variante que la pieza (variante(p)); data-caja marca las fotos con caja de marca. */
var FOTO={banda:'img/tipo-banda.webp',reten:'img/tipo-reten.webp',polea:'img/tipo-polea.webp',catarina:'img/tipo-catarina.webp'};
/* variante visible en la foto: rígidos de bolas por su tapa, chumaceras por su forma, coples por su tipo; null si da igual */
function variante(p){
 var g=p.grupo,dt=p.datos.join(' | '),k=clave(p.parte);
 if(g==='bolas'){
  if(/hule/.test(dt))return '2rs';
  if(/[Tt]apas? metálica|[Bb]lindaje/.test(dt))return '2z';
  if(/2RS|DDU|LLU|2RZ/.test(k))return '2rs';
  if(/ZZ|2Z/.test(k))return '2z';
  return 'abierto';
 }
 if(g==='chumacera'){
  if(/termoplástic/i.test(dt))return 'termo';
  if(p.datos.indexOf('Acero inoxidable')>=0)return 'inox';
  if(/pedestal|piso/i.test(p.tipo)||(p.tipo==='Chumacera'&&/^(UCP|UKP|PASE|RASE)/.test(k)))return 'piso';
  if(/brida cuadrada$/i.test(p.tipo))return 'brida4';
  return 'otra';
 }
 if(g==='cople')return /mordaza/i.test(p.tipo)||/^(COPLE)?L\d/.test(k)?'mordaza':'otro';
 return null;
}
var FV={bolas:{'2rs':'img/var-bolas-2rs.webp','2z':'img/var-bolas-2z.webp',abierto:'img/var-bolas-abierto.webp'},cople:{mordaza:'img/tipo-cople.webp'}};
var FC={};
var FS=[["img/sch-chumacera-ucf.webp",["chumacera"],"^Chumacera( de brida cuadrada)?$",["FAG","INA","SCHAEFFLER"],"^(UCF|UCFE|UCFX|UKF|RCJ|PCJ|RCJY)\\d"],["img/sch-chumacera-ucfl.webp",["chumacera"],"^Chumacera( de brida ovalada)?$",["FAG","INA","SCHAEFFLER"],"^(UCFL|UCFLE|UKFL|RCJT|PCJT|RCJTY|FLCTE)\\d"],["img/sch-chumacera-uct.webp",["chumacera"],"^Chumacera( tensora)?$",["FAG","INA","SCHAEFFLER"],"^(UCT|UCTE|UKT|PTUE|RTUE)\\d"],["img/sch-chumacera-ucfc.webp",["chumacera"],"^Chumacera( de brida cuadrada corta)?$",["FAG","INA","SCHAEFFLER"],"^(UCFC|UCFCX|UCFCE|UKFC)\\d"],["img/sch-seguidor-kr.webp",["seguidor"],"^Seguidor de leva( con perno)?$",[],"^(KR|KRV|KRE|KRVE|NUKR|NUKRE|PWKR|PWKRE|CF|CFH|CFE|CCF|CCFH|CCFE|MCF|MCFR|MCFD|FCF|CR)\\d"],["img/sch-seguidor-kr.webp",["otros"],"",[],"^(KR|KRV|KRE|KRVE|NUKR|NUKRE|PWKR|PWKRE)\\d"],["img/sch-seguidor-natr.webp",["seguidor"],"^Rodillo seguidor tipo yugo$",[],"^(NATR|NATV|NUTR|STO|RSTO|CYR|MCYR|MCYRR|CCYR|PWTR)\\d"],["img/sch-seguidor-natr.webp",["otros"],"",[],"^(NATR|NATV|NUTR|NART|NURT|PWTR)\\d"],["img/sch-seguidor-lr.webp",["seguidor"],"^Rodillo de apoyo$",[],"^LR\\d"],["img/sch-rotula-ge.webp",["rotula"],"^Rótula( radial)?$",[],"^(GE|GEG|GEZ|GEEM|GEEW)\\d"],["img/sch-rotula-gikr.webp",["rotula"],"^(Terminal de rótula|Rótula)$",[],"^(GIKR|GIR|GIL|GIKL|GIHNRK|GIHRK|GIKPR|PHS|PHSB)\\d"],["img/sch-rotula-gakr.webp",["rotula"],"^(Terminal de rótula|Rótula)$",[],"^(GAKR|GAR|GAL|GAKL|POS|POSB|SA)\\d"],["img/sch-manguito-h.webp",["manguito"],"",[],"^(H|HA|HE|HS)\\d"],["img/sch-manguito-ah.webp",["manguito"],"^Manguito$",[],"^(AH|AHX)\\d"],["img/sch-soporte-snv.webp",["soporte"],"",[],"^(SNV|SNL|SNC|SNG)\\d"],["img/sch-anillo-ir.webp",["accesorio","otros"],"",[],"^IR\\d+X\\d"],["img/sch-buje-egb.webp",["accesorio","buje"],"",[],"^(EGB\\d|KU\\d+SF1)"],["img/sch-tuerca-km.webp",["accesorio"],"",[],"^KML?\\d"],["img/sch-arandela-mb.webp",["accesorio"],"",[],"^MBL?\\d"],["img/sch-sello-g.webp",["accesorio"],"",[],"^G\\d+X\\d+X\\d"],["img/sch-sello-sd.webp",["accesorio"],"",[],"^SD\\d+X\\d+X\\d"],["img/sch-agujas-hk.webp",["accesorio"],"",[],"^HK\\d{4}"],["img/sch-anillo-frm.webp",["accesorio"],"",[],"^FRM\\d"],["img/sch-lineal-kb.webp",["otros"],"",[],"^KB\\d"],["img/sch-lineal-kbo.webp",["otros"],"",[],"^(KBO|KNO)\\d"],["img/sch-inserto-gy.webp",["otros"],"",[],"^(GYE?\\d+KRR|GRAE?\\d+(N?PPB|RRB)|GN\\d+(KRR|KLL)|E\\d+(KRR|KLL)|RAE?\\d+(N?PPB|RRB))"],["img/ml-termoplastica-ucpa-o-sucp.webp",["chumacera","otros","soporte"],"",[],"^S?S?UCPA?P\\d"],["img/ml-termoplastica-brida-2-oval.webp",["chumacera","otros","soporte"],"",[],"^S?S?UCFLP\\d"],["img/ml-termoplastica-brida-4-cuadrada.webp",["chumacera","otros","soporte"],"",[],"^S?S?UCFP\\d"],["img/ml-inoxidable-brida-2-oval-ssucfl.webp",["chumacera","otros","soporte"],"",[],"^SS?UCFL\\d"],["img/ml-inoxidable-brida-4-cuadrada-ssucf.webp",["chumacera","otros","soporte"],"",[],"^SS?UCF\\d"],["img/ml-inoxidable-ssucp.webp",["chumacera","otros","soporte"],"",[],"^SS?UCP\\d"],["img/ml-inoxidable-tensora-ssuct.webp",["chumacera","otros","soporte"],"",[],"^SS?UCT\\d"],["img/ml-pared-brida-2-oval-ucfl.webp",["chumacera","otros","soporte"],"",[],"^(UCFLX?|UKFLX?|SAFL|SBLF|FLCTEY?|GLCTEY?|PCJTY?|PCJTZY?|RCJTY?|RCJTZ)\\d"],["img/ml-pared-brida-redonda-ucfc.webp",["chumacera","otros","soporte"],"",[],"^(UCFCX?|UKFCX?)\\d"],["img/ml-pared-brida-4-cuadrada-ucf.webp",["chumacera","otros","soporte"],"",[],"^(UCFX?|UKFX?)\\d"],["img/ml-tensora-uct.webp",["chumacera","otros","soporte"],"",[],"^(UCTX?|UKTX?)\\d"],["img/ml-piso-ucp.webp",["chumacera","otros","soporte"],"",[],"^(UCPX?|UKPX?)\\d"],["img/ml-soporte-brida-ina-rcj.webp",["chumacera","otros","soporte"],"",[],"^(PCJY?|RCJY?|PCCJ|RCJO|PCJO)\\d"],["img/ml-soporte-ina-rase-pase.webp",["chumacera","otros","soporte"],"",[],"^(PASEY?|RASEY?|PAKY?|RAKY?|TASE|LASE)\\d"],["img/ml-chapa-acero-brida-2-tornillos.webp",["chumacera","otros","soporte"],"",[],"^(SBPFL|SAPFL|BPFL|PFL)\\d"],["img/ml-chapa-acero-brida-redonda-3-tornillos.webp",["chumacera","otros","soporte"],"",[],"^(SBPF|SAPF|BPF|PF)\\d"],["img/ml-buje-lineal-abierto.webp",[],"",["NB","THK","ISB","INA","TRANSLINK","JNS"],"^(BUJE)?(SM|SW|SME|TK|TW|LM|LME)\\d+\\w*OP$"],["img/ml-buje-lineal-brida-cuadrada.webp",[],"",["NB","THK","ISB","INA","TRANSLINK","JNS"],"^(BUJE)?(SMK|SWK|LMK|LMEK|KBK)\\d"],["img/ml-buje-lineal-brida-redonda.webp",[],"",["NB","THK","ISB","INA","TRANSLINK","JNS"],"^(BUJE)?(SMF|SWF|LMF|LMEF|KBF)\\d"],["img/ml-chumacera-lineal-tandem.webp",[],"",["NB","THK","ISB","INA","TRANSLINK","JNS"],"^(KTSG|KTSO|KTB|KTBO|KTSS|SMAW|SCW)\\d"],["img/ml-chumacera-lineal-abierta.webp",[],"",["NB","THK","ISB","INA","TRANSLINK","JNS"],"^(SBR|TBR|KGSNO)\\d"],["img/ml-chumacera-lineal-cerrada.webp",[],"",["NB","THK","ISB","INA","TRANSLINK","JNS"],"^(SMA|SME?A|SC|SCS|KGSNG|KGSNS)\\d"],["img/ml-buje-lineal-cerrado-sm.webp",[],"",["NB","THK","ISB","JNS"],"^(BUJE)?(SM|SW|SME|TK|TW|LM|LME)\\d"],["img/ml-riel-lineal-perfilado.webp",[],"",["NB"],"^(SGL|SGW)\\d{6}"],["img/ml-carro-lineal.webp",[],"",["NB"],"^((SGL|SGW)\\d+[A-Z]|SEBS\\d)"],["img/ml-carro-lineal.webp",[],"",["THK"],"^(HSR|SHS|SSR|HRW)\\d"],["img/ml-soporte-eje-sk.webp",[],"",["NB","THK","ISB","INA","TRANSLINK","JNS"],"^SK\\d+$"],["img/ml-inserto-excentrico-grae.webp",["otros","inserto","chumacera"],"",[],"^(\\d{3,4}(KRRB?|KLL|NPPB|KPPB)\\d?$|GRAE?\\d+N?PPB?$|RAE?\\d+(N?PPB?)?$|CSA\\d)"],["img/sch-seguidor-kr.webp",["seguidor","otros"],"",["MC GILL","SMITH","JNS"],"^(BCF|HR|VCF|CFS|CFSFU)\\d"],["img/sch-seguidor-natr.webp",["seguidor","otros"],"",["MC GILL","SMITH","JNS"],"^(BCYR|CCYRD?|PCYR|YR|PYR)\\d"],["img/ml-tuerca-km.webp",["accesorio","otros"],"",[],"^(AN|TAN|TN|KM)\\d+$"],["img/ml-fag-extractor-puller49-placa-separador.webp",[],"",["FAG"],"^EXTRACTORGARRAS49"],["img/ml-fag-extractor-puller52-3garras.webp",[],"",["FAG"],"^EXTRACTORGARRAS52"],["img/ml-fag-extractor-puller56-set.webp",[],"",["FAG"],"^EXTRACTORGARRAS56"],["img/ml-fag-extractor-puller62-set.webp",[],"",["FAG"],"^EXTRACTORPULLER62"],["img/ml-fag-extractor-puller-hyd40-60-80-set.webp",[],"",["FAG"],"^EXTRACTORPULLERHYD(40|60|80)$"],["img/ml-fag-extractor-puller-hyd100-250.webp",[],"",["FAG"],"^EXTRACTORPULLERHYD"],["img/ml-fag-extractor-puller-trisection-placas.webp",[],"",["FAG"],"^EXTRACTORPULLERTRISECTION"],["img/ml-pfi.webp",["otros"],"^Rodamiento",["PFI"],"."],["img/ml-falk-lifelign-cubo-brida.webp",[],"",["FALK"],"^MEDIOCOPLE\\d+G"],["img/ml-falk-lifelign-cople-engranes-espaciador.webp",[],"",["FALK"],"^COPLE\\d+G3[25]"],["img/ml-falk-lifelign-g20-cople-completo.webp",[],"",["FALK"],"^COPLE\\d+G"],["img/ml-falk-tipo-t10-cubierta-rejilla-sellos-despiece.webp",[],"",["FALK"],"^(COPLE|CUBIERTA)(\\d+T\\d|\\d+F$)|^JGO(CUB|REJ)"],["img/ml-falk-steelflex-rejilla-grid-1030t.webp",[],"",["FALK"],"^REJILLA"],["img/ml-falk-steelflex-sello-anillo-t10.webp",[],"",["FALK"],"^SELLO"],["img/ml-falk-steelflex-cubo-1080t.webp",[],"",["FALK"],"^MAZA(\\d+T\\d|\\d+F$)"],["img/ml-rexnord-omega-elemento-naranja-1.webp",[],"",["FALK"],"^(COPLE|ELEMENTO)ES?\\d"],["img/ml-agujas-nkia-combinado.webp",[],"",[],"^NKIA\\d"],["img/ml-agujas-nkib-combinado.webp",[],"",[],"^(NKIB|NX|NKX)\\d"],["img/ml-agujas-nk-sin-aro-interior.webp",[],"",["INA","ISB","JNS","NKE"],"^(RNA|PNA|NK|NKS|RNAO)\\d"],["img/ml-agujas-casquillo-hk.webp",[],"",["INA","ISB","JNS","NKE"],"^(SCE|SCH|HK)\\d"],["img/ml-agujas-casquillo-cerrado-bk.webp",[],"",["INA","ISB","JNS","NKE"],"^(BK|BCE|BCH)\\d{3,4}"],["img/ml-axial-agujas-1.webp",[],"",["INA","ISB","JNS","NKE"],"^(AXK|AXW)\\d"],["img/ml-buje-lineal-abierto.webp",[],"",["INA"],"^(KBO|KNO|KXO|KSO|KGBAO?)\\d"],["img/ml-buje-lineal-cerrado-sm.webp",[],"",["INA"],"^(KH|KB|KBS|KBZ|KN|KNZ|KS)\\d"],["img/ml-cilindricos-completo-sl.webp",[],"",["INA","ISB","JNS","NKE"],"^SL\\d{4}"],["img/ml-contacto-angular-una-hilera.webp",[],"",["NSK"],"^\\d{2,3}(TAC|BNR|BER|BAR|BTR)\\d"],["img/ml-husillo-bolas-con-tuerca.webp",[],"",["KORTA"],"."],["img/ml-soporte-husillo-bk-bf.webp",[],"",["ISB","THK","NB","KORTA","TRANSLINK"],"^(BK|BF|FK|FF|EK|EF)\\d{2}$"],["img/ml-inserto-chumacera-uc.webp",["otros","inserto","chumacera"],"",[],"^(UC|CUC|MUC|US|CUS|SB|SER|ER|YAR)\\d{3}"],["img/ml-inserto-excentrico-grae.webp",["otros","inserto","chumacera"],"",[],"^(ES|EX|CES|CEX|SA|YET)\\d{3}"],["img/ml-rodillos-barril.webp",[],"",["FAG"],"^20[23]\\d\\d"],["img/var-conico-sencillo.webp",["otros"],"^Rodamiento",["TIMKEN"],"^(\\d{3,6}[ABCDSX]?$|(JM|JLM|JHM|JW|JP|JL|LM|HM|NP)\\d)"],["img/var-conico-sencillo.webp",["otros"],"^Rodamiento",["FERSA","SNR"],"^(KT|K|KHM|KJM|KJLM|EC)\\d"],["img/ml-pared-brida-2-oval-ucfl.webp",["chumacera","otros","soporte"],"",[],"^UCFLE\\d"],["img/ml-pared-brida-4-cuadrada-ucf.webp",["chumacera","otros","soporte"],"",[],"^UCFE\\d"],["img/ml-soporte-brida-ina-rcj.webp",["chumacera","otros","soporte"],"",[],"^(RMEY?|PMEY?)\\d"]].map(function(r){return {s:r[0],g:r[1],t:r[2]?new RegExp(r[2],"i"):null,m:r[3],p:new RegExp(r[4])};});
function fotoSch(p){var k=clave(p.parte);for(var i=0;i<FS.length;i++){var r=FS[i];if(r.g.length&&r.g.indexOf(p.grupo)<0)continue;if(r.t&&!r.t.test(p.tipo||''))continue;if(r.m.length&&r.m.indexOf(p.marca)<0)continue;if(r.p.test(k))return {src:r.s,caja:false};}return null;}
/* Caja de cada marca (regla de la dueña: la primera foto es la caja de la marca con la pieza enfrente).
   Donde no hay una foto real "con caja" (data-caja en #fotos), se arma en el navegador: caja atrás y la pieza recortada enfrente. */
var CJ={FAG:'img/caja-fag.webp',FERSA:'img/caja-fersa.webp',INA:'img/caja-ina.webp',ISB:'img/caja-isb.webp',JNS:'img/caja-jns.webp',LINKBELT:'img/caja-linkbelt.webp',MCGILL:'img/caja-mcgill.webp',NBI:'img/caja-nbi.webp',NB:'img/caja-nb.webp',NKE:'img/caja-nke.webp',NSK:'img/caja-nsk.webp',NTN:'img/caja-ntn.webp',PFI:'img/caja-pfi.webp',SKF:'img/caja-skf.webp',SNR:'img/caja-snr.webp',TIMKEN:'img/caja-timken.webp',TRANSLINK:'img/caja-translink.webp',TRANSLINKINOX:'img/caja-translink-inox.webp',TRANSLINKTERMO:'img/caja-translink-termo.webp'};
var CANDADO='img/ml-candado-cadena.webp',COMP={};
function esCandado(p){return (p.grupo==='cadena'&&/^Candado/i.test(p.tipo||''))||/^(\d+\/\d+)?CAND/.test(p.parte||'');}
/* clave de la caja de la marca de la pieza, o '' */
function cajaClave(p){
 var m=clave(p.marca);
 if(m==='TRANSLINK'){var dt=p.datos.join(' | ');if(/termoplástic/i.test(dt))return 'TRANSLINKTERMO';if(p.datos.indexOf('Acero inoxidable')>=0)return 'TRANSLINKINOX';}
 return CJ[m]?m:'';
}
function cajaDe(p){var k=cajaClave(p);return k?CJ[k]:null;}
/* la pieza sola, sin caja: foto propia (automotriz), candado, foto del grupo o de su familia */
function fotoSola(p){
 var a=window.DICOM_AUTO_FOTOS,f=a&&a[clave(p.parte)];if(f)return {src:f,caja:false,propia:true};
 if(esCandado(p))return {src:CANDADO,caja:false};
 var b=fotoBase(p);if(b&&!b.caja)return b;
 var v=variante(p),i=$('img[data-k="'+p.grupo+'"]:not([data-caja])');
 if(i&&(!i.dataset.v||i.dataset.v===v))return {src:i.src,caja:false};
 var s=(FV[p.grupo]?FV[p.grupo][v]:FOTO[p.grupo])||null;
 return s?{src:s,caja:false}:fotoSch(p);
}
/* primera foto: propia; si no, foto real con caja; si no, caja + pieza (cj = clave de la caja por armar); si no, lo que haya */
function fotoInfo(p){
 var s=fotoSola(p);if(s&&s.propia)return s;
 if(!esCandado(p)){var b=fotoBase(p);if(b&&b.caja)return b;}
 var k=cajaClave(p);
 if(!s)return k?{src:CJ[k],caja:true}:null;
 if(!k)return s;
 var c=COMP[k+'|'+s.src];
 return c?{src:c,caja:true}:{src:s.src,caja:false,cj:k};
}
function carga(src,fn){var i=new Image();i.onload=function(){fn(i);};i.onerror=function(){fn(null);};i.src=src;}
/* recorta el fondo blanco de la pieza: lo que toca el borde y los huecos grandes (el agujero de un rodamiento) */
function recorta(im,n){
 var c=document.createElement('canvas');c.width=c.height=n;var x=c.getContext('2d',{willReadFrequently:true});
 x.fillStyle='#fff';x.fillRect(0,0,n,n);
 var r=Math.min(n/im.naturalWidth,n/im.naturalHeight),w=im.naturalWidth*r,h=im.naturalHeight*r;x.drawImage(im,(n-w)/2,(n-h)/2,w,h);
 var d=x.getImageData(0,0,n,n),a=d.data,N=n*n,est=new Uint8Array(N),pila=new Int32Array(N),i,t,q,k;
 function blanco(j,u){var o=j*4;return a[o]>=u&&a[o+1]>=u&&a[o+2]>=u;}
 function llena(ini,u,marca){
  var cab=0,fin=0,cnt=0;
  for(k=0;k<ini.length;k++){q=ini[k];if(!est[q]&&blanco(q,u)){est[q]=marca;pila[fin++]=q;}}
  while(cab<fin){q=pila[cab++];cnt++;var px=q%n;
   if(px>0&&!est[t=q-1]&&blanco(t,u)){est[t]=marca;pila[fin++]=t;}
   if(px<n-1&&!est[t=q+1]&&blanco(t,u)){est[t]=marca;pila[fin++]=t;}
   if(q>=n&&!est[t=q-n]&&blanco(t,u)){est[t]=marca;pila[fin++]=t;}
   if(q<N-n&&!est[t=q+n]&&blanco(t,u)){est[t]=marca;pila[fin++]=t;}
  }
  return {cnt:cnt,fin:fin};
 }
 var borde=[];for(i=0;i<n;i++){borde.push(i,N-n+i,i*n,i*n+n-1);}
 llena(borde,236,1);
 for(i=0;i<N;i++){
  if(est[i]||!blanco(i,246))continue;
  var z=llena([i],246,2);
  if(z.cnt>N*0.006){for(k=0;k<z.fin;k++)est[pila[k]]=1;}else{for(k=0;k<z.fin;k++)est[pila[k]]=3;}
 }
 for(i=0;i<N;i++){
  if(est[i]===1){a[i*4+3]=0;continue;}
  var px=i%n,orilla=(px>0&&est[i-1]===1)||(px<n-1&&est[i+1]===1)||(i>=n&&est[i-n]===1)||(i<N-n&&est[i+n]===1);
  if(orilla)a[i*4+3]=150;
 }
 x.putImageData(d,0,0);return c;
}
function dibuja(caja,pieza){
 var n=600,c=document.createElement('canvas');c.width=c.height=n;var x=c.getContext('2d');
 x.fillStyle='#fff';x.fillRect(0,0,n,n);
 x.drawImage(caja,n*0.02,n*0.02,n*0.68,n*0.68);
 var m=Math.round(n*0.6),r=recorta(pieza,m);
 x.shadowColor='rgba(22,21,18,.28)';x.shadowBlur=n*0.03;x.shadowOffsetY=n*0.012;
 x.drawImage(r,n*0.38,n*0.38);
 var u='';try{u=c.toDataURL('image/webp',0.84);}catch(e){}
 if(u.indexOf('data:image/webp')!==0){try{u=c.toDataURL('image/jpeg',0.86);}catch(e){u='';}}
 return u;
}
/* arma la foto con caja de un <img data-cj="CLAVE"> y la pone en su lugar */
function compone(img){
 var k=img.getAttribute('data-cj'),src=img.getAttribute('src'),caja=CJ[k];img.removeAttribute('data-cj');
 if(!caja||!src)return;
 var key=k+'|'+src;
 function pon(){if(COMP[key]&&img.getAttribute('src')===src){img.src=COMP[key];img.setAttribute('data-caja','');}}
 if(COMP[key])return pon();
 if(COMP[key]===0){(ESP[key]=ESP[key]||[]).push(pon);return;}
 COMP[key]=0;ESP[key]=[pon];
 carga(caja,function(bx){carga(src,function(pz){
  var u='';if(bx&&pz){try{u=dibuja(bx,pz);}catch(e){u='';}}
  if(u)COMP[key]=u;else delete COMP[key];
  var l=ESP[key]||[];delete ESP[key];if(u)l.forEach(function(g){g();});
 });});
}
var ESP={};
function componeTodo(raiz){var l=(raiz||document).querySelectorAll?(raiz||document).querySelectorAll('img[data-cj]'):[];for(var i=0;i<l.length;i++)compone(l[i]);}
if('MutationObserver' in window){new MutationObserver(function(ms){for(var i=0;i<ms.length;i++){var ad=ms[i].addedNodes;for(var j=0;j<ad.length;j++){var nd=ad[j];if(nd.nodeType!==1)continue;if(nd.matches&&nd.matches('img[data-cj]'))compone(nd);else componeTodo(nd);}}}).observe(document.documentElement,{childList:true,subtree:true});}
function fotoBase(p){
 var v=variante(p),k=p.marca+'/'+p.grupo+'/'+(v||'');
 if(!(k in FC)){
  var ok=function(i){return i&&(!i.dataset.v||i.dataset.v===v)?i:null;};
  var i=ok($('img[data-k="'+p.marca+'/'+p.grupo+'"]'))||ok($('img[data-k="'+p.grupo+'"]'));
  var s=i?i.src:(FV[p.grupo]?FV[p.grupo][v]:FOTO[p.grupo])||null;
  FC[k]=s?{src:s,caja:!!(i&&i.hasAttribute('data-caja'))}:null;
 }
 return FC[k];
}
function foto(p){var f=fotoInfo(p);return f?f.src:null;}
function fotoHtml(p,alt){var f=fotoInfo(p);return f?'<img src="'+f.src+'" alt="'+esc(alt||'')+'" decoding="async"'+(f.caja?' data-caja':'')+(f.cj?' data-cj="'+f.cj+'"':'')+'>':'<span class="nofoto">Foto en preparación</span>';}

/* entrega: misma regla que el núcleo de la tienda (corte 2 p.m., días hábiles, hora de México) */
function horaMx(){try{var p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Mexico_City',year:'numeric',month:'numeric',day:'numeric',weekday:'short',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(new Date());var v=function(t){return p.filter(function(x){return x.type===t;})[0].value;};return {y:+v('year'),mo:+v('month'),da:+v('day'),d:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(v('weekday')),h:+v('hour'),m:+v('minute')};}catch(e){var n=new Date();return {y:n.getFullYear(),mo:n.getMonth()+1,da:n.getDate(),d:n.getDay(),h:n.getHours(),m:n.getMinutes()};}}
var DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
/* días de descanso obligatorio en México (Ley Federal del Trabajo, art. 74), por regla para cada año:
   1 de enero, primer lunes de febrero, tercer lunes de marzo, 1 de mayo, 16 de septiembre, tercer lunes de noviembre,
   25 de diciembre y, cada seis años, el 1 de octubre de la transmisión del Poder Ejecutivo (2024, 2030…). Claves mes*100+día. */
var FER={};
function feriados(y){
 if(FER[y])return FER[y];
 var lunes=function(mes,n){var d=new Date(Date.UTC(y,mes-1,1)).getUTCDay();return mes*100+1+(8-d)%7+7*(n-1);},s={};
 [101,lunes(2,1),lunes(3,3),501,916,lunes(11,3),1225].forEach(function(k){s[k]=1;});
 if((y-2024)%6===0)s[1001]=1;
 return (FER[y]=s);
}
/* t: medianoche UTC de una fecha del calendario de México */
function habil(t){var x=new Date(t),w=x.getUTCDay();return w>0&&w<6&&!feriados(x.getUTCFullYear())[(x.getUTCMonth()+1)*100+x.getUTCDate()];}
/* cuenta regresiva al corte: {saleHoy, min, cuando: 'hoy' | 'mañana' | 'el lunes', texto} */
function corte(){
 var h=horaMx(),min=CORTE*60-(h.h*60+h.m),f=Date.UTC(h.y,h.mo-1,h.da),DIA=864e5;
 if(habil(f)&&min>0){var hh=Math.floor(min/60),mm=min%60;return {saleHoy:true,min:min,cuando:'hoy',texto:'Sale hoy si paga dentro de '+(hh?hh+' h'+(mm?' '+mm+' min':''):mm+' min')};}
 var n=1;while(!habil(f+n*DIA))n++;
 var c=n===1?'mañana':'el '+DIAS[new Date(f+n*DIA).getUTCDay()];
 return {saleHoy:false,min:0,cuando:c,texto:'Sale '+c};
}
/* cualquier elemento con data-cuenta recibe el texto del corte, y uno con data-sale el "En CDMX · sale …";
   se refrescan cada 30 s y tras cada repintado */
function pintaCuentas(){
 var c=null;
 $$('[data-cuenta]').forEach(function(el){c=c||corte();if(el.textContent!==c.texto)el.textContent=c.texto;});
 $$('[data-sale]').forEach(function(el){c=c||corte();var t='En CDMX · sale '+c.cuando;if(el.textContent!==t)el.textContent=t;});
}
setInterval(pintaCuentas,30000);
/* s: sale de CDMX (su texto lo actualiza pintaCuentas si lleva data-sale) */
function entrega(p,q){
 q=q||1;
 if(p.cot)return {k:'c',t:p.cot===2?'Precio no disponible en línea':'Se cotiza con un asesor'};
 if(p.total<1)return {k:'n',t:'Sin existencia por ahora'};
 if(q>p.total)return {k:'n',t:'Solo hay '+p.total+' en existencia'};
 if(q<=p.cdmx)return {k:'ok',t:'En CDMX · sale '+corte().cuando,s:true};
 return {k:'ok',t:'En otra sucursal · 2 a 3 días'};
}
function sale(e){return e&&e.s?' data-sale':'';}
/* sin precio en línea (cot 2): correo a los dos buzones de ventas con la pieza y un renglón para la cantidad */
function correoCotiza(p){
 var m=marcaVis(p.marca);
 return 'mailto:'+VENTAS+'?subject='+encodeURIComponent('Cotización DICOM: '+p.parte+' '+m)+'&body='+encodeURIComponent(['Hola, quiero cotizar esta pieza:','','Número de parte: '+p.parte,'Marca: '+m,'Cantidad: ',''].join('\r\n'));
}
function precioCot(p){return p.cot===2?'Precio no disponible en línea':'Se cotiza con un asesor';}
function cotiza(p){
 if(p.cot===2)return '<a class="bt" href="'+esc(correoCotiza(p))+'">Pedir cotización por correo<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>'+
  '<a class="lk wz" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+marcaVis(p.marca)+' '+p.parte)+'" target="_blank" rel="noopener">O por WhatsApp<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>';
 return '<a class="bt" href="mailto:'+CORREO+'?subject='+encodeURIComponent('Cotización '+marcaVis(p.marca)+' '+p.parte)+'">Cotizar esta pieza<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>'+
 '<a class="lk wz" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+marcaVis(p.marca)+' '+p.parte)+'" target="_blank" rel="noopener">O por WhatsApp<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>';
}

/* ---------- índice de búsqueda (perezoso, un solo recorrido) ----------
   SK: la clave sin su primer número cuando va entre letras (KWVE 20-G3-V1 -> KWVEG3V1), para encontrar la pieza escrita sin la medida */
var SINMED=/^([A-Z]+)\d+([A-Z][A-Z0-9]*)$/;
function ix(){
 if(IX)return IX;
 var n=CAT.length,KEY=new Array(n),TIER=new Uint8Array(n),OT={},c=[0,0,0],i,r;
 var SK={},mk;
 for(i=0;i<n;i++){r=CAT[i];KEY[i]=clave(r[0]);TIER[i]=r[4]>0?0:r[5]>0?1:2;c[TIER[i]]++;if(r[12]&&r[12].length)OT[i]=r[12].map(clave);if((mk=SINMED.exec(KEY[i])))SK[i]=mk[1]+mk[2];}
 /* orden de los listados: con existencia en CDMX, luego en otras sucursales, luego sin existencia */
 var ORD=new Int32Array(n),st=[0,c[0],c[0]+c[1]];for(i=0;i<n;i++)ORD[st[TIER[i]]++]=i;
 IX={KEY:KEY,TIER:TIER,OT:OT,SK:SK,ORD:ORD,MN:MARCAS.map(norm),TN:TIPOS.map(function(t){return norm(t[1]);}),DN:DATOS.map(norm)};
 return IX;
}
/* orden de los listados sin búsqueda (catálogo completo, por tipo o por marca): primero los rodamientos y chumaceras con foto
   y existencia en CDMX, por grupo en el orden de RODS; luego el resto por existencia, y lubricantes, accesorios y otros al final.
   Dentro de cada bloque, el orden de ORD. */
var RODS=['bolas','conicos','chumacera','cilindricos','esfericos','oscilantes','angular','agujas','axiales','inserto'],AL_FINAL={lubricante:1,accesorio:1,otros:1},ORDT=null;
function ordListado(){
 if(ORDT)return ORDT;
 var X=ix(),n=CAT.length,NR=RODS.length,NB=NR+6,b=new Uint8Array(n),cnt=new Int32Array(NB),i;
 for(i=0;i<n;i++){var g=TG[CAT[i][2]],r=RODS.indexOf(g),t=X.TIER[i];b[i]=AL_FINAL[g]?NR+3+t:r>=0&&t===0&&foto(pieza(i))?r:NR+t;cnt[b[i]]++;}
 var st=new Int32Array(NB);for(i=1;i<NB;i++)st[i]=st[i-1]+cnt[i-1];
 ORDT=new Int32Array(n);for(var j=0;j<n;j++){i=X.ORD[j];ORDT[st[b[i]]++]=i;}
 return ORDT;
}
function idDe(parte,marca){
 if(!BYK){BYK=new Map();for(var i=0;i<CAT.length;i++)BYK.set(CAT[i][0]+'\u0001'+MARCAS[CAT[i][1]],i);}
 var v=BYK.get(parte+'\u0001'+marca);return v==null?null:v;
}
function buscar(q){
 var k=clave(q);if(!k)return [];
 var X=ix(),KEY=X.KEY,TIER=X.TIER,OT=X.OT,SK=X.SK,sm=k.length>=6&&/[A-Z]/.test(k)&&/\d/.test(k),MN=X.MN,TN=X.TN,DN=X.DN,n=CAT.length,S=131072;
 var pal=norm(q).split(/\s+/).filter(Boolean),pk=pal.map(clave),np=pal.length;
 var sc=new Float64Array(n),c=0;
 for(var i=0;i<n;i++){
  var key=KEY[i],p=key.indexOf(k),s=-1;
  if(p===0)s=key.length===k.length?0:1;else if(p>0)s=2;
  if(s<0&&OT[i]){for(var o=0;o<OT[i].length;o++){var po=OT[i][o].indexOf(k),so=po===0?(OT[i][o].length===k.length?0:1):po>0?2:-1;if(so>=0&&(s<0||so<s))s=so;}}
  if(s<0&&sm&&SK[i]&&SK[i].indexOf(k)>=0)s=3;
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
/* lo guardado puede venir alterado: solo pasan renglones con clave y marca de texto y cantidad entera positiva */
function leeGuardado(){try{var a=JSON.parse(localStorage.getItem(GUARD)||'[]');return Array.isArray(a)?a.filter(function(x){return !!x&&typeof x.clave==='string'&&typeof x.marca==='string'&&typeof x.q==='number'&&Number.isInteger(x.q)&&x.q>0;}):[];}catch(e){return [];}}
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
/* pieza (objeto de pieza() o fila del catálogo) cuyo envío se cotiza: más de ENVIO_PESO_MAX kg, o peso sin confirmar (kg = -1).
   Los textos de envío nunca muestran el peso. */
function pesada(p){var kg=Array.isArray(p)?p[9]||0:p&&p.kg||0;return kg>ENVIO_PESO_MAX||kg<0;}
var ENVIO_TXT='Envío $'+num(ENVIO_COSTO)+' con IVA incluido; gratis en compras desde $'+num(ENVIO_MINIMO)+' antes de IVA.';
/* envío del pedido (subtotal antes de IVA): k 'gratis' | 'cobrado' | 'cotizar' (alguna pieza pesada(); el total no lo incluye) */
function envio(s,pesado,vacio){
 var av=Math.min(1,Math.max(0,s/ENVIO_MINIMO));
 if(pesado)return {k:'cotizar',costo:0,falta:0,avance:av};
 if(s>=ENVIO_MINIMO)return {k:'gratis',costo:0,falta:0,avance:1};
 return {k:'cobrado',costo:vacio?0:ENVIO_COSTO,falta:r2(ENVIO_MINIMO-s),avance:av};
}
function totales(){
 var s=0,pes=false,ks=Object.keys(cart);
 ks.forEach(function(k){s+=(CAT[k][3]||0)*cart[k].q;if(pesada(CAT[k]))pes=true;});
 s=r2(s);var e=envio(s,pes,!ks.length),i=r2(s*IVA);
 return {s:s,e:e.costo,env:e,i:i,t:r2(s+i+e.costo)};
}
if(CAT.length)resuelve(leeGuardado());

/* ---------- plantillas ---------- */
function tarjeta(id){
 var p=pieza(id);if(!p)return '';var e=entrega(p,1),h='#/p/'+p.id;
 return '<li class="pc'+(p.cot?' cz':'')+'"><a href="'+h+'" tabindex="-1" aria-hidden="true">'+fotoHtml(p)+'</a><div class="tx"><p class="mk"><i aria-hidden="true" style="background:'+color(p.marca)+'"></i>'+esc(marcaVis(p.marca))+'</p><h3><a href="'+h+'">'+esc(p.parte)+'</a></h3><p class="de">'+esc(desc(p))+'</p>'+
 (p.cot?'<p class="pr cz">'+precioCot(p)+'</p>'+cotiza(p)
  :'<p class="pr">'+$m(p.precio)+'<span>más IVA</span></p><p class="ex '+e.k+'"'+sale(e)+'>'+esc(e.t)+'</p>'+
  (e.k==='ok'?'<button type="button" class="bt" data-add="'+p.id+'">Agregar<span class="vh">&nbsp;'+esc(p.parte)+' al carrito</span></button>':'<a class="bt" href="'+h+'">Ver pieza<span class="vh">&nbsp;'+esc(p.parte)+'</span></a>'))+'</div></li>';
}
function migas(a){return '<nav class="bc" aria-label="Ruta"><a href="#/">Inicio</a>'+a.map(function(x,i){return '<span aria-hidden="true">/</span>'+(x[1]?'<a href="'+x[1]+'">'+esc(x[0])+'</a>':'<span aria-current="page">'+esc(x[0])+'</span>');}).join('')+'</nav>';}
/* barra de avance hacia el envío gratis; con piezas de gran peso, el aviso de envío por cotizar */
function tramo(e){var f=$m(e.falta);return e.k==='gratis'?'Ya tiene envío gratis':e.avance>=0.9?'Está a punto: solo '+f+' más':e.avance>=0.7?'Ya casi: le faltan '+f:'Le faltan '+f+' para el envío gratis';}
function envioCorto(){var e=totales().env;return e.k==='cotizar'?'El envío de este pedido se cotiza aparte.':tramo(e)+'.';}
var avPrev=null;
function barra(e){
 if(e.k==='cotizar')return '<div class="envb cz"><p><b>Envío por cotizar.</b> Su pedido lleva piezas de gran peso o con peso sin confirmar: un asesor le confirma el costo del envío antes de despachar. El total no lo incluye.</p></div>';
 var pc=Math.round(e.avance*100),t=tramo(e),de=avPrev==null?e.avance:avPrev;
 return '<div class="envb'+(e.k==='gratis'?' ok':'')+'"><p id="envb-t">'+esc(t)+'</p><div class="envb-b" role="progressbar" aria-labelledby="envb-t" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pc+'" aria-valuetext="'+esc(pc+' %. '+t)+'"><i style="transform:scaleX('+de+')" data-a="'+e.avance+'"></i></div>'+
  (e.k==='gratis'?'':'<p class="envb-n">'+ENVIO_TXT+'</p>')+'</div>';
}
function animaBarras(){
 var bs=$$('.envb-b i[data-a]');if(!bs.length)return;
 avPrev=+bs[bs.length-1].dataset.a;
 requestAnimationFrame(function(){requestAnimationFrame(function(){bs.forEach(function(i){i.style.transform='scaleX('+i.dataset.a+')';});});});
}
function resumen(conBoton){
 var t=totales(),n=piezas(),e=t.env;
 return barra(e)+'<dl class="tot"><div><dt>Subtotal ('+n+(n===1?' pieza':' piezas')+')</dt><dd>'+$m(t.s)+'</dd></div><div><dt>Envío</dt><dd>'+(e.k==='cotizar'?'Por cotizar':e.costo?$m(e.costo)+' <small class="iv">IVA incluido</small>':'Gratis')+'</dd></div><div><dt>IVA 16 %</dt><dd>'+$m(t.i)+'</dd></div><div class="gt"><dt>'+(e.k==='cotizar'?'Total sin envío':'Total')+'</dt><dd>'+$m(t.t)+'</dd></div></dl>'+(conBoton||'');
}
var PINTA=[];
function trasPintar(){pintaCuentas();animaBarras();PINTA.forEach(function(f){f();});}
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
 p=Object.assign({},p);
 if((p.l&&!conocida('l',p.l))||(p.m&&!conocida('m',p.m)))return V.nada();
 if(p.l&&LIN[clave(p.l)]){p.t=p.t||LIN[clave(p.l)];delete p.l;}
 var q=p.q||'';
 if(p.l&&!q&&!p.d){
  return seccion('h-res',[['Búsqueda']],p.l,'Sobre cotización.','<div class="vacio"><p>La línea de '+esc(p.l.toLowerCase())+' se cotiza directo con un asesor.</p><p>Envíenos el número de parte o la placa de su equipo y le respondemos con precio y tiempo de entrega el mismo día hábil.</p><p><a class="lk" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+p.l+': ')+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a></p></div>');
 }
 var base=q?buscar(q):p.d?porMedida(+p.d,+p.D,+p.B):ordListado();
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
  :soloMarca?'<div class="vacio"><p>Las piezas de '+esc(mnom)+' se cotizan directo con un asesor.</p><p>Envíenos el número de parte o la placa de su equipo y le respondemos con precio y tiempo de entrega el mismo día hábil.</p><p><a class="lk" href="'+WA+'?text='+encodeURIComponent('Hola, quiero cotizar '+mnom+': ')+'" target="_blank" rel="noopener">Cotizar por WhatsApp</a></p></div>'
  :fil+'<div class="vacio"><p>No encontramos esa pieza en el catálogo en línea.</p><p>Revise el número de parte o escríbanos: la cotizamos el mismo día hábil.</p><p><a class="lk" href="'+WA+'" target="_blank" rel="noopener">Preguntar por WhatsApp</a></p></div>';
 var cuenta=(soloMarca&&!ids.length)?'Sobre cotización.':(ids.length===1?'1 pieza':num(ids.length)+' piezas')+(mq&&!soloMarca?' de '+esc(mnom):'')+'. Precios más IVA.';
 return seccion('h-res',[['Búsqueda']],titulo,cuenta,cuerpo);
};
V.privacidad=function(){return $('#tpl-privacidad').innerHTML;};
/* ?l= solo acepta líneas enlazadas desde la página; ?m=, marcas del catálogo o de la portada */
function conocida(k,v){
 var c=clave(v);if(!c)return false;
 if(k==='m'&&(MARCAS.some(function(m){return clave(m)===c;})||$$('img[data-b]').some(function(i){return clave(i.dataset.b)===c;})))return true;
 return $$('a[href^="#/buscar?"]').some(function(a){if(vApp.contains(a))return false;var r=new RegExp('[?&]'+k+'=([^&]*)').exec(a.getAttribute('href'));try{return !!r&&clave(decodeURIComponent(r[1]))===c;}catch(e){return false;}});
}
function aviso(id,h1,cuerpo,rol){return '<section class="sec pv" aria-labelledby="'+id+'"><div class="w g"><div class="ok1"'+(rol?' role="'+rol+'"':'')+'><h1 class="h1" id="'+id+'" tabindex="-1">'+h1+'</h1>'+cuerpo+'</div></div></section>';}
var CONTACTO='<a class="lk" href="'+WA+'" target="_blank" rel="noopener">WhatsApp 56 1129 4121</a><a class="lk" href="mailto:'+CORREO+'">'+CORREO+'</a>';
V.nada=function(){
 return aviso('h-nada','No encontramos esta página.','<p>La dirección está incompleta o la página ya no existe. Busque la pieza por número de parte o continúe desde uno de estos enlaces.</p>'+
  '<form class="bus2" role="search"><label for="q-nada">Número de parte</label><div class="row"><input id="q-nada" type="search" name="q" autocomplete="off" spellcheck="false" placeholder="Ej. 6205-2RS, UCP205, 30207"><button type="submit" class="bt">Buscar</button></div></form>'+
  '<p class="acc"><a class="lk" href="#/">Inicio</a><a class="lk" href="#/buscar?todo=1">Catálogo completo</a><a class="lk" href="#/carrito">Carrito</a><a class="lk" href="#contacto">Atención y contacto</a></p>');
};
/* vistas que necesitan el catálogo mientras llega datos.json, o si no llegó */
function espera(){
 if(cargando)return aviso('h-carga','Cargando el catálogo…','<p>Un momento: estamos trayendo precios y existencias.</p>','status');
 return aviso('h-carga','No pudimos cargar el catálogo.','<p>Revise su conexión e intente de nuevo. Si sigue sin cargar, escríbanos y le atendemos por WhatsApp o por correo.</p><p class="acc"><button type="button" class="bt" data-reintenta>Reintentar</button>'+CONTACTO+'</p>','alert');
}

/* ---------- navegación ---------- */
var vInicio=$('#v-inicio'),vApp=$('#v-app');
function ruta(){
 var h=location.hash||'#/';
 if(h.indexOf('#/')!==0){
  var id;try{id=decodeURIComponent(h.slice(1));}catch(e){pinta('nada',V.nada,{});return;}
  muestraInicio();var el=document.getElementById(id);if(el)requestAnimationFrame(function(){el.scrollIntoView();if(el.id==='buscar')$('#q-parte').focus({preventScroll:true});});return;}
 var a=h.slice(2).split('?'),seg=a[0].split('/'),p={};
 (a[1]||'').split('&').forEach(function(kv){if(!kv)return;var x=kv.split('=');try{p[x[0]]=decodeURIComponent((x[1]||'').replace(/\+/g,' '));}catch(e){p[x[0]]=x[1]||'';}});
 if(!seg[0]){muestraInicio();if(!ruta.keep)window.scrollTo(0,0);ruta.keep=false;return;}
 if(seg[0]==='p')p.id=seg[1];
 var v=Object.prototype.hasOwnProperty.call(V,seg[0])?seg[0]:'nada';
 pinta(v,V[v],p);
}
/* pinta una vista interior; sin catálogo todavía, todas menos el aviso de privacidad y "no encontrada" esperan (ruta.espera) */
function pinta(v,fn,p){
 var sin=!CAT.length&&v!=='privacidad'&&v!=='nada';
 ruta.espera=sin;
 vApp.innerHTML=sin?espera():fn(p);trasPintar();vInicio.hidden=true;vApp.hidden=false;pg.classList.add('interior');
 pg.classList.toggle('en-pago',v==='pago'&&!sin);pg.classList.toggle('en-carrito',v==='carrito'&&!sin);
 var t=sin?'':{buscar:'Búsqueda',p:(CAT[+p.id]||[''])[0],carrito:'Carrito',pago:'Pago',gracias:'Su pedido',masiva:'Cotizaciones masivas',automotriz:'Automotriz',privacidad:'Aviso de privacidad',nada:'Página no encontrada'}[v]||'';
 document.title=(t?t+' · ':'')+'DICOM';
 if(!ruta.keep){window.scrollTo(0,0);var h1=$('h1',vApp);if(h1)h1.focus({preventScroll:true});}
 ruta.keep=false;
}
function repinta(){ruta.keep=true;ruta();}
function muestraInicio(){ruta.espera=false;pg.classList.remove('en-pago','en-carrito');vApp.hidden=true;vApp.innerHTML='';vInicio.hidden=false;pg.classList.remove('interior');document.title='Baleros, rodamientos y chumaceras en CDMX | DICOM';}
window.addEventListener('hashchange',ruta);
var mm=$('#menu-movil'),mb=$('button[aria-controls="menu-movil"]');if(mm&&mb)mm.addEventListener('click',function(e){if(e.target.closest('a')){mm.style.display='none';mb.setAttribute('aria-expanded','false');}});

/* ---------- eventos ---------- */
document.addEventListener('click',function(ev){
 /* data-add sin número es el botón de la cotización masiva (mismo efecto de compra); lo atiende js/masiva.js */
 var b=ev.target.closest('[data-add]');if(b&&!/^\d+$/.test(b.dataset.add))b=null;
 if(b){var q=1;if(b.dataset.qty){q=Math.max(1,parseInt($(b.dataset.qty).value,10)||1);}var n=agrega(b.dataset.add,q),hay=tope(b.dataset.add);
  if(b.dataset.qty){$('#pmsg').innerHTML=(n===q?'Agregado al carrito. ':n>0?'Solo hay '+hay+' en existencia: agregamos '+n+'. ':'Solo hay '+hay+' en existencia y ya están en su carrito. ')+esc(envioCorto())+' <a href="#/carrito">Ver carrito</a>';}
  else{var o=b.firstChild.textContent;b.firstChild.textContent=n>0?'Agregado':'Sin más piezas';b.setAttribute('data-ok','');setTimeout(function(){b.firstChild.textContent=o;b.removeAttribute('data-ok');},1600);}
  return;}
 b=ev.target.closest('[data-mas]');if(b){var m=b.previousElementSibling,ab=m.hidden;m.hidden=!ab;b.setAttribute('aria-expanded',ab);b.textContent=ab?'Menos '+b.dataset.mas:'Más '+b.dataset.mas+' ('+m.children.length+')';return;}
 b=ev.target.closest('[data-go]');if(b){if(b.hasAttribute('data-keep'))ruta.keep=true;location.hash=b.dataset.go;return;}
 b=ev.target.closest('[data-reintenta]');if(b){if(/^https?:$/.test(location.protocol)&&window.fetch){frescos();repinta();}else location.reload();return;}
 if(!ev.target.closest('.bus'))cierraSug();
});
document.addEventListener('submit',function(ev){
 var f=ev.target;ev.preventDefault();
 if(f.classList.contains('bus')){var q=$('#q-parte').value.trim();cierraSug();if(q)location.hash='#/buscar?q='+encodeURIComponent(q);return;}
 if(f.classList.contains('bus2')){var q2=$('input',f).value.trim();if(q2)location.hash='#/buscar?q='+encodeURIComponent(q2);else $('input',f).focus();return;}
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
 if(ruta.espera||(/^#\/[a-z]/.test(location.hash)&&!/^#\/(pago|gracias)/.test(location.hash)))repinta();
 enReposo(ix);
}
function frescos(){
 if(!/^https?:$/.test(location.protocol)||!window.fetch)return;
 cargando=true;
 fetch('datos.json',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
  .then(function(d){if(!valido(d))throw new Error('formato');cambia(d);})
  .catch(function(){if(cargando){cargando=false;if(ruta.espera)repinta();}});
}

/* API para las demás vistas (js/ficha.js, js/compra.js) */
window.DICOM={
 get cat(){return CAT;},get datos(){return D;},get marcas(){return MARCAS;},
 pieza:pieza,idDe:idDe,ix:ix,buscar:buscar,porMedida:porMedida,
 $:$,$$:$$,clave:clave,norm:norm,esc:esc,$m:$m,num:num,r2:r2,
 desc:desc,marcaVis:marcaVis,grupoNom:grupoNom,color:color,logo:logo,fotoHtml:fotoHtml,fotoInfo:fotoInfo,fotoSola:fotoSola,cajaDe:cajaDe,esCandado:esCandado,entrega:entrega,sale:sale,horaMx:horaMx,corte:corte,feriados:feriados,pintaCuentas:pintaCuentas,cotiza:cotiza,precioCot:precioCot,correoCotiza:correoCotiza,
 cart:cart,agrega:agrega,guardar:guardar,vaciar:vaciar,totales:totales,piezas:piezas,tope:tope,envio:envio,envioCorto:envioCorto,barra:barra,pesada:pesada,
 ENVIO_MINIMO:ENVIO_MINIMO,ENVIO_COSTO:ENVIO_COSTO,ENVIO_PESO_MAX:ENVIO_PESO_MAX,ENVIO_TXT:ENVIO_TXT,
 tarjeta:tarjeta,migas:migas,resumen:resumen,V:V,ruta:ruta,repinta:repinta,alPintar:function(f){PINTA.push(f);},
 WA:WA,IVA:IVA,CORREO:CORREO,VENTAS:VENTAS,
 /* renglones de la liga ?cot= (una sola vez; null si la página no se abrió con ella) */
 ligaCot:function(){var c=COT;COT=null;return c;}
};

pintaCuenta();pintaPortada();frescos();
/* la primera ruta espera a que ficha.js y compra.js se registren */
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){ruta();enReposo(ix);});else{ruta();enReposo(ix);}
})();
