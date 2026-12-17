import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { OnlineMetadataButton } from './OnlineMetadataButton';
import { OnlineMetadataSection } from './OnlineMetadataSection';

/**
 * Dados do livro pela internet (Open Library): páginas, gênero e capa, só quando a pessoa liga nos Ajustes
 * e toca no botão. Desligado por padrão: o app continua 100% local.
 */
export default defineModule({
  id: 'online-metadata',
  dependsOn: ['settings', 'book-detail'],
  collections: [COLL.books],
  slots: [
    { slot: 'settings.sections', group: 'data', order: 80, component: OnlineMetadataSection },
    { slot: 'detail.actions', order: 40, component: OnlineMetadataButton },
  ],
});
