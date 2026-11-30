import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { BookManage, BookOptionsScreen } from './BookManage';

/**
 * Gerenciar livro: avaliar, marcar como lido, editar dados e apagar.
 * Encaixa-se na tela do livro por `detail.actions`.
 */
export default defineModule({
  id: 'book-manage',
  dependsOn: ['book-detail'],
  collections: [COLL.books, COLL.notes, COLL.collections, COLL.bookmarks, COLL.readingReminders],
  screens: [{ name: 'BookOptions', component: BookOptionsScreen }],
  slots: [{ slot: 'detail.actions', order: 30, component: BookManage }],
});
