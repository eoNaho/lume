import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { BookDetailScreen } from './BookDetailScreen';

/** Detalhes do livro. Aceita ações extras de outros módulos pelo slot `detail.actions`. */
export default defineModule({
  id: 'book-detail',
  collections: [COLL.books],
  screens: [{ name: 'BookDetail', component: BookDetailScreen }],
});
