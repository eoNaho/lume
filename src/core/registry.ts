import type { FormatEngine, LumeModule, ScreenSpec, SlotName, SlotSpec, TabSpec } from './module';

class Registry {
  private mods: LumeModule[] = [];

  /** Valida os manifestos e ordena por dependência. Falha cedo, com mensagem clara. */
  register(input: LumeModule[]) {
    const byId = new Map<string, LumeModule>();
    for (const m of input) {
      if (byId.has(m.id)) throw new Error(`[registry] módulo duplicado: "${m.id}"`);
      byId.set(m.id, m);
    }

    const sorted: LumeModule[] = [];
    const state = new Map<string, 'visiting' | 'done'>();
    const visit = (m: LumeModule, trail: string[]) => {
      if (state.get(m.id) === 'done') return;
      if (state.get(m.id) === 'visiting') {
        throw new Error(`[registry] dependência circular: ${[...trail, m.id].join(' -> ')}`);
      }
      state.set(m.id, 'visiting');
      for (const dep of m.dependsOn ?? []) {
        const d = byId.get(dep);
        if (!d) throw new Error(`[registry] "${m.id}" depende de "${dep}", que não está registrado`);
        visit(d, [...trail, m.id]);
      }
      state.set(m.id, 'done');
      sorted.push(m);
    };
    input.forEach((m) => visit(m, []));

    const routes = new Map<string, string>();
    for (const m of sorted) {
      for (const r of [...(m.tabs ?? []), ...(m.screens ?? [])]) {
        const owner = routes.get(r.name);
        if (owner) throw new Error(`[registry] rota "${r.name}" declarada por "${owner}" e por "${m.id}"`);
        routes.set(r.name, m.id);
      }
    }

    this.mods = sorted;
  }

  all(): readonly LumeModule[] {
    return this.mods;
  }

  tabs(): TabSpec[] {
    return this.mods.flatMap((m) => m.tabs ?? []).sort((a, b) => a.order - b.order);
  }

  screens(): ScreenSpec[] {
    return this.mods.flatMap((m) => m.screens ?? []);
  }

  slot<K extends SlotName>(name: K): SlotSpec<K>[] {
    return this.mods
      .flatMap((m) => m.slots ?? [])
      .filter((s) => s.slot === name)
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100)) as unknown as SlotSpec<K>[];
  }

  formats(): FormatEngine[] {
    return this.mods.flatMap((m) => m.formats ?? []);
  }

  formatFor(id: FormatEngine['id']): FormatEngine | undefined {
    return this.formats().find((f) => f.id === id);
  }

  collections(): string[] {
    return Array.from(new Set(this.mods.flatMap((m) => m.collections ?? [])));
  }
}

export const registry = new Registry();
