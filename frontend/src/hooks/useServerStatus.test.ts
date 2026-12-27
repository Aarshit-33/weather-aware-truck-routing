import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { waitForServer } from './useServerStatus';

const fetchMock = vi.fn<typeof fetch>();
const signal = new AbortController().signal;

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.useRealTimers());

it('keeps asking until the server is awake', async () => {
  fetchMock
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockResolvedValueOnce(new Response('{"status":"ok"}'));
  const isAwake = waitForServer(signal);
  await vi.advanceTimersByTimeAsync(6_000);

  expect(await isAwake).toBe(true);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it('gives up after two minutes', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
  const isAwake = waitForServer(signal);
  await vi.advanceTimersByTimeAsync(125_000);

  expect(await isAwake).toBe(false);
});
