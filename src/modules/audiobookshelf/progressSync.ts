import { logFailure } from '@/core/diagnostics';
import { events } from '@/core/events';
import { getAbsProgress, putAbsProgress, useAbs } from '@/data/abs/client';
import { docStore } from '@/data/docStore';
import { booksSnapshot } from '@/domain/books';
import { COLL, saveListening } from '@/domain/actions';
import { globalSeconds, LISTENING_COLLECTION, locate, totalDuration, type ListeningPosition } from '@/domain/audiobook';
import type { Book } from '@/domain/types';
import { toast } from '@/ui/Toast';
import { tNow } from '@/core/i18n';

const PUSH_EVERY_MS = 20_000;
/** Só oferece pular quando o outro lado está pelo menos 1 minuto à frente. */
const AHEAD_SECONDS = 60;

const connected = () => !!useAbs.getState().key;

/**
 * Posição do audiolivro nos dois sentidos com o Audiobookshelf, só para livros que vieram de lá (`absId`):
 * ao ouvir, a posição sobe para o servidor (no máximo uma vez a cada 20 s por livro); ao abrir o livro,
 * se o servidor estiver adiantado, aparece um aviso com "Ir para lá". Nada pula sem a pessoa pedir.
 */
export function startAbsProgressSync() {
  const pushed = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const pushAll = () => {
    timer = null;
    if (!connected()) return;
    for (const book of booksSnapshot()) {
      if (!book.absId || !book.audio) continue;
      const pos = docStore.get<ListeningPosition>(LISTENING_COLLECTION, book.id);
      if (!pos || pos.updatedAt <= (pushed.get(book.id) ?? 0)) continue;
      if (Date.now() - (pushed.get(`at:${book.id}`) ?? 0) < PUSH_EVERY_MS) {
        schedule();
        continue;
      }
      const total = totalDuration(book.audio.tracks) ?? 0;
      const seconds = globalSeconds(book.audio.tracks, pos.track, pos.position);
      pushed.set(book.id, pos.updatedAt);
      pushed.set(`at:${book.id}`, Date.now());
      void putAbsProgress(book.absId, seconds, total, total > 0 && seconds >= total - 5).catch(logFailure('Audiobookshelf: enviar posição'));
    }
  };
  const schedule = () => {
    if (!timer) timer = setTimeout(pushAll, PUSH_EVERY_MS);
  };

  const offDocs = docStore.subscribe(LISTENING_COLLECTION, schedule);
  const offOpen = events.on('book:opened', ({ bookId }) => {
    const book = docStore.get<Book>(COLL.books, bookId);
    if (!book?.absId || !book.audio || !connected()) return;
    const absId = book.absId;
    void getAbsProgress(absId).then((remote) => {
      if (!remote || remote.finished) return;
      const pos = docStore.get<ListeningPosition>(LISTENING_COLLECTION, bookId);
      const local = pos ? globalSeconds(book.audio!.tracks, pos.track, pos.position) : 0;
      if (remote.currentTime < local + AHEAD_SECONDS) return;
      const minutes = Math.round(remote.currentTime / 60);
      toast.show(tNow('abs.syncAhead', { minutes }), {
        label: tNow('abs.syncGo'),
        onPress: () => {
          const at = locate(book.audio!.tracks, remote.currentTime);
          void saveListening(bookId, at.track, at.position);
        },
      });
    }).catch(logFailure('Audiobookshelf: ler posição'));
  });
  return () => {
    if (timer) clearTimeout(timer);
    offDocs();
    offOpen();
  };
}
