/** Seleção própria para as páginas do leitor. A confirmação é sempre explícita. */
export const SELECTION_BRIDGE = `
function lumeSelection(root, onConfirm){
  var start=null,end=null,range=null,timer=null,origin=null,active=false,drag=null,reversed=false;
  var overlay=document.createElement('div'); overlay.className='lume-selection';
  var boxes=document.createElement('div'); boxes.className='lume-selection-boxes';
  var first=document.createElement('div'),last=document.createElement('div');
  first.className='lume-selection-handle';last.className='lume-selection-handle';
  first.setAttribute('aria-hidden','true');last.setAttribute('aria-hidden','true');
  var bar=document.createElement('div');bar.className='lume-selection-bar';
  var cancel=document.createElement('button'),confirm=document.createElement('button');
  cancel.textContent='Cancelar';confirm.textContent='Concluir seleção';
  bar.appendChild(cancel);bar.appendChild(confirm);overlay.appendChild(boxes);overlay.appendChild(first);overlay.appendChild(last);overlay.appendChild(bar);
  document.body.appendChild(overlay);
  function clear(){active=false;start=end=range=null;drag=null;overlay.classList.remove('visible');boxes.replaceChildren();}
  function point(x,y){
    var p=document.caretRangeFromPoint&&document.caretRangeFromPoint(x,y);
    if(!p&&document.caretPositionFromPoint){var c=document.caretPositionFromPoint(x,y);if(c){p=document.createRange();p.setStart(c.offsetNode,c.offset);}}
    if(!p||!root.contains(p.startContainer)||p.startContainer.nodeType!==3)return null;
    return {node:p.startContainer,offset:p.startOffset};
  }
  function render(){
    if(!start||!end)return;
    var a=document.createRange(),b=document.createRange();a.setStart(start.node,start.offset);a.collapse(true);b.setStart(end.node,end.offset);b.collapse(true);
    reversed=a.compareBoundaryPoints(Range.START_TO_START,b)>0;
    range=document.createRange();var lo=reversed?end:start,hi=reversed?start:end;
    range.setStart(lo.node,lo.offset);range.setEnd(hi.node,hi.offset);
    boxes.replaceChildren();var rects=Array.from(range.getClientRects()).filter(function(r){return r.width&&r.height;});
    rects.forEach(function(r){var box=document.createElement('div');box.style.cssText='left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px';boxes.appendChild(box);});
    if(rects.length){var l=rects[0],r=rects[rects.length-1];first.style.left=l.left+'px';first.style.top=l.bottom+'px';last.style.left=r.right+'px';last.style.top=r.bottom+'px';}
  }
  function begin(p){
    var word=p.node.nodeValue,lo=p.offset,hi=p.offset,letters=/[\\p{L}\\p{N}'’-]/u;
    while(lo>0&&letters.test(word.charAt(lo-1)))lo--;while(hi<word.length&&letters.test(word.charAt(hi)))hi++;
    if(lo===hi)return;start={node:p.node,offset:lo};end={node:p.node,offset:hi};active=true;overlay.classList.add('visible');render();
  }
  cancel.addEventListener('click',clear);
  confirm.addEventListener('click',function(){if(range&&!range.collapsed){onConfirm(range);clear();}});
  overlay.addEventListener('touchstart',function(e){e.stopPropagation();});
  overlay.addEventListener('touchend',function(e){e.stopPropagation();});
  document.addEventListener('contextmenu',function(e){if(root.contains(e.target))e.preventDefault();},true);
  document.addEventListener('touchstart',function(e){
    if(e.touches.length!==1)return;var t=e.touches[0];
    if(e.target===first||e.target===last){drag=e.target===first?(reversed?'end':'start'):(reversed?'start':'end');e.preventDefault();return;}
    if(active||!root.contains(e.target)||e.target.closest('a,button,input'))return;
    origin={x:t.clientX,y:t.clientY};clearTimeout(timer);
    timer=setTimeout(function(){var p=point(origin.x,origin.y);if(p)begin(p);timer=null;},450);
  },{capture:true,passive:false});
  document.addEventListener('touchmove',function(e){
    var t=e.touches[0];if(!t)return;
    if(timer&&origin&&(Math.abs(t.clientX-origin.x)>10||Math.abs(t.clientY-origin.y)>10)){clearTimeout(timer);timer=null;}
    if(!active||!drag)return;
    var p=point(t.clientX,t.clientY-20);if(p){if(drag==='start')start=p;else end=p;render();}e.preventDefault();e.stopImmediatePropagation();
  },{capture:true,passive:false});
  document.addEventListener('touchend',function(e){
    clearTimeout(timer);timer=null;origin=null;
    if(drag){drag=null;e.preventDefault();e.stopImmediatePropagation();return;}
    if(active&&root.contains(e.target)&&!overlay.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();}
  },{capture:true,passive:false});
  window.addEventListener('scroll',function(){if(active)render();},{passive:true});
}
`;

export function selectionCss(background: string, foreground: string, highlight: string): string {
  return `
  .lume-selection{display:none}.lume-selection.visible{display:block}
  .lume-selection-boxes{position:fixed;inset:0;pointer-events:none;z-index:2147483000}
  .lume-selection-boxes div{position:fixed;background:${highlight};opacity:.55;pointer-events:none}
  .lume-selection-handle{position:fixed;width:44px;height:44px;transform:translate(-50%,-4px);z-index:2147483001;touch-action:none}
  .lume-selection-handle:after{content:'';display:block;margin:auto;width:14px;height:24px;border-radius:8px;background:${foreground}}
  .lume-selection-bar{position:fixed;bottom:16px;left:16px;right:16px;display:flex;justify-content:center;gap:8px;z-index:2147483002}
  .lume-selection-bar button{box-sizing:border-box;min-height:48px;padding:8px 16px;background:${foreground}!important;color:${background}!important;border:1px solid ${foreground}!important;border-radius:12px;font:600 16px/1.25 sans-serif;opacity:1!important;-webkit-appearance:none;appearance:none;box-shadow:0 3px 12px rgba(0,0,0,.55);text-shadow:none}
  `;
}
