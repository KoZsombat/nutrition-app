import { useCallback, useEffect, useState } from "react";

type AsyncState<T> = {
  data: T | undefined;
  error: string | null;
  loading: boolean;
};

// Runs `fn` on mount and whenever `reload` is called
export function useAsync<T>(fn: () => Promise<T>) {
  const [state, setState] = useState<AsyncState<T>>({
    data: undefined,
    error: null,
    loading: true,
  });

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      setState({ data, error: null, loading: false });
    } catch (e) {
      setState((s) => ({ ...s, error: errorText(e), loading: false }));
    }
  }, [fn]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { ...state, reload, setData: (data: T) => setState((s) => ({ ...s, data })) };
}

export function errorText(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong";
}
