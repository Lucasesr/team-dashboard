'use client';
import { useCallback, useEffect, useState } from 'react';

// Carrega dados depois do mount. O primeiro render é sempre "carregando", igual no servidor: sem divergência de hidratação.
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const run = useCallback(() => {
    setState((s) => ({ data: s.data, loading: true }));
    load().then(
      (data) => setState({ data, loading: false }),
      (e: unknown) => setState({ loading: false, error: e instanceof Error ? e.message : String(e) }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...state, reload: run, setData: (data: T) => setState({ data, loading: false }) };
}
