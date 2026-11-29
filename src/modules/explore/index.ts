import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { ExploreScreen } from './ExploreScreen';

/** Explorar: busca, filtro por gênero e listas. Só lê dados; não grava nada. */
export default defineModule({
  id: 'explore',
  collections: [COLL.books, COLL.collections],
  tabs: [{ name: 'Explore', title: 'Explorar', icon: 'search', order: 2, component: ExploreScreen }],
});
