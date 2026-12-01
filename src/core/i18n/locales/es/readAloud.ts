import type { LocaleDict } from '../../core';

/** Leitura em voz alta: controles da voz do sistema. */
export const readAloudEs: LocaleDict = {
  'readAloud.a11y.start': 'Leer en voz alta',
  'readAloud.a11y.active': 'Lectura en voz alta activa, abrir controles',
  'readAloud.title': 'Leer en voz alta',
  'readAloud.body': 'Empieza donde estás y sigue por los próximos capítulos en EPUB o hasta el final de la página en PDF.',
  'readAloud.speed': 'Velocidad',
  'readAloud.voiceLanguage': 'Idioma de la voz',
  'readAloud.autoOff': 'Apagarse solo',
  'readAloud.off': 'No',
  'readAloud.minutes': ({ n }) => `${n} min`,
  'readAloud.preparing': 'Preparando…',
  'readAloud.restart': 'Reiniciar desde aquí',
  'readAloud.fromHere': 'Leer desde aquí',
  'readAloud.stop': 'Parar',
  'readAloud.footnote': 'La voz es la del sistema. Si el idioma no suena bien, instala la voz en los ajustes de texto a voz del dispositivo.',
  'readAloud.noText': 'No encontré texto para leer aquí. Los PDF escaneados no tienen texto.',
  'readAloud.failed': 'No pude preparar el texto para leer en voz alta.',
};
