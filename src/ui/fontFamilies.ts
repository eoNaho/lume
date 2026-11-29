import { Platform } from 'react-native';

/**
 * Famílias que o LEITOR oferece (a pessoa escolhe). O resto do app usa só a fonte padrão do sistema,
 * sem serifa e sem arquivo de fonte embutido. Nomes que existem em cada sistema, sem baixar nada.
 */
export const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });
export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
