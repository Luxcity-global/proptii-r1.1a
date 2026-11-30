import { describe, it, expect, vi, beforeEach } from 'vitest';

const fetchBillingMock = vi.fn();
const getTokenMock = vi.fn();

vi.mock('../../utils/apiEndpoints', () => ({
  fetchBillingWithApiFallback: (...args: any[]) => fetchBillingMock(...args),
}));

vi.mock('../../services/msalAccessToken', () => ({
  getAccessTokenForApiRequest: (...args: any[]) => getTokenMock(...args),
}));

const getDocsMock = vi.fn();
const orMock = vi.fn((...clauses: any[]) => ({ op: 'or', clauses }));
const whereMock = vi.fn((f: string, op: string, v: any) => ({ f, op, v }));
const queryMock = vi.fn((col: any, ...constraints: any[]) => ({ col, constraints }));
const collectionMock = vi.fn((_db: any, name: string) => ({ name }));

vi.mock('../../config/firebaseConfig', () => ({
  auth: { currentUser: { uid: 'll-1', email: 'll@proptii.co' } },
  db: {},
}));

vi.mock('firebase/firestore', () => ({
  collection: (...args: any[]) => collectionMock(...args),
  getDocs: (...args: any[]) => getDocsMock(...args),
  or: (...args: any[]) => orMock(...args),
  where: (...args: any[]) => whereMock(...args),
  query: (...args: any[]) => queryMock(...args),
  doc: vi.fn(),
  setDoc: vi.fn(),
}));

import {
  fetchBillingStatus,
  getCachedBillingStatus,
  invalidateBillingStatusCache,
} from '../../services/billingService';
import { listViewingsForLandlord } from '../../services/viewingInboxService';

describe('Phase 2 client billing cache and batched viewing queries', () => {
  beforeEach(() => {
    invalidateBillingStatusCache();
    fetchBillingMock.mockReset();
    getTokenMock.mockReset();
    getDocsMock.mockReset();
  });

  it('coalesces 11 concurrent fetchBillingStatus calls into 1 HTTP request and serves warm cache', async () => {
    getTokenMock.mockResolvedValue('tok-abc12345678901234567890');
    fetchBillingMock.mockResolvedValue({
      response: {
        ok: true,
        json: async () => ({
          plan: 'renter_pro',
          status: 'active',
          trialEndsAt: null,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          fitChecksUsed: 0,
          fitChecksQuota: null,
          pendingPlan: null,
          pendingCycle: null,
          billingCadence: 'monthly',
          hasStripeCustomer: true,
        }),
      },
    });

    const results = await Promise.all(
      Array.from({ length: 11 }, () => fetchBillingStatus('consumer')),
    );
    expect(fetchBillingMock).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r?.plan === 'renter_pro')).toBe(true);
    expect(getCachedBillingStatus('consumer')?.plan).toBe('renter_pro');

    // Warm cache hit does not issue a second HTTP call
    const cachedHit = await fetchBillingStatus('consumer');
    expect(cachedHit?.plan).toBe('renter_pro');
    expect(fetchBillingMock).toHaveBeenCalledTimes(1);

    // Forced refresh bypasses cache cleanly
    await fetchBillingStatus('consumer', { force: true });
    expect(fetchBillingMock).toHaveBeenCalledTimes(2);
  });

  it('combines landlord viewing queries into one compound query per collection (2 total instead of 14+)', async () => {
    getDocsMock.mockResolvedValue({
      docs: [
        { id: 'v-1', data: () => ({ landlordId: 'll-1', propertyTitle: 'Flat 1', status: 'pending' }) },
      ],
    });

    const rows = await listViewingsForLandlord({
      uid: 'll-1',
      email: 'll@proptii.co',
      propertyTitles: ['Flat 1'],
    });

    // Only 2 Firestore queries (viewingBookings + viewings), not 14+
    expect(getDocsMock).toHaveBeenCalledTimes(2);
    expect(orMock).toHaveBeenCalledTimes(2);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('v-1');
  });
});
