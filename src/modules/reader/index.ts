import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { CbzEngine } from './engines/CbzEngine';
import { EpubEngine } from './engines/EpubEngine';
import { PdfEngine } from './engines/PdfEngine';
import { TxtEngine } from './engines/TxtEngine';
import { ReaderScreen } from './ReaderScreen';

/**
 * Leitor. O módulo cuida da moldura (barra, progresso, ajustes, sessões) e entrega o conteúdo
 * ao motor registrado para o formato do livro. Novo formato = novo item em `formats`.
 */
export default defineModule({
  id: 'reader',
  collections: [COLL.books, COLL.notes, COLL.sessions, COLL.bookmarks, COLL.readingReminders, COLL.readerSettings],
  screens: [{ name: 'Reader', component: ReaderScreen, animation: 'fade' }],
  formats: [
    { id: 'epub', label: 'EPUB', extensions: ['.epub'], Reader: EpubEngine },
    { id: 'pdf', label: 'PDF', extensions: ['.pdf'], Reader: PdfEngine },
    { id: 'txt', label: 'Texto', extensions: ['.txt'], Reader: TxtEngine },
    { id: 'cbz', label: 'CBZ / mangá', extensions: ['.cbz', '.cbr', '.cbt', '.cb7'], Reader: CbzEngine },
  ],
});
