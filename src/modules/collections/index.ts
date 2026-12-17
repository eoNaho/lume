import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { AddToCollection } from './AddToCollection';
import { AutoCollectionsSection } from './AutoCollectionsSection';
import { CollectionsScreen } from './CollectionsScreen';

/** Coleção: livros lidos por ano, listas manuais e grupos automáticos por metadados. */
export default defineModule({
  id: 'collections',
  collections: [COLL.books, COLL.collections, COLL.notes],
  screens: [{ name: 'Collections', component: CollectionsScreen }],
  slots: [
    { slot: 'detail.actions', order: 10, component: AddToCollection },
    { slot: 'book-options.sections', order: 10, component: AddToCollection },
    { slot: 'settings.sections', group: 'data', order: 22, component: AutoCollectionsSection },
  ],
});
