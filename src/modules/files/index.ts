import { defineModule } from '@/core/module';
import { refreshRemoteFiles } from '@/data/server/files';
import { useServer } from '@/data/server/session';
import { BookFileActions } from './BookFileActions';
import { ImportButton } from './ImportButton';
import { listenIncomingFiles } from './incoming';

/**
 * Arquivos dos livros: importar do aparelho e guardar/baixar no servidor.
 * Encaixa um botão na Estante (`library.actions`) e o estado do arquivo na tela do livro (`detail.actions`).
 */
export default defineModule({
  id: 'files',
  dependsOn: ['library', 'book-detail'],
  slots: [
    { slot: 'library.actions', order: 10, component: ImportButton },
    { slot: 'detail.actions', order: 20, component: BookFileActions },
  ],
  setup() {
    listenIncomingFiles();
    // lista do servidor sempre que o login mudar (e uma vez na partida, se já houver login)
    let last: string | null | undefined;
    const check = (token: string | null) => {
      if (token === last) return;
      last = token;
      void refreshRemoteFiles().catch(() => {});
    };
    useServer.subscribe((s) => check(s.token));
  },
});
