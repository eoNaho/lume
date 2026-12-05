import { requireNativeModule } from 'expo-modules-core';

type Native = {
  isAvailable: () => boolean;
  extractToCbz: (source: string, dest: string) => Promise<{ files: number }>;
};

let native: Native | null = null;
try {
  native = requireNativeModule<Native>('LumeArchive');
} catch {
  native = null;
}

/** O módulo nativo (libarchive / JunRAR / 7z) está ligado neste build — não no Expo Go. */
export const archiveNativeAvailable = () => {
  try {
    return !!native?.isAvailable();
  } catch {
    return false;
  }
};

/** Descompacta CBR (RAR) ou CB7 (7z) num CBZ. Caminhos `file://` ou absolutos. */
export async function extractArchiveToCbz(source: string, dest: string): Promise<{ files: number }> {
  if (!native) throw new Error('Este build não descompacta RAR/7z no aparelho.');
  return native.extractToCbz(source, dest);
}
