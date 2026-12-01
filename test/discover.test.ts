import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CURATED_TOPICS, GENRE_SUBJECT_MAP } from '../src/data/discover/catalog';
import {
  buildServerSearchQuery,
  formatFileSize,
  matchCatalogBooks,
  matchProviderDownloads,
} from '../src/data/discover/matchDownload';
import {
  buildTasteProfile,
  isBookOwned,
  pickAnchorBook,
  pickFavoriteAuthor,
  pickSeriesToContinue,
  rankRecommendations,
  scoreRecommendation,
} from '../src/data/discover/profile';
import type { LibraryBook, ProviderItem } from '../src/data/server/library';
import type { Book } from '../src/domain/types';

function makeBook(partial: Partial<Book> & { id: string; title: string; author: string }): Book {
  return {
    genre: 'Ficção',
    pages: 320,
    read: 0,
    rating: 0,
    description: '',
    cover: { bg: '#172431', fg: '#EAE3D7', shape: 'arch' },
    format: 'epub',
    addedAt: Date.now(),
    ...partial,
  };
}

test('buildTasteProfile prioriza gêneros e autores favoritos e ignora livros mal avaliados', () => {
  const books: Book[] = [
    makeBook({ id: '1', title: 'Duna', author: 'Frank Herbert', genre: 'Ficção Científica', rating: 5, favorite: true, finishedAt: 1000 }),
    makeBook({ id: '2', title: 'Livro Chato', author: 'Autor Ruim', genre: 'Design', rating: 1 }),
    makeBook({ id: '3', title: 'Orgulho e Preconceito', author: 'Jane Austen', genre: 'Romance', rating: 4, read: 100 }),
  ];

  const profile = buildTasteProfile(books);
  assert.equal(profile.hasHistory, true);
  assert.equal(profile.topGenres[0].genreId, 'ficcao');
  assert.equal(profile.topAuthors[0].author, 'Frank Herbert');
  // Livro mal avaliado (rating 1) não deve contaminar topGenres/topAuthors
  assert.ok(!profile.topGenres.some((g) => g.genreId === 'design'));
  assert.ok(!profile.topAuthors.some((a) => a.author === 'Autor Ruim'));
});

test('isBookOwned detecta duplicatas por ISBN e por título/autor sem acento', () => {
  const books: Book[] = [
    makeBook({ id: '1', title: 'Duna', author: 'Frank Herbert', isbn: '978-0-441-17271-9' }),
    makeBook({ id: '2', title: 'Memórias Póstumas de Brás Cubas', author: 'Machado de Assis' }),
  ];
  const profile = buildTasteProfile(books);

  assert.equal(isBookOwned({ title: 'Dune (Deluxe)', author: 'F. Herbert', isbn: '9780441172719' }, profile), true);
  assert.equal(isBookOwned({ title: 'Memorias Postumas de Bras Cubas', author: 'Machado de Assis' }, profile), true);
  assert.equal(isBookOwned({ title: 'Fundação', author: 'Isaac Asimov', isbn: '9780553293357' }, profile), false);
});

test('rankRecommendations exclui livros já possuídos, pontua afinidade e limita repetição de autor', () => {
  const owned: Book[] = [
    makeBook({ id: '1', title: 'Duna', author: 'Frank Herbert', genre: 'Ficção', rating: 5, favorite: true }),
  ];
  const profile = buildTasteProfile(owned);

  const candidates = [
    // Já possuído: deve sair!
    { id: 'c0', source: 'openlibrary' as const, title: 'Duna', author: 'Frank Herbert', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/0.jpg', rating: 4.9 },
    // 3 outros do mesmo autor favorito + 1 de outro autor
    { id: 'c1', source: 'openlibrary' as const, title: 'Messias de Duna', author: 'Frank Herbert', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/1.jpg', rating: 4.5 },
    { id: 'c2', source: 'openlibrary' as const, title: 'Filhos de Duna', author: 'Frank Herbert', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/2.jpg', rating: 4.4 },
    { id: 'c3', source: 'openlibrary' as const, title: 'Imperador Deus de Duna', author: 'Frank Herbert', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/3.jpg', rating: 4.3 },
    { id: 'c4', source: 'openlibrary' as const, title: 'Neuromancer', author: 'William Gibson', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/4.jpg', rating: 4.4 },
  ];

  const ranked = rankRecommendations(candidates, profile, 'forYou', 10);
  assert.equal(ranked.length, 4);
  assert.ok(!ranked.some((r) => r.title === 'Duna'));
  // Diversidade: os 3 primeiros não podem ser todos do mesmo autor (máximo 2 antes do overflow)
  const top3Authors = ranked.slice(0, 3).map((r) => r.author);
  assert.ok(top3Authors.includes('William Gibson'));
  assert.match(ranked[0].reason, /Frank Herbert|Ficção/);
});

test('scoreRecommendation gera motivo coerente para novidades e gera cobertura dos 7 gêneros e curadorias', () => {
  const emptyProfile = buildTasteProfile([]);
  const rec = scoreRecommendation(
    {
      id: 'new1',
      source: 'openlibrary',
      title: 'Livro Recente',
      author: 'Autor Novo',
      genre: 'Romance',
      genreId: 'romance',
      year: new Date().getFullYear(),
      coverUrl: 'https://example.com/c.jpg',
    },
    emptyProfile,
    'newest',
  );
  assert.ok(rec.score > 5);
  assert.ok(rec.reason.includes(String(new Date().getFullYear())));
  assert.equal(Object.keys(GENRE_SUBJECT_MAP).length, 7);
  assert.ok(CURATED_TOPICS.length >= 3);
});

test('buildServerSearchQuery limpa subtítulos e combina sobrenome em títulos curtos', () => {
  assert.equal(buildServerSearchQuery({ title: '1984', author: 'George Orwell' }), '1984 Orwell');
  assert.equal(
    buildServerSearchQuery({ title: 'Sapiens: Uma Breve História da Humanidade', author: 'Yuval Noah Harari' }),
    'Sapiens Harari',
  );
  assert.equal(
    buildServerSearchQuery({ title: 'Cem Anos de Solidão (Edição Especial)', author: 'Gabriel García Márquez' }),
    'Cem Anos de Solidão',
  );
  assert.equal(formatFileSize(1_572_864), '1,5 MB');
  assert.equal(formatFileSize(512_000), '500 KB');
});

test('matchCatalogBooks e matchProviderDownloads priorizam EPUB em português e ignoram itens sem download', () => {
  const rec = { title: 'Duna', author: 'Frank Herbert' };

  const catalog: LibraryBook[] = [
    {
      id: 'lib1',
      title: 'Duna',
      author: 'Frank Herbert',
      description: '',
      language: 'pt',
      genre: 'Ficção',
      format: 'epub',
      filename: 'duna.epub',
      size: 1_200_000,
      sha256: 'abc',
      hasCover: true,
      source: 'upload',
      addedAt: 1000,
      addedByName: null,
      mine: false,
    },
    {
      id: 'lib2',
      title: 'Duna',
      author: 'Frank Herbert',
      description: '',
      language: 'en',
      genre: 'Ficção',
      format: 'pdf',
      filename: 'dune.pdf',
      size: 9_000_000,
      sha256: 'def',
      hasCover: false,
      source: 'upload',
      addedAt: 1000,
      addedByName: null,
      mine: false,
    },
  ];
  const catMatches = matchCatalogBooks(rec, catalog);
  assert.equal(catMatches.length, 2);
  assert.equal(catMatches[0].id, 'cat:lib1'); // EPUB PT vence PDF EN

  const providerItems: ProviderItem[] = [
    {
      ref: 'r1',
      title: 'Duna',
      author: 'Frank Herbert',
      language: 'pt',
      year: 1965,
      genre: 'Ficção',
      description: '',
      cover: null,
      formats: [{ format: 'epub', size: 1_100_000 }],
      canDownload: true,
      providerId: 'zlib',
      providerName: 'Z-Library',
      libraryId: null,
    },
    {
      ref: 'r2',
      title: 'Duna',
      author: 'Frank Herbert',
      language: 'pt',
      year: 1965,
      genre: 'Ficção',
      description: '',
      cover: null,
      formats: [],
      canDownload: false,
      providerId: 'openlibrary',
      providerName: 'Open Library',
      libraryId: null,
    },
  ];
  const provMatches = matchProviderDownloads(rec, providerItems);
  assert.equal(provMatches.length, 1);
  assert.equal(provMatches[0].sourceName, 'Z-Library');
  assert.equal(provMatches[0].format, 'epub');
});

test('pickAnchorBook escolhe favorito/concluído bem avaliado e ignora livros com nota 1 ou 2', () => {
  assert.equal(pickAnchorBook([]), null);
  const badOnly: Book[] = [
    makeBook({ id: 'b1', title: 'Ruim', author: 'Autor', rating: 1, finishedAt: 5000 }),
    makeBook({ id: 'b2', title: 'Fraco', author: 'Autor', rating: 2, favorite: true }),
  ];
  assert.equal(pickAnchorBook(badOnly), null);

  const shelf: Book[] = [
    makeBook({ id: '1', title: 'Não lido', author: 'A', rating: 0, addedAt: 1000 }),
    makeBook({ id: '2', title: 'Concluído bom', author: 'B', rating: 4, finishedAt: 2000 }),
    makeBook({ id: '3', title: 'Favorito 5 estrelas', author: 'C', rating: 5, favorite: true, finishedAt: 3000 }),
  ];
  const anchor = pickAnchorBook(shelf);
  assert.equal(anchor?.id, '3');
});

test('buildTasteProfile + rankRecommendations ocultam livros dispensados por id ou título/autor', () => {
  const owned: Book[] = [
    makeBook({ id: '1', title: 'Duna', author: 'Frank Herbert', genre: 'Ficção', rating: 5, favorite: true }),
  ];
  const profile = buildTasteProfile(owned, [
    { id: 'ol:/works/OL99W', title: 'Fundação', author: 'Isaac Asimov' },
  ]);

  const candidates = [
    { id: 'ol:/works/OL99W', source: 'openlibrary' as const, title: 'Outro Título', author: 'Outro', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/1.jpg', rating: 4.8 },
    { id: 'ol:/works/OL100W', source: 'openlibrary' as const, title: 'Fundacao', author: 'Isaac Asimov', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/2.jpg', rating: 4.8 },
    { id: 'ol:/works/OL101W', source: 'openlibrary' as const, title: 'Neuromancer', author: 'William Gibson', genre: 'Ficção', genreId: 'ficcao', coverUrl: 'https://example.com/3.jpg', rating: 4.5 },
  ];

  const ranked = rankRecommendations(candidates, profile, 'forYou', 10);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].title, 'Neuromancer');
});

test('pickFavoriteAuthor evita repetir o autor do livro âncora', () => {
  const books: Book[] = [
    makeBook({ id: '1', title: '1984', author: 'George Orwell', genre: 'Ficção', rating: 5, favorite: true, finishedAt: 3000 }),
    makeBook({ id: '2', title: 'Duna', author: 'Frank Herbert', genre: 'Ficção', rating: 5, read: 120 }),
  ];
  const profile = buildTasteProfile(books);
  const fav = pickFavoriteAuthor(profile, 'George Orwell');
  assert.equal(fav?.author, 'Frank Herbert');
});

test('pickSeriesToContinue identifica série bem avaliada e ignora séries mal avaliadas', () => {
  assert.equal(pickSeriesToContinue([]), null);
  const books: Book[] = [
    makeBook({ id: '1', title: 'Série Ruim 1', author: 'X', series: 'Ruim', seriesIndex: 1, rating: 1 }),
    makeBook({ id: '2', title: 'Duna', author: 'Frank Herbert', series: 'Duna', seriesIndex: 1, rating: 5, favorite: true }),
    makeBook({ id: '3', title: 'Messias de Duna', author: 'Frank Herbert', series: 'Duna', seriesIndex: 2, rating: 4, finishedAt: 2000 }),
  ];
  const target = pickSeriesToContinue(books);
  assert.equal(target?.series, 'Duna');
  assert.equal(target?.highestVolume, 2);
});
