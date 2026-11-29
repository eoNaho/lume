import { useEffect, useState } from 'react';
import { createReleaser } from './releaser';

// RN 0.88 removeu o InteractionManager; este agendador faz o mesmo papel: espera a tela assentar e libera aos poucos.
const releaser = createReleaser({
  delayMs: 350,
  perFrame: 3,
  setTimer: (fn, ms) => setTimeout(fn, ms),
  nextFrame: (fn) => requestAnimationFrame(fn),
});

/**
 * Vira `true` um pouco depois que a tela montou, liberando poucos componentes por quadro.
 * Serve para adiar enfeites caros (como o desgaste das capas) sem atrasar a transição nem montar tudo de uma vez.
 */
export function useAfterInteractions(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => releaser.enqueue(() => setReady(true)), []);
  return ready;
}
