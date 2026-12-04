import type { AudioChapter, AudioTrack } from './types';

/**
 * Contas do audiolivro: posição global (somando faixas), capítulos, minutos para o progresso.
 * Puro, testado em test/audiobook.test.ts.
 */

/** Onde a pessoa parou (coleção `listening`, id = id do livro). Sincroniza; vence a mais recente. */
export interface ListeningPosition {
  id: string;
  track: number;
  /** Segundos dentro da faixa. */
  position: number;
  updatedAt: number;
}

export const LISTENING_COLLECTION = 'listening';

export const AUDIO_EXTS = ['m4b', 'm4a', 'mp3', 'aac', 'ogg', 'oga', 'opus', 'flac', 'wav'] as const;
export const isAudioExt = (ext: string) => (AUDIO_EXTS as readonly string[]).includes(ext.toLowerCase());

/** Duração total, se todas as faixas já têm duração conhecida. */
export function totalDuration(tracks: readonly AudioTrack[]): number | undefined {
  if (!tracks.length || tracks.some((t) => !(t.duration && t.duration > 0))) return undefined;
  return tracks.reduce((s, t) => s + (t.duration ?? 0), 0);
}

/** Segundos desde o início do livro. Faixas anteriores sem duração conhecida contam como 0. */
export function globalSeconds(tracks: readonly AudioTrack[], track: number, position: number): number {
  let s = 0;
  for (let i = 0; i < Math.min(track, tracks.length); i++) s += tracks[i].duration ?? 0;
  return s + Math.max(0, position);
}

/** Faixa e posição para um segundo do livro (o inverso de `globalSeconds`). Fora do fim, para no fim. */
export function locate(tracks: readonly AudioTrack[], seconds: number): { track: number; position: number } {
  let rest = Math.max(0, seconds);
  for (let i = 0; i < tracks.length; i++) {
    const d = tracks[i].duration;
    if (!d || rest < d || i === tracks.length - 1) return { track: i, position: d ? Math.min(rest, d) : rest };
    rest -= d;
  }
  return { track: 0, position: 0 };
}

/**
 * Capítulos para mostrar: os do arquivo, se houver; senão um por faixa (quando há mais de uma).
 * Faixa sem duração conhecida interrompe a lista (o começo das seguintes ainda não é sabido).
 */
export function chaptersOf(tracks: readonly AudioTrack[], fileChapters: readonly AudioChapter[] | undefined): AudioChapter[] {
  if (fileChapters && fileChapters.length > 1) return [...fileChapters].sort((a, b) => a.start - b.start);
  if (tracks.length < 2) return fileChapters ? [...fileChapters] : [];
  const out: AudioChapter[] = [];
  let start = 0;
  for (const t of tracks) {
    out.push({ title: t.title, start });
    if (!t.duration) break;
    start += t.duration;
  }
  return out;
}

/** Índice do capítulo em que um segundo cai (-1 se não há capítulos). */
export function chapterAt(chapters: readonly AudioChapter[], seconds: number): number {
  let idx = -1;
  for (let i = 0; i < chapters.length; i++) if (chapters[i].start <= seconds + 0.25) idx = i;
  return chapters.length ? Math.max(0, idx) : -1;
}

/** Progresso em "páginas" do app: minutos ouvidos e minutos totais. */
export function audioProgress(seconds: number, total: number | undefined): { read: number; pages: number } {
  const pages = total ? Math.max(1, Math.ceil(total / 60)) : 0;
  const read = Math.max(0, Math.floor(seconds / 60));
  return { read: pages ? Math.min(read, pages) : read, pages };
}

/** "1:02:05" ou "12:05". */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Ordem natural de faixas: "2 - x" antes de "10 - x", sem diferenciar maiúscula ou acento. */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/** Título do livro a partir dos nomes das faixas: o começo em comum, sem números e separadores no fim. */
export function commonTitle(names: readonly string[]): string {
  const bases = names.map((n) => n.replace(/\.[^.]+$/, ''));
  if (!bases.length) return '';
  let prefix = bases[0];
  for (const b of bases.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < b.length && prefix[i].toLowerCase() === b[i].toLowerCase()) i++;
    prefix = prefix.slice(0, i);
  }
  return prefix.replace(/[\s\-_.()[\]0-9]+$/, '').replace(/[_]+/g, ' ').trim();
}

/** Título de uma faixa a partir do nome do arquivo: sem extensão nem número de faixa na frente. */
export function trackTitle(name: string, index: number): string {
  const t = name.replace(/\.[^.]+$/, '').replace(/^[\s\-_.]*\d{1,3}[\s\-_.)]+/, '').replace(/[_]+/g, ' ').trim();
  return t && !/^\d+$/.test(t) ? t : `Faixa ${index + 1}`;
}
