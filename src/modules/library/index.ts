import { BatchEditor } from './BatchEditSheet';
import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { LibraryScreen } from './LibraryScreen';
import { SeriesDetail } from './SeriesDetail';

/** Estante: livros agrupados por gênero ou série. É a dona da coleção "books". */
export default defineModule({
  id: 'library',
  collections: [COLL.books, COLL.collections, COLL.notes, COLL.bookmarks, COLL.readingReminders, COLL.progress, COLL.listening],
  tabs: [{ name: 'Library', title: 'Estante', titleKey: 'shell.tab.library', icon: 'shelf', order: 1, component: LibraryScreen }],
  slots: [{ slot: 'organizer.batch', component: BatchEditor }, { slot: 'detail.actions', order: 8, component: SeriesDetail }],
});
