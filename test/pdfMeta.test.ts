import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPdfExtractionDocument } from '../src/data/books/pdfExtractionHtml';
import { cleanPdfText, pdfMetaPatch, type PdfInfo } from '../src/domain/pdfMeta';

const COVER = 'data:image/jpeg;base64,/9j/AAAA';
const info = (over: Partial<PdfInfo> = {}): PdfInfo => ({ cover: COVER, title: 'Dom Casmurro', author: 'Machado de Assis', pages: 212, ...over });
const book = (over: Partial<{ title: string; author: string; pages: number; thumb?: string; uri?: string }> = {}) => ({
  title: 'dom_casmurro', author: '', pages: 0, thumb: undefined as string | undefined, uri: 'dom_casmurro.pdf', ...over,
});

test('livro recém-importado ganha capa, título, autor e páginas', () => {
  assert.deepEqual(pdfMetaPatch(book({ title: 'dom casmurro' }), info()), { thumb: COVER, title: 'Dom Casmurro', author: 'Machado de Assis', pages: 212 });
});

test('nunca sobrescreve o que a pessoa editou ou o que já existe', () => {
  const edited = book({ title: 'Meu título', author: 'Alguém', pages: 10, thumb: 'data:image/jpeg;base64,X' });
  assert.deepEqual(pdfMetaPatch(edited, info()), {});
});

test('títulos e autores de lixo são ignorados', () => {
  const p = pdfMetaPatch(book({ title: 'dom casmurro' }), info({ title: 'Microsoft Word - Documento1.docx', author: 'Administrator' }));
  assert.equal(p.title, undefined);
  assert.equal(p.author, undefined);
  assert.equal(pdfMetaPatch(book({ title: 'dom casmurro' }), info({ title: 'Untitled' })).title, undefined);
  assert.equal(pdfMetaPatch(book({ title: 'dom casmurro' }), info({ title: '123' })).title, undefined);
});

test('o prefixo do Word sai, o título de verdade fica', () => {
  assert.equal(cleanPdfText('Microsoft Word - Relatório Anual 2025.docx'), 'Relatório Anual 2025');
  assert.equal(cleanPdfText('  Livro\u0000 com\nquebras  '), 'Livro com quebras');
});

test('capa inválida ou grande demais não entra', () => {
  assert.equal(pdfMetaPatch(book(), info({ cover: '' })).thumb, undefined);
  assert.equal(pdfMetaPatch(book(), info({ cover: 'data:image/png;base64,AAAA' })).thumb, undefined);
  assert.equal(pdfMetaPatch(book(), info({ cover: `data:image/jpeg;base64,${'A'.repeat(300 * 1024)}` })).thumb, undefined);
});

test('páginas só quando o livro não sabia', () => {
  assert.equal(pdfMetaPatch(book({ pages: 0 }), info({ pages: 0 })).pages, undefined);
  assert.equal(pdfMetaPatch(book({ pages: 5 }), info()).pages, undefined);
});

test('a ponte da WebView oferece a capa e continua compilando', () => {
  const html = buildPdfExtractionDocument('/*pdfjs*/', '/*worker*/');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.doesNotThrow(() => new Function(scripts[2][1]));
  assert.match(scripts[2][1], /window\.__pdfCover=function\(width\)/);
});
