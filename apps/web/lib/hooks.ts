'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Poll an async function on an interval while `active` is true. Cancels in
 * flight requests on unmount. Used for render + avatar status polling
 * (contract: ~2s while queued/processing).
 */
export function usePoll<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  {
    intervalMs = 2000,
    active = true,
    immediate = true,
  }: { intervalMs?: number; active?: boolean; immediate?: boolean } = {},
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const controller = new AbortController();

    const tick = async () => {
      try {
        const result = await fnRef.current(controller.signal);
        if (!cancelled) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        if (!cancelled) setError(err as Error);
      }
    };

    if (immediate) void tick();
    const id = setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(id);
    };
  }, [active, intervalMs, immediate]);

  return { data, error, setData };
}
