import type { File } from 'expo-file-system';
import { create } from 'zustand';
import { sendPdfRange } from '@/data/books/pdfRange';
import { fileSource } from '@/data/books/source';

type Response = { t: 'opened'; pages: number } | { t: 'text'; page: number; text: string };
type Message = Response | { t: 'ready' } | { t: 'unreadable' } | { t: 'range'; begin: number; end: number };
type Send = (script: string) => void;

interface PdfJob {
  id: number;
  receive: (message: string, send: Send) => void;
}

export const usePdfJob = create<{ job: PdfJob | null }>(() => ({ job: null }));
let nextId = 0;

export async function* extractPdfPages(file: File): AsyncGenerator<{ page: number; text: string }> {
  const { src, close } = fileSource(file);
  const id = ++nextId;
  const alive = () => usePdfJob.getState().job?.id === id;
  let send: Send | undefined;
  let receive: ((response: Response) => void) | undefined;
  let fail: ((error: unknown) => void) | undefined;

  function nextMessage(request: () => void): Promise<Response> {
    return new Promise((resolve, reject) => {
      const finish = () => {
        clearTimeout(timer);
        receive = undefined;
        fail = undefined;
      };
      const timer = setTimeout(() => fail?.(new Error('O PDF demorou para responder.')), 25_000);
      receive = (message) => { finish(); resolve(message); };
      fail = (error) => { finish(); reject(error); };
      try { request(); } catch (error) { fail(error); }
    });
  }

  const job: PdfJob = {
    id,
    receive(raw, inject) {
      if (!alive()) return;
      let message: Message;
      try { message = JSON.parse(raw); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (message.t === 'ready' && !send) {
        send = inject;
        send(`window.__openPdfForIndex(${src.size});true;`);
      } else if (message.t === 'range' && send) {
        void sendPdfRange(src, message.begin, message.end, send, alive).catch((error) => {
          if (alive()) fail?.(error);
        });
      } else if (message.t === 'unreadable') {
        fail?.(new Error('O PDF está protegido ou não pôde ser lido.'));
      } else if (message.t === 'opened' || message.t === 'text') receive?.(message);
    },
  };

  try {
    const opened = await nextMessage(() => usePdfJob.setState({ job }));
    if (opened.t !== 'opened' || !Number.isSafeInteger(opened.pages) || opened.pages < 1) throw new Error('O PDF não informou quantas páginas tem.');
    for (let page = 1; page <= opened.pages; page++) {
      const message = await nextMessage(() => send?.(`window.__pdfIndexPage(${page});true;`));
      if (message.t !== 'text' || message.page !== page || typeof message.text !== 'string') throw new Error('Resposta inválida da leitura do PDF.');
      yield { page, text: message.text };
    }
  } finally {
    if (alive()) usePdfJob.setState({ job: null });
    close();
  }
}
