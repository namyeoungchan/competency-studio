import { useEffect } from 'react';

/** 바로 한 번, 그 뒤 every마다 load를 부른다. 실패는 onError로. */
export function usePolling(load: () => Promise<void>, onError: (e: unknown) => void, every = 30_000) {
  useEffect(() => {
    const tick = () => void load().catch(onError);
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, every);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, onError, every]);
}
