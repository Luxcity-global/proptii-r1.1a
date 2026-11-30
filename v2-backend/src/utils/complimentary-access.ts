/**
 * Env-configured complimentary (full) access for company staff.
 * Configured via COMPLIMENTARY_EMAILS and COMPLIMENTARY_EMAIL_DOMAINS.
 */

export function isComplimentaryAccessEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase().trim();
  if (!lower.includes('@')) return false;

  const emails = String(process.env.COMPLIMENTARY_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (emails.includes(lower)) return true;

  const domain = lower.split('@')[1];
  const domains = String(process.env.COMPLIMENTARY_EMAIL_DOMAINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return Boolean(domain && domains.includes(domain));
}

/** Highest paid plan available for each role on the platform. */
export function complimentaryPlanForRole(role?: string | null): string {
  const r = (role || '').toLowerCase();
  if (r === 'agent') return 'enterprise';
  if (r === 'landlord') return 'elite';
  return 'buyer_pro';
}

export function complimentaryBillingPayload(role?: string | null) {
  const planId = complimentaryPlanForRole(role);
  return {
    hasActiveSubscription: true,
    planId,
    // Frontend BillingStatus uses `plan`
    plan: planId,
    status: 'active',
    trialEndsAt: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    fitChecksUsed: 0,
    fitChecksQuota: null,
    pendingPlan: null,
    pendingCycle: null,
    billingCadence: 'annual',
    hasStripeCustomer: false,
  };
}
