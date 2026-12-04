import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ALL_WIDGET_NAMES,
  deriveWidgetTheme,
  monthStatsSummary,
  queueSummary,
  readingSummary,
  recommendationSummary,
  streakSummary,
} from '../src/modules/home-widget/model';
import {
  goalRingSvg,
  monthBarsSvg,
  neutralCardBackdropSvg,
  proceduralCoverSvg,
  progressBarSvg,
  queueBookSvg,
  queueShelfSvg,
  readingWaveBackdropSvg,
  recommendScenicCoverSvg,
} from '../src/modules/home-widget/art';
import {
  goalLayout,
  monthStatsLayout,
  queueLayout,
  readingLayout,
  recommendLayout,
  shortcutLayout,
  streakLayout,
} from '../src/modules/home-widget/layout';
import { palettes, DEFAULT_ACCENT } from '../src/theme/tokens';
import type { Book, ReadingSession } from '../src/domain/types';
import type { RecommendedBook } from '../src/data/discover/types';

test('widget usa o livro em leitura mais recente, calcula percentual e soma sessões de hoje', () => {
  const books = [
    { id: 'old', pages: 100, read: 20, lastReadAt: 1 },
    { id: 'current', pages: 260, read: 142, lastReadAt: 3 },
    { id: 'done', pages: 100, read: 100, lastReadAt: 4 },
  ] as Book[];
  const sessions = [
    { day: '2026-12-01', minutes: 10 },
    { day: '2026-12-01', minutes: 8 },
    { day: '2026-11-30', minutes: 60 },
  ] as ReadingSession[];
  const result = readingSummary(books, sessions, '2026-12-01');
  assert.equal(result.book?.id, 'current');
  assert.equal(result.minutes, 18);
  assert.equal(result.progress, 55);
  assert.equal(readingSummary([], sessions, '2026-12-02').book, undefined);
  assert.equal(readingSummary([], sessions, '2026-12-02').minutes, 0);
});

test('fila Próximas leituras prioriza Quero ler e limita a 4 livros', () => {
  const books = [
    { id: 'q2', pages: 100, read: 0, queuedAt: 20, addedAt: 1 },
    { id: 'q1', pages: 100, read: 0, queuedAt: 10, addedAt: 2 },
    { id: 'u1', pages: 100, read: 0, addedAt: 30 },
    { id: 'reading', pages: 100, read: 40, queuedAt: 5, addedAt: 40 },
  ] as Book[];
  assert.deepEqual(queueSummary(books, 4).map((b) => b.id), ['q1', 'q2']);
  // Sem fila explícita, cai nos não lidos mais recentes
  const unreadOnly = [
    { id: 'a', pages: 100, read: 0, addedAt: 10 },
    { id: 'b', pages: 100, read: 0, addedAt: 50 },
  ] as Book[];
  assert.deepEqual(queueSummary(unreadOnly, 4).map((b) => b.id), ['b', 'a']);
});

test('sequência de leitura calcula dias consecutivos e 7 pílulas numeradas', () => {
  const sessions = [
    { day: '2026-12-02', minutes: 15 },
    { day: '2026-12-01', minutes: 20 },
    { day: '2026-11-30', minutes: 12 },
    { day: '2026-11-29', minutes: 18 },
    { day: '2026-11-27', minutes: 30 },
  ] as ReadingSession[];
  const streak = streakSummary(sessions, '2026-12-02');
  assert.equal(streak.days, 4);
  assert.equal(streak.pills.length, 7);
  assert.deepEqual(streak.pills.map((p) => p.label), ['01', '02', '03', '04', '05', '06', '07']);
  assert.deepEqual(streak.pills.map((p) => p.active), [true, true, true, true, false, false, false]);
});

test('estatísticas do mês contam concluídos no mês atual e geram 5 barras normalizadas', () => {
  const dec1 = new Date(2026, 11, 1, 12, 0).getTime();
  const nov28 = new Date(2026, 10, 28, 12, 0).getTime();
  const books = [
    { id: 'm1', pages: 200, read: 200, finishedAt: dec1 },
    { id: 'm2', pages: 150, read: 150, finishedAt: dec1 + 86_400_000 },
    { id: 'old', pages: 180, read: 180, finishedAt: nov28 },
  ] as Book[];
  const sessions = [
    { day: '2026-12-02', minutes: 60 },
    { day: '2026-11-24', minutes: 30 },
  ] as ReadingSession[];
  const stats = monthStatsSummary(books, sessions, '2026-12-02');
  assert.equal(stats.booksFinishedMonth, 2);
  assert.equal(stats.bars.length, 5);
  assert.equal(stats.bars[4], 1);
  assert.ok(stats.bars.every((v) => v >= 0.18 && v <= 1));
});

test('recomendações fazem rodízio seguro entre até 3 itens do cache offline', () => {
  const recs = [
    { id: 'r1', title: 'Além do Vale', author: 'Rafael Torres', source: 'openlibrary' },
    { id: 'r2', title: 'Maré Alta', author: 'Clara Moura', source: 'openlibrary' },
    { id: 'r3', title: 'Norte', author: 'Ana Lima', source: 'openlibrary' },
    { id: 'r4', title: 'Extra', author: 'Outro', source: 'openlibrary' },
  ] as RecommendedBook[];
  assert.equal(recommendationSummary(recs, 0).item?.id, 'r1');
  assert.equal(recommendationSummary(recs, 2).item?.id, 'r3');
  assert.equal(recommendationSummary(recs, 3).item?.id, 'r1');
  assert.equal(recommendationSummary(recs, 0).total, 3);
  assert.equal(recommendationSummary([], 0).item, undefined);
});

test('deriveWidgetTheme e geradores SVG cobrem os 7 widgets em tema AMOLED e Claro', () => {
  assert.equal(ALL_WIDGET_NAMES.length, 7);
  const dark = deriveWidgetTheme(palettes.amoled, DEFAULT_ACCENT, false);
  const light = deriveWidgetTheme(palettes.light, DEFAULT_ACCENT, true);
  assert.equal(dark.isLight, false);
  assert.equal(light.isLight, true);
  assert.ok(readingWaveBackdropSvg(336, 168, dark).includes('<svg'));
  assert.ok(neutralCardBackdropSvg(168, 168, dark).includes('<svg'));
  assert.ok(goalRingSvg(0.6, 84, dark).includes('stroke-dasharray'));
  assert.ok(monthBarsSvg([0.2, 0.4, 0.6, 0.8, 1], 54, 56, light).includes('barGrad'));
  assert.ok(progressBarSvg(55, 160, 6, dark).includes('pfill'));
  assert.ok(proceduralCoverSvg('Os Dias & Azuis', 'Clara', '#1E2633', '#F5EFE6', dark.accent, 78, 116).includes('&amp;'));
  assert.ok(recommendScenicCoverSvg(104, 148, dark).includes('rsky'));
  assert.ok(queueShelfSvg([{ title: 'Norte', bg: '#DFD2BD' }, { title: 'A Casa Amarela', bg: '#5B2B1E' }], 240, 74, dark).includes('serif'));
  assert.ok(queueBookSvg('A Casa Amarela', '#592B20', '#F5EFE6', 64, 60, false, dark).includes('<svg'));
});

test('layout responsivo dos 7 widgets adapta orientação, contagem e densidade ao redimensionar', () => {
  // Leitura atual: compacto, padrão, expandido
  assert.equal(readingLayout(320, 100).mode, 'compact');
  assert.equal(readingLayout(320, 100).showAuthor, false);
  assert.equal(readingLayout(336, 168).mode, 'standard');
  assert.equal(readingLayout(356, 220).mode, 'expanded');
  assert.equal(readingLayout(356, 220).showGoalHint, true);
  // só a altura aumenta a tipografia: largo e baixo continua padrão, sem o rótulo "Continuar lendo"
  assert.equal(readingLayout(400, 130).mode, 'standard');
  assert.equal(readingLayout(400, 130).showLabel, false);

  // Meta diária: horizontal em 2×1 largo, vertical em 2×2
  assert.equal(goalLayout(220, 96).orientation, 'horizontal');
  assert.equal(goalLayout(168, 168).orientation, 'vertical');

  // Atalho: tiny em 1×1 pequeno, tile em 1×1 padrão, pill em 2×1
  assert.equal(shortcutLayout(64, 64).mode, 'tiny');
  assert.equal(shortcutLayout(98, 98).mode, 'tile');
  assert.equal(shortcutLayout(160, 76).mode, 'pill');

  // Próximas leituras: 2, 3, 4 ou 5 livros conforme largura
  assert.equal(queueLayout(170, 96).maxBooks, 2);
  assert.equal(queueLayout(240, 96).maxBooks, 3);
  assert.equal(queueLayout(336, 108).maxBooks, 4);
  assert.equal(queueLayout(420, 108).maxBooks, 5);

  // Recomendações: esconde descrição no compacto e mostra motivo no expandido
  assert.equal(recommendLayout(320, 108).showDesc, false);
  assert.equal(recommendLayout(336, 172).showDesc, true);
  assert.equal(recommendLayout(356, 220).showReason, true);

  // Sequência: 5 pílulas quando muito estreito, 7 no padrão
  assert.equal(streakLayout(136, 94).pillCount, 5);
  assert.equal(streakLayout(176, 104).pillCount, 7);

  // Estatísticas do mês: 5 barras no 2×1, 7 barras no largo, modo tall no 2×2
  assert.equal(monthStatsLayout(176, 104).barCount, 5);
  assert.equal(monthStatsLayout(320, 110).barCount, 7);
  assert.equal(monthStatsLayout(180, 180).mode, 'tall');
});

test('widgets compactos mantêm capas, anel e estante dentro do espaço disponível', () => {
  for (const [width, height] of [[120, 60], [170, 80], [220, 96], [336, 168]]) {
    const reading = readingLayout(width, height);
    const recommendation = recommendLayout(width, height);
    const goal = goalLayout(width, height);
    const queue = queueLayout(width, height);
    assert.ok(reading.coverH <= height - 2 * reading.padY);
    assert.ok(reading.coverW <= width * 0.3 + 1);
    assert.ok(recommendation.coverH <= height - recommendation.padY);
    assert.ok(recommendation.coverW <= width * 0.3 + 1);
    assert.ok(goal.ringSize <= Math.min(width, height));
    assert.ok(queue.shelfW + 2 * queue.padX + queue.arrowSize + 12 <= width);
    assert.ok(queue.shelfH <= height);
  }
});
