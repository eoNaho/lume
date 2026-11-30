import { useEffect } from 'react';
import { DeviceEventEmitter } from 'react-native';

/** Volume para cima volta, para baixo avança. Só chega se o plugin nativo estiver no APK. */
export function useVolumeTurns(enabled: boolean, onTurn: (dir: 1 | -1) => void) {
  useEffect(() => {
    if (!enabled) return;
    const sub = DeviceEventEmitter.addListener('lume.volume', (raw: unknown) => {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (n === 1 || n === -1) onTurn(n);
    });
    return () => sub.remove();
  }, [enabled, onTurn]);
}
