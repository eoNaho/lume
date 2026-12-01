import { normalizeIsbn } from '@/data/books/isbn';
import type { Book } from '@/domain/types';
import { normalizeGenre, resolveGenreStyle } from '@/visual-engine/generators/seed';
import type { DiscoverFeedMode, RecommendedBook, TasteProfile } from './types';

export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function titleAuthorKey(title: string, author: string): string {
  return `${foldText(title)}|${foldText(author)}`;
}

export interface DismissedSeed {
  id: string;
  title?: string;
  author?: string;
}

/**
 * Constrói o perfil de leitura 100% localmente a partir da estante do usuário.
 * Pesa favoritos, notas altas, livros terminados e em andamento; indexa tudo que já está
 * na estante (e o que foi dispensado com "Não tenho interesse") para nunca repetir.
 */
export function buildTasteProfile(
  books: readonly Book[],
  dismissed: readonly DismissedSeed[] = [],
): TasteProfile {
  const genreWeights = new Map<string, { label: string; weight: number }>();
  const authorWeights = new Map<string, { author: string; weight: number }>();
  const ownedIsbns = new Set<string>();
  const ownedTitleAuthors = new Set<string>();
  const ownedTitles = new Set<string>();
  const dismissedIds = new Set<string>();
  const dismissedKeys = new Set<string>();

  for (const item of dismissed) {
    if (item.id) dismissedIds.add(item.id);
    if (item.title) {
      const k = titleAuthorKey(item.title, item.author ?? '');
      if (k !== '|') dismissedKeys.add(k);
    }
  }

  let pageSum = 0;
  let pageCount = 0;

  for (const book of books) {
    const normIsbn = book.isbn ? normalizeIsbn(book.isbn) : null;
    if (normIsbn) ownedIsbns.add(normIsbn);

    const ft = foldText(book.title);
    if (ft) ownedTitles.add(ft);
    const key = titleAuthorKey(book.title, book.author);
    if (key !== '|') ownedTitleAuthors.add(key);

    if (book.pages > 0) {
      pageSum += book.pages;
      pageCount += 1;
    }

    // Peso de engajamento: livro mal avaliado (1-2) não puxa recomendações parecidas
    if (book.rating > 0 && book.rating <= 2) continue;

    let weight = 1;
    if (book.favorite) weight += 2.5;
    if (book.rating >= 4) weight += book.rating * 0.45;
    if (book.finishedAt) weight += 1.2;
    else if (book.read > 0) weight += 0.9;

    const genreId = normalizeGenre(book.genre || 'ficcao');
    const style = resolveGenreStyle(genreId);
    const prevG = genreWeights.get(genreId);
    genreWeights.set(genreId, {
      label: style.label,
      weight: (prevG?.weight ?? 0) + weight,
    });

    const authorFold = foldText(book.author);
    if (authorFold && authorFold !== 'desconhecido' && authorFold !== 'autor desconhecido') {
      const prevA = authorWeights.get(authorFold);
      authorWeights.set(authorFold, {
        author: book.author.trim(),
        weight: (prevA?.weight ?? 0) + weight,
      });
    }
  }

  const topGenres = Array.from(genreWeights.entries())
    .map(([genreId, info]) => ({ genreId, label: info.label, weight: info.weight }))
    .sort((a, b) => b.weight - a.weight);

  const topAuthors = Array.from(authorWeights.values()).sort((a, b) => b.weight - a.weight);

  return {
    topGenres,
    topAuthors,
    preferredPages: pageCount > 0 ? Math.round(pageSum / pageCount) : 300,
    ownedIsbns,
    ownedTitleAuthors,
    ownedTitles,
    dismissedIds,
    dismissedKeys,
    hasHistory: books.length > 0,
  };
}

/**
 * Escolhe o livro âncora mais relevante da estante para a prateleira "Porque você leu [Livro]".
 * Prioriza favoritos / bem avaliados / recentemente terminados ou lidos.
 */
export function pickAnchorBook(books: readonly Book[]): Book | null {
  const candidates = books.filter((b) => !(b.rating > 0 && b.rating <= 2) && b.title.trim().length > 0);
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) => {
    const score = (x: Book) =>
      (x.favorite ? 4 : 0) +
      (x.finishedAt ? 2.5 : x.read > 0 ? 1.5 : 0) +
      (x.rating >= 4 ? x.rating * 0.6 : 0);
    const diff = score(b) - score(a);
    if (Math.abs(diff) > 0.01) return diff;
    return (b.finishedAt ?? b.lastReadAt ?? b.addedAt) - (a.finishedAt ?? a.lastReadAt ?? a.addedAt);
  })[0];
}

/**
 * Escolhe o autor favorito para o trilho "Mais de [Autor]", evitando repetir o autor
 * que já estrela o trilho "Porque você leu [Livro]".
 */
export function pickFavoriteAuthor(
  profile: TasteProfile,
  excludeAuthor?: string,
): { author: string; genreId: string } | null {
  const excluded = excludeAuthor ? foldText(excludeAuthor) : '';
  const match = profile.topAuthors.find((a) => {
    const f = foldText(a.author);
    return f.length >= 3 && f !== excluded;
  });
  if (!match) return null;
  return {
    author: match.author,
    genreId: profile.topGenres[0]?.genreId ?? 'ficcao',
  };
}

export interface SeriesContinueTarget {
  series: string;
  author: string;
  genre: string;
  highestVolume: number;
}

/**
 * Detecta uma série já iniciada (e bem avaliada) na estante para sugerir os próximos volumes.
 */
export function pickSeriesToContinue(books: readonly Book[]): SeriesContinueTarget | null {
  const bySeries = new Map<
    string,
    { series: string; author: string; genre: string; highestVolume: number; score: number; latestAt: number }
  >();

  for (const b of books) {
    const rawSeries = b.series?.trim();
    if (!rawSeries) continue;
    if (b.rating > 0 && b.rating <= 2) continue;

    const key = foldText(rawSeries);
    if (!key) continue;

    const vol = b.seriesIndex && b.seriesIndex > 0 ? b.seriesIndex : 1;
    const weight = (b.favorite ? 3 : 0) + (b.finishedAt ? 2 : b.read > 0 ? 1 : 0.5) + (b.rating >= 4 ? 1.5 : 0);
    const ts = b.finishedAt ?? b.lastReadAt ?? b.addedAt;
    const prev = bySeries.get(key);
    if (!prev) {
      bySeries.set(key, {
        series: rawSeries,
        author: b.author,
        genre: b.genre,
        highestVolume: vol,
        score: weight,
        latestAt: ts,
      });
    } else {
      prev.highestVolume = Math.max(prev.highestVolume, vol);
      prev.score += weight;
      prev.latestAt = Math.max(prev.latestAt, ts);
    }
  }

  const ranked = Array.from(bySeries.values()).sort((a, b) => b.score - a.score || b.latestAt - a.latestAt);
  if (!ranked.length) return null;
  const top = ranked[0];
  return {
    series: top.series,
    author: top.author,
    genre: top.genre,
    highestVolume: top.highestVolume,
  };
}

/** Verifica se o livro candidato já está na estante ou foi dispensado pelo usuário. */
export function isBookOwned(
  candidate: Pick<RecommendedBook, 'isbn' | 'title' | 'author'> & { id?: string },
  profile: TasteProfile,
): boolean {
  if (candidate.id && profile.dismissedIds.has(candidate.id)) return true;
  if (candidate.isbn) {
    const norm = normalizeIsbn(candidate.isbn);
    if (norm && profile.ownedIsbns.has(norm)) return true;
  }
  const ta = titleAuthorKey(candidate.title, candidate.author);
  if (profile.ownedTitleAuthors.has(ta) || profile.dismissedKeys.has(ta)) return true;
  // Se o título exato normalizado (com >= 6 caracteres) já existe na estante, evita recomendar edição duplicada
  const ft = foldText(candidate.title);
  if (ft.length >= 6 && profile.ownedTitles.has(ft)) return true;
  return false;
}

/**
 * Pontua um livro candidato e gera o motivo editorial em PT-BR da recomendação.
 */
export function scoreRecommendation(
  candidate: Omit<RecommendedBook, 'score' | 'reason'> & { reason?: string },
  profile: TasteProfile,
  mode: DiscoverFeedMode,
): RecommendedBook {
  let score = 0;
  let reason = candidate.reason ?? '';

  // Capa real vale muito na experiência visual
  if (candidate.coverUrl) score += 3.5;

  // Catálogo do servidor já pronto para download ganha destaque
  if (candidate.source === 'server') {
    score += 2.2;
    if (!reason) reason = 'Disponível no catálogo do seu servidor';
  }

  // Afinidade com autor favorito
  const candAuthorFold = foldText(candidate.author);
  const favAuthor = profile.topAuthors.find((a) => foldText(a.author) === candAuthorFold);
  if (favAuthor) {
    score += Math.min(4.5, 1.8 + favAuthor.weight * 0.4);
    if (!reason) reason = `De ${favAuthor.author}, que você já lê`;
  }

  // Afinidade com gênero favorito
  const genreIdx = profile.topGenres.findIndex((g) => g.genreId === candidate.genreId);
  if (genreIdx >= 0) {
    const boost = Math.max(0.8, 3.2 - genreIdx * 0.7);
    score += boost;
    if (!reason) reason = `Porque você lê ${profile.topGenres[genreIdx].label}`;
  }

  // Qualidade / popularidade
  if (candidate.rating && candidate.rating > 0) {
    score += Math.min(2.5, (candidate.rating / 5) * 2.5);
  }

  // Modo específico
  const currentYear = new Date().getFullYear();
  if (mode === 'newest' && candidate.year) {
    if (candidate.year >= currentYear - 2) {
      score += 3.0;
      if (!reason) reason = `Publicado em ${candidate.year}`;
    } else if (candidate.year >= currentYear - 5) {
      score += 1.5;
    }
  } else if (mode === 'topRated' && candidate.rating && candidate.rating >= 4.0) {
    score += 2.0;
    if (!reason) reason = `Muito bem avaliado em ${candidate.genre}`;
  }

  // Afinidade leve com extensão (páginas)
  if (candidate.pages && candidate.pages > 40) {
    const diff = Math.abs(candidate.pages - profile.preferredPages);
    if (diff <= 140) score += 0.6;
  }

  if (!reason) {
    reason =
      mode === 'newest' && candidate.year
        ? `Novidade em ${candidate.genre} (${candidate.year})`
        : mode === 'topRated'
          ? `Destaque entre leitores de ${candidate.genre}`
          : `Sugestão editorial em ${candidate.genre}`;
  }

  return {
    ...candidate,
    reason,
    score: Math.round(score * 100) / 100,
  };
}

/**
 * Filtra livros que o usuário já possui, deduplica, pontua e aplica diversidade de autor
 * (evitando vários livros do mesmo autor seguidos no topo).
 */
export function rankRecommendations(
  candidates: ReadonlyArray<Omit<RecommendedBook, 'score' | 'reason'> & { reason?: string }>,
  profile: TasteProfile,
  mode: DiscoverFeedMode,
  limit = 20,
): RecommendedBook[] {
  const seenKeys = new Set<string>();
  const scored: RecommendedBook[] = [];

  for (const cand of candidates) {
    if (!cand.title.trim()) continue;
    if (isBookOwned(cand, profile)) continue;

    const dedupKey = cand.workKey || titleAuthorKey(cand.title, cand.author);
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    scored.push(scoreRecommendation(cand, profile, mode));
  }

  scored.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'pt-BR'));

  // Diversidade de autor: no máximo 2 obras por autor na primeira vitrine
  const authorCounts = new Map<string, number>();
  const primary: RecommendedBook[] = [];
  const overflow: RecommendedBook[] = [];

  for (const item of scored) {
    const af = foldText(item.author) || item.id;
    const count = authorCounts.get(af) ?? 0;
    if (count < 2) {
      authorCounts.set(af, count + 1);
      primary.push(item);
    } else {
      overflow.push(item);
    }
  }

  return [...primary, ...overflow].slice(0, limit);
}
