import { describe, it, expect, vi } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SubscriptionGuard, REQUIRED_PLAN_KEY } from './subscription.guard';

function makeContext(user: any): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('SubscriptionGuard server-side plan enforcement', () => {
  it('allows routes with no @RequiredPlan decorator', async () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(undefined) } as unknown as Reflector;
    const billingService = { getBillingStatus: vi.fn() } as any;
    const guard = new SubscriptionGuard(reflector, billingService);

    expect(await guard.canActivate(makeContext({ uid: 'u1' }))).toBe(true);
    expect(billingService.getBillingStatus).not.toHaveBeenCalled();
  });

  it('allows active paid plans (starter, renter_pro, landlord_pro) and active trials', async () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) => (key === REQUIRED_PLAN_KEY ? 'paid' : undefined)),
    } as unknown as Reflector;

    for (const planId of ['starter', 'renter_pro', 'buyer_pro', 'landlord_pro', 'agent_pro']) {
      const billingService = {
        getBillingStatus: vi.fn().mockResolvedValue({ planId, status: 'active' }),
      } as any;
      const guard = new SubscriptionGuard(reflector, billingService);
      expect(await guard.canActivate(makeContext({ uid: 'u1', email: 'u1@example.com' }))).toBe(true);
    }

    const futureDate = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
    const trialBilling = {
      getBillingStatus: vi.fn().mockResolvedValue({ planId: 'renter_pro', status: 'trialing', trialEndsAt: futureDate }),
    } as any;
    expect(await new SubscriptionGuard(reflector, trialBilling).canActivate(makeContext({ uid: 'u2' }))).toBe(true);
  });

  it('blocks free/explorer plans, expired trials, and canceled/past_due subscriptions with 403', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue('paid'),
    } as unknown as Reflector;

    const freeBilling = {
      getBillingStatus: vi.fn().mockResolvedValue({ planId: 'explorer', status: 'active' }),
    } as any;
    await expect(
      new SubscriptionGuard(reflector, freeBilling).canActivate(makeContext({ uid: 'u1', email: 'u1@example.com' })),
    ).rejects.toThrow(ForbiddenException);

    const expiredBilling = {
      getBillingStatus: vi.fn().mockResolvedValue({
        planId: 'landlord_pro',
        status: 'trialing',
        trialEndsAt: new Date(Date.now() - 3600_000).toISOString(),
      }),
    } as any;
    await expect(
      new SubscriptionGuard(reflector, expiredBilling).canActivate(makeContext({ uid: 'u2', email: 'u2@example.com' })),
    ).rejects.toThrow(ForbiddenException);

    const canceledBilling = {
      getBillingStatus: vi.fn().mockResolvedValue({ planId: 'renter_pro', status: 'canceled' }),
    } as any;
    await expect(
      new SubscriptionGuard(reflector, canceledBilling).canActivate(makeContext({ uid: 'u3', email: 'u3@example.com' })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows verified staff/admin bypass without billing failure', async () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue('paid') } as unknown as Reflector;
    const billingService = { getBillingStatus: vi.fn() } as any;
    const guard = new SubscriptionGuard(reflector, billingService);

    expect(
      await guard.canActivate(makeContext({ uid: 'admin-1', email: 'ops@proptii.co', email_verified: true })),
    ).toBe(true);
    expect(billingService.getBillingStatus).not.toHaveBeenCalled();
  });
});
