import { useEffect, useState } from 'react';
import { checkServer } from '../api/client';

export type ServerStatus = 'unknown' | 'waking' | 'awake' | 'unreachable';

/** A server that is awake answers faster than this. */
const PATIENCE_MS = 2_500;
const RETRY_MS = 3_000;
/** Waking up takes about a minute, so after this something else is wrong. */
const GIVE_UP_MS = 120_000;

/**
 * Contact the server as soon as the page opens.
 *
 * Free hosting puts the server to sleep when nobody uses it. This wakes it up while the
 * user is still filling in the form, and lets the page say why the first answer is slow.
 */
export function useServerStatus(): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>('unknown');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const slow = setTimeout(() => setStatus('waking'), PATIENCE_MS);
    waitForServer(signal).then((isAwake) => {
      clearTimeout(slow);
      if (!signal.aborted) setStatus(isAwake ? 'awake' : 'unreachable');
    });
    return () => {
      clearTimeout(slow);
      controller.abort();
    };
  }, []);

  return status;
}

/** Keep asking until the server answers. Returns false if it never does. */
export async function waitForServer(signal: AbortSignal): Promise<boolean> {
  const deadline = Date.now() + GIVE_UP_MS;
  while (!signal.aborted && Date.now() < deadline) {
    try {
      const timeLeft = AbortSignal.timeout(deadline - Date.now());
      await checkServer(AbortSignal.any([signal, timeLeft]));
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
  return false;
}
