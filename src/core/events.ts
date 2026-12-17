/**
 * Barramento de eventos tipado. É assim que módulos conversam sem se importar:
 * quem produz o evento não sabe quem escuta.
 *
 * Para criar um evento novo, amplie `EventMap` no seu módulo:
 *   declare module '@/core/events' { interface EventMap { 'meu:evento': { id: string } } }
 */
export interface EventMap {
  'book:opened': { bookId: string };
  'book:file-changed': { bookId: string };
  'session:logged': { bookId: string; minutes: number; pages: number };
  'note:created': { noteId: string; bookId: string };
  /** O leitor tocou numa palavra (seleção de uma palavra só). Quem quiser consultá-la escuta aqui. */
  'reader:word': { bookId: string; word: string; context?: string };
  /** Pedido para ler um trecho em voz alta (seleção). */
  'reader:speak': { text: string };
  /** A voz começou um trecho (ou parou, com `text` nulo): o leitor marca e acompanha esse trecho no texto. */
  'reader:speaking': { text: string | null };
}

type Handler<K extends keyof EventMap> = (payload: EventMap[K]) => void;

class EventBus {
  private handlers = new Map<keyof EventMap, Set<(payload: never) => void>>();

  on<K extends keyof EventMap>(event: K, fn: Handler<K>) {
    let set = this.handlers.get(event);
    if (!set) this.handlers.set(event, (set = new Set()));
    const handler = fn as (payload: never) => void;
    set.add(handler);
    return () => set!.delete(handler);
  }

  emit<K extends keyof EventMap>(event: K, payload: EventMap[K]) {
    this.handlers.get(event)?.forEach((fn) => {
      try {
        fn(payload as never);
      } catch (e) {
        console.warn(`[events] erro em "${String(event)}"`, e);
      }
    });
  }
}

export const events = new EventBus();
