import type { File } from 'expo-file-system';
import { create } from 'zustand';
import { sendPdfRange } from '@/data/books/pdfRange';
import { fileSource } from '@/data/books/source';
import type { PdfInfo } from '@/domain/pdfMeta';

/** Largura da capa desenhada, a mesma das capas extraídas de EPUB e CBZ. */
const COVER_WIDTH = 240;
const TIMEOUT = 30_000;

type Message =
  | { t: 'ready' }
  | { t: 'opened'; pages: number }
  | { t: 'unreadable' }
  | { t: 'range'; begin: number; end: number }
  | ({ t: 'cover' } & PdfInfo);
type Send = (script: string) => void;

export interface CoverJob {
  id: number;
  receive: (message: string, send: Send) => void;
}

/** O pedido em andamento; o CoverWorker monta a WebView enquanto houver um. */
export const useCoverJob = create<{ job: CoverJob | null }>(() => ({ job: null }));
let nextId = 0;

/**
 * Abre o PDF no pdf.js (lido aos pedaços, sem carregar o arquivo inteiro), desenha a primeira página e
 * lê os metadados. Um PDF por vez; termina sempre, com resposta ou com erro por tempo.
 */
export function readPdfCover(file: File): Promise<PdfInfo> {
  const { src, close } = fileSource(file);
  const id = ++nextId;
  const alive = () => useCoverJob.getState().job?.id === id;

  return new Promise<PdfInfo>((resolve, reject) => {
    let send: Send | undefined;
    const finish = (fn: () => void) => {
      clearTimeout(timer);
      if (alive()) useCoverJob.setState({ job: null });
      close();
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('O PDF demorou para responder.'))), TIMEOUT);

    const job: CoverJob = {
      id,
      receive(raw, inject) {
        if (!alive()) return;
        let m: Message;
        try {
          m = JSON.parse(raw);
        } catch {
          return;
        }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'ready' && !send) {
          send = inject;
          send(`window.__openPdfForIndex(${src.size});true;`);
        } else if (m.t === 'range' && send) {
          void sendPdfRange(src, m.begin, m.end, send, alive).catch((e) => finish(() => reject(e)));
        } else if (m.t === 'opened' && send) {
          send(`window.__pdfCover(${COVER_WIDTH});true;`);
        } else if (m.t === 'unreadable') {
          finish(() => reject(new Error('O PDF está protegido ou não pôde ser lido.')));
        } else if (m.t === 'cover') {
          const info: PdfInfo = {
            cover: typeof m.cover === 'string' ? m.cover : '',
            title: typeof m.title === 'string' ? m.title : '',
            author: typeof m.author === 'string' ? m.author : '',
            pages: Number.isSafeInteger(m.pages) ? m.pages : 0,
          };
          finish(() => resolve(info));
        }
      },
    };
    useCoverJob.setState({ job });
  });
}
