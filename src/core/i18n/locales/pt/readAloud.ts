import type { Dict } from '../../types';

/** Leitura em voz alta: controles da voz do sistema. */
export const readAloudPt = {
  'readAloud.a11y.start': 'Ler em voz alta',
  'readAloud.a11y.active': 'Leitura em voz alta ativa, abrir controles',
  'readAloud.title': 'Ler em voz alta',
  'readAloud.body': 'Começa de onde você está e continua pelos próximos capítulos no EPUB ou até o fim da página no PDF.',
  'readAloud.speed': 'Velocidade',
  'readAloud.voiceLanguage': 'Idioma da voz',
  'readAloud.source': 'Onde gerar a voz',
  'readAloud.device': 'Aparelho',
  'readAloud.server': 'Servidor',
  'readAloud.selectVoice': 'Voz do aparelho',
  'readAloud.defaultVoice': 'Padrão',
  'readAloud.serverHint': 'O texto é enviado ao seu servidor. A voz e o idioma dependem do modelo configurado nele.',
  'readAloud.serverUnavailable': 'Conecte-se a um servidor com voz neural configurada.',
  'readAloud.voiceFailed': 'Não foi possível reproduzir a voz. Confira a conexão ou escolha outra voz.',
  'readAloud.autoOff': 'Desligar sozinho',
  'readAloud.off': 'Não',
  'readAloud.minutes': ({ n }) => `${n} min`,
  'readAloud.preparing': 'Preparando…',
  'readAloud.restart': 'Recomeçar daqui',
  'readAloud.fromHere': 'Ler daqui',
  'readAloud.stop': 'Parar',
  'readAloud.footnote': 'A voz é a do sistema. Se o idioma não soar certo, instale a voz nas configurações de texto para fala do aparelho.',
  'readAloud.noText': 'Não achei texto para ler aqui. PDFs escaneados não têm texto.',
  'readAloud.failed': 'Não consegui preparar o texto para leitura em voz alta.',
} satisfies Dict;
