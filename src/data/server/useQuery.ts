import { useCallback, useEffect, useRef, useState } from 'react';
import { useServer } from './session';

interface State<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/** Consulta ao servidor com recarregar. Só roda com login; refaz quando `deps` mudam ou o login muda. */
export function useServerQuery<T>(fn: () => Promise<T>, deps: unknown[]) {
  const token = useServer((s) => s.token);
  const [state, setState] = useState<State<T>>({ data: null, loading: !!token, error: null });
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => {
    if (!token) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      if (alive.current) setState({ data, loading: false, error: null });
    } catch (e) {
      if (alive.current) setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : String(e) }));
    }
  }, [token, ...deps]);

  useEffect(() => {
    void run();
  }, [run]);

  return { ...state, reload: run };
}
