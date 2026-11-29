/**
 * Fila que libera tarefas aos poucos: espera `delayMs` depois da primeira entrada e então roda `perFrame`
 * por quadro. Sem React Native, com os relógios injetados, para poder testar.
 */

interface Deps {
  delayMs: number;
  perFrame: number;
  setTimer: (fn: () => void, ms: number) => unknown;
  nextFrame: (fn: () => void) => unknown;
}

export function createReleaser({ delayMs, perFrame, setTimer, nextFrame }: Deps) {
  const queue: (() => void)[] = [];
  let running = false;

  const pump = () => {
    for (let i = 0; i < perFrame && queue.length > 0; i++) queue.shift()!();
    if (queue.length > 0) nextFrame(pump);
    else running = false;
  };

  return {
    /** Agenda `task`. Devolve a função que cancela (chame ao desmontar). */
    enqueue(task: () => void): () => void {
      queue.push(task);
      if (!running) {
        running = true;
        setTimer(() => nextFrame(pump), delayMs);
      }
      return () => {
        const i = queue.indexOf(task);
        if (i >= 0) queue.splice(i, 1);
      };
    },
    get pending() {
      return queue.length;
    },
  };
}
