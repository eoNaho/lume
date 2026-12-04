import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { AUDIO_EXTS } from '@/domain/audiobook';
import { AudioPlayerScreen } from './AudioPlayerScreen';
import { AudioRedirect } from './AudioRedirect';
import { MiniPlayer } from './MiniPlayer';

/**
 * Audiolivro: player com reprodução em segundo plano e controles na tela de bloqueio, velocidade, capítulos,
 * desligar sozinho e mini player acima das abas. A posição exata sincroniza (coleção `listening`); o tempo
 * ouvido conta nas metas. Importação e tags ficam em src/data (files.ts, books/audioMeta.ts).
 */
export default defineModule({
  id: 'audiobook',
  collections: [COLL.books, COLL.progress, COLL.listening, COLL.sessions],
  screens: [{ name: 'AudioPlayer', component: AudioPlayerScreen, animation: 'slide_from_bottom' }],
  slots: [{ slot: 'tabs.above', component: MiniPlayer }],
  formats: [{ id: 'audio', label: 'Audiolivro', extensions: AUDIO_EXTS.map((e) => `.${e}`), Reader: AudioRedirect }],
});
