import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { create } from 'zustand';
import { logFailure } from '@/core/diagnostics';
import { events } from '@/core/events';
import { api } from '@/data/server/api';

export const useSpeech = create<{ speaking: boolean; endsAt: number | null }>(() => ({ speaking: false, endsAt: null }));
let run = 0;
let sleep: ReturnType<typeof setTimeout> | null = null;
let player: AudioPlayer | null = null;
let audioFile: File | null = null;
let request: AbortController | null = null;

function clearAudio() {
  player?.remove();
  player = null;
  if (audioFile) {
    try { if (audioFile.exists) audioFile.delete(); } catch (e) { logFailure('limpar áudio de leitura')(e); }
    audioFile = null;
  }
}

export function stopSpeaking() {
  run++;
  if (sleep) clearTimeout(sleep);
  sleep = null;
  request?.abort();
  request = null;
  clearAudio();
  void Speech.stop().catch(logFailure('parar leitura em voz alta'));
  useSpeech.setState({ speaking: false, endsAt: null });
  events.emit('reader:speaking', { text: null });
}

export function startSpeaking(chunks: string[], opts: {
  language: string; rate: number; sleepMin?: number; voice?: string; engine?: 'device' | 'server'; onError?: () => void;
}) {
  stopSpeaking();
  if (!chunks.length) return;
  const mine = run;
  let i = 0;
  let prepared: Promise<{ audio: string } | null> | null = null;
  const prepare = (text: string) => {
    const controller = new AbortController();
    request = controller;
    return api<{ audio: string }>('/v1/speech', { body: { text }, timeoutMs: 65_000, signal: controller.signal })
      .then((result) => {
        if (typeof result.audio !== 'string' || !result.audio) return null;
        return result;
      }).catch(() => null);
  };
  const fail = () => { if (mine === run) { stopSpeaking(); opts.onError?.(); } };
  const next = () => {
    if (mine !== run) return;
    if (i >= chunks.length) { stopSpeaking(); return; }
    const text = chunks[i++];
    events.emit('reader:speaking', { text });
    if (opts.engine !== 'server') {
      Speech.speak(text, { language: opts.language, voice: opts.voice || undefined, rate: opts.rate, onDone: next, onError: fail });
      return;
    }
    void (async () => {
      const result = await (prepared ?? prepare(text));
      prepared = null;
      if (mine !== run) return;
      if (!result) throw new Error('Resposta sem áudio');
      clearAudio();
      const file = new File(Paths.cache, `lume-speech-${mine}-${i}.wav`);
      audioFile = file;
      await file.write(result.audio, { encoding: 'base64' });
      if (mine !== run) { if (file.exists) file.delete(); return; }
      player = createAudioPlayer({ uri: file.uri }, { updateInterval: 250 });
      player.setPlaybackRate(opts.rate);
      let finished = false;
      player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish && !finished && mine === run) { finished = true; next(); }
      });
      player.play();
      if (i < chunks.length) prepared = prepare(chunks[i]);
    })().catch(fail);
  };
  useSpeech.setState({ speaking: true, endsAt: opts.sleepMin ? Date.now() + opts.sleepMin * 60_000 : null });
  if (opts.sleepMin) sleep = setTimeout(() => { if (mine === run) stopSpeaking(); }, opts.sleepMin * 60_000);
  next();
}
