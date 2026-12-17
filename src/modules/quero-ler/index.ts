import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { QueueButton } from './QueueButton';
import { QueueCard } from './QueueCard';

/**
 * Fila "quero ler": marque livros ainda não começados na tela do livro e, no Início, veja a fila
 * e sorteie o próximo. Quem começa a ser lido sai da fila sozinho.
 */
export default defineModule({
  id: 'quero-ler',
  dependsOn: ['home', 'book-detail'],
  collections: [COLL.books],
  slots: [
    { slot: 'home.body', id: 'queue', titleKey: 'home.block.queue', order: 15, component: QueueCard },
    { slot: 'detail.menu', order: 5, component: QueueButton },
  ],
});
