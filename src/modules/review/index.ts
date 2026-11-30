import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { ReviewCard } from './ReviewCard';

/** Resenha: um texto pessoal sobre o livro, na tela dele. Vai junto na sincronização e no backup (faz parte do livro). */
export default defineModule({
  id: 'review',
  dependsOn: ['book-detail'],
  collections: [COLL.books],
  slots: [{ slot: 'detail.actions', order: 12, component: ReviewCard }],
});
