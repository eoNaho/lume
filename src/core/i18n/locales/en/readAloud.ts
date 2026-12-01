import type { LocaleDict } from '../../core';

/** Leitura em voz alta: controles da voz do sistema. */
export const readAloudEn: LocaleDict = {
  'readAloud.a11y.start': 'Read aloud',
  'readAloud.a11y.active': 'Reading aloud is on, open controls',
  'readAloud.title': 'Read aloud',
  'readAloud.body': 'Starts from where you are and continues through the next chapters on EPUB or to the end of the page on PDF.',
  'readAloud.speed': 'Speed',
  'readAloud.voiceLanguage': 'Voice language',
  'readAloud.autoOff': 'Turn off by itself',
  'readAloud.off': 'No',
  'readAloud.minutes': ({ n }) => `${n} min`,
  'readAloud.preparing': 'Preparing…',
  'readAloud.restart': 'Restart from here',
  'readAloud.fromHere': 'Read from here',
  'readAloud.stop': 'Stop',
  'readAloud.footnote': 'The voice is the system one. If the language does not sound right, install the voice in your device’s text-to-speech settings.',
  'readAloud.noText': 'I could not find any text to read here. Scanned PDFs have no text.',
  'readAloud.failed': 'I could not prepare the text for reading aloud.',
};
