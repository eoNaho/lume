import type { CuratedTopic } from './types';

/**
 * Mapeamento dos 7 gêneros editoriais da prateleira para assuntos reais da Open Library.
 */
export const GENRE_SUBJECT_MAP: Record<string, { subject: string; label: string }> = {
  romance: { subject: 'romance', label: 'Romance' },
  ficcao: { subject: 'science_fiction', label: 'Ficção' },
  psicologia: { subject: 'psychology', label: 'Psicologia' },
  design: { subject: 'design', label: 'Design' },
  'nao-ficcao': { subject: 'history', label: 'Não Ficção' },
  classicos: { subject: 'classics', label: 'Clássicos' },
  poesia: { subject: 'poetry', label: 'Poesia' },
};

/**
 * Coleções curadas editoriais reais: cada cartão busca livros novos do tema na Open Library.
 */
export const CURATED_TOPICS: readonly CuratedTopic[] = [
  {
    id: 'curated-recomecos',
    eyebrow: 'COLEÇÃO',
    title: 'Recomeços',
    description: 'Livros sobre mudanças, novos caminhos e segundas chances.',
    variant: 'light',
    subject: 'self_discovery',
    fallbackGenreId: 'romance',
  },
  {
    id: 'curated-vozes-femininas',
    eyebrow: 'COLEÇÃO',
    title: 'Vozes Femininas',
    description: 'Narrativas íntimas, ensaios e clássicos essenciais.',
    variant: 'wine',
    subject: 'women_authors',
    fallbackGenreId: 'classicos',
  },
  {
    id: 'curated-noites-silencio',
    eyebrow: 'COLEÇÃO',
    title: 'Leituras de Noite',
    description: 'Poesia, filosofia e reflexões para desacelerar.',
    variant: 'navy',
    subject: 'philosophy',
    fallbackGenreId: 'poesia',
  },
  {
    id: 'curated-mundos-distopias',
    eyebrow: 'COLEÇÃO',
    title: 'Mundos & Distopias',
    description: 'Ficção especulativa, futuros possíveis e grandes jornadas.',
    variant: 'dark',
    subject: 'dystopia',
    fallbackGenreId: 'ficcao',
  },
];
