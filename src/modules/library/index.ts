import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { LibraryScreen } from './LibraryScreen';
import { seedBooks } from './seed';

/** Estante: livros agrupados por gênero. É a dona da coleção "books". */
export default defineModule({
  id: 'library',
  collections: [COLL.books],
  tabs: [{ name: 'Library', title: 'Estante', icon: 'shelf', order: 1, component: LibraryScreen }],
  seed: seedBooks,
});
