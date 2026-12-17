import * as Battery from 'expo-battery';
import { mayIndex } from './power';

/** Lê o estado do aparelho; se não conseguir ler, deixa indexar. */
export async function batteryAllowsIndexing(): Promise<boolean> {
  try {
    const [level, state, lowPower] = await Promise.all([
      Battery.getBatteryLevelAsync(),
      Battery.getBatteryStateAsync(),
      Battery.isLowPowerModeEnabledAsync(),
    ]);
    return mayIndex(level, state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL, lowPower);
  } catch {
    return true;
  }
}
