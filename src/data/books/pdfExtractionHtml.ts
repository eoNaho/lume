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
