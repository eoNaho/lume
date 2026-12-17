import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { CatalogSettings } from './CatalogSettings';
import { OpenServerLibraryButton } from './OpenButton';
import { PublishButton } from './PublishButton';
import { ServerLibraryScreen } from './ServerLibraryScreen';

/**
 * Baixar livros do servidor: o catálogo compartilhado e as fontes permitidas (Project Gutenberg, Open Library,
 * catálogos OPDS do admin). Põe um botão na Estante (`library.actions`) e, na tela do livro, o de publicar no catálogo.
 */
export default defineModule({
  id: 'server-library',
  dependsOn: ['library', 'book-detail', 'settings'],
  collections: [COLL.books],
  screens: [{ name: 'ServerLibrary', component: ServerLibraryScreen }],
  slots: [
    { slot: 'library.actions', order: 5, component: OpenServerLibraryButton },
    { slot: 'detail.actions', order: 25, component: PublishButton },
    { slot: 'settings.sections', group: 'account', order: 85, component: CatalogSettings },
  ],
});
