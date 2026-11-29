export type ThemeMode = 'system' | 'amoled' | 'dark' | 'light';
export type ResolvedMode = 'amoled' | 'dark' | 'light';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  surface3: string;
  border: string;
  text: string;
  dim: string;
  faint: string;
  onAccent: string;
  overlay: string;
}

/**
 * AMOLED: o fundo é #000000 de verdade, então os pixels ficam desligados.
 * Os cartões sobem só um degrau de cinza para ainda separar as camadas.
 */
export const palettes: Record<ResolvedMode, Palette> = {
  amoled: {
    bg: '#000000',
    surface: '#0B0B0C',
    surface2: '#141416',
    surface3: '#1E1E21',
    border: '#1F1F22',
    text: '#EDE7DE',
    dim: '#9A968F',
    faint: '#85817A',
    onAccent: '#F5EFE6',
    overlay: 'rgba(0,0,0,0.6)',
  },
  dark: {
    bg: '#0E0E0F',
    surface: '#141416',
    surface2: '#1C1C1F',
    surface3: '#2A2A2E',
    border: '#2A2A2E',
    text: '#EDE7DE',
    dim: '#9A968F',
    faint: '#85817A',
    onAccent: '#F5EFE6',
    overlay: 'rgba(0,0,0,0.55)',
  },
  light: {
    bg: '#F4F0E6',
    surface: '#EAE4D6',
    surface2: '#E0D9C8',
    surface3: '#D3CBB8',
    border: '#D6CFBC',
    text: '#1A1816',
    dim: '#5C5850',
    faint: '#6B675F',
    onAccent: '#F5EFE6',
    overlay: 'rgba(26,24,22,0.35)',
  },
};

export const accents = ['#C8372D', '#A8231C', '#D9CFC0', '#E0A458'] as const;
export const DEFAULT_ACCENT = accents[0];

export interface ReaderTheme {
  id: string;
  name: string;
  bg: string;
  fg: string;
  sub: string;
  chip: string;
  highlight: string;
}

export const readerThemes: ReaderTheme[] = [
  { id: 'cream', name: 'Creme', bg: '#EDE7DE', fg: '#1E1C18', sub: '#6B675F', chip: '#E0D9C8', highlight: '#F3CFC8' },
  { id: 'white', name: 'Branco', bg: '#FFFFFF', fg: '#0E0E0F', sub: '#6B675F', chip: '#EEEEEE', highlight: '#F3CFC8' },
  { id: 'sepia', name: 'Sépia', bg: '#E9D7B4', fg: '#3A2A18', sub: '#6E5A40', chip: '#DCC79E', highlight: '#EBBBA6' },
  { id: 'night', name: 'Noite', bg: '#000000', fg: '#E8E2D8', sub: '#9A968F', chip: '#1C1C1F', highlight: '#4A1A1A' },
];

export const fonts = {
  sans400: 'Manrope_400Regular',
  sans500: 'Manrope_500Medium',
  sans600: 'Manrope_600SemiBold',
  sans700: 'Manrope_700Bold',
  sans800: 'Manrope_800ExtraBold',
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
  read: 'Newsreader_400Regular',
  readItalic: 'Newsreader_400Regular_Italic',
} as const;
