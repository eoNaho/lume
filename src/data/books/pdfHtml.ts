/**
 * Página HTML que desenha um PDF com pdf.js dentro da WebView. O pdf.js é embutido (funciona offline).
 * App → página: `__load(base64, pagina)`, `__goto(n)`, `__turn(±1)`.
 * Página → app: pages (total), page (atual), error.
 */

export interface PdfTheme {
  bg: string;
  /** Inverter as cores do PDF (tema escuro). */
  invert: boolean;
}

const BRIDGE = `
(function(){
  var canvas=document.getElementById('c'), ctx=canvas.getContext('2d');
  var pdf=null, cur=1, busy=false, pending=null;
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
        pdf=d; post({t:'pages',n:d.numPages}); show(page||1);
      }).catch(function(e){post({t:'error',m:String(e&&e.message||e)});});
    }catch(e){post({t:'error',m:String(e&&e.message||e)});}
  };
  window.__goto=show;
  window.__turn=function(d){show(cur+d);};

  var down=null;
  window.addEventListener('touchstart',function(e){var p=e.changedTouches[0];down={x:p.clientX,y:p.clientY,t:Date.now()};},{passive:true});
  window.addEventListener('touchend',function(e){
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
