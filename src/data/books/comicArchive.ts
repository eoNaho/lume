import { File } from 'expo-file-system';
import { archiveNativeAvailable, extractArchiveToCbz } from 'lume-archive';

/** RAR comprimido/RAR5/7z: o leitor JS não abre; o módulo nativo ou o servidor convertem. */
export const isUnreadableComic = (message: string) =>
  /compressão RAR|RAR5|não é RAR|RAR inválido|CB7|7z|libarchive|descompacta RAR/i.test(message);

export const comicNativeAvailable = () => archiveNativeAvailable();

/** Converte CBR/CB7 no aparelho para um CBZ ao lado do arquivo original. */
export async function extractComicToCbz(src: File, dest: File): Promise<{ files: number }> {
  if (!archiveNativeAvailable()) throw new Error('Este build não descompacta RAR/7z no aparelho.');
  return extractArchiveToCbz(src.uri, dest.uri);
}
