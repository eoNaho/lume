import { create } from 'zustand';

/** Altura extra que o mini player ocupa acima da barra de abas. */
export const MINI_PLAYER_SPACE = 64;

/** Espaço extra no rodapé das abas (ex.: player visível). `Screen` e toasts leem daqui. */
export const useTabChrome = create<{ extra: number; setExtra: (extra: number) => void }>((set) => ({
  extra: 0,
  setExtra: (extra) => set({ extra }),
}));
