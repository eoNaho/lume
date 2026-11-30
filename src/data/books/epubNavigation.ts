export interface EpubPosition {
  ratio: number;
  paragraph?: { index: number; viewportOffset: number };
  anchor?: string;
}

export interface EpubLocation {
  index: number;
  position: EpubPosition;
}

/** Cada referência guarda a origem. Só o último retorno volta a contar como leitura. */
export class EpubReferences {
  private readonly origins: EpubLocation[] = [];

  get active() {
    return this.origins.length > 0;
  }

  follow(origin: EpubLocation) {
    this.origins.push(origin);
  }

  back(): EpubLocation | undefined {
    return this.origins.pop();
  }

  clear() {
    this.origins.length = 0;
  }

  report(write: (rebase: boolean) => void, rebase = false) {
    if (!this.active) write(rebase);
  }
}
