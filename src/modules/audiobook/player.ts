import { File, Paths } from 'expo-file-system';
import { createAudioPlayer, requestNotificationPermissionsAsync, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { logFailure } from '@/core/diagnostics';
import { docStore } from '@/data/docStore';
import { audioTrackFile } from '@/data/server/files';
import { COLL, logSession, saveListening, setAudioTrackDuration, setProgress } from '@/domain/actions';
import { audioProgress, chapterAt, chaptersOf, globalSeconds, locate, totalDuration, type ListeningPosition } from '@/domain/audiobook';
import { bookById } from '@/domain/books';
import type { AudioChapter, Book } from '@/domain/types';

/**
 * Um player para o app inteiro: continua tocando ao trocar de tela, com a tela apagada e com controles na
 * tela de bloqueio/notificação. A posição exata vai para a coleção `listening`; o progresso em minutos vai
 * para a estante; o tempo ouvido entra nas sessões (metas e estatísticas), sem páginas.
 */

export const SPEEDS = [0.8, 1, 1.2, 1.5, 1.75, 2, 2.5, 3] as const;
export const BACK_SECONDS = 15;
export const FORWARD_SECONDS = 30;
const SAVE_EVERY_MS = 15_000;

export interface PlayerState {
  bookId: string | null;
  title: string;
  author: string;
  thumb?: string;
  track: number;
  tracks: number;
  /** Segundos dentro da faixa atual e duração dela. */
  position: number;
  duration: number;
  /** Posição e duração no livro inteiro (somando faixas conhecidas). */
  global: number;
  total?: number;
  chapters: AudioChapter[];
  chapter: number;
  playing: boolean;
  loading: boolean;
  rate: number;
  /** Desligar sozinho: horário (ms) ou "no fim do capítulo" (índice do capítulo em que foi pedido). */
  sleepAt: number | null;
  sleepChapter: number | null;
  error: string | null;
}

const initial: PlayerState = {
  bookId: null, title: '', author: '', track: 0, tracks: 0, position: 0, duration: 0, global: 0, chapters: [], chapter: -1,
  playing: false, loading: false, rate: 1, sleepAt: null, sleepChapter: null, error: null,
};

export const usePlayer = create<PlayerState>(() => initial);

let player: AudioPlayer | null = null;
let book: Book | null = null;
let modeSet = false;
let lastSave = 0;
let listenedMs = 0;
let lastTick = 0;
let pendingSeek: number | null = null;
let advancing = false;
/** Tela de bloqueio/notificação: só liga depois que o áudio carrega (antes disso o Android mostra a notificação vazia). */
let lockScreenOn = false;
let lockScreenKey = '';
let artwork: string | undefined;

const set = (patch: Partial<PlayerState>) => usePlayer.setState(patch);

async function ensureMode() {
  if (modeSet) return;
  modeSet = true;
  await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
  // Android 13+: sem esta permissão, a notificação com os controles não aparece (a reprodução funciona igual)
  if (Platform.OS === 'android') await requestNotificationPermissionsAsync().catch(logFailure('audiolivro: permissão de notificação'));
}

/** Capa para a tela de bloqueio: a miniatura do livro vira arquivo (a tela de bloqueio não lê data URI). */
function artworkUrl(b: Book): string | undefined {
  const m = /^data:image\/\w+;base64,(.+)$/.exec(b.thumb ?? '');
  if (!m) return undefined;
  try {
    const f = new File(Paths.cache, `audiobook-cover-${b.id}.jpg`);
    if (!f.exists) {
      f.create({ overwrite: true });
      f.write(Uint8Array.from(atob(m[1]), (ch) => ch.charCodeAt(0)));
    }
    return f.uri;
  } catch {
    return undefined;
  }
}

/** Grava a posição e o progresso; registra os minutos ouvidos inteiros (o resto fica para a próxima). */
async function persist(force = false) {
  const s = usePlayer.getState();
  if (!book || !s.bookId) return;
  const now = Date.now();
  if (!force && now - lastSave < SAVE_EVERY_MS) return;
  lastSave = now;
  await saveListening(s.bookId, s.track, s.position);
  const current = bookById(s.bookId);
  if (current) {
    const { read } = audioProgress(s.global, s.total);
    if (read !== current.read && current.pages > 0) await setProgress(current, read);
  }
  const minutes = Math.floor(listenedMs / 60_000);
  if (minutes > 0) {
    listenedMs -= minutes * 60_000;
    await logSession(s.bookId, minutes, 0);
  }
}

const save = (force = false) => void persist(force).catch(logFailure('audiolivro: salvar posição'));

function refreshDerived(position: number, duration: number) {
  if (!book) return;
  const tracks = book.audio?.tracks ?? [];
  const s = usePlayer.getState();
  const global = globalSeconds(tracks, s.track, position);
  const chapter = chapterAt(s.chapters, global);
  set({ position, duration, global, chapter, total: totalDuration(tracks) ?? (tracks.length === 1 && duration ? duration : undefined) });
  // "fim do capítulo": quando o capítulo muda, pausa
  if (s.sleepChapter !== null && chapter !== s.sleepChapter && s.playing) {
    player?.pause();
    set({ sleepChapter: null });
  }
}

function onStatus(status: AudioStatus) {
  if (!book) return;
  const now = Date.now();
  if (status.playing && lastTick) listenedMs += Math.min(5000, now - lastTick);
  lastTick = status.playing ? now : 0;

  if (status.isLoaded && pendingSeek !== null) {
    const to = pendingSeek;
    pendingSeek = null;
    void player?.seekTo(to);
  }
  // a duração das faixas sem tag (MP3) só aparece quando o player carrega
  const s = usePlayer.getState();
  if (status.isLoaded && status.duration > 0) {
    const known = book.audio?.tracks[s.track]?.duration;
    if (!known || Math.abs(known - status.duration) >= 1) {
      void setAudioTrackDuration(book.id, s.track, status.duration)
        .then(() => {
          book = bookById(book!.id) ?? book;
          set({ chapters: chaptersOf(book!.audio?.tracks ?? [], book!.audio?.chapters) });
        })
        .catch(logFailure('audiolivro: duração da faixa'));
    }
  }
  set({ playing: status.playing, loading: !status.isLoaded || status.isBuffering });
  refreshDerived(status.currentTime, status.duration);
  if (status.isLoaded) syncLockScreen();

  if (s.sleepAt && now >= s.sleepAt) {
    player?.pause();
    set({ sleepAt: null });
  }
  if (status.didJustFinish) void advance();
  else if (status.playing) save();
  else if (s.playing) save(true); // acabou de pausar: grava na hora (parado, o status continua chegando e não precisa gravar)
}

/**
 * Notificação e tela de bloqueio: o título é o capítulo atual, com o autor e o nome do livro embaixo.
 * Liga na primeira vez que o áudio está carregado e só reenvia quando algo muda.
 */
function syncLockScreen() {
  if (!player || !book) return;
  const s = usePlayer.getState();
  const chapter = s.chapters[s.chapter]?.title;
  const meta = { title: chapter ?? book.title, artist: book.author || undefined, albumTitle: chapter ? book.title : undefined, artworkUrl: artwork };
  const key = JSON.stringify(meta);
  if (lockScreenOn && key === lockScreenKey) return;
  try {
    if (!lockScreenOn) player.setActiveForLockScreen(true, meta, { showSeekBackward: true, showSeekForward: true });
    else player.updateLockScreenMetadata(meta);
    lockScreenOn = true;
    lockScreenKey = key;
  } catch (e) {
    logFailure('audiolivro: tela de bloqueio')(e);
  }
}

/** Fim da faixa: a próxima, ou o fim do livro. */
async function advance() {
  if (!book || advancing) return;
  advancing = true;
  try {
    const s = usePlayer.getState();
    if (s.track + 1 < s.tracks) {
      loadTrack(s.track + 1, 0, true);
    } else {
      set({ playing: false });
      await persist(true);
      const current = bookById(book.id);
      if (current && current.pages > 0) await setProgress(current, current.pages);
    }
  } finally {
    advancing = false;
  }
}

function loadTrack(index: number, position: number, autoplay: boolean) {
  if (!book) return;
  const file = audioTrackFile(book, index);
  if (!file.exists) {
    set({ error: 'missing', loading: false, playing: false });
    return;
  }
  set({ track: index, position, error: null, loading: true });
  pendingSeek = position > 1 ? position : null;
  if (!player) {
    player = createAudioPlayer({ uri: file.uri }, { updateInterval: 500 });
    player.addListener('playbackStatusUpdate', onStatus);
  } else {
    player.replace({ uri: file.uri });
  }
  player.setPlaybackRate(usePlayer.getState().rate);
  if (autoplay) player.play();
}

/** Abre um audiolivro no ponto em que parou. Se já é o livro tocando, não faz nada (a tela só passa a mostrá-lo). */
export async function openBook(bookId: string, autoplay = false) {
  if (usePlayer.getState().bookId === bookId && player) return;
  await closePlayer();
  const b = bookById(bookId);
  if (!b || b.format !== 'audio') return;
  await ensureMode();
  book = b;
  const tracks = b.audio?.tracks ?? [{ title: b.title, ext: b.uri?.split('.').pop() ?? 'mp3' }];
  if (!b.audio) book = { ...b, audio: { tracks } };
  const saved = docStore.get<ListeningPosition>(COLL.listening, bookId);
  // sem posição salva (outro aparelho, versão antiga): parte do progresso em minutos
  const start = saved ? { track: saved.track, position: saved.position } : locate(tracks, b.read * 60);
  set({
    ...initial,
    rate: usePlayer.getState().rate,
    bookId,
    title: b.title,
    author: b.author,
    thumb: b.thumb,
    tracks: tracks.length,
    chapters: chaptersOf(tracks, b.audio?.chapters),
  });
  listenedMs = 0;
  lastTick = 0;
  artwork = artworkUrl(b);
  lockScreenOn = false;
  lockScreenKey = '';
  loadTrack(Math.min(start.track, tracks.length - 1), start.position, autoplay);
}

export function togglePlay() {
  if (!player) return;
  if (usePlayer.getState().playing) player.pause();
  else player.play();
}

/** Vai para um segundo do livro inteiro (troca de faixa se precisar). */
export function seekGlobal(seconds: number) {
  if (!book || !player) return;
  const tracks = book.audio?.tracks ?? [];
  const { track, position } = locate(tracks, seconds);
  const s = usePlayer.getState();
  if (track !== s.track) loadTrack(track, position, s.playing);
  else void player.seekTo(position);
  refreshDerived(position, s.duration);
  save(true);
}

export const seekBy = (delta: number) => seekGlobal(usePlayer.getState().global + delta);

export function jumpChapter(dir: 1 | -1) {
  const s = usePlayer.getState();
  if (!s.chapters.length) return seekBy(dir > 0 ? FORWARD_SECONDS : -BACK_SECONDS);
  const here = s.chapter;
  // voltar no começo do capítulo (até 3 s) vai para o anterior; depois disso, volta ao começo deste
  const target = dir > 0 ? here + 1 : s.global - (s.chapters[here]?.start ?? 0) > 3 ? here : here - 1;
  const ch = s.chapters[Math.max(0, Math.min(target, s.chapters.length - 1))];
  if (ch) seekGlobal(ch.start);
}

export function setRate(rate: number) {
  set({ rate });
  player?.setPlaybackRate(rate);
}

/** `minutes` > 0 liga o timer; 'chapter' desliga no fim do capítulo atual; null desliga o timer. */
export function setSleep(choice: number | 'chapter' | null) {
  if (choice === 'chapter') set({ sleepChapter: usePlayer.getState().chapter, sleepAt: null });
  else set({ sleepAt: choice ? Date.now() + choice * 60_000 : null, sleepChapter: null });
}

export async function closePlayer() {
  if (!player) return;
  await persist(true).catch(logFailure('audiolivro: salvar posição'));
  try {
    if (lockScreenOn) player.setActiveForLockScreen(false);
  } catch {
    /* sem tela de bloqueio ativa */
  }
  lockScreenOn = false;
  lockScreenKey = '';
  player.remove();
  player = null;
  book = null;
  set({ ...initial, rate: usePlayer.getState().rate });
}
