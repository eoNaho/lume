import { bytesToBase64 } from './base64';
import { resolvePath, type EpubPackage } from './epub';
import type { EpubPosition } from './epubNavigation';
import type { ZipFile } from './zip';
import type { HighlightColor } from '../../domain/types';
import { highlightColors, highlightPalette } from '../../theme/highlights';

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
  scheme?: 'light' | 'dark';
}

export interface RenderOpts {
  theme: RenderTheme;
  /** Valor CSS de font-family. */
  fontFamily: string;
  fontSize: number;
  lineSpacing?: number;
  pageMargin?: number;
  justify?: boolean;
  hyphenate?: boolean;
  fontFace?: string;
  language?: string;
  pageMode?: 'scroll' | 'page';
  pageAnimation?: boolean;
  tapZones?: 'default' | 'wide' | 'swapped';
  columns?: 1 | 2;
  indent?: number;
  paragraphGap?: number;
  fontWeight?: number;
}

export interface RenderCfg extends EpubPosition {
  documentId?: number;
  highlights: string[];
  highlightColors?: Record<string, HighlightColor>;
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

  const chapterLanguage = /<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i.exec(raw)?.[1];
  return buildDocument(body, css, { ...opts, language: chapterLanguage || pkg.language || opts.language }, cfg);
}

export function readerCss({ theme, fontFamily, fontSize, lineSpacing = 1.62, pageMargin, justify, hyphenate, fontFace, pageMode, columns, indent, paragraphGap, fontWeight }: RenderOpts): string {
  const spacing = Number.isFinite(lineSpacing) ? Math.min(2.4, Math.max(1.2, lineSpacing)) : 1.62;
  const pad = Number.isFinite(pageMargin) ? Math.min(48, Math.max(12, pageMargin!)) : 24;
  const ink = theme.scheme === 'dark' ? 'dark' : 'light';
  const gap = Number.isFinite(paragraphGap) ? Math.min(1.8, Math.max(0.3, paragraphGap!)) : 0.9;
  const ind = Number.isFinite(indent) ? Math.min(2.4, Math.max(0, indent!)) : 0;
  const weight = fontWeight === 700 ? 700 : 400;
  const cols = columns === 2 ? 2 : 1;
  const paged = pageMode === 'page';
  const pageCss = paged
    ? `html,body{height:100%;overflow:hidden}
  body{padding:24px ${pad}px 32px;${cols === 2 ? 'column-count:2;column-gap:1.5em;column-fill:auto;height:100%;width:200%;' : ''}}`
    : cols === 2
      ? `body{column-count:2;column-gap:1.5em}`
      : '';
  return `
  ${fontFace ?? ''}
  html{background:${theme.bg};-webkit-text-size-adjust:100%}
  body{margin:0;padding:28px ${pad}px 64px;background:${theme.bg}!important;color:${theme.fg}!important;font-family:${fontFamily}!important;font-size:${fontSize}px!important;font-weight:${weight};line-height:${spacing}!important;word-wrap:break-word;overflow-wrap:anywhere}
  ${pageCss}
  body *{color:${theme.fg}!important;background:transparent!important;font-family:${fontFamily}!important;max-width:${cols === 2 ? 'none' : '100%'}}
  p,li,blockquote{line-height:${spacing}!important;text-align:${justify ? 'justify' : 'start'}!important;-webkit-hyphens:${hyphenate ? 'auto' : 'manual'};hyphens:${hyphenate ? 'auto' : 'manual'}}
  p{margin:0 0 ${gap}em;text-indent:${ind}em}
  h1,h2,h3,h4{line-height:1.25;margin:1.2em 0 .6em}
  a{text-decoration:underline;text-decoration-color:${theme.sub}}
  img,svg,video{max-width:100%!important;height:auto!important}
  img{display:block;margin:1em auto}
  pre,code{white-space:pre-wrap}
  mark.lume{background:${theme.highlight}!important;color:inherit!important;border-radius:3px}
  ${highlightColors.map((color) => `mark.lume[data-lume-color="${color}"]{background:${highlightPalette[color][ink]}!important;color:${theme.fg}!important}`).join('\n')}
  ::selection{background:${theme.highlight}}
  ::highlight(lume-search){background:${theme.highlight};text-decoration:underline}
  .lume-search-box{position:absolute;pointer-events:none;box-sizing:border-box;border-bottom:2px solid ${theme.fg}}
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

  var paged=!!cfg.paged, cols=cfg.cols||1;
  var smooth=!!cfg.anim&&!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function go(x,y){ if(smooth) window.scrollTo({left:x,top:y,behavior:'smooth'}); else window.scrollTo(x,y); }
  function turn(d){
    if(!ready) return;
    if(paged&&cols>1){
      var step=window.innerWidth, maxX=Math.max(0,document.documentElement.scrollWidth-window.innerWidth);
      if(d>0){ if(window.scrollX>=maxX-4){post({t:'edge',d:1});return;} go(Math.min(maxX,window.scrollX+step),0); }
      else { if(window.scrollX<=4){post({t:'edge',d:-1});return;} go(Math.max(0,window.scrollX-step),0); }
      return;
    }
    var step=paged?window.innerHeight:window.innerHeight*0.88, max=maxScroll();
    if(d>0){ if(window.scrollY>=max-4){post({t:'edge',d:1});return;} go(0,Math.min(max,window.scrollY+step)); }
    else { if(window.scrollY<=4){post({t:'edge',d:-1});return;} go(0,Math.max(0,window.scrollY-step)); }
  }
  window.__turn=turn;

  var down=null;
  window.addEventListener('touchstart',function(e){var p=e.changedTouches[0];down={x:p.clientX,y:p.clientY,t:Date.now()};},{passive:true});
  window.addEventListener('touchend',function(e){
    if(!down) return; var p=e.changedTouches[0];
    var tap=Date.now()-down.t<280&&Math.abs(p.clientX-down.x)<10&&Math.abs(p.clientY-down.y)<10; down=null;
    var zoomed=window.visualViewport&&window.visualViewport.scale>1.05;
    if(!tap||zoomed||String(window.getSelection())) return;
    if(e.target.closest&&e.target.closest('a')) return;
    var x=p.clientX/window.innerWidth;
    var edge=cfg.zones==='wide'?0.4:0.28, flip=cfg.zones==='swapped'?-1:1;
    if(x<edge) turn(-flip);
    else if(x>1-edge) turn(flip);
    else post({t:'chrome'});
  },{passive:true});

  // links do livro: a página não navega sozinha; o app decide (outro capítulo, nota de rodapé ou navegador)
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest?e.target.closest('a'):null;
    if(!a) return;
    var h=a.getAttribute('href'); if(!h) return;
    e.preventDefault(); if(ready) post({t:'link',h:h,p:position(a),q:String(a.textContent||'').trim().slice(0,80)});
  },true);

  function around(n){
    var e=n&&(n.nodeType===1?n:n.parentElement), b=e&&e.closest?e.closest(selector):null;
    return b?String(b.textContent).replace(/\\s+/g,' ').trim().slice(0,240):'';
  }
  // seleção nativa do Android: só avisamos o app do trecho atual (contexto para o dicionário); a ação vem da barra nativa
  var selTimer=null;
  document.addEventListener('selectionchange',function(){
    clearTimeout(selTimer);
    selTimer=setTimeout(function(){
      var sel=window.getSelection(), s=sel?String(sel).replace(/\\s+/g,' ').trim():'';
      if(!s||s.length>2000||!sel.rangeCount) return post({t:'sel',q:''});
      post({t:'sel',q:s,c:around(sel.getRangeAt(0).startContainer)});
    },200);
  });

  function locateQuote(hay,quote){
    var q=String(quote).trim().replace(/\\s+/g,' '); if(!q) return null;
    var orig=[], collapsed='', space=true, i;
    for(i=0;i<hay.length;i++){
      if(/\\s/.test(hay[i])){ if(!space&&collapsed.length){collapsed+=' ';orig.push(i);} space=true; }
      else { collapsed+=hay[i]; orig.push(i); space=false; }
    }
    var at=collapsed.indexOf(q); if(at<0) return null;
    return {start:orig[at], end:orig[at+q.length-1]+1};
  }
  function wrapRange(node,a,b,color){
    if(a>=b||!node.nodeValue) return;
    var r=document.createRange(); r.setStart(node,a); r.setEnd(node,b);
    var m=document.createElement('mark'); m.className='lume';
    if(color) m.dataset.lumeColor=color;
    try{ r.surroundContents(m); }catch(e){}
  }
  function mark(q,color){
    if(!q) return false;
    var marks=document.querySelectorAll('mark.lume');
    for(var j=0;j<marks.length;j++){
      if(marks[j].textContent===q){
        if(color) marks[j].dataset.lumeColor=color;
        return true;
      }
    }
    var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,null);
    var nodes=[], text='', n;
    while((n=w.nextNode())){
      if(n.parentNode&&n.parentNode.className==='lume') continue;
      nodes.push({node:n,start:text.length});
      text+=n.nodeValue;
    }
    var loc=locateQuote(text,q);
    if(!loc){
      while(nodes.length){
        n=nodes.shift();
        var i=n.node.nodeValue.indexOf(q);
        if(i>=0){ wrapRange(n.node,i,i+q.length,color); return true; }
      }
      return false;
    }
    for(j=nodes.length-1;j>=0;j--){
      var ns=nodes[j].start, ne=ns+nodes[j].node.nodeValue.length;
      if(ne<=loc.start||ns>=loc.end) continue;
      wrapRange(nodes[j].node, Math.max(0,loc.start-ns), Math.min(nodes[j].node.nodeValue.length, loc.end-ns), color);
    }
    return true;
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
  function foldMatch(text){
    return text.replace(/[\\u00c0-\\u024f]/g,function(ch){return ch.normalize('NFD')[0]||ch;}).toLowerCase();
  }
  window.__focusMatch=function(query,preferredOffset){
    var words=foldMatch(query.trim()).split(/\\s+/).filter(Boolean);
    if(!words.length) return;
    var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{
      acceptNode:function(node){
        if(node.nodeType===3||node.tagName==='BR') return NodeFilter.FILTER_ACCEPT;
        if(node.tagName==='SCRIPT'||node.tagName==='STYLE') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_SKIP;
      }
    });
    var n,block,last=null,text='',nodes=[];
    while((n=w.nextNode())){
      if(n.nodeType===1){text+=' ';continue;}
      block=n.parentElement.closest(selector);
      if(text&&block!==last) text+=' ';
      nodes.push({node:n,start:text.length});
      text+=n.nodeValue; last=block;
    }
    var pattern=words.map(function(word){
      return Array.from(word).map(function(ch){return /[a-z0-9]/i.test(ch)?ch:'\\\\u{'+ch.codePointAt(0).toString(16)+'}';}).join('');
    }).join('\\\\s+');
    var re=new RegExp(pattern,'gu'), folded=foldMatch(text), hit=re.exec(folded);
    if(!hit) return;
    if(typeof preferredOffset==='number'){
      var at=0,count=0,closest=Infinity,candidate=hit;
      do{
        count+=text.slice(at,candidate.index).replace(/\\s+/g,' ').length;
        at=candidate.index;
        var delta=Math.abs(count-preferredOffset);
        if(delta>=closest) break;
        hit=candidate;closest=delta;
      }while((candidate=re.exec(folded)));
    }
    var start=hit.index,end=start+hit[0].length;
    var first=nodes.find(function(p){return start>=p.start&&start<p.start+p.node.length;});
    var lastNode=nodes.find(function(p){return end>p.start&&end<=p.start+p.node.length;});
    if(!first||!lastNode) return;
    var range=document.createRange();
    range.setStart(first.node,start-first.start);range.setEnd(lastNode.node,end-lastNode.start);
    document.querySelectorAll('.lume-search-box').forEach(function(el){el.remove();});
    if(window.CSS&&CSS.highlights&&window.Highlight) CSS.highlights.set('lume-search',new Highlight(range));
    else Array.from(range.getClientRects()).forEach(function(rect){
      var el=document.createElement('div');el.className='lume-search-box';
      el.style.left=(rect.left+window.scrollX)+'px';el.style.top=(rect.top+window.scrollY)+'px';
      el.style.width=rect.width+'px';el.style.height=rect.height+'px';
      document.body.appendChild(el);
    });
    var focus=range.getBoundingClientRect();
    window.scrollTo(0,window.scrollY+focus.top-window.innerHeight*0.3);
    return true;
  };
  window.__openPassage=function(query,offset,fallbackRatio){
    if(!window.__focusMatch(query,offset)&&typeof fallbackRatio==='number'){
      window.scrollTo(0,fallbackRatio*maxScroll());
    }
    post({t:'scroll',p:position(),rebase:true});
  };
  window.__syncHighlights=function(id,quotes,colors){
    if(id!==cfg.v) return;
    quotes.forEach(function(q){
      var color=colors&&Object.prototype.hasOwnProperty.call(colors,q)?colors[q]:null;
      mark(q,color);
    });
  };

  function restore(){
    var p=cfg.p, anchor=p.anchor, saved=p.paragraph;
    var target=anchor&&(document.getElementById(anchor)||document.getElementsByName(anchor)[0]);
    if(target){target.scrollIntoView();return;}
    var block=saved&&document.querySelectorAll(selector)[saved.index];
    window.scrollTo(0,block?window.scrollY+block.getBoundingClientRect().top-saved.viewportOffset:p.ratio*maxScroll());
  }
  function start(){
    window.__syncHighlights(cfg.v,cfg.hl||[],cfg.colors);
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
  function startWhenFontsReady(){ if(document.fonts) document.fonts.ready.then(start,start); else start(); }
  if(document.readyState==='complete') startWhenFontsReady(); else window.addEventListener('load',startWhenFontsReady);
})();
`;

export function syncHighlightsScript(documentId: number, quotes: string[], colors?: Record<string, HighlightColor>): string {
  return `window.__syncHighlights?.(${documentId},${escapeScript(JSON.stringify(quotes))},${escapeScript(JSON.stringify(colors ?? {}))});true;`;
}

export function openPassageScript(text: string, offset?: number, ratio?: number): string {
  const args = [text, Number.isFinite(offset) ? offset : null, Number.isFinite(ratio) ? ratio : null];
  return `window.__openPassage?.(...${escapeScript(JSON.stringify(args))});true;`;
}

export function buildDocument(body: string, bookCss: string, opts: RenderOpts, cfg: RenderCfg): string {
  const { documentId, highlights, highlightColors: colors, ...position } = cfg;
  const json = escapeScript(JSON.stringify({
    p: { ...position, ratio: Math.min(1, Math.max(0, position.ratio)) },
    v: documentId, hl: highlights, colors,
    paged: opts.pageMode === 'page',
    anim: !!opts.pageAnimation,
    zones: opts.tapZones === 'wide' || opts.tapZones === 'swapped' ? opts.tapZones : 'default',
    cols: opts.columns === 2 ? 2 : 1,
  }));
  const tag = opts.language?.trim().replace(/_/g, '-') ?? '';
  const language = /^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/i.test(tag) ? tag : 'pt-BR';
  return `<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=3,user-scalable=yes">
<style>${bookCss}</style><style>${readerCss(opts)} body{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}</style></head><body>${body}
<script>window.__cfg=${json};</script><script>${BRIDGE}</script></body></html>`;
}
