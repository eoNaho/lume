import type { ProvidersConfig } from '../config.js';
import { annasProvider } from './annas.js';
import { gutenberg } from './gutenberg.js';
import { hqnowProvider } from './hqnow.js';
import { mangadexProvider } from './mangadex.js';
import type { NetDeps } from './net.js';
import { opds } from './opds.js';
import { openLibrary } from './openlibrary.js';
import { zlibProvider } from './zlib.js';
import type { Provider } from './types.js';

/** As fontes ligadas na configuração: as embutidas que o admin ativou e os catálogos OPDS que ele cadastrou. */
export function createProviders(cfg: ProvidersConfig, deps: NetDeps = {}): Map<string, Provider> {
  const map = new Map<string, Provider>();
  if (cfg.enabled.includes('gutenberg')) map.set('gutenberg', gutenberg(deps));
  if (cfg.enabled.includes('openlibrary')) map.set('openlibrary', openLibrary(deps, cfg.openLibraryContact));
  if (cfg.enabled.includes('zlib')) map.set('zlib', zlibProvider(cfg.zlibBinary, cfg.zlibHome));
  if (cfg.enabled.includes('annas')) map.set('annas', annasProvider(cfg.annasBaseUrl, cfg.annasKey, deps));
  if (cfg.enabled.includes('hqnow')) map.set('hqnow', hqnowProvider(deps));
  if (cfg.enabled.includes('mangadex')) map.set('mangadex', mangadexProvider(deps, undefined, cfg.mangadexRatings));
  for (const feed of cfg.opds) map.set(feed.id, opds(feed.id, feed.url, deps));
  return map;
}

export type { Provider } from './types.js';
