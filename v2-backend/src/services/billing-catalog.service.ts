import { Injectable, Logger } from '@nestjs/common';
import Stripe from 'stripe';

export interface LivePlanPrices {
  monthly?: number;
  annual?: number;
  monthlyPriceId?: string;
  annualPriceId?: string;
}

/** Static plan catalogue (metadata & fallback display pricing). */
export const PLANS_CATALOGUE = [
  {
    id: 'explorer',
    name: 'Explorer',
    segment: ['renter', 'buyer'],
    features: [
      { label: 'Property search', included: true },
      { label: 'Save up to 5 properties', included: true },
      { label: 'Basic viewing requests', included: true },
      { label: 'AI fit score', included: false },
      { label: 'Unlimited saved properties', included: false },
      { label: 'Priority viewing slots', included: false },
      { label: 'Referencing toolkit', included: false },
    ],
    isPopular: false,
    isDark: false,
    isContactSales: false,
    isFree: true,
    fitChecksQuota: null as number | null,
    fitChecksOverageRate: null as number | null,
    fallbackMonthlyPrice: 0 as number | null,
    fallbackAnnualPrice: null as number | null,
  },
  {
    id: 'renter_pro',
    name: 'Renter Pro',
    segment: ['renter'],
    features: [
      { label: 'Everything in Explorer', included: true },
      { label: 'Unlimited saved properties', included: true },
      { label: 'AI fit score & match report', included: true },
      { label: 'Priority viewing slots', included: true },
      { label: 'Referencing toolkit', included: true },
      { label: 'Move-in checklist', included: true },
      { label: 'Document storage (5 GB)', included: true },
    ],
    isPopular: true,
    isDark: false,
    isContactSales: false,
    isFree: false,
    fitChecksQuota: null as number | null,
    fitChecksOverageRate: null as number | null,
    fallbackMonthlyPrice: 12 as number | null,
    fallbackAnnualPrice: 99 as number | null,
  },
  {
    id: 'buyer_pro',
    name: 'Buyer Pro',
    segment: ['buyer'],
    features: [
      { label: 'Everything in Renter Pro', included: true },
      { label: 'Mortgage readiness score', included: true },
      { label: 'Solicitor recommendations', included: true },
      { label: 'Survey & valuation tracker', included: true },
      { label: 'Buyer journey timeline', included: true },
      { label: 'Document storage (20 GB)', included: true },
      { label: 'Priority support', included: true },
    ],
    isPopular: false,
    isDark: false,
    isContactSales: false,
    isFree: false,
    fitChecksQuota: null as number | null,
    fitChecksOverageRate: null as number | null,
    fallbackMonthlyPrice: 19 as number | null,
    fallbackAnnualPrice: 159 as number | null,
  },
  {
    id: 'starter',
    name: 'Starter',
    segment: ['landlord'],
    features: [
      { label: 'Up to 2 properties', included: true },
      { label: 'Tenant referencing (basic)', included: true },
      { label: 'Digital contracts', included: true },
      { label: 'Viewing management', included: true },
      { label: 'Compliance reminders', included: false },
      { label: 'Maintenance tracker', included: false },
      { label: 'Financial dashboard', included: false },
    ],
    isPopular: false,
    isDark: false,
    isContactSales: false,
    isFree: false,
    fitChecksQuota: null as number | null,
    fitChecksOverageRate: null as number | null,
    fallbackMonthlyPrice: 29 as number | null,
    fallbackAnnualPrice: 249 as number | null,
  },
  {
    id: 'landlord_pro',
    name: 'Landlord Pro',
    segment: ['landlord'],
    features: [
      { label: 'Everything in Starter', included: true },
      { label: 'Up to 10 properties', included: true },
      { label: 'Advanced tenant referencing', included: true },
      { label: 'Compliance reminders', included: true },
      { label: 'Maintenance tracker', included: true },
      { label: 'Financial dashboard', included: true },
      { label: 'Priority support', included: true },
    ],
    isPopular: true,
    isDark: false,
    isContactSales: false,
    isFree: false,
    fitChecksQuota: null as number | null,
    fitChecksOverageRate: null as number | null,
    fallbackMonthlyPrice: 49 as number | null,
    fallbackAnnualPrice: 399 as number | null,
  },
  {
    id: 'elite',
    name: 'Elite',
    segment: ['landlord'],
    features: [
      { label: 'Everything in Landlord Pro', included: true },
      { label: 'Unlimited properties', included: true },
      { label: 'Dedicated account manager', included: true },
      { label: 'Custom lease templates', included: true },
      { label: 'Bulk referencing', included: true },
      { label: 'API access', included: true },
      { label: '24/7 priority support', included: true },
    ],
    isPopular: false,
    isDark: true,
    isContactSales: false,
    isFree: false,
    fitChecksQuota: null as number | null,
    fitChecksOverageRate: null as number | null,
    fallbackMonthlyPrice: 99 as number | null,
    fallbackAnnualPrice: 799 as number | null,
  },
  {
    id: 'independent',
    name: 'Independent',
    segment: ['agent'],
    features: [
      { label: 'Up to 50 listings', included: true },
      { label: '20 fit checks / month', included: true, note: '£4 per check above quota' },
      { label: 'Tenant referencing', included: true },
      { label: 'Digital contracts', included: true },
      { label: 'Viewing management', included: true },
      { label: 'Bulk operations', included: false },
      { label: 'API access', included: false },
    ],
    isPopular: false,
    isDark: false,
    isContactSales: false,
    isFree: false,
    fitChecksQuota: 20 as number | null,
    fitChecksOverageRate: 4 as number | null,
    fallbackMonthlyPrice: 79 as number | null,
    fallbackAnnualPrice: 750 as number | null,
  },
  {
    id: 'agent_pro',
    name: 'Agent Pro',
    segment: ['agent'],
    features: [
      { label: 'Unlimited listings', included: true },
      { label: '100 fit checks / month', included: true, note: '£3 per check above quota' },
      { label: 'Advanced tenant referencing', included: true },
      { label: 'Bulk operations', included: true },
      { label: 'Team seats (up to 5)', included: true },
      { label: 'Analytics dashboard', included: true },
      { label: 'Priority support', included: true },
    ],
    isPopular: true,
    isDark: false,
    isContactSales: false,
    isFree: false,
    fitChecksQuota: 100 as number | null,
    fitChecksOverageRate: 3 as number | null,
    fallbackMonthlyPrice: 149 as number | null,
    fallbackAnnualPrice: 1430 as number | null,
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    segment: ['agent'],
    features: [
      { label: 'Everything in Agent Pro', included: true },
      { label: 'Unlimited team seats', included: true },
      { label: 'Dedicated account manager', included: true },
      { label: 'Custom integrations', included: true },
      { label: 'SLA support', included: true },
      { label: 'Bespoke pricing', included: true },
    ],
    isPopular: false,
    isDark: false,
    isContactSales: true,
    isFree: false,
    fitChecksQuota: null as number | null,
    fitChecksOverageRate: null as number | null,
    fallbackMonthlyPrice: null as number | null,
    fallbackAnnualPrice: null as number | null,
  },
];

const VALID_SELF_SERVICE_PLAN_IDS = new Set([
  'free',
  'explorer',
  'renter_pro',
  'buyer_pro',
  'starter',
  'landlord_pro',
  'elite',
  'independent',
  'agent_pro',
]);

let _plansCache: any[] | null = null;
let _plansCacheTime = 0;

/** Clear cached plan catalog (primarily for isolated unit tests). */
export function resetBillingPlansCache() {
  _plansCache = null;
  _plansCacheTime = 0;
}

/** Owns subscription plan metadata, Stripe price ID lookup, and 5-minute cached plan pricing. */
@Injectable()
export class BillingCatalogService {
  private readonly logger = new Logger(BillingCatalogService.name);

  isValidSelfServicePlan(planId: string): boolean {
    return VALID_SELF_SERVICE_PLAN_IDS.has(planId);
  }

  /**
   * Maps planId + cycle -> Stripe price ID, read exclusively from server-side
   * STRIPE_PRICE_* environment variables so prices cannot be spoofed by clients.
   */
  getPriceId(planId: string, cycle: 'monthly' | 'annual'): string | null {
    const key = `STRIPE_PRICE_${planId.toUpperCase()}_${cycle.toUpperCase()}`;
    return process.env[key] || null;
  }

  private buildPlanEntry(cat: (typeof PLANS_CATALOGUE)[number], live?: LivePlanPrices) {
    const isFixedZero = cat.isFree || cat.isContactSales;
    const monthlyPrice = isFixedZero ? 0 : (live?.monthly ?? cat.fallbackMonthlyPrice ?? 0);
    const annualTotal = isFixedZero ? 0 : (live?.annual ?? cat.fallbackAnnualPrice ?? 0);
    const annualPrice = isFixedZero ? 0 : Math.round((annualTotal / 12) * 100) / 100;
    const annualSaving = isFixedZero ? null : 'save £' + Math.round(monthlyPrice * 12 - annualTotal);

    return {
      id: cat.id,
      name: cat.name,
      segment: cat.segment,
      monthlyPrice,
      annualPrice,
      annualTotal,
      annualSaving,
      stripePriceIdMonthly:
        live?.monthlyPriceId ?? (isFixedZero ? null : this.getPriceId(cat.id, 'monthly')),
      stripePriceIdAnnual:
        live?.annualPriceId ?? (isFixedZero ? null : this.getPriceId(cat.id, 'annual')),
      features: cat.features,
      isPopular: cat.isPopular,
      isDark: cat.isDark,
      isContactSales: cat.isContactSales,
      isFree: cat.isFree,
      fitChecksQuota: cat.fitChecksQuota,
      fitChecksOverageRate: cat.fitChecksOverageRate,
    };
  }

  async getPlans(stripe: Stripe | null) {
    if (_plansCache && Date.now() - _plansCacheTime < 5 * 60 * 1000) {
      return _plansCache;
    }

    const cacheAndReturn = (plans: any[]) => {
      _plansCache = plans;
      _plansCacheTime = Date.now();
      return plans;
    };

    if (!stripe) {
      return cacheAndReturn(PLANS_CATALOGUE.map((cat) => this.buildPlanEntry(cat)));
    }

    try {
      const priceList = await stripe.prices.list({
        active: true,
        expand: ['data.product'],
        limit: 100,
      });

      const priceMap: Record<string, LivePlanPrices> = {};
      for (const price of priceList.data) {
        const product = price.product;
        if (typeof product !== 'object' || product === null || 'deleted' in product) {
          continue;
        }
        const planId = (product as Stripe.Product).metadata?.proptii_plan_id;
        if (!planId) continue;

        const cycle: 'monthly' | 'annual' =
          (price.metadata?.cycle as 'monthly' | 'annual') ??
          (price.recurring?.interval === 'year' ? 'annual' : 'monthly');
        const amount = Math.round(((price.unit_amount ?? 0) / 100) * 100) / 100;

        if (!priceMap[planId]) priceMap[planId] = {};
        if (cycle === 'monthly') {
          priceMap[planId].monthly = amount;
          priceMap[planId].monthlyPriceId = price.id;
        } else {
          priceMap[planId].annual = amount;
          priceMap[planId].annualPriceId = price.id;
        }
      }

      return cacheAndReturn(PLANS_CATALOGUE.map((cat) => this.buildPlanEntry(cat, priceMap[cat.id])));
    } catch (err: any) {
      this.logger.error(
        `[BillingCatalogService] getPlans() Stripe call failed: ${err?.message ?? err}. Falling back to static data.`,
      );
      return cacheAndReturn(PLANS_CATALOGUE.map((cat) => this.buildPlanEntry(cat)));
    }
  }
}
