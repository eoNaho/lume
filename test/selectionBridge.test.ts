import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { SELECTION_BRIDGE } from '../src/data/books/selectionBridge';

test('seleção aguarda confirmação e permite ajustar a ponta', () => {
  type Handler = (event: any) => void;
  const handlers: Record<string, Handler> = {};
  const elements: any[] = [];
  const createElement = () => {
    const el = { children: [] as any[], events: {} as Record<string, Handler>, style: { cssText: '', left: '', top: '' }, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild(child: any) { this.children.push(child); }, replaceChildren() { this.children = []; }, addEventListener(type: string, fn: Handler) { this.events[type] = fn; }, contains() { return false; } };
    elements.push(el);
    return el;
  };
  const textNode = { nodeType: 3, nodeValue: 'um trecho maior' };
  let caret = 4;
  const range = () => ({
    startContainer: textNode, endContainer: textNode, startOffset: 0, endOffset: 0, collapsed: false,
    setStart(_node: unknown, offset: number) { this.startOffset = offset; },
    setEnd(_node: unknown, offset: number) { this.endOffset = offset; },
    collapse() {}, compareBoundaryPoints(_kind: number, other: any) { return this.startOffset - other.startOffset; },
    getClientRects() { return [{ left: 10, top: 10, right: 80, bottom: 30, width: 70, height: 20 }]; },
    toString() { return textNode.nodeValue.slice(this.startOffset, this.endOffset); },
  });
  const root = { contains: () => true };
  const document = { body: { appendChild() {} }, createElement, createRange: range, caretRangeFromPoint: () => ({ startContainer: textNode, startOffset: caret }), addEventListener(type: string, fn: Handler) { handlers[type] = fn; } };
  let timer: (() => void) | undefined;
  let selected = '';
  const context = { document, window: { addEventListener() {} }, Range: { START_TO_START: 0 }, setTimeout(fn: () => void) { timer = fn; return 1; }, clearTimeout() { timer = undefined; }, result: (r: { toString(): string }) => { selected = r.toString(); }, root };
  runInNewContext(`${SELECTION_BRIDGE}\nlumeSelection(root, result);`, context);
  const touch = (target: any) => ({ target, touches: [{ clientX: 20, clientY: 20 }], preventDefault() {}, stopImmediatePropagation() {} });
  handlers.touchstart(touch({ closest: () => null }));
  timer!();
  assert.equal(selected, '');
  const lastHandle = elements[3];
  handlers.touchstart(touch(lastHandle));
  caret = textNode.nodeValue.length;
  handlers.touchmove(touch(lastHandle));
  handlers.touchend(touch(lastHandle));
  assert.equal(selected, '');
  elements[6].events.click({});
  assert.equal(selected, 'trecho maior');
});
