import { highlightColors, highlightPalette } from '../../theme/highlights';
import type { PdfHighlightRange } from '../../domain/types';
import { PDF_PAGE_TEXT_JS } from './pdfExtractionHtml';
import { PDF_RANGE_BYTES, PDF_RANGE_JS } from './pdfRange';
import { SELECTION_BRIDGE, selectionCss } from './selectionBridge';

/**
 * Página HTML que desenha um PDF com pdf.js dentro da WebView. O pdf.js é embutido (funciona offline).
 * App → página: `__load(base64, pagina, senha)`, `__loadRange(tamanho, pagina, senha)`, `__goto(n)`, `__turn(±1)`.
 * App → página também: `__search(id, texto)` e `__pdfPassword(senha)` (resposta da senha de PDF protegido).
 * Página → app: pages, page, toc, search, word, highlight (trecho e âncora), password e error.
 */

export interface PdfTheme {
  bg: string;
  fg?: string;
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
export const CROP_JS = `
function lumeCropBox(items,pageW,pageH,pad){
  pad=pad||16; var minX=pageW,minY=pageH,maxX=0,maxY=0,found=false;
  for(var i=0;i<items.length;i++){
    var it=items[i]; if(!it.str||!String(it.str).trim()||!it.transform) continue;
    var t=it.transform,x=t[4],y=t[5],h=Math.abs(t[3])||8,w=it.width||0;
    minX=Math.min(minX,x); minY=Math.min(minY,y-h); maxX=Math.max(maxX,x+w); maxY=Math.max(maxY,y); found=true;
  }
  if(!found) return {x:0,y:0,w:pageW,h:pageH};
  var x=Math.max(0,minX-pad), y=Math.max(0,minY-pad);
  return {x:x,y:y,w:Math.min(pageW-x,Math.max(32,maxX+pad-x)),h:Math.min(pageH-y,Math.max(32,maxY+pad-y))};
}
`;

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
${SELECTION_BRIDGE}
${SEARCH_JS}
${WORD_AT_JS}
${CROP_JS}
${PDF_PAGE_TEXT_JS}
${PDF_RANGE_JS}
(function(){
  var canvas=document.getElementById('c'), ctx=canvas.getContext('2d');
  var layer=document.getElementById('text'), paint=document.getElementById('marks');
  var pdf=null, cur=1, busy=false, pending=null, curPage=null, curVp=null, zoom=1, crop=false, flow='page';
  var loading=null, passwordCb=null, passwordCancelled=false;
  var spans=[], marks=[], searchRange=null, textReady=false;
  function post(o){ if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
  // O worker vai como script comum: o pdf.js o usa no modo principal, sem depender de Web Worker/Blob (varia entre WebViews).
  pdfjsLib.GlobalWorkerOptions.workerSrc='pdf.worker.js';

  function drawMarks(){
    paint.replaceChildren();
    if(!textReady) return;
    var origin=paint.getBoundingClientRect();
    function draw(r,color){
      var a=spans[r.startSpan]&&spans[r.startSpan].firstChild;
      var b=spans[r.endSpan]&&spans[r.endSpan].firstChild;
      if(!a||!b||r.startOffset>a.length||r.endOffset>b.length) return;
      var range=document.createRange();
      range.setStart(a,r.startOffset);range.setEnd(b,r.endOffset);
      var first;
      Array.from(range.getClientRects()).forEach(function(rect){
        if(!rect.width||!rect.height) return;
        var block=document.createElement('div');
        if(color) block.dataset.color=color;
        block.style.left=(rect.left-origin.left)+'px';block.style.top=(rect.top-origin.top)+'px';
        block.style.width=rect.width+'px';block.style.height=rect.height+'px';
        paint.appendChild(block);
        if(!first)first=block;
      });
      return first;
    }
    marks.forEach(function(item){
      if(item.page===cur&&item.pdfRange) draw(item.pdfRange,item.color);
    });
    if(searchRange)return draw(searchRange,'yellow');
  }
  window.__pdfHighlights=function(value){marks=value;drawMarks();};

  function renderText(page,vp){
    layer.style.setProperty('--scale-factor',vp.scale);
    return page.getTextContent().then(function(content){
      return pdfjsLib.renderTextLayer({
        textContentSource:content,container:layer,viewport:vp,textDivs:spans
      }).promise;
    }).then(function(){
      spans.forEach(function(span,index){span.dataset.span=String(index);});
      textReady=true;drawMarks();
    }).catch(function(){layer.replaceChildren();});
  }

  function findPassage(query,preferredOffset){
    var words=lumeFold(query.trim()).split(/\\s+/).filter(Boolean);
    if(!words.length)return null;
    var starts=[],text='';
    spans.forEach(function(span,index){
      if(index>0)text+=' ';
      starts.push(text.length);
      text+=span.textContent;
    });
    var pattern=words.map(function(word){
      return Array.from(word).map(function(ch){return '\\\\u{'+ch.codePointAt(0).toString(16)+'}';}).join('');
    }).join('\\\\s+');
    var re=new RegExp(pattern,'gu'),folded=lumeFold(text),hit=re.exec(folded);
    if(!hit)return null;
    if(typeof preferredOffset==='number'){
      var at=0,count=0,closest=Infinity,candidate=hit;
      do{
        var before=text.slice(at,candidate.index).replace(/\\s+/g,' ');
        count+=(at===0?before.trimStart():before).length;
        at=candidate.index;
        var delta=Math.abs(count-preferredOffset);
        if(delta>=closest)break;
        hit=candidate;closest=delta;
      }while((candidate=re.exec(folded)));
    }
    var start=hit.index,end=start+hit[0].length;
    var a=starts.findIndex(function(pos,i){return start>=pos&&start<pos+spans[i].textContent.length;});
    var b=starts.findIndex(function(pos,i){return end>pos&&end<=pos+spans[i].textContent.length;});
    if(a<0||b<0)return null;
    return {startSpan:a,startOffset:start-starts[a],endSpan:b,endOffset:end-starts[b]};
  }

  function endpoint(node,offset){
    var element=node.nodeType===3?node.parentElement:node;
    if(!element||!layer.contains(element)||!element.hasAttribute('data-span')) return null;
    return {index:Number(element.dataset.span),offset:node.nodeType===3?offset:(offset?element.textContent.length:0)};
  }
  lumeSelection(layer,function(range){
    if(!textReady) return;
      var start=endpoint(range.startContainer,range.startOffset),end=endpoint(range.endContainer,range.endOffset);
      if(!start||!end) return;
      var quote=String(range).replace(/\\s+/g,' ').trim();
      if(!quote||quote.length>2000) return;
      post({t:'select',q:quote,c:spans[start.index].textContent,p:cur,r:{startSpan:start.index,startOffset:start.offset,endSpan:end.index,endOffset:end.offset}});
  });

  function paintPage(p,targetCanvas,targetLayer,targetPaint){
    var w=document.documentElement.clientWidth;
    var base=p.getViewport({scale:1});
    return (crop?p.getTextContent():Promise.resolve({items:[]})).then(function(tc){
      var box=crop?lumeCropBox(tc.items,base.width,base.height,16):{x:0,y:0,w:base.width,h:base.height};
      var vp=p.getViewport({scale:(w/box.w)*zoom}), density=Math.min(2,window.devicePixelRatio||1);
      var cctx=targetCanvas.getContext('2d');
      targetCanvas.width=vp.width*density; targetCanvas.height=vp.height*density;
      targetCanvas.style.width=w*zoom+'px';
      targetCanvas.style.height=vp.height+'px';
      if(targetCanvas===canvas){ curPage=p; curVp=p.getViewport({scale:vp.scale*density}); ctx=cctx; }
      return p.render({canvasContext:cctx,viewport:vp,transform:[density,0,0,density,0,0]}).promise.then(function(){
        if(targetLayer===layer) return renderText(p,vp);
      });
    });
  }
  function show(n,match){
    if(!pdf) return;
    n=Math.max(1,Math.min(pdf.numPages,n));
    if(busy){pending={page:n,match:match};return;}
    busy=true; cur=n;
    textReady=false;window.getSelection().removeAllRanges();
    spans=[];searchRange=null;layer.replaceChildren();paint.replaceChildren();
    document.body.classList.toggle('scroll',flow==='scroll');
    pdf.getPage(n).then(function(p){
      return paintPage(p,canvas,layer,paint);
    }).then(function(){
      busy=false;
      if(flow!=='scroll') window.scrollTo(0,0);
      if(match&&textReady){
        searchRange=findPassage(match.text,match.offset);
        var target=drawMarks();
        if(target)window.scrollTo(0,Math.max(0,target.offsetTop-window.innerHeight*0.3));
      }
      post({t:'page',p:cur,rebase:!!match});
      if(flow==='scroll'&&n<pdf.numPages){
        pdf.getPage(n+1).then(function(p){
          var extra=document.getElementById('next');
          if(!extra){
            extra=document.createElement('canvas'); extra.id='next';
            extra.style.display='block'; extra.style.width='100%'; extra.style.height='auto';
            document.getElementById('stack').appendChild(extra);
          }
          extra.style.filter=canvas.style.filter;
          return paintPage(p,extra,null,null);
        }).catch(function(){});
      }
      if(pending!==null){var q=pending;pending=null;show(q.page,q.match);}
    }).catch(function(e){busy=false;post({t:'error',m:String(e&&e.message||e)});});
  }

  // PDF protegido: o pdf.js pede a senha e o app mostra uma folha para digitar. Sem senha, nada abre.
  function openDocument(options,page){
    passwordCancelled=false;
    loading=pdfjsLib.getDocument(options);
    loading.onPassword=function(updatePassword,reason){
      passwordCb=updatePassword;
      post({t:'password',wrong:reason===2});
    };
    loading.promise.then(function(d){
      loading=null; passwordCb=null;
      pdf=d; post({t:'pages',n:d.numPages}); show(page||1); loadOutline();
    }).catch(function(e){
      if(passwordCancelled) return;
      post({t:'error',m:String(e&&e.message||e)});
    });
  }
  window.__pdfPassword=function(value){
    var cb=passwordCb;
    passwordCb=null;
    if(value===null){
      passwordCancelled=true;
      try{ if(loading) loading.destroy(); }catch(e){}
      loading=null;
      return;
    }
    if(cb) cb(String(value));
  };
  window.__load=function(b64,page,pw){
    try{
      var raw=atob(b64), u=new Uint8Array(raw.length);
      for(var i=0;i<raw.length;i++) u[i]=raw.charCodeAt(i);
      var options={data:u};
      if(pw) options.password=pw;
      openDocument(options,page);
    }catch(e){post({t:'error',m:String(e&&e.message||e)});}
  };
  // PDF grande: o app entrega as faixas sob demanda. O arquivo não passa inteiro pela ponte.
  window.__loadRange=function(size,page,pw){
    var bridge=lumePdfTransport(size,function(begin,end){
      post({t:'range',b:begin,e:end});
    },${PDF_RANGE_BYTES});
    window.__lumeRange=bridge.receive;
    if(pw) bridge.options.password=pw;
    openDocument(bridge.options,page);
  };
  window.__goto=function(page,text,offset){show(page,text?{text:text,offset:offset}:null);};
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
        var text=lumePageText(tc.items);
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
  window.__setZoom=function(z){
    var n=Number(z);
    if(!isFinite(n)) return;
    var next=Math.min(2.5,Math.max(0.8,n));
    if(Math.abs(next-zoom)<0.01) return;
    zoom=next;
    if(curPage) show(cur);
  };
  window.__setCrop=function(v){ crop=!!v; if(curPage) show(cur); };
  window.__setFlow=function(f){ flow=f==='scroll'?'scroll':'page'; if(pdf) show(cur); };

  // Fallback do dicionário caso a camada de seleção não consiga ser desenhada.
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
    clearTimeout(hold); hold=setTimeout(function(){ if(down&&!busy&&!textReady){var d=down;down=null;wordAtPoint(d.x,d.y);} },500);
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
    if(!tap||zoomed||String(window.getSelection())) return;
    var x=p.clientX/window.innerWidth;
    if(x<0.28) show(cur-1);
    else if(x>0.72) show(cur+1);
    else post({t:'chrome'});
  },{passive:true});
  post({t:'ready'});
})();
`;

export function buildPdfDocument(pdfJs: string, workerJs: string, theme: PdfTheme): string {
  const colors = highlightColors.map((color) => `#marks [data-color="${color}"]{background:${highlightPalette[color][theme.invert ? 'dark' : 'light']}}`).join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=5,user-scalable=yes">
<style>
html,body{margin:0;background:${theme.bg};overflow:auto}
#page{position:relative;isolation:isolate}
body.scroll #stack{display:block}
#stack{display:none}
canvas{display:block;width:100%;height:auto;${theme.invert ? 'filter:invert(1) hue-rotate(180deg);' : ''}}
#text,#marks{position:absolute;inset:0;overflow:hidden}
#text{line-height:1;text-size-adjust:none;z-index:2;user-select:none;-webkit-user-select:none}
#text :is(span,br){color:transparent;position:absolute;white-space:pre;transform-origin:0 0}
#marks{pointer-events:none;mix-blend-mode:${theme.invert ? 'screen' : 'multiply'};z-index:1}
#marks div{position:absolute;border-radius:2px;background:${highlightPalette.yellow[theme.invert ? 'dark' : 'light']}}
${colors}
${selectionCss(theme.bg, theme.fg ?? (theme.invert ? '#ffffff' : '#000000'), highlightPalette.yellow[theme.invert ? 'dark' : 'light'])}
</style></head>
<body><main id="page"><canvas id="c"></canvas><div id="marks" aria-hidden="true"></div><div id="text"></div></main><div id="stack"></div>
<script>${pdfJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${workerJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${BRIDGE}</script></body></html>`;
}

export function isPdfHighlightRange(value: unknown): value is PdfHighlightRange {
  if (!value || typeof value !== 'object') return false;
  const { startSpan, startOffset, endSpan, endOffset } = value as PdfHighlightRange;
  if (![startSpan, startOffset, endSpan, endOffset].every((n) => Number.isSafeInteger(n) && n >= 0)) return false;
  return endSpan > startSpan || (endSpan === startSpan && endOffset > startOffset);
}
