import { defineModule } from '@/core/module';
import { ReadAloud } from './ReadAloud';

/**
 * Leitura em voz alta com voz do aparelho ou do servidor, a partir do texto entregue por `tools.readAloud`.
 */
export default defineModule({
  id: 'read-aloud',
  dependsOn: ['reader'],
  slots: [{ slot: 'reader.overlay', order: 20, component: ReadAloud }],
});
