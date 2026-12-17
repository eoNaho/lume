import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { SearchButton, SearchInBookButton, SearchIndexDiagnostics, SearchScreen } from './SearchScreen';
import { startSearchIndex } from './indexer';
import { PdfIndexWorker } from './PdfIndexWorker';

export default defineModule({
  id: 'search',
  dependsOn: ['library'],
  collections: [COLL.books, COLL.notes, COLL.vocabulary],
  screens: [{ name: 'Search', component: SearchScreen }],
  slots: [
    { slot: 'library.actions', order: 15, component: SearchButton },
    { slot: 'detail.actions', order: 16, component: SearchInBookButton },
    { slot: 'app.background', component: PdfIndexWorker },
    { slot: 'diagnostics.index', component: SearchIndexDiagnostics },
  ],
  setup: startSearchIndex,
});
