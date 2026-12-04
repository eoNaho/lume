import { File } from 'expo-file-system';
import { ZipFile, type ByteSource } from './zip';

/** Fonte de bytes sobre um arquivo local, lendo só os trechos pedidos (um de cada vez: o offset é compartilhado). */
export function fileSource(file: File): { src: ByteSource; close: () => void } {
  const handle = file.open();
  let chain: Promise<unknown> = Promise.resolve();
  const src: ByteSource = {
    size: file.size,
    read(offset, length) {
      const run = chain.then(async () => {
        handle.offset = offset;
        return handle.readBytes(length);
      });
      chain = run.catch(() => {});
      return run;
    },
  };
  return { src, close: () => handle.close() };
}

/** Abre o zip de um EPUB/CBZ. Chame `close()` quando terminar. */
export async function openZipFile(file: File): Promise<{ zip: ZipFile; close: () => void }> {
  const { src, close } = fileSource(file);
  try {
    return { zip: await ZipFile.open(src), close };
  } catch (e) {
    close();
    throw e;
  }
}

export async function openTarFile(file: File): Promise<{ tar: import('./tar').TarFile; close: () => void }> {
  const { TarFile } = await import('./tar');
  const { src, close } = fileSource(file);
  try {
    return { tar: await TarFile.open(src), close };
  } catch (e) {
    close();
    throw e;
  }
}

export async function openRarFile(file: File): Promise<{ rar: import('./rar').RarFile; close: () => void }> {
  const { RarFile } = await import('./rar');
  const { src, close } = fileSource(file);
  try {
    return { rar: await RarFile.open(src), close };
  } catch (e) {
    close();
    throw e;
  }
}
