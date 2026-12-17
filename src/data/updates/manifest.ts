export const ANDROID_ABIS = ['arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'] as const;
export const APK_REPOSITORY = 'eoNaho/lume';
export type AndroidAbi = (typeof ANDROID_ABIS)[number];

export interface UpdateManifest {
  version: string;
  versionCode: number;
  apk: string;
  architectures: AndroidAbi[];
  sha256: string;
  certificateSha256: string;
  minSdk: number;
}

export const apkFilename = (version: string, code: number) => `lume-v${version}-${code}.apk`;
export const isSha256 = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const isAndroidAbi = (value: unknown): value is AndroidAbi => ANDROID_ABIS.some((abi) => abi === value);
export const positiveInt = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export function parseUpdateManifest(value: unknown): UpdateManifest {
  const m = value as Partial<UpdateManifest> | null;
  if (!m || typeof m.version !== 'string' || !/^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(m.version)
    || !positiveInt(m.versionCode) || m.apk !== apkFilename(m.version, m.versionCode)
    || !Array.isArray(m.architectures) || !m.architectures.length || !m.architectures.every(isAndroidAbi)
    || !isSha256(m.sha256) || !isSha256(m.certificateSha256) || !positiveInt(m.minSdk)) {
    throw new Error('Manifesto da atualização inválido.');
  }
  return m as UpdateManifest;
}
