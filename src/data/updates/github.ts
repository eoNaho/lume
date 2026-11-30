import { APK_REPOSITORY, parseUpdateManifest } from './manifest';

const DAY = 24 * 60 * 60 * 1000;
export const isReleaseRepository = (value: string) => /^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(value) && !value.endsWith('/.') && !value.endsWith('/..');

interface Installed {
  versionCode: number;
  architectures: readonly string[];
  apiLevel: number;
  certificateSha256: string;
}

interface Release {
  tag_name?: string;
  draft?: boolean;
  prerelease?: boolean;
  body?: string | null;
  assets?: { name?: string; state?: string; browser_download_url?: string; digest?: string | null }[];
}

export interface UpdateOffer {
  version: string;
  versionCode: number;
  apk: string;
  sha256: string;
  notes: string;
  url: string;
}

export type UpdateResult =
  | { kind: 'latest' | 'incompatible' }
  | { kind: 'available'; offer: UpdateOffer };

export function canCheckAutomatically(lastAttempt: number, now: number): boolean {
  return !lastAttempt || now - lastAttempt >= DAY;
}

export async function fetchUpdate(installed: Installed, fetcher = fetch, repository = APK_REPOSITORY): Promise<UpdateResult> {
  if (!isReleaseRepository(repository)) throw new Error('O canal de atualização é inválido.');
  const latest = `https://api.github.com/repos/${repository}/releases/latest`;
  const download = `https://github.com/${repository}/releases/download`;
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 15_000);
  const get = (url: string, headers?: HeadersInit) => fetcher(url, { signal: ctrl.signal, headers }).catch(() => {
    throw new Error('Confira a conexão com a internet e tente novamente.');
  });
  try {
    const response = await get(latest, { Accept: 'application/vnd.github+json' });
    if (response.status === 404) throw new Error('Nenhuma versão estável foi publicada no GitHub.');
    if (!response.ok) throw new Error('O GitHub não respondeu à consulta. Tente novamente mais tarde.');
    const release = (await response.json()) as Release;
    const tag = release?.tag_name;
    if (release?.draft || release?.prerelease || typeof tag !== 'string' || !/^v\d+\.\d+\.\d+$/.test(tag) || !Array.isArray(release.assets)) {
      throw new Error('A versão publicada está incompleta.');
    }
    const asset = (name: string) => {
      const url = `${download}/${tag}/${name}`;
      const found = release.assets!.find((a) => a.name === name && a.state === 'uploaded' && a.browser_download_url === url);
      if (!found) throw new Error('A versão publicada está incompleta.');
      return { url, digest: found.digest };
    };
    const manifestResponse = await get(asset('update.json').url);
    if (!manifestResponse.ok) throw new Error('O manifesto da versão não está disponível.');
    const m = parseUpdateManifest(await manifestResponse.json());
    if (`v${m.version}` !== tag) throw new Error('O manifesto não corresponde à versão publicada.');
    const apk = asset(m.apk);
    if (apk.digest && apk.digest !== `sha256:${m.sha256}`) throw new Error('O APK publicado não corresponde ao manifesto.');
    if (m.certificateSha256 !== installed.certificateSha256) throw new Error('A assinatura do APK difere da assinatura instalada.');
    if (m.versionCode <= installed.versionCode) return { kind: 'latest' };
    if (m.minSdk > installed.apiLevel || !m.architectures.some((abi) => installed.architectures.includes(abi))) return { kind: 'incompatible' };
    const notes = typeof release.body === 'string' ? release.body.split(/^---\s*$/m)[0].trim() : '';
    return { kind: 'available', offer: { version: m.version, versionCode: m.versionCode, apk: m.apk, sha256: m.sha256, notes, url: apk.url } };
  } finally {
    clearTimeout(timeout);
  }
}
