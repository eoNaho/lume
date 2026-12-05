/** Operações necessárias para obter e verificar um APK. */
export interface UpdateFile {
  readonly exists: boolean;
  readonly size: number;
  delete(): void;
  digest(algorithm: 'SHA-256'): Promise<string>;
}

/** Erros de transporte do Android/Expo que indicam interrupção da conexão. */
export function isInterruptedUpdateDownload(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /SocketException|connection (?:abort|reset|closed)|network (?:error|request failed)|failed to connect|unable to resolve host|unknownhostexception|software caused connection abort/i.test(text);
}

export async function prepareUpdateFile<T extends UpdateFile>(
  file: T,
  expectedHash: string,
  download: () => Promise<T>,
  onPhase: (phase: 'download' | 'verify') => void,
): Promise<T> {
  const valid = async (candidate: T) => candidate.exists && candidate.size >= 1024 * 1024
    && (await candidate.digest('SHA-256')).toLowerCase() === expectedHash;

  if (file.exists) {
    onPhase('verify');
    try {
      if (await valid(file)) return file;
    } catch {
      // Uma cópia que não pode ser lida precisa ser baixada novamente.
    }
    file.delete();
  }

  let downloaded: T | undefined;
  try {
    onPhase('download');
    downloaded = await download();
    onPhase('verify');
    if (!(await valid(downloaded))) throw new Error('O APK baixado está incompleto ou falhou na verificação. Tente novamente.');
    return downloaded;
  } catch (error) {
    try { if (downloaded?.exists) downloaded.delete(); else if (file.exists) file.delete(); } catch { /* o cache pode ter sido removido pelo sistema */ }
    throw error;
  }
}
