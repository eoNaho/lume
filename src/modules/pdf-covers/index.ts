import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { CoverWorker } from './CoverWorker';
import { startPdfCovers } from './queue';

/**
 * Capa e metadados de PDF: os PDFs entram sem capa e, muitas vezes, sem título e autor legíveis. Em segundo
 * plano, uma WebView invisível com o pdf.js desenha a primeira página e lê os metadados de verdade, um PDF
 * por vez. Só preenche o que falta (nunca sobrescreve o que a pessoa editou). Veja src/domain/pdfMeta.ts.
 */
export default defineModule({
  id: 'pdf-covers',
  collections: [COLL.books],
  slots: [{ slot: 'app.background', component: CoverWorker }],
  setup: () => startPdfCovers(),
});
