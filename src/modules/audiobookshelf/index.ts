import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { AudiobookshelfScreen } from './AudiobookshelfScreen';
import { AudiobookshelfSection } from './AudiobookshelfSection';
import { OpenAudiobookshelfButton } from './OpenButton';
import { startAbsProgressSync } from './progressSync';

/**
 * Audiobookshelf: conecta ao servidor de audiolivros da pessoa (endereço + chave de API) e importa audiolivros
 * e e-books de lá para a estante, com narrador, série, capítulos e capa. Conexão nos Ajustes; com ela, um botão
 * na Estante (`library.actions`) abre a busca. O app fala direto com o ABS (`@/data/abs`).
 */
export default defineModule({
  id: 'audiobookshelf',
  dependsOn: ['settings', 'library', 'book-detail'],
  collections: [COLL.books, 'listening'],
  screens: [{ name: 'Audiobookshelf', component: AudiobookshelfScreen }],
  slots: [
    { slot: 'settings.sections', group: 'data', order: 88, component: AudiobookshelfSection },
    { slot: 'library.actions', order: 6, component: OpenAudiobookshelfButton },
  ],
  setup: () => startAbsProgressSync(),
});
