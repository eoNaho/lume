import { defineModule } from '@/core/module';
import { ReadAloud } from './ReadAloud';

/**
 * Leitura em voz alta com a voz do sistema (expo-speech): do ponto onde você está até o fim do capítulo ou da página,
 * com velocidade, idioma e desligar sozinho. Encaixa-se em `reader.overlay` e usa o texto que o motor entrega em `tools.readAloud`.
 */
export default defineModule({
  id: 'read-aloud',
  dependsOn: ['reader'],
  slots: [{ slot: 'reader.overlay', order: 20, component: ReadAloud }],
});
