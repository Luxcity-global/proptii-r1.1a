import { fetchBillingWithApiFallback } from '../utils/apiEndpoints';
import { getAccessTokenForApiRequest } from './msalAccessToken';
import {
  type BillingDashboard,
  type PlanId,
} from '../config/plans';

export interface BillingStatus {
  dashboard?: BillingDashboard;
  plan: string;
  status: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  fitChecksUsed: number | null;
  fitChecksQuota: number | null;
  pendingPlan: string | null;
  pendingCycle: string | null;
  billingCadence: string | null;
  hasStripeCustomer: boolean;
}

async function authHeaders(): Promise<HeadersInit> {
  const token = await getAccessTokenForApiRequest();
  if (!token) {
    return { 'Content-Type': 'application/json' };
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

const BILLING_CACHE_TTL_MS = 30_000;
const billingStatusCache = new Map<string, { data: BillingStatus | null; expiresAt: number }>();
const billingInFlight = new Map<string, Promise<BillingStatus | null>>();
const billingListeners = new Set<(dashboard: BillingDashboard, data: BillingStatus | null) => void>();

export function invalidateBillingStatusCache(): void {
  billingStatusCache.clear();
  billingInFlight.clear();
}

export function getCachedBillingStatus(
  dashboard: BillingDashboard = 'consumer',
): BillingStatus | null | undefined {
  const prefix = `${dashboard}:`;
  const now = Date.now();
  for (const [key, entry] of billingStatusCache.entries()) {
    if (key.startsWith(prefix) && entry.expiresAt > now) {
      return entry.data;
    }
  }
  return undefined;
}

export function subscribeBillingStatusUpdates(
  listener: (dashboard: BillingDashboard, data: BillingStatus | null) => void,
): () => void {
  billingListeners.add(listener);
  return () => {
    billingListeners.delete(listener);
  };
}

export async function confirmCheckoutSession(
  sessionId: string,
): Promise<BillingStatus> {
  const headers = await authHeaders();
  const { response } = await fetchBillingWithApiFallback(
    '/billing/confirm-checkout',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ sessionId }),
    },
  );
  if (!response.ok) {
    const text = await response.text();
    let msg = text;
    try {
      const body = JSON.parse(text) as { message?: string };
      if (body.message) msg = body.message;
    } catch {
      /* use raw */
    }
    throw new Error(msg || 'Could not confirm checkout');
  }
  invalidateBillingStatusCache();
  return response.json();
}

export async function fetchBillingStatus(
  dashboard: BillingDashboard = 'consumer',
  options?: { force?: boolean },
): Promise<BillingStatus | null> {
  const headers = await authHeaders();
  const authHeader = (headers as Record<string, string>).Authorization;
  if (!authHeader) return null;

  // Scope cache key by token slice so user switches/logins never reuse another user's cached plan
  const cacheKey = `${dashboard}:${authHeader.slice(-24)}`;
  const now = Date.now();

  if (!options?.force) {
    const cached = billingStatusCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
    const existing = billingInFlight.get(cacheKey);
    if (existing) {
      return existing;
    }
  }

  const reqPromise = (async () => {
    try {
      const query = `?dashboard=${encodeURIComponent(dashboard)}`;
      const { response } = await fetchBillingWithApiFallback(
        `/billing/status${query}`,
        { headers },
      );
      const data: BillingStatus | null = response.ok ? await response.json() : null;
      if (response.ok) {
        billingStatusCache.set(cacheKey, { data, expiresAt: Date.now() + BILLING_CACHE_TTL_MS });
        billingListeners.forEach((fn) => fn(dashboard, data));
      }
      return data;
    } finally {
      billingInFlight.delete(cacheKey);
    }
  })();

  billingInFlight.set(cacheKey, reqPromise);
  return reqPromise;
}

export async function setPendingPlan(
  planId: PlanId | string,
  cycle: 'monthly' | 'annual',
): Promise<void> {
  const headers = await authHeaders();
  const { response } = await fetchBillingWithApiFallback('/billing/pending-plan', {
    method: 'POST',
    headers,
    body: JSON.stringify({ planId, cycle }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || 'Failed to save plan selection');
  }
  invalidateBillingStatusCache();
}

const CHECKOUT_TIMEOUT_MS = 25_000;

export async function createCheckoutSession(
  planId: string,
  cycle: 'monthly' | 'annual',
  trialEnabled: boolean,
  options?: {
    returnBaseUrl?: string;
  },
): Promise<{ checkoutUrl: string }> {
  const headers = await authHeaders();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHECKOUT_TIMEOUT_MS);

  const returnBaseUrl =
    options?.returnBaseUrl ??
    (typeof window !== 'undefined' ? window.location.origin : undefined);

  try {
    const { response, url } = await fetchBillingWithApiFallback('/billing/checkout', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        planId,
        cycle,
        trialEnabled,
        ...(returnBaseUrl ? { returnBaseUrl } : {}),
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Please sign in again, then retry checkout.');
      }
      if (response.status === 404) {
        throw new Error(
          'Billing API not found. Start the local backend (npm run dev in proptii-backend). Deployed Render does not include billing routes yet.',
        );
      }
      if (response.status === 400) {
        const text = await response.text();
        let msg = text;
        try {
          const body = JSON.parse(text) as { message?: string };
          if (body.message) msg = body.message;
        } catch {
          /* use raw text */
        }
        throw new Error(msg || 'Checkout request rejected');
      }
      const text = await response.text();
      throw new Error(
        text || `Checkout failed (${response.status}). Is the API running at ${url}?`,
      );
    }
    const data = (await response.json()) as { checkoutUrl?: string; url?: string };
    const checkoutUrl = data.checkoutUrl || data.url;
    if (!checkoutUrl) {
      throw new Error('Server did not return a checkout URL');
    }
    return { checkoutUrl };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'Checkout timed out. Restart the backend (npm run dev in proptii-backend) and try again.',
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchBillingPlans(): Promise<unknown> {
  const { response } = await fetchBillingWithApiFallback('/billing/plans');
  if (!response.ok) throw new Error('Failed to load plans');
  return response.json();
}

export const CHECKOUT_NOT_CONFIGURED_MSG =
  'Stripe is not yet configured on this plan. Please contact support or try again later.';

export async function createBillingPortalSession(): Promise<{ portalUrl: string }> {
  const headers = await authHeaders();
  const { response } = await fetchBillingWithApiFallback('/billing/portal', {
    method: 'POST',
    headers,
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || 'Could not open billing portal');
  }
  return response.json();
}

/** Upgrade/change subscription for a user who already has an active Stripe subscription.
 *  Returns { upgraded: true } on in-place upgrade, or { checkoutUrl } if a new checkout is needed. */
export async function upgradeSubscription(
  planId: string,
  cycle: 'monthly' | 'annual',
): Promise<{ upgraded?: boolean; checkoutUrl?: string }> {
  const headers = await authHeaders();
  const { response } = await fetchBillingWithApiFallback('/billing/upgrade', {
    method: 'POST',
    headers,
    body: JSON.stringify({ planId, cycle }),
  });
  if (!response.ok) {
    const text = await response.text();
    let msg = text;
    try { const b = JSON.parse(text) as { message?: string }; if (b.message) msg = b.message; } catch {}
    throw new Error(msg || 'Upgrade failed');
  }
  const result = await response.json();
  invalidateBillingStatusCache();
  return result;
}

/** Set a subscription to cancel at the end of the current billing period. */
export async function cancelSubscription(): Promise<{ success: boolean; cancelAtPeriodEnd: boolean }> {
  const headers = await authHeaders();
  const { response } = await fetchBillingWithApiFallback('/billing/cancel', {
    method: 'POST',
    headers,
  });
  if (!response.ok) {
    const text = await response.text();
    let msg = text;
    try { const b = JSON.parse(text) as { message?: string }; if (b.message) msg = b.message; } catch {}
    throw new Error(msg || 'Cancellation failed');
  }
  const result = await response.json();
  invalidateBillingStatusCache();
  return result;
}

/** S3-14 — Downgrade to Explorer (free) after trial ends. */
export async function downgradeToFreePlan(
  dashboard: BillingDashboard = 'consumer',
): Promise<void> {
  const headers = await authHeaders();
  const query = `?dashboard=${encodeURIComponent(dashboard)}`;
  const { response } = await fetchBillingWithApiFallback(
    `/billing/downgrade${query}`,
    {
      method: 'POST',
      headers,
    },
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || 'Downgrade failed');
  }
  invalidateBillingStatusCache();
}
