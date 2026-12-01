import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { ExportNotes } from './ExportNotes';
import { NotesScreen } from './NotesScreen';

/** Notas: grifos feitos no leitor e anotações. Segure um cartão para apagar. Exporta em Markdown pela tela do livro. */
export default defineModule({
  id: 'notes',
  collections: [COLL.notes, COLL.books],
  tabs: [{ name: 'Notes', title: 'Notas', titleKey: 'shell.tab.notes', icon: 'note', order: 4, component: NotesScreen }],
  screens: [{ name: 'SearchNote', component: NotesScreen }],
  slots: [{ slot: 'detail.actions', order: 15, component: ExportNotes }],
});
