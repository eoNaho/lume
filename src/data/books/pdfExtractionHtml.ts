import { PDF_RANGE_BYTES, PDF_RANGE_JS } from './pdfRange';

/** pdf.js text order is shared with the reader so match offsets can be mapped back to the page. */
export const PDF_PAGE_TEXT_JS = `
function lumePageText(items){
  return items.map(function(item){return item.str||'';}).join(' ').replace(/\\s+/g,' ').trim().normalize('NFC');
}
`;

const BRIDGE = `
${PDF_RANGE_JS}
${PDF_PAGE_TEXT_JS}
(function(){
  var pdf=null,task=null;
  function post(data){window.ReactNativeWebView?.postMessage(JSON.stringify(data));}
  pdfjsLib.GlobalWorkerOptions.workerSrc='pdf.worker.js';
  window.__openPdfForIndex=function(size){
    var transport=lumePdfTransport(size,function(begin,end){post({t:'range',begin:begin,end:end});},${PDF_RANGE_BYTES});
    window.__lumeRange=transport.receive;
    task=pdfjsLib.getDocument(transport.options);
    task.promise.then(function(value){
      pdf=value;post({t:'opened',pages:pdf.numPages});
    }).catch(function(){post({t:'unreadable'});});
  };
  window.__pdfIndexPage=function(page){
    if(!pdf) return;
    pdf.getPage(page).then(async function(p){
      try{
        var content=await p.getTextContent();
        post({t:'text',page:page,text:lumePageText(content.items).slice(0,1000000)});
      }finally{p.cleanup();}
    }).catch(function(){post({t:'text',page:page,text:''});});
  };
  // Capa (primeira página desenhada) e metadados de verdade (Info e XMP), para PDFs que entram sem capa.
  window.__pdfCover=function(width){
    if(!pdf) return;
    function text(v){return v==null?'':Array.isArray(v)?v.join(', '):String(v);}
    Promise.all([pdf.getMetadata().catch(function(){return null;}),pdf.getPage(1)]).then(async function(r){
      var meta=r[0],p=r[1],cover='';
      try{
        var base=p.getViewport({scale:1});
        var vp=p.getViewport({scale:Math.min(4,width/base.width)});
        var h=Math.min(Math.ceil(vp.height),width*3);
        var c=document.createElement('canvas');c.width=Math.ceil(vp.width);c.height=h;
        var ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
        await p.render({canvasContext:ctx,viewport:vp}).promise;
        cover=c.toDataURL('image/jpeg',0.7);
      }catch(e){cover='';}finally{p.cleanup();}
      var info=(meta&&meta.info)||{},xmp=meta&&meta.metadata;
      var title=text(xmp&&xmp.get&&xmp.get('dc:title'))||text(info.Title);
      var author=text(xmp&&xmp.get&&xmp.get('dc:creator'))||text(info.Author);
      post({t:'cover',cover:cover,title:title.slice(0,300),author:author.slice(0,300),pages:pdf.numPages});
    }).catch(function(){post({t:'cover',cover:'',title:'',author:'',pages:pdf?pdf.numPages:0});});
  };
  post({t:'ready'});
})();
`;

export function buildPdfExtractionDocument(pdfJs: string, workerJs: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'">
</head><body>
<script>${pdfJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${workerJs.replace(/<\/script/gi, '<\\/script')}</script>
<script>${BRIDGE}</script></body></html>`;
}
