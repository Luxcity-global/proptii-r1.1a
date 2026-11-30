/**
 * Domain-based complimentary (full) access for company staff.
 * Applied only at billing-status production so feature gates stay unchanged.
 */

import type { BillingStatus } from '../services/billingService';
import type { PlanId } from '../config/plans';

export function isComplimentaryAccessEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase().trim();
  if (!lower.includes('@')) return false;

  const env = (import.meta as any)?.env || {};
  const procEnv = typeof process !== 'undefined' ? process.env : {};
  const emails = String(env.VITE_COMPLIMENTARY_EMAILS ?? procEnv.VITE_COMPLIMENTARY_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (emails.includes(lower)) return true;

  const domain = lower.split('@')[1];
  const domains = String(env.VITE_COMPLIMENTARY_EMAIL_DOMAINS ?? procEnv.VITE_COMPLIMENTARY_EMAIL_DOMAINS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return Boolean(domain && domains.includes(domain));
}

/** Highest paid plan available for each role on the platform. */
export function complimentaryPlanForRole(
  role?: string | null,
): PlanId {
  const r = (role || '').toLowerCase();
  if (r === 'agent') return 'enterprise';
  if (r === 'landlord') return 'elite';
  // renter / buyer / tenant / unknown consumer → top consumer tier
  return 'buyer_pro';
}

export function complimentaryBillingStatus(
  role?: string | null,
): BillingStatus {
  const plan = complimentaryPlanForRole(role);
  return {
    plan,
    status: 'active',
    trialEndsAt: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    fitChecksUsed: 0,
    // null = unlimited (matches Enterprise catalogue)
    fitChecksQuota: null,
    pendingPlan: null,
    pendingCycle: null,
    billingCadence: 'annual',
    hasStripeCustomer: false,
  };
}
