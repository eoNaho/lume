import { bytesToBase64 } from './base64';
import type { ByteSource } from './zip';

export const PDF_RANGE_BYTES = 256 * 1024;

/** Shared by HTML pages that read a PDF through its native file handle. */
export const PDF_RANGE_JS = `
function lumePdfTransport(size,request,chunkSize){
  var transport=new pdfjsLib.PDFDataRangeTransport(size,null,true),ranges=new Map();
  transport.requestDataRange=function(begin,end){
    ranges.set(begin,{end:end,bytes:null,offset:0});
    request(begin,end);
  };
  function receive(begin,offset,b64){
    var range=ranges.get(begin);
    if(!range||range.offset!==offset)return;
    var raw=atob(b64);
    if(!range.bytes)range.bytes=new Uint8Array(range.end-begin);
    for(var i=0;i<raw.length;i++)range.bytes[offset+i]=raw.charCodeAt(i);
    range.offset+=raw.length;
    if(range.offset===range.bytes.length){
      ranges.delete(begin);
      transport.onDataRange(begin,range.bytes);
    }
  }
  return {
    receive:receive,
    options:{range:transport,rangeChunkSize:chunkSize,disableStream:true,disableAutoFetch:true,isEvalSupported:false}
  };
}
`;

export function validPdfRange(size: number, begin: unknown, end: unknown): boolean {
  return typeof begin === 'number' && typeof end === 'number'
    && Number.isSafeInteger(begin) && Number.isSafeInteger(end)
    && begin >= 0 && begin < end && end <= size;
}

/** Smaller commands avoid passing the whole PDF through the native JS bridge. */
export async function sendPdfRange(
  source: ByteSource, begin: number, end: number, send: (script: string) => void, alive: () => boolean,
): Promise<void> {
  if (!validPdfRange(source.size, begin, end)) throw new Error('Faixa inválida no PDF.');
  for (let at = begin; at < end && alive(); at += PDF_RANGE_BYTES) {
    const length = Math.min(PDF_RANGE_BYTES, end - at);
    const bytes = await source.read(at, length);
    if (!alive()) return;
    if (bytes.length !== length) throw new Error('O arquivo PDF mudou durante a leitura.');
    send(`window.__lumeRange(${begin},${at - begin},${JSON.stringify(bytesToBase64(bytes))});true;`);
  }
}
