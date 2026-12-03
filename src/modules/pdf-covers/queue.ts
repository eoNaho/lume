import { logFailure } from '@/core/diagnostics';
import { docStore } from '@/data/docStore';
import { localFileOf } from '@/data/server/files';
import { COLL, applyPdfMeta } from '@/domain/actions';
import { booksSnapshot } from '@/domain/books';
import type { Book } from '@/domain/types';
import { readPdfCover } from './job';

/** PDFs já processados (com ou sem sucesso): não tentar de novo a cada abertura do app. */
const TRIED_KEY = 'pdfCovers.tried.v1';
const MAX_TRIED = 3000;
/** Espera depois da partida e depois de cada mudança na estante, para não disputar com a tela. */
const START_DELAY = 8000;
const DEBOUNCE = 3000;

let tried: Set<string> | null = null;
let running = false;
let timer: ReturnType<typeof setTimeout> | null = null;

async function loadTried() {
  if (tried) return tried;
  try {
    const raw = JSON.parse((await docStore.getMeta(TRIED_KEY)) ?? '[]') as unknown;
    tried = new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    tried = new Set();
  }
  return tried;
}

const saveTried = () => docStore.setMeta(TRIED_KEY, JSON.stringify([...(tried ?? [])].slice(-MAX_TRIED)));

/** PDFs sem capa que têm o arquivo neste aparelho e ainda não foram tentados. */
function pending(done: Set<string>): Book[] {
  return booksSnapshot().filter((b) => b.format === 'pdf' && !b.thumb && !done.has(b.id) && localFileOf(b).exists);
}

async function run() {
  if (running) return;
  running = true;
  try {
    const done = await loadTried();
    for (let book = pending(done)[0]; book; book = pending(done)[0]) {
      done.add(book.id);
      try {
        await applyPdfMeta(book.id, await readPdfCover(localFileOf(book)));
      } catch (e) {
        logFailure('capa de PDF')(e);
      }
      await saveTried();
    }
  } finally {
    running = false;
  }
}

const schedule = (ms: number) => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void run().catch(logFailure('capa de PDF')), ms);
};

/** Gera capa e metadados dos PDFs que entraram sem eles: na partida e sempre que a estante muda. */
export function startPdfCovers() {
  schedule(START_DELAY);
  const off = docStore.subscribe(COLL.books, () => schedule(DEBOUNCE));
  return () => {
    off();
    if (timer) clearTimeout(timer);
  };
}
