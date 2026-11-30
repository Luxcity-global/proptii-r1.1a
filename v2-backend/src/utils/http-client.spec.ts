import { describe, it, expect, vi } from 'vitest';
import { fetchWithTimeout, mapWithConcurrency } from './http-client';

describe('http-client utilities', () => {
  it('retries transient 503 errors up to configured retry budget and passes AbortSignal', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('unavailable', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    vi.stubGlobal('fetch', mockFetch);
    try {
      const res = await fetchWithTimeout('https://api.postcodes.io/postcodes/SW1A1AA', {}, 8000, 1);
      expect(res.status).toBe(200);
      expect(mockFetch).toHaveBeenCalledTimes(2);
      const passedInit = mockFetch.mock.calls[0][1];
      expect(passedInit.signal).toBeDefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('caps in-flight tasks via mapWithConcurrency while preserving input index order', async () => {
    let active = 0;
    let peak = 0;
    const out = await mapWithConcurrency([10, 20, 30, 40, 50, 60], 2, async (n, idx) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 10));
      active--;
      return `${idx}:${n * 2}`;
    });

    expect(peak).toBeLessThanOrEqual(2);
    expect(out).toEqual(['0:20', '1:40', '2:60', '3:80', '4:100', '5:120']);
  });
});
