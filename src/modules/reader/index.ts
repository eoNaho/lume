import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { SampleEngine } from './engines/SampleEngine';
import { CbzEngine } from './engines/CbzEngine';
import { EpubEngine } from './engines/EpubEngine';
import { PdfEngine } from './engines/PdfEngine';
import { ReaderScreen } from './ReaderScreen';

/**
 * Leitor. O módulo cuida da moldura (barra, progresso, ajustes, sessões) e entrega o conteúdo
 * ao motor registrado para o formato do livro. Novo formato = novo item em `formats`.
 */
export default defineModule({
  id: 'reader',
  collections: [COLL.books, COLL.notes, COLL.sessions, COLL.bookmarks],
  screens: [{ name: 'Reader', component: ReaderScreen, animation: 'fade' }],
  formats: [
    { id: 'sample', label: 'Texto de exemplo', extensions: [], Reader: SampleEngine },
    { id: 'epub', label: 'EPUB', extensions: ['.epub'], Reader: EpubEngine },
    { id: 'pdf', label: 'PDF', extensions: ['.pdf'], Reader: PdfEngine },
    { id: 'cbz', label: 'CBZ / mangá', extensions: ['.cbz', '.cbr'], Reader: CbzEngine },
  ],
});
