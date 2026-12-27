import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 200;

/** Follows a number with a short glide instead of a jump. */
export function useSmoothNumber(target: number): number {
  const [shown, setShown] = useState(target);
  const latest = useRef(target);

  useEffect(() => {
    const from = latest.current;
    if (from === target) return;
    const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const share = isCalm ? 1 : Math.min(Math.max((now - start) / DURATION_MS, 0), 1);
      latest.current = share === 1 ? target : from + (target - from) * share;
      setShown(latest.current);
      if (share < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}
