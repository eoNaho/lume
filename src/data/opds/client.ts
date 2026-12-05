import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { uid } from '@/core/date';
import { parseOpdsFeed, searchUrl, type OpdsEntry } from './parse';
import { importDownloaded } from '../server/files';

const KEY = 'lume.opds.catalogs';

export interface OpdsCatalog {
  id: string;
  name: string;
  url: string;
}

interface State {
  loaded: boolean;
  catalogs: OpdsCatalog[];
}

export const useOpdsCatalogs = create<State>(() => ({ loaded: false, catalogs: [] }));

export async function loadOpdsCatalogs() {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const catalogs = raw ? (JSON.parse(raw) as OpdsCatalog[]) : [];
    useOpdsCatalogs.setState({ loaded: true, catalogs: Array.isArray(catalogs) ? catalogs : [] });
  } catch {
    useOpdsCatalogs.setState({ loaded: true, catalogs: [] });
  }
}

async function persist(catalogs: OpdsCatalog[]) {
  useOpdsCatalogs.setState({ catalogs });
  await SecureStore.setItemAsync(KEY, JSON.stringify(catalogs));
}

export async function saveOpdsCatalog(input: { name: string; url: string; id?: string }) {
  let url = input.url.trim();
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (!url) throw new Error('Informe o endereço do catálogo OPDS.');
  const catalogs = [...useOpdsCatalogs.getState().catalogs];
  const id = input.id ?? uid('opds');
  const next = { id, name: input.name.trim() || 'Catálogo', url };
  const i = catalogs.findIndex((c) => c.id === id);
  if (i >= 0) catalogs[i] = next;
  else catalogs.push(next);
  await persist(catalogs);
  return next;
}

export async function removeOpdsCatalog(id: string) {
  await persist(useOpdsCatalogs.getState().catalogs.filter((c) => c.id !== id));
}

export async function fetchOpds(url: string, query?: string) {
  const feedUrl = query ? searchUrl(url.includes('{searchTerms}') ? url : `${url}${url.includes('?') ? '&' : '?'}q={searchTerms}`, query) : url;
  const res = await fetch(feedUrl, { headers: { accept: 'application/atom+xml,application/xml,text/xml' } });
  if (!res.ok) throw new Error(`O catálogo respondeu ${res.status}.`);
  const xml = await res.text();
  return parseOpdsFeed(xml, feedUrl);
}

export async function importOpdsEntry(entry: OpdsEntry) {
  const file = entry.files[0];
  if (!file) throw new Error('Este item não tem arquivo para baixar.');
  const tmp = new File(Paths.cache, `opds-${uid('opds')}.${file.format}`);
  const res = await fetch(file.url);
  if (!res.ok) throw new Error(`O download respondeu ${res.status}.`);
  const buf = new Uint8Array(await res.arrayBuffer());
  tmp.create({ overwrite: true });
  await tmp.write(buf);
  return importDownloaded([{ uri: tmp.uri, name: `${entry.title}.${file.format}`, size: buf.length }], {
    title: entry.title,
    author: entry.author,
    description: entry.description,
    year: entry.year,
    language: entry.language,
  });
}
