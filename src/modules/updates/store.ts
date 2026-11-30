import { AppState, Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { create } from 'zustand';
import { docStore } from '@/data/docStore';
import { recordDiagnostic, startDiagnosticCapture } from '@/core/diagnostics';
import { canCheckAutomatically, fetchUpdate, type UpdateResult } from '@/data/updates/github';
import { isSha256, positiveInt } from '@/data/updates/manifest';

const KEY = 'updates.github-apk';
const certificateSha256 = process.env.EXPO_PUBLIC_LUME_APK_CERT_SHA256;
const testRepository = process.env.EXPO_PUBLIC_LUME_APK_TEST_REPOSITORY;
const versionCode = Number(Application.nativeBuildVersion);
export const installedVersion = Application.nativeApplicationVersion;
export const updatesEnabled = Platform.OS === 'android' && Application.applicationId === 'app.lume.reader'
  && isSha256(certificateSha256) && positiveInt(versionCode);

interface LocalSettings {
  automatic: boolean;
  lastAttempt: number;
  dismissed: number;
}

interface UpdatesState extends LocalSettings {
  ready: boolean;
  checking: boolean;
  result: UpdateResult | null;
  error: string | null;
}

export const useUpdates = create<UpdatesState>(() => ({
  ready: false, checking: false, automatic: false, lastAttempt: 0, dismissed: 0, result: null, error: null,
}));

async function saveSettings(patch: Partial<LocalSettings>) {
  useUpdates.setState(patch);
  const { automatic, lastAttempt, dismissed } = useUpdates.getState();
  await docStore.setMeta(KEY, JSON.stringify({ automatic, lastAttempt, dismissed }));
}

export async function checkForUpdates(automatic = false) {
  const state = useUpdates.getState();
  if (!updatesEnabled || !certificateSha256 || !state.ready || state.checking) return;
  const now = Date.now();
  if (automatic && (!state.automatic || !canCheckAutomatically(state.lastAttempt, now))) return;
  useUpdates.setState({ checking: true, result: null, error: null });
  try {
    await saveSettings({ lastAttempt: now });
    const result = await fetchUpdate({
      versionCode,
      architectures: Device.supportedCpuArchitectures ?? [],
      apiLevel: Device.platformApiLevel ?? 0,
      certificateSha256,
    }, fetch, testRepository || undefined);
    useUpdates.setState({ result });
  } catch (e) {
    await recordDiagnostic('consulta de atualização', e);
    useUpdates.setState({ error: e instanceof Error ? e.message : 'Tente novamente mais tarde.' });
  } finally {
    useUpdates.setState({ checking: false });
  }
}

export async function setAutomatic(automatic: boolean) {
  try {
    await saveSettings({ automatic });
    if (automatic) void checkForUpdates(true);
  } catch (e) {
    useUpdates.setState({ automatic: !automatic });
    throw e;
  }
}

export async function dismissUpdate(versionCode: number) {
  const previous = useUpdates.getState().dismissed;
  try {
    await saveSettings({ dismissed: versionCode });
  } catch (e) {
    useUpdates.setState({ dismissed: previous });
    throw e;
  }
}

export function startUpdateChecks() {
  startDiagnosticCapture();
  if (!updatesEnabled) return;
  void (async () => {
    try {
      const saved = JSON.parse((await docStore.getMeta(KEY)) ?? '{}') as Partial<LocalSettings>;
      useUpdates.setState({
        automatic: saved?.automatic === true,
        lastAttempt: positiveInt(saved?.lastAttempt) ? saved.lastAttempt : 0,
        dismissed: positiveInt(saved?.dismissed) ? saved.dismissed : 0,
      });
    } catch {
      useUpdates.setState({ error: 'Não foi possível carregar as preferências.' });
    }
    useUpdates.setState({ ready: true });
    if (AppState.currentState === 'active') void checkForUpdates(true);
  })();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') void checkForUpdates(true);
  });
  return () => sub.remove();
}
