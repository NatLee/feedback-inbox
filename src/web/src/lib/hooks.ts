import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 載入資料：回傳 data、錯誤、是否載入中，以及重新載入的函式。
 * 條件（`deps`）換了、新的還沒回來時，`stale` 是 true：這時的 data 屬於前一個條件，不能當成新的結果顯示。
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const load = useCallback(fn, deps);
  const [result, setResult] = useState<{ value: T; from: () => Promise<T> } | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    try {
      const value = await load();
      if (id === seq.current) {
        setResult({ value, from: load });
        setError(null);
      }
    } catch (e) {
      if (id === seq.current) setError(errorText(e));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const setData = useCallback((value: T) => setResult({ value, from: load }), [load]);
  return { data: result?.value, setData, error, loading, stale: !!result && result.from !== load, reload };
}

/** 停止輸入 `ms` 毫秒後才更新的值（搜尋框、即時檢查語法用）。 */
export function useDebounced<T>(value: T, ms = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/** 切回這個分頁時重新載入：收件匣常常整天開著，回來看到的要是新的。 */
export function useRefreshOnReturn(reload: () => Promise<void>) {
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [reload]);
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
