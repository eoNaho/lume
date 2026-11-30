import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { AddToCollection } from './AddToCollection';
import { CollectionsScreen } from './CollectionsScreen';

/** Coleção: livros lidos por ano e listas que você cria, renomeia e apaga. Também adiciona o livro à lista pela tela dele. */
export default defineModule({
  id: 'collections',
  collections: [COLL.books, COLL.collections, COLL.notes],
  screens: [{ name: 'Collections', component: CollectionsScreen }],
  slots: [
    { slot: 'detail.actions', order: 10, component: AddToCollection },
    { slot: 'book-options.sections', order: 10, component: AddToCollection },
  ],
});
