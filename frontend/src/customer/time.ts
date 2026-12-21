import { useEffect, useReducer } from 'react';

// Re-evaluate at the next state change and after resuming a background tab.
export function useDeadline(deadline?: number) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!deadline || !Number.isFinite(deadline)) return;
    let timer: number;
    function sync() {
      window.clearTimeout(timer);
      const delay = deadline! - Date.now();
      if (delay > 0) timer = window.setTimeout(sync, Math.min(delay, 2_000_000_000));
      refresh();
    }
    sync();
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [deadline]);
  return Date.now();
}
