import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { ExploreScreen } from './ExploreScreen';

/** Explorar: busca, filtros salvos e listas da biblioteca. */
export default defineModule({
  id: 'explore',
  collections: [COLL.books, COLL.collections, COLL.shelves, COLL.discoverDismissed],
  tabs: [{ name: 'Explore', title: 'Explorar', titleKey: 'shell.tab.explore', icon: 'search', order: 2, component: ExploreScreen }],
});
