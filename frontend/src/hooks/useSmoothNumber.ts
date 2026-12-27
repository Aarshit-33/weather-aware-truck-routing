import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 200;

/** Follows a number with a short glide instead of a jump. */
export function useSmoothNumber(target: number): number {
  const [shown, setShown] = useState(target);
  const latest = useRef(shown);
  latest.current = shown;

  useEffect(() => {
    const from = latest.current;
    if (from === target) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const share = Math.min(Math.max((now - start) / DURATION_MS, 0), 1);
      setShown(share === 1 ? target : from + (target - from) * share);
      if (share < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}
