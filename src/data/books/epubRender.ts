import { bytesToBase64 } from './base64';
import { resolvePath, type EpubPackage } from './epub';
import type { EpubPosition } from './epubNavigation';
import type { ZipFile } from './zip';

/**
 * Transforma um capítulo de EPUB em uma página HTML autossuficiente para a WebView:
 * imagens e CSS entram embutidos (a WebView não enxerga dentro do zip), scripts do livro saem,
 * e o tema/fonte do app vencem o estilo do livro. Sem DOM: tudo por expressões regulares.
 */

export interface RenderTheme {
  bg: string;
  fg: string;
  sub: string;
  highlight: string;
}

export interface RenderOpts {
  theme: RenderTheme;
  /** Valor CSS de font-family. */
  fontFamily: string;
  fontSize: number;
}

export interface RenderCfg extends EpubPosition {
  documentId?: number;
  highlights: string[];
}

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};
const mimeOf = (p: string) => MIME[p.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
const MAX_INLINE = 6 * 1024 * 1024;

async function dataUri(zip: ZipFile, path: string, cache: Map<string, string>): Promise<string | null> {
  if (cache.has(path)) return cache.get(path)!;
  const entry = zip.find(path);
  if (!entry || entry.size > MAX_INLINE) return null;
  try {
    const uri = `data:${mimeOf(path)};base64,${bytesToBase64(await zip.read(entry))}`;
    cache.set(path, uri);
    return uri;
  } catch {
    return null;
  }
}

/** Troca cada correspondência (assíncrona) de um regex pelo resultado de `fn`. */
async function replaceAsync(input: string, re: RegExp, fn: (m: RegExpExecArray) => Promise<string>): Promise<string> {
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  re.lastIndex = 0;
  while ((m = re.exec(input))) {
    out += input.slice(last, m.index) + (await fn(m));
    last = m.index + m[0].length;
  }
  return out + input.slice(last);
}

/** CSS do livro sem o que quebra na WebView: @import, fontes embutidas e url() que não resolvemos. */
function cleanCss(css: string): string {
  return css
    .replace(/@import[^;]+;/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(/url\(\s*(?!["']?data:)[^)]*\)/gi, 'none');
}

export const escapeScript = (s: string) => s.replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '');

export async function renderChapter(zip: ZipFile, pkg: EpubPackage, index: number, opts: RenderOpts, cfg: RenderCfg): Promise<string> {
  const item = pkg.spine[index];
  const raw = await zip.readText(item.path);
  const images = new Map<string, string>();

  // CSS: <link rel="stylesheet"> vira <style>
  const head = /<head[\s\S]*?<\/head>/i.exec(raw)?.[0] ?? '';
  let css = '';
  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    if (!/stylesheet/i.test(m[0])) continue;
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(m[0])?.[1];
    if (!href) continue;
    try {
      css += cleanCss(await zip.readText(resolvePath(item.path, href))) + '\n';
    } catch {
      /* folha de estilo ausente */
    }
  }
  for (const m of head.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) css += cleanCss(m[1]) + '\n';

  let body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(raw)?.[1] ?? raw.replace(/<head[\s\S]*?<\/head>/i, '');
  body = body.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '');

  // imagens (<img src>, <image href|xlink:href>)
  body = await replaceAsync(body, /(<(?:img|image)\b[^>]*?\s(?:src|xlink:href|href)\s*=\s*)(["'])([^"']+)\2/gi, async (m) => {
    if (/^data:/i.test(m[3])) return m[0];
    const uri = await dataUri(zip, resolvePath(item.path, m[3]), images);
    return uri ? `${m[1]}${m[2]}${uri}${m[2]}` : `${m[1]}${m[2]}${m[2]}`;
  });

  return buildDocument(body, css, opts, cfg);
}

export function readerCss({ theme, fontFamily, fontSize }: RenderOpts): string {
  return `
  html{background:${theme.bg};-webkit-text-size-adjust:100%}
  body{margin:0;padding:28px 24px 64px;background:${theme.bg}!important;color:${theme.fg}!important;font-family:${fontFamily}!important;font-size:${fontSize}px!important;line-height:1.62!important;word-wrap:break-word;overflow-wrap:anywhere}
  body *{color:${theme.fg}!important;background:transparent!important;font-family:${fontFamily}!important;max-width:100%}
  p{margin:0 0 .9em;text-align:left}
  h1,h2,h3,h4{line-height:1.25;margin:1.2em 0 .6em}
  a{text-decoration:underline;text-decoration-color:${theme.sub}}
  img,svg,video{max-width:100%!important;height:auto!important}
  img{display:block;margin:1em auto}
  pre,code{white-space:pre-wrap}
  mark.lume{background:${theme.highlight}!important;color:inherit!important;border-radius:3px}
  ::selection{background:${theme.highlight}}
  `;
}

/** Ponte WebView ↔ app. Mensagens: scroll (posição), edge (fim/início do capítulo), highlight (trecho selecionado), word (uma palavra selecionada), speech (texto para ler em voz alta), link (href tocado). */
const BRIDGE = `
(function(){
  var cfg=window.__cfg||{p:{ratio:0},hl:[]}, ready=false;
  function post(o){ if(window.ReactNativeWebView){o.v=cfg.v;window.ReactNativeWebView.postMessage(JSON.stringify(o));} }
  function maxScroll(){ return Math.max(0,document.documentElement.scrollHeight-window.innerHeight); }
  function ratio(){ var m=maxScroll(); return m<=0?1:Math.min(1,Math.max(0,window.scrollY/m)); }
  var selector='p,li,blockquote,h1,h2,h3,h4,h5,h6,dt,dd,div';
  function position(target){
    if(!target&&document.elementFromPoint) target=document.elementFromPoint(window.innerWidth/2,36);
    var p={ratio:ratio()}, e=target&&target.closest?target.closest(selector):null;
    if(e){
      var i=Array.prototype.indexOf.call(document.querySelectorAll(selector),e);
      if(i>=0) p.paragraph={index:i,viewportOffset:e.getBoundingClientRect().top};
    }
    return p;
  }
  var st;
  window.addEventListener('scroll',function(){
    if(!ready) return;
    clearTimeout(st);st=setTimeout(function(){post({t:'scroll',p:position()});},120);
  },{passive:true});

  function turn(d){
    if(!ready) return;
    var step=window.innerHeight*0.88, max=maxScroll();
    if(d>0){ if(window.scrollY>=max-4){post({t:'edge',d:1});return;} window.scrollTo(0,Math.min(max,window.scrollY+step)); }
    else { if(window.scrollY<=4){post({t:'edge',d:-1});return;} window.scrollTo(0,Math.max(0,window.scrollY-step)); }
  }
  window.__turn=turn;

  var down=null;
  window.addEventListener('touchstart',function(e){var p=e.changedTouches[0];down={x:p.clientX,y:p.clientY,t:Date.now()};},{passive:true});
  window.addEventListener('touchend',function(e){
    if(!down) return; var p=e.changedTouches[0];
    var tap=Date.now()-down.t<280&&Math.abs(p.clientX-down.x)<10&&Math.abs(p.clientY-down.y)<10; down=null;
    if(!tap||String(window.getSelection())) return;
    if(e.target.closest&&e.target.closest('a')) return;
    turn(p.clientX/window.innerWidth<0.35?-1:1);
  },{passive:true});

  // links do livro: a página não navega sozinha; o app decide (outro capítulo, nota de rodapé ou navegador)
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest?e.target.closest('a'):null;
    if(!a) return;
    var h=a.getAttribute('href'); if(!h) return;
    e.preventDefault(); if(ready) post({t:'link',h:h,p:position(a)});
  },true);

  function around(){
    var n=window.getSelection().anchorNode, e=n&&(n.nodeType===1?n:n.parentElement), b=e&&e.closest?e.closest(selector):null;
    return b?String(b.textContent).replace(/\\s+/g,' ').trim().slice(0,240):'';
  }
  var sel;
  document.addEventListener('selectionchange',function(){
    clearTimeout(sel);
    var single=/^\\S{1,40}$/.test(String(window.getSelection()).trim());
    sel=setTimeout(function(){
      var s=String(window.getSelection()).replace(/\\s+/g,' ').trim();
      if(/^\\S{1,40}$/.test(s)){ post({t:'word',q:s,c:around()}); window.getSelection().removeAllRanges(); }
      else if(s.length>=8){ post({t:'highlight',q:s.slice(0,600)}); window.getSelection().removeAllRanges(); }
    },single?600:900);
  });

  function mark(q){
    if(!q) return false;
    var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null);
    var n;
    while((n=w.nextNode())){
      var i=n.nodeValue.indexOf(q);
      if(i<0||(n.parentNode&&n.parentNode.className==='lume')) continue;
      var r=document.createRange(); r.setStart(n,i); r.setEnd(n,i+q.length);
      var m=document.createElement('mark'); m.className='lume'; r.surroundContents(m); return true;
    }
    return false;
  }
  // texto dos parágrafos que ainda não passaram (do que está na tela até o fim do capítulo), para a leitura em voz alta
  window.__speech=function(){
    var els=document.querySelectorAll('p,li,blockquote,h1,h2,h3,h4,h5,h6'), out=[], n=0;
    for(var i=0;i<els.length&&n<30000;i++){
      var e=els[i];
      if(e.querySelector('p,li,blockquote,h1,h2,h3,h4,h5,h6')||e.getBoundingClientRect().bottom<=2) continue;
      var t=String(e.textContent).replace(/\\s+/g,' ').trim();
      if(t){out.push(t);n+=t.length;}
    }
    post({t:'speech',text:out.join('\\n')});
  };
  window.__mark=mark;

  function restore(){
    var p=cfg.p, anchor=p.anchor, saved=p.paragraph;
    var target=anchor&&(document.getElementById(anchor)||document.getElementsByName(anchor)[0]);
    if(target){target.scrollIntoView();return;}
    var block=saved&&document.querySelectorAll(selector)[saved.index];
    window.scrollTo(0,block?window.scrollY+block.getBoundingClientRect().top-saved.viewportOffset:p.ratio*maxScroll());
  }
  function start(){
    (cfg.hl||[]).forEach(mark);
    restore();
    setTimeout(function(){
      restore();
      requestAnimationFrame(function(){
        ready=true;
        var heading=document.querySelector('h1,h2');
        post({t:'ready',p:position(),heading:heading?heading.textContent.trim().slice(0,160):undefined});
      });
    },250);
  }
  if(document.readyState==='complete') start(); else window.addEventListener('load',start);
})();
`;

export function buildDocument(body: string, bookCss: string, opts: RenderOpts, cfg: RenderCfg): string {
  const { documentId, highlights, ...position } = cfg;
  const json = escapeScript(JSON.stringify({ p: { ...position, ratio: Math.min(1, Math.max(0, position.ratio)) }, v: documentId, hl: highlights }));
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>${bookCss}</style><style>${readerCss(opts)}</style></head><body>${body}
<script>window.__cfg=${json};</script><script>${BRIDGE}</script></body></html>`;
}
