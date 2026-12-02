import { docStore } from '@/data/docStore';
import { syncEngine } from '@/data/sync/engine';
import { isLoggedIn, loadServerSession } from '@/data/server/session';
import { serverAdapter } from '@/data/sync/serverAdapter';
import { COLL, purgeSampleData } from '@/domain/actions';
import { modules } from '@/modules';
import { loadEditorialFonts } from '@/visual-engine/fonts';
import { usePrefs } from './prefs';
import { registry } from './registry';

/**
 * Sequência de partida, na ordem que importa:
 *  1. valida e ordena os módulos
 *  2. abre o banco com as coleções que eles declararam
 *  3. carrega as preferências
 *  4. remove, uma vez, os dados de exemplo que versões antigas gravavam
 *  5. deixa cada módulo se preparar
 *  6. liga a sincronização, se já houver login no servidor
 */
export async function boot() {
  registry.register(modules);
  await Promise.all([
    // o progresso de leitura acompanha sempre os livros (veja src/domain/progress.ts)
    docStore.init([...registry.collections(), COLL.progress, 'settings']),
    loadEditorialFonts(),
  ]);

  const firstRun = (await docStore.getMeta('booted')) === null;
  usePrefs.getState().hydrate();

  // versões antigas gravavam livros, notas e sessões fictícios na primeira abertura: remove uma vez
  if ((await docStore.getMeta('cleanup.sample-data.v1')) === null) {
    await purgeSampleData();
    await docStore.setMeta('cleanup.sample-data.v1', '1');
  }
  await docStore.setMeta('booted', '1');

  for (const m of registry.all()) m.setup?.({ isFirstRun: firstRun });

  await loadServerSession();
  if (isLoggedIn()) syncEngine.setAdapter(serverAdapter);
  syncEngine.start();
}
