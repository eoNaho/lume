import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

/**
 * Mapa de rotas e parâmetros. Cada módulo AMPLIA esta interface com as rotas que declara
 * (module augmentation), então a tipagem de `navigate()` cresce sozinha:
 *
 *   declare module '@/core/routes' {
 *     interface RouteMap { BookDetail: { bookId: string } }
 *   }
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RouteMap extends Record<string, object | undefined> {}

export function useNav() {
  return useNavigation<NativeStackNavigationProp<RouteMap>>();
}
