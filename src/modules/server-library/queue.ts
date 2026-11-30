/** Fila de downloads: no máximo dois ao mesmo tempo, com cancelamento da espera e do que já começou. */

export class WorkQueue {
  private waiting: { key: string; start: (signal: AbortSignal) => Promise<void>; ctrl: AbortController }[] = [];
  private active = new Map<string, AbortController>();
  private running = 0;

  constructor(private readonly limit = 2) {}

  has(key: string) {
    return this.active.has(key) || this.waiting.some((job) => job.key === key);
  }

  enqueue(key: string, start: (signal: AbortSignal) => Promise<void>) {
    if (this.has(key)) return false;
    this.waiting.push({ key, start, ctrl: new AbortController() });
    this.pump();
    return true;
  }

  /** Cancela a espera ou pede para o trabalho em curso parar. */
  cancel(key: string) {
    const index = this.waiting.findIndex((job) => job.key === key);
    if (index >= 0) {
      this.waiting.splice(index, 1);
      return true;
    }
    const ctrl = this.active.get(key);
    if (!ctrl) return false;
    ctrl.abort();
    return true;
  }

  private pump() {
    while (this.running < this.limit && this.waiting.length) {
      const job = this.waiting.shift();
      if (!job) return;
      this.running += 1;
      this.active.set(job.key, job.ctrl);
      void job.start(job.ctrl.signal).catch(() => undefined).finally(() => {
        this.active.delete(job.key);
        this.running -= 1;
        this.pump();
      });
    }
  }
}
