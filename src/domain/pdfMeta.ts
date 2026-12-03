import { titleFromFilename } from '@/data/books/names';
import type { Book } from './types';

/**
 * O que o pdf.js leu do PDF (primeira página desenhada e metadados de verdade, inclusive os compactados
 * que a leitura simples do arquivo não alcança) vira dados do livro, SÓ onde falta algo:
 *  - capa, se não houver;
 *  - título, se o atual ainda é o tirado do nome do arquivo (a pessoa não editou);
 *  - autor, se estiver vazio;
 *  - páginas, se for 0.
 */
export interface PdfInfo {
  /** Primeira página em data URI JPEG ('' se não deu para desenhar). */
  cover: string;
  title: string;
  author: string;
  pages: number;
}

export type PdfMetaPatch = Partial<Pick<Book, 'title' | 'author' | 'pages' | 'thumb'>>;

/** Tamanho máximo da capa gerada (a capa vai junto na sincronização). */
export const MAX_PDF_COVER = 200 * 1024;

/** Títulos que programas de escritório e conversores deixam no PDF e que não são o título do livro. */
const JUNK_TITLE = /^(untitled|sem t[ií]tulo|sin t[ií]tulo|document\d*|documento\d*|microsoft word|title|t[ií]tulo|unknown|desconhecido)$/i;
const JUNK_AUTHOR = /^(unknown|desconhecido|admin(istrator)?|user|usu[aá]rio|owner|author|autor|microsoft( office)? user)$/i;

/** Limpa o texto de metadado: controle, espaços, prefixo do Word e extensão de arquivo no fim. */
export function cleanPdfText(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f﻿]/g, ' ')
    .replace(/^microsoft (word|powerpoint|excel) - /i, '')
    .replace(/\.(docx?|odt|rtf|pptx?|xlsx?|tex|indd|pdf)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const usable = (s: string, junk: RegExp) => s.length >= 2 && s.length <= 200 && !junk.test(s) && /\p{L}/u.test(s);

export function pdfMetaPatch(book: Pick<Book, 'title' | 'author' | 'pages' | 'thumb' | 'uri'>, info: PdfInfo): PdfMetaPatch {
  const patch: PdfMetaPatch = {};
  if (!book.thumb && info.cover.startsWith('data:image/jpeg;base64,') && info.cover.length <= MAX_PDF_COVER) patch.thumb = info.cover;

  const title = cleanPdfText(info.title);
  const fromFilename = !!book.uri && book.title === titleFromFilename(book.uri);
  if (fromFilename && usable(title, JUNK_TITLE) && title !== book.title) patch.title = title;

  const author = cleanPdfText(info.author);
  if (!book.author.trim() && usable(author, JUNK_AUTHOR)) patch.author = author;

  if (book.pages === 0 && Number.isSafeInteger(info.pages) && info.pages > 0) patch.pages = info.pages;
  return patch;
}
