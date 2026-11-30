import * as Speech from 'expo-speech';
import { create } from 'zustand';

/** Estado da leitura em voz alta, para a interface acompanhar. */
export const useSpeech = create<{ speaking: boolean; endsAt: number | null }>(() => ({ speaking: false, endsAt: null }));

let run = 0;
let sleep: ReturnType<typeof setTimeout> | null = null;

const clearSleep = () => {
  if (sleep) clearTimeout(sleep);
  sleep = null;
};

export function stopSpeaking() {
  run++;
  clearSleep();
  void Speech.stop();
  useSpeech.setState({ speaking: false, endsAt: null });
}

/**
 * Fala os pedaços em sequência. Cada chamada invalida a anterior (`run`), então um callback atrasado
 * de uma leitura que já foi parada nunca puxa o pedaço seguinte. `sleepMin` desliga sozinho depois de N minutos.
 */
export function startSpeaking(chunks: string[], opts: { language: string; rate: number; sleepMin?: number }) {
  stopSpeaking();
  if (!chunks.length) return;
  const mine = run;
  let i = 0;
  const next = () => {
    if (mine !== run) return;
    if (i >= chunks.length) {
      stopSpeaking();
      return;
    }
    Speech.speak(chunks[i++], { language: opts.language, rate: opts.rate, onDone: next, onError: () => {
        if (mine === run) stopSpeaking();
      } });
  };
  useSpeech.setState({ speaking: true, endsAt: opts.sleepMin ? Date.now() + opts.sleepMin * 60_000 : null });
  if (opts.sleepMin) sleep = setTimeout(() => mine === run && stopSpeaking(), opts.sleepMin * 60_000);
  next();
}
