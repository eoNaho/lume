/**
 * Página HTML que desenha um PDF com pdf.js dentro da WebView. O pdf.js é embutido (funciona offline).
 * App → página: `__load(base64, pagina)`, `__goto(n)`, `__turn(±1)`.
 * App → página também: `__search(id, texto)`.
 * Página → app: pages (total), page (atual), toc (sumário), search (resultados), word (toque longo numa palavra), error.
 */

export interface PdfTheme {
  bg: string;
  /** Inverter as cores do PDF (tema escuro). */
  invert: boolean;
}

/**
 * Busca sem acento nem maiúscula, igual à de src/data/books/search.ts (test/pdfInfo.test.ts confere a paridade).
 * Um caractere vira um caractere, para os índices do texto original continuarem valendo.
 */
export const SEARCH_JS = `
function lumeFold(s){var o='';for(var i=0;i<s.length;i++){var ch=s[i];var b=ch.normalize('NFD')[0]||ch;var l=b.toLowerCase();o+=(l.length===1?l:ch);}return o;}
function lumeSnippets(text,query,max,ctx){var q=lumeFold(query.trim());if(q.length<2)return [];var hay=lumeFold(text),out=[],from=0;while(out.length<max){var i=hay.indexOf(q,from);if(i<0)break;var st=Math.max(0,i-ctx),en=Math.min(text.length,i+q.length+ctx);out.push((st>0?'\u2026':'')+text.slice(st,en).trim()+(en<text.length?'\u2026':''));from=i+q.length;}return out;}
`;

/**
 * Palavra sob um ponto da página. `boxes` são os trechos de texto do pdf.js já em pixels do canvas:
 * {s: texto, x, y: linha de base, w: largura, h: altura}. Devolve {w: palavra, c: trecho inteiro} ou null.
 * O caractere é estimado pela posição dentro da largura do trecho (o pdf.js não dá a caixa de cada letra).
 */
export const WORD_AT_JS = `
function lumeWordAt(boxes,px,py){
  var re=/[\\p{L}\\p{N}'’-]/u;
  for(var i=0;i<boxes.length;i++){
    var b=boxes[i];
    if(!b.s||!(b.w>0)||px<b.x||px>b.x+b.w||py<b.y-b.h||py>b.y+b.h*0.3) continue;
    var k=Math.min(b.s.length-1,Math.max(0,Math.floor((px-b.x)/b.w*b.s.length)));
    if(!re.test(b.s.charAt(k))) return null;
    var a=k,z=k;
    while(a>0&&re.test(b.s.charAt(a-1))) a--;
    while(z<b.s.length-1&&re.test(b.s.charAt(z+1))) z++;
    return {w:b.s.slice(a,z+1),c:b.s};
  }
  return null;
}
`;

const BRIDGE = `
${SEARCH_JS}
${WORD_AT_JS}
(function(){
  var canvas=document.getElementById('c'), ctx=canvas.getContext('2d');
  var pdf=null, cur=1, busy=false, pending=null, curPage=null, curVp=null;
  function post(o){ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
  // O worker vai como script comum: o pdf.js o usa no modo principal, sem depender de Web Worker/Blob (varia entre WebViews).
  pdfjsLib.GlobalWorkerOptions.workerSrc='pdf.worker.js';

  function show(n){
    if(!pdf) return;
    n=Math.max(1,Math.min(pdf.numPages,n));
    if(busy){pending=n;return;}
    busy=true; cur=n;
    pdf.getPage(n).then(function(p){
      var w=document.documentElement.clientWidth;
      var base=p.getViewport({scale:1});
      var scale=(w/base.width)*Math.min(2,window.devicePixelRatio||1);
      var vp=p.getViewport({scale:scale});
      curPage=p; curVp=vp;
      canvas.width=vp.width; canvas.height=vp.height;
      return p.render({canvasContext:ctx,viewport:vp}).promise;
    }).then(function(){
      busy=false; window.scrollTo(0,0); post({t:'page',p:cur});
      if(pending!==null){var q=pending;pending=null;show(q);}
    }).catch(function(e){busy=false;post({t:'error',m:String(e&&e.message||e)});});
  }

  window.__load=function(b64,page){
    try{
      var raw=atob(b64), u=new Uint8Array(raw.length);
      for(var i=0;i<raw.length;i++) u[i]=raw.charCodeAt(i);
      pdfjsLib.getDocument({data:u}).promise.then(function(d){
        pdf=d; post({t:'pages',n:d.numPages}); show(page||1); loadOutline();
      }).catch(function(e){post({t:'error',m:String(e&&e.message||e)});});
    }catch(e){post({t:'error',m:String(e&&e.message||e)});}
  };
  window.__goto=show;
  // texto da página atual, para a leitura em voz alta
  window.__speech=function(){
    if(!curPage){post({t:'speech',text:''});return;}
    curPage.getTextContent().then(function(tc){
      post({t:'speech',text:tc.items.map(function(it){return it.str+(it.hasEOL?'\\n':' ');}).join('')});
    }).catch(function(){post({t:'speech',text:''});});
  };

  // Busca: lê o texto página a página (até 80 resultados) e responde com {t:'search', id, hits:[{p, s}]}.
  window.__search=function(id,q){
    if(!pdf){post({t:'search',id:id,hits:[]});return;}
    var hits=[],i=1;
    function next(){
      if(i>pdf.numPages||hits.length>=80){post({t:'search',id:id,hits:hits});return;}
      var n=i++;
      pdf.getPage(n).then(function(p){return p.getTextContent();}).then(function(tc){
        var text=tc.items.map(function(it){return it.str;}).join(' ').replace(/\\s+/g,' ').trim();
        lumeSnippets(text,q,2,40).forEach(function(s){hits.push({p:n,s:s});});
        next();
      }).catch(next);
    }
    next();
  };

  // Sumário: os marcadores do próprio PDF, achatados com o nível de cada um.
  function loadOutline(){
    pdf.getOutline().then(function(ol){
      if(!ol||!ol.length){post({t:'toc',items:[]});return;}
      var flat=[];
      (function walk(list,d){list.forEach(function(it){flat.push({label:it.title||'',dest:it.dest,d:d});if(it.items&&it.items.length)walk(it.items,d+1);});})(ol,0);
      flat=flat.slice(0,300);
      var out=[],k=0;
      function step(){
        if(k>=flat.length){post({t:'toc',items:out});return;}
        var it=flat[k++];
        var destP=typeof it.dest==='string'?pdf.getDestination(it.dest):Promise.resolve(it.dest);
        destP.then(function(dest){
          if(!dest||dest[0]===undefined||dest[0]===null) return;
          return typeof dest[0]==='object'?pdf.getPageIndex(dest[0]):Promise.resolve(dest[0]);
        }).then(function(idx){
          if(typeof idx==='number'&&it.label) out.push({label:it.label,depth:Math.min(it.d,3),p:idx+1});
          step();
        }).catch(step);
      }
      step();
    }).catch(function(){post({t:'toc',items:[]});});
  }
  window.__turn=function(d){show(cur+d);};

  // Toque longo numa palavra: o PDF é um canvas (sem texto selecionável), então achamos o texto pela posição.
  function wordAtPoint(x,y){
    if(!curPage||!curVp) return;
    var page=curPage, vp=curVp, r=canvas.getBoundingClientRect();
    var px=(x-r.left)*canvas.width/r.width, py=(y-r.top)*canvas.height/r.height;
    page.getTextContent().then(function(tc){
      var boxes=tc.items.map(function(it){
        var t=pdfjsLib.Util.transform(vp.transform,it.transform);
        return {s:it.str,x:t[4],y:t[5],w:it.width*vp.scale,h:Math.sqrt(t[2]*t[2]+t[3]*t[3])};
      });
      var hit=lumeWordAt(boxes,px,py);
      if(hit) post({t:'word',q:hit.w,c:hit.c});
    }).catch(function(){});
  }
  var down=null, hold=null;
  window.addEventListener('touchstart',function(e){
    var p=e.changedTouches[0];down={x:p.clientX,y:p.clientY,t:Date.now()};
    clearTimeout(hold); hold=setTimeout(function(){ if(down){var d=down;down=null;wordAtPoint(d.x,d.y);} },500);
  },{passive:true});
  window.addEventListener('touchmove',function(e){
    var p=e.changedTouches[0];
    if(down&&(Math.abs(p.clientX-down.x)>10||Math.abs(p.clientY-down.y)>10)){clearTimeout(hold);down=null;}
  },{passive:true});
  window.addEventListener('touchend',function(e){
    clearTimeout(hold);
    if(!down) return; var p=e.changedTouches[0];
    var tap=Date.now()-down.t<280&&Math.abs(p.clientX-down.x)<10&&Math.abs(p.clientY-down.y)<10; down=null;
    var zoomed=window.visualViewport&&window.visualViewport.scale>1.05;
    if(!tap||zoomed) return;
    show(cur+(p.clientX/window.innerWidth<0.35?-1:1));
  },{passive:true});
  post({t:'ready'});
})();
`;

export function buildPdfDocument(pdfJs: string, workerJs: string, theme: PdfTheme): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=5,user-scalable=yes">
<style>html,body{margin:0;background:${theme.bg}}canvas{display:block;width:100%;height:auto;${theme.invert ? 'filter:invert(1) hue-rotate(180deg);' : ''}}</style></head>
<body><canvas id="c"></canvas>
<script>${pdfJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${workerJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${BRIDGE}</script></body></html>`;
}
