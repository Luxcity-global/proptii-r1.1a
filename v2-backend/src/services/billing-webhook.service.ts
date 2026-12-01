import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import * as admin from 'firebase-admin';
import Stripe from 'stripe';
import { BillingEntitlementService } from './billing-entitlement.service';

/** Verifies, deduplicates, and dispatches incoming Stripe webhook events. */
@Injectable()
export class BillingWebhookService {
  private readonly logger = new Logger(BillingWebhookService.name);

  constructor(
    @Optional()
    private readonly entitlement: BillingEntitlementService = new BillingEntitlementService(),
  ) {}

  private get db(): admin.firestore.Firestore | null {
    if (!admin.apps.length) return null;
    try {
      return admin.firestore();
    } catch {
      return null;
    }
  }

  async handleWebhook(
    rawBody: Buffer,
    signature: string,
    stripe: Stripe | null,
  ): Promise<{ received: boolean }> {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret || !signature) {
      this.logger.error('[Webhook] STRIPE_WEBHOOK_SECRET or stripe-signature header is missing');
      throw new BadRequestException('Webhook signature and secret configuration are required');
    }
    if (!stripe) {
      this.logger.error('[Webhook] Stripe client is not configured');
      throw new BadRequestException('Stripe webhook processor unavailable');
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch (err: any) {
      this.logger.error(`[Webhook] Signature verification failed: ${err?.message}`);
      throw new BadRequestException('Webhook signature verification failed');
    }

    if (await this.isEventProcessed(event.id)) {
      this.logger.log(`[Webhook] Skipping already-processed event ${event.id}`);
      return { received: true };
    }

    await this.dispatchWebhookEvent(event, stripe);
    await this.markEventProcessed(event.id);
    return { received: true };
  }

  private async dispatchWebhookEvent(event: Stripe.Event, stripe: Stripe): Promise<void> {
    switch (event.type) {
      case 'checkout.session.completed':
        await this.onCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case 'invoice.payment_succeeded':
        await this.onInvoicePaymentSucceeded(event.data.object as Stripe.Invoice, stripe);
        break;
      case 'invoice.payment_failed':
        await this.onInvoicePaymentFailed(event.data.object as Stripe.Invoice, stripe);
        break;
      case 'customer.subscription.updated':
        await this.onSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case 'customer.subscription.deleted':
        await this.onSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      default:
        this.logger.log(`[Webhook] Unhandled event type: ${event.type}`);
    }
  }

  private async onCheckoutSessionCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const userId = session.client_reference_id;
    if (!userId) {
      this.logger.warn('[Webhook] checkout.session.completed: no client_reference_id');
      return;
    }
    const planId = session.metadata?.planId || 'renter_pro';
    const cycle = session.metadata?.cycle || 'monthly';
    await this.entitlement.grantSubscription(userId, planId, cycle, {
      stripeCustomerId: typeof session.customer === 'string' ? session.customer : (session.customer as any)?.id,
      stripeSubscriptionId:
        typeof session.subscription === 'string' ? session.subscription : (session.subscription as any)?.id,
      status: 'active',
    });
    this.logger.log(`[Webhook] checkout.session.completed -> granted ${planId} to ${userId}`);
  }

  private subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
    const subscription = (invoice as { subscription?: string | { id?: string } }).subscription;
    const subId = typeof subscription === 'string' ? subscription : subscription?.id;
    return subId || null;
  }

  private async onInvoicePaymentSucceeded(invoice: Stripe.Invoice, stripe: Stripe): Promise<void> {
    const subId = this.subscriptionIdFromInvoice(invoice);
    if (!subId) return;
    const sub = await stripe.subscriptions.retrieve(subId);
    const userId = sub.metadata?.userId;
    if (!userId) return;
    const periodEnd = (sub as { current_period_end?: number }).current_period_end;
    await this.entitlement.updateSubscriptionStatus(userId, {
      status: 'active',
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000).toISOString() : undefined,
    });
    this.logger.log(`[Webhook] invoice.payment_succeeded -> renewed ${userId}`);
  }

  private async onInvoicePaymentFailed(invoice: Stripe.Invoice, stripe: Stripe): Promise<void> {
    const subId = this.subscriptionIdFromInvoice(invoice);
    if (!subId) return;
    const sub = await stripe.subscriptions.retrieve(subId);
    const userId = sub.metadata?.userId;
    if (!userId) return;
    await this.entitlement.updateSubscriptionStatus(userId, { status: 'past_due' });
    this.logger.warn(`[Webhook] invoice.payment_failed -> marked ${userId} past_due`);
  }

  private async onSubscriptionUpdated(sub: Stripe.Subscription): Promise<void> {
    const userId = sub.metadata?.userId;
    if (!userId) return;
    const planId = sub.items.data[0]?.price?.metadata?.planId || sub.metadata?.planId;
    await this.entitlement.updateSubscriptionStatus(userId, {
      status: sub.status as any,
      currentPeriodEnd: new Date(((sub as { current_period_end?: number }).current_period_end || 0) * 1000).toISOString(),
      trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
      ...(planId ? { planId } : {}),
    });
  }

  private async onSubscriptionDeleted(sub: Stripe.Subscription): Promise<void> {
    const userId = sub.metadata?.userId;
    if (!userId) return;
    await this.entitlement.updateSubscriptionStatus(userId, { status: 'canceled', planId: 'free' });
    this.logger.log(`[Webhook] customer.subscription.deleted -> revoked access for ${userId}`);
  }

  private async isEventProcessed(eventId: string): Promise<boolean> {
    const db = this.db;
    if (!db) return false;
    const doc = await db.collection('processedStripeEvents').doc(eventId).get();
    return doc.exists;
  }

  private async markEventProcessed(eventId: string): Promise<void> {
    const db = this.db;
    if (!db) return;
    await db.collection('processedStripeEvents').doc(eventId).set({
      processedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
}
