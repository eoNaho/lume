import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { AudioInfo, BookFormat } from '@/domain/types';
import { readAudioMeta, type AudioMeta } from './audioMeta';
import { comicPages, imageMime } from './cbz';
import { comicSeriesIndex, comicTitle, parseComicInfo } from './comicInfo';
import { estimatePages, parseEpub, spineWeights } from './epub';
import { parsePdfInfo } from './pdfInfo';
import { estimateTxtPages } from './txt';
import { fileSource, openZipFile } from './source';
import { openRarFile, openTarFile } from './source';
import type { ZipFile } from './zip';

export interface BookMeta {
  title?: string;
  author?: string;
  pages?: number;
  /** data URI JPEG pequena. */
  thumb?: string;
  /** Audiolivro: a faixa (com duração, se o arquivo informa) e os capítulos. */
  audio?: AudioInfo;
  /** Do ComicInfo.xml do quadrinho. */
  series?: string;
  seriesIndex?: number;
  description?: string;
  genre?: string;
  tags?: string[];
  comic?: { rtl?: boolean; doublePages?: number[] };
  narrator?: string;
  year?: number;
  language?: string;
}

/** Campos de livro que vêm das tags de um audiolivro (narrador, série, ano, idioma, sinopse, gênero). */
export function audioBookFields(m: AudioMeta): Pick<BookMeta, 'narrator' | 'series' | 'seriesIndex' | 'year' | 'language' | 'description' | 'genre'> {
  const out: Pick<BookMeta, 'narrator' | 'series' | 'seriesIndex' | 'year' | 'language' | 'description' | 'genre'> = {};
  if (m.narrator) out.narrator = m.narrator.slice(0, 200);
  if (m.series) {
    out.series = m.series.slice(0, 200);
    if (m.seriesIndex !== undefined) out.seriesIndex = m.seriesIndex;
  }
  if (m.year) out.year = m.year;
  if (m.language) out.language = m.language.slice(0, 20);
  if (m.description) out.description = m.description.slice(0, 4000);
  if (m.genre) out.genre = m.genre.slice(0, 40);
  return out;
}

/**
 * Audiolivro de um arquivo só. No MP3, o título da faixa (TIT2) costuma ser o capítulo e o álbum o livro;
 * no M4B, o título já é o do livro.
 */
async function audioMeta(file: File): Promise<BookMeta> {
  const ext = file.extension.replace(/^\./, '').toLowerCase();
  const { src, close } = fileSource(file);
  try {
    const m = await readAudioMeta(src, ext);
    let thumb: string | undefined;
    if (m.cover) {
      try {
        thumb = await thumbnail(m.cover.bytes, m.cover.mime === 'image/png' ? 'capa.png' : 'capa.jpg');
      } catch {
        /* capa ilegível: segue sem */
      }
    }
    const title = ext === 'mp3' ? (m.album ?? m.title) : (m.title ?? m.album);
    return {
      title,
      author: m.author,
      pages: m.duration ? Math.max(1, Math.ceil(m.duration / 60)) : 0,
      thumb,
      ...audioBookFields(m),
      audio: {
        tracks: [{ title: title ?? file.name, ext, ...(m.duration ? { duration: m.duration } : {}) }],
        ...(m.chapters.length > 1 ? { chapters: m.chapters } : {}),
      },
    };
  } finally {
    close();
  }
}

/** Tags de uma faixa avulsa (audiolivro de várias faixas): título, autor, álbum, duração e capa crua. */
export async function readTrackTags(file: File): Promise<AudioMeta> {
  const { src, close } = fileSource(file);
  try {
    return await readAudioMeta(src, file.extension.replace(/^\./, '').toLowerCase());
  } finally {
    close();
  }
}

/** Reduz a imagem da capa para ~240 px de largura: cabe no documento e vai junto na sincronização. */
export async function thumbnail(bytes: Uint8Array, name: string): Promise<string | undefined> {
  const tmp = new File(Paths.cache, `cover-${Date.now()}.${name.split('.').pop() ?? 'jpg'}`);
  try {
    tmp.create({ overwrite: true });
    await tmp.write(bytes);
    const ctx = ImageManipulator.manipulate(tmp.uri);
    ctx.resize({ width: 240 });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    return out.base64 ? `data:image/jpeg;base64,${out.base64}` : undefined;
  } catch {
    return undefined;
  } finally {
    if (tmp.exists) tmp.delete();
  }
}

async function epubMeta(zip: ZipFile): Promise<BookMeta> {
  const pkg = await parseEpub(zip);
  let thumb: string | undefined;
  if (pkg.coverPath) {
    try {
      thumb = await thumbnail(await zip.read(pkg.coverPath), pkg.coverPath);
    } catch {
      /* capa ilegível: segue com a capa gerada */
    }
  }
  return { title: pkg.title, author: pkg.author, pages: estimatePages(spineWeights(zip, pkg)), thumb };
}

/** Quadrinho em qualquer pacote (CBZ, CBR armazenado, CBT): páginas, capa e ComicInfo.xml. */
async function comicMeta(names: string[], read: (name: string) => Promise<Uint8Array>): Promise<BookMeta> {
  const pages = comicPages(names);
  if (pages.length === 0) throw new Error('Nenhuma imagem encontrada neste arquivo.');
  const infoEntry = names.find((n) => /(^|\/)comicinfo\.xml$/i.test(n));
  const info = infoEntry ? parseComicInfo(await read(infoEntry).then((b) => new TextDecoder('utf-8').decode(b)).catch(() => '')) : null;
  const cover = pages[info && info.coverIndex < pages.length ? info.coverIndex : 0];
  let thumb: string | undefined;
  try {
    thumb = await thumbnail(await read(cover), cover);
  } catch {
    /* capa comprimida (RAR) ou ilegível: segue sem */
  }
  const meta: BookMeta = { pages: pages.length, thumb };
  if (!info) return meta;
  const doublePages = info.doublePages.filter((i) => i < pages.length);
  return {
    ...meta,
    title: comicTitle(info),
    author: info.writer ?? info.artist,
    series: info.series,
    seriesIndex: comicSeriesIndex(info),
    description: info.summary,
    genre: info.genre ?? (info.manga ? 'Mangá' : undefined),
    tags: info.tags.length ? info.tags.slice(0, 12) : undefined,
    comic: info.rtl || doublePages.length ? { ...(info.rtl ? { rtl: true } : {}), ...(doublePages.length ? { doublePages } : {}) } : undefined,
  };
}

/** PDF: título, autor e páginas do texto simples do começo e do fim do arquivo. Sem capa (exigiria desenhar a 1ª página). */
async function pdfMeta(file: File): Promise<BookMeta> {
  const { src, close } = fileSource(file);
  try {
    const head = await src.read(0, Math.min(src.size, 64 * 1024));
    const tailLen = Math.min(src.size, 256 * 1024);
    const tail = await src.read(src.size - tailLen, tailLen);
    return parsePdfInfo(head, tail);
  } finally {
    close();
  }
}

/** Lê título, autor, páginas e capa de dentro do arquivo. Nunca falha: sem metadados, o livro entra com o nome do arquivo. */
export async function readMetadata(file: File, format: BookFormat): Promise<BookMeta> {
  if (format === 'pdf') {
    try {
      return await pdfMeta(file);
    } catch {
      return {};
    }
  }
  if (format === 'txt') return { pages: estimateTxtPages(file.size ?? 0) };
  if (format === 'audio') {
    try {
      return await audioMeta(file);
    } catch {
      return {};
    }
  }
  if (format !== 'epub' && format !== 'cbz') return {};
  let handle: Awaited<ReturnType<typeof openZipFile>> | null = null;
  try {
    handle = await openZipFile(file);
    const zip = handle.zip;
    return format === 'epub' ? await epubMeta(zip) : await comicMeta([...zip.entries.keys()], (n) => zip.read(n));
  } catch {
    if (format !== 'cbz') return {};
    try {
      const rar = await openRarFile(file);
      try {
        return await comicMeta([...rar.rar.entries.keys()], (n) => rar.rar.read(n));
      } finally {
        rar.close();
      }
    } catch {
      /* não é RAR: pode ser CBT */
    }
    try {
      const tar = await openTarFile(file);
      try {
        return await comicMeta([...tar.tar.entries.keys()], (n) => tar.tar.read(n));
      } finally {
        tar.close();
      }
    } catch {
      return {};
    }
  } finally {
    handle?.close();
  }
}

export { imageMime };
