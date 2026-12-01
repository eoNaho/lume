import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildVisualCacheKey,
  estimateRgbaBytes,
} from '../src/visual-engine/cache/key';
import {
  DEFAULT_MEMORY_CACHE_BYTES,
  LruAssetCache,
} from '../src/visual-engine/cache/assetCache';
import {
  resolveBannerPreset,
  resolveBannerSpec,
} from '../src/visual-engine/generators/composition';
import {
  bookGeometry,
  degToRad,
  resolveCoverFit,
} from '../src/visual-engine/generators/geometry';
import {
  buildEditorialPalette,
  contrastRatio,
  ensureContrast,
  extractPaletteFromRgba,
  tameEditorialColor,
} from '../src/visual-engine/generators/palette';
import {
  buildBookSpineSpec,
  buildEditorialGenreSpines,
  buildGenreSpineSpec,
  hash,
  normalizeGenre,
  rng,
  thickness,
} from '../src/visual-engine/generators/seed';
import { ALL_PRESETS } from '../src/visual-engine/presets';
import { EDITORIAL_GENRES, VISUAL_TOKENS } from '../src/visual-engine/tokens';

test('hash FNV-1a é determinístico e distribui entradas distintas', () => {
  const a = hash('v1:romance');
  const b = hash('v1:romance');
  const c = hash('v1:ficcao');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(a >= 0 && a <= 0xffffffff);
});

test('rng determinístico produz sequência idêntica em [0, 1) para a mesma seed', () => {
  const r1 = rng(hash('v1:psicologia'));
  const r2 = rng(hash('v1:psicologia'));
  for (let i = 0; i < 20; i++) {
    const v1 = r1();
    const v2 = r2();
    assert.equal(v1, v2);
    assert.ok(v1 >= 0 && v1 < 1);
  }
});

test('thickness respeita os limites [4, 22] dp para páginas extremas', () => {
  assert.equal(thickness(10), 4);
  assert.equal(thickness(100), 4);
  assert.ok(thickness(280) > 4 && thickness(280) < 22);
  assert.equal(thickness(800), 22);
  assert.equal(thickness(2000), 22);
  assert.equal(thickness(0), thickness(280));
});

test('normalização de gênero mapeia acentos, caixa e sinônimos para os 7 gêneros editoriais', () => {
  assert.equal(normalizeGenre('Romance'), 'romance');
  assert.equal(normalizeGenre('Romances históricos'), 'romance');
  assert.equal(normalizeGenre('Ficção Científica'), 'ficcao');
  assert.equal(normalizeGenre('Psicologia'), 'psicologia');
  assert.equal(normalizeGenre('Design & Arte'), 'design');
  assert.equal(normalizeGenre('Não Ficção'), 'nao-ficcao');
  assert.equal(normalizeGenre('Não-ficção'), 'nao-ficcao');
  assert.equal(normalizeGenre('Clássicos'), 'classicos');
  assert.equal(normalizeGenre('Poesia Brasileira'), 'poesia');
});

test('prateleira editorial produz exatamente os 7 gêneros dentro das dimensões 40–54 × 110–138 dp', () => {
  const spines = buildEditorialGenreSpines();
  assert.equal(spines.length, 7);
  assert.deepEqual(
    spines.map((s) => s.genreId),
    EDITORIAL_GENRES.map((g) => g.id),
  );
  for (const spine of spines) {
    assert.ok(
      spine.width >= VISUAL_TOKENS.metrics.spineMinWidth && spine.width <= VISUAL_TOKENS.metrics.spineMaxWidth,
      `width fora do intervalo em ${spine.title}: ${spine.width}`,
    );
    assert.ok(
      spine.height >= VISUAL_TOKENS.metrics.spineMinHeight && spine.height <= VISUAL_TOKENS.metrics.spineMaxHeight,
      `height fora do intervalo em ${spine.title}: ${spine.height}`,
    );
    // Determinismo absoluto
    assert.deepEqual(spine, buildGenreSpineSpec(spine.genreId!));
  }
});

test('buildBookSpineSpec gera lombada determinística coerente com páginas', () => {
  const shortBook = buildBookSpineSpec({
    id: 'bk-short',
    title: 'Breve Ensaio',
    author: 'Autor A',
    pageCount: 100,
    genres: ['Poesia'],
  });
  const longBook = buildBookSpineSpec({
    id: 'bk-long',
    title: 'Grande Romance Clássico',
    author: 'Autor B',
    pageCount: 800,
    genres: ['Clássicos'],
  });
  assert.deepEqual(shortBook, buildBookSpineSpec({
    id: 'bk-short',
    title: 'Breve Ensaio',
    author: 'Autor A',
    pageCount: 100,
    genres: ['Poesia'],
  }));
  assert.ok(longBook.width >= shortBook.width);
});

test('bookGeometry produz 4 superfícies coerentes e linhas de páginas proporcionais à espessura', () => {
  const thin = bookGeometry(110, 165, thickness(100));
  const thick = bookGeometry(110, 165, thickness(800));
  assert.equal(thin.depth, 4);
  assert.equal(thick.depth, 22);
  assert.ok(thick.dx > thin.dx);
  assert.ok(thick.pageLines.length > thin.pageLines.length);
  assert.ok(thick.pagesPath.includes(`L ${110 + 22 - 1}`));
  assert.ok(thick.hingeX > 0 && thick.hingeX < 20);
  assert.ok(Math.abs(degToRad(180) - Math.PI) < 1e-9);
});

test('resolveCoverFit usa cover para proporção editorial e contain para proporção divergente', () => {
  assert.equal(resolveCoverFit(600, 900, 110, 165), 'cover');
  assert.equal(resolveCoverFit(800, 800, 110, 165), 'contain');
  assert.equal(resolveCoverFit(1200, 500, 110, 165), 'contain');
});

test('ensureContrast e buildEditorialPalette garantem contraste WCAG >= 4.5:1 em todos os presets', () => {
  const fixed = ensureContrast('#777777', '#666666', 4.5);
  assert.ok(fixed.ratio >= 4.5, `contraste corrigido ficou abaixo de 4.5: ${fixed.ratio}`);

  for (const preset of ALL_PRESETS) {
    const pal = buildEditorialPalette(preset);
    assert.ok(contrastRatio(pal.fg, pal.bg) >= 4.5, `${preset}: fg/bg < 4.5`);
    assert.ok(contrastRatio(pal.muted, pal.bg) >= 4.5, `${preset}: muted/bg < 4.5`);
    assert.ok(contrastRatio(pal.ctaFg, pal.ctaBg) >= 4.5, `${preset}: ctaFg/ctaBg < 4.5`);
  }
});

test('extractPaletteFromRgba descarta extremos e retorna dominante e acento controlados', () => {
  // Miniatura 4x4 com fundo azul marinho editorial (#1A2D42) e bloco vermelho (#C83228) + 2 pixels pretos puros
  const rgba = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    const idx = i * 4;
    if (i < 2) {
      rgba[idx] = 0; rgba[idx + 1] = 0; rgba[idx + 2] = 0; rgba[idx + 3] = 255; // descartado
    } else if (i < 12) {
      rgba[idx] = 0x1a; rgba[idx + 1] = 0x2d; rgba[idx + 2] = 0x42; rgba[idx + 3] = 255;
    } else {
      rgba[idx] = 0xc8; rgba[idx + 1] = 0x32; rgba[idx + 2] = 0x28; rgba[idx + 3] = 255;
    }
  }
  const result = extractPaletteFromRgba(rgba, 4, 4);
  assert.ok(result);
  assert.match(result.dominant, /^#[0-9A-F]{6}$/);
  assert.match(result.accent, /^#[0-9A-F]{6}$/);
  // Saturação controlada: neon puro (#00FF00) é domesticado
  assert.notEqual(tameEditorialColor('#00FF00'), '#00FF00');
});

test('resolveBannerSpec é 100% determinístico para mesma entrada', () => {
  const book = {
    id: 'bk-dias-azuis',
    title: 'Os Dias Azuis',
    author: 'Clara Moura',
    pageCount: 312,
    genres: ['Romance'],
    description: 'Um romance sobre recomeços, silêncio e o que permanece.',
  };
  const a = resolveBannerSpec(book);
  const b = resolveBannerSpec(book);
  assert.deepEqual(a, b);
  assert.ok(ALL_PRESETS.includes(resolveBannerPreset(book)));
});

test('chave de cache canônica e LRU respeitam orçamento e invalidação por livro', () => {
  const pal = buildEditorialPalette('fabric');
  const k1 = buildVisualCacheKey({
    bookId: 'bk1',
    coverRevision: 'r1',
    preset: 'fabric',
    palette: pal,
    width: 358,
    height: 228,
    pixelRatio: 3,
    theme: 'amoled',
  });
  assert.ok(k1.startsWith('visual-v1|bk1|r1|fabric|'));
  assert.ok(k1.endsWith('|358|228|3|amoled'));

  // Estimativa RGBA: 358*3 * 228*3 * 4
  assert.equal(estimateRgbaBytes(358, 228, 3), 1074 * 684 * 4);
  assert.equal(DEFAULT_MEMORY_CACHE_BYTES, 24 * 1024 * 1024);

  const evicted: string[] = [];
  const lru = new LruAssetCache<string>(100, (k) => evicted.push(k));
  lru.set('a', 'A', 60, 'bk1');
  lru.set('b', 'B', 40, 'bk2');
  assert.equal(lru.get('a'), 'A'); // promove 'a' para mais recente
  lru.set('c', 'C', 35, 'bk3'); // 60 + 40 + 35 = 135 > 100 -> evicta 'b' (40), sobra 95 <= 100
  assert.deepEqual(evicted, ['b']);
  assert.equal(lru.get('b'), undefined);
  assert.equal(lru.get('a'), 'A');
  assert.equal(lru.invalidateBook('bk1'), 1);
  assert.equal(lru.get('a'), undefined);
});
