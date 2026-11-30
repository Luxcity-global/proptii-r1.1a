/**
 * Shared outbound HTTP client with AbortSignal.timeout and bounded transient retries.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000,
  retries = 0,
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const timeoutSignal = AbortSignal.timeout(timeoutMs);
      const signal =
        init.signal && typeof (AbortSignal as any).any === 'function'
          ? (AbortSignal as any).any([init.signal, timeoutSignal])
          : timeoutSignal;

      const res = await fetch(url, { ...init, signal });
      if (attempt < retries && (res.status === 502 || res.status === 503 || res.status === 504)) {
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt >= retries) {
        throw err;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Request failed');
}

/**
 * Bounded-concurrency async mapper (avoids unbounded Promise.all fan-out or fixed sleeps).
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const cap = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  await Promise.all(Array.from({ length: cap }, () => runWorker()));
  return results;
}
