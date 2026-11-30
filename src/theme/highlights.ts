import type { HighlightColor } from '../domain/types';

export const highlightPalette = {
  yellow: { label: 'Amarelo', marker: '🟨', light: '#FBE49A', dark: '#574410' },
  green: { label: 'Verde', marker: '🟩', light: '#CBE9A8', dark: '#284926' },
  blue: { label: 'Azul', marker: '🟦', light: '#CAE4FC', dark: '#193F61' },
  pink: { label: 'Rosa', marker: '🩷', light: '#F8CDE2', dark: '#5D2946' },
} as const satisfies Record<HighlightColor, { label: string; marker: string; light: string; dark: string }>;

export const highlightColors = ['yellow', 'green', 'blue', 'pink'] as const;
