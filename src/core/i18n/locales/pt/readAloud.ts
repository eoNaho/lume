import type { Dict } from '../../types';

/** Leitura em voz alta: controles da voz do sistema. */
export const readAloudPt = {
  'readAloud.a11y.start': 'Ler em voz alta',
  'readAloud.a11y.active': 'Leitura em voz alta ativa, abrir controles',
  'readAloud.title': 'Ler em voz alta',
  'readAloud.body': 'Começa de onde você está e continua pelos próximos capítulos no EPUB ou até o fim da página no PDF.',
  'readAloud.speed': 'Velocidade',
  'readAloud.voiceLanguage': 'Idioma da voz',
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
