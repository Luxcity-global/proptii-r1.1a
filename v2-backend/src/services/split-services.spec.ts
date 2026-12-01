import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { BillingCatalogService, resetBillingPlansCache } from './billing-catalog.service';
import { BillingWebhookService } from './billing-webhook.service';
import { BillingEntitlementService } from './billing-entitlement.service';
import { ReferencingFilesService } from './referencing-files.service';
import { ReferencingExtractionService } from './referencing-extraction.service';
import { ReferencingShareService } from './referencing-share.service';
import * as resendUtil from '../utils/resend';

describe('Extracted Billing & Referencing Sub-Services', () => {
  beforeEach(() => {
    resetBillingPlansCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('BillingCatalogService', () => {
    it('enforces self-service plan allowlist and builds static plans when Stripe is unconfigured', async () => {
      const catalog = new BillingCatalogService();
      expect(catalog.isValidSelfServicePlan('landlord_pro')).toBe(true);
      expect(catalog.isValidSelfServicePlan('enterprise')).toBe(false);

      vi.stubEnv('STRIPE_PRICE_STARTER_MONTHLY', 'price_starter_m');
      expect(catalog.getPriceId('starter', 'monthly')).toBe('price_starter_m');

      const plans = await catalog.getPlans(null);
      const starter = plans.find((p) => p.id === 'starter');
      expect(starter).toBeDefined();
      expect(starter?.stripePriceIdMonthly).toBe('price_starter_m');
      expect(plans.find((p) => p.id === 'explorer')?.isFree).toBe(true);
    });
  });

  describe('BillingWebhookService & BillingEntitlementService', () => {
    it('rejects missing webhook secrets or signatures', async () => {
      const entitlement = new BillingEntitlementService();
      const webhooks = new BillingWebhookService(entitlement);

      vi.stubEnv('STRIPE_WEBHOOK_SECRET', '');
      await expect(
        webhooks.handleWebhook(Buffer.from('{}'), '', {} as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('processes checkout.session.completed, grants subscription, and records idempotency', async () => {
      vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_test_123');
      const entitlement = new BillingEntitlementService();
      const grantSpy = vi.spyOn(entitlement, 'grantSubscription').mockResolvedValue(undefined);
      const webhooks = new BillingWebhookService(entitlement);

      const processedSet = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(admin, 'apps', 'get').mockReturnValue([{}] as any);
      vi.spyOn(admin, 'firestore').mockReturnValue({
        collection: () => ({
          doc: () => ({
            get: vi.fn().mockResolvedValue({ exists: false }),
            set: processedSet,
          }),
        }),
      } as any);

      const mockStripe = {
        webhooks: {
          constructEvent: vi.fn().mockReturnValue({
            id: 'evt_checkout_1',
            type: 'checkout.session.completed',
            data: {
              object: {
                client_reference_id: 'user-123',
                customer: 'cus_abc',
                subscription: 'sub_xyz',
                metadata: { planId: 'landlord_pro', cycle: 'annual' },
              },
            },
          }),
        },
      } as any;

      const res = await webhooks.handleWebhook(Buffer.from('{}'), 'sig_ok', mockStripe);
      expect(res).toEqual({ received: true });
      expect(grantSpy).toHaveBeenCalledWith('user-123', 'landlord_pro', 'annual', {
        stripeCustomerId: 'cus_abc',
        stripeSubscriptionId: 'sub_xyz',
        status: 'active',
      });
      expect(processedSet).toHaveBeenCalledTimes(1);
    });
  });

  describe('ReferencingFilesService & ReferencingExtractionService', () => {
    it('strips raw base64 payloads and blobs before persistence or public output', () => {
      const files = new ReferencingFilesService();
      const cleaned = files.stripRawBase64({
        name: 'Alice',
        proof: 'data:application/pdf;base64,JVBERi0xLjQK',
      });
      expect(cleaned).toEqual({
        name: 'Alice',
        proof: '[file removed — re-upload required]',
      });

      const strippedPublic = files.stripBlobs({ doc: 'data:image/png;base64,abc' });
      expect(strippedPublic).toEqual({ doc: '[document uploaded]' });
    });

    it('rejects empty files cleanly in ReferencingExtractionService', async () => {
      const extraction = new ReferencingExtractionService();
      const res = await extraction.extractDocumentData({ buffer: Buffer.alloc(0) } as any);
      expect(res).toEqual({ success: false, error: 'Document file is empty' });
    });
  });

  describe('ReferencingShareService', () => {
    it('escapes HTML and strips CRLF in referencing request emails', async () => {
      const share = new ReferencingShareService();
      const emailSpy = vi.spyOn(resendUtil, 'sendEmail').mockResolvedValue('email_id_1');

      const result = await share.sendReferencingRequest({
        tenantEmail: 'tenant@example.com',
        tenantName: '<script>alert(1)</script>',
        propertyAddress: '10 High St <img src=x>',
        landlordName: "Bob\r\nBcc: evil@attacker.com",
        landlordId: 'll-1',
      });

      expect(result.success).toBe(true);
      expect(emailSpy).toHaveBeenCalledTimes(1);
      const sent = emailSpy.mock.calls[0][0];
      expect(sent.subject).not.toMatch(/[\r\n]/);
      expect(sent.html).not.toContain('<script>alert(1)</script>');
      expect(sent.html).not.toContain('<img src=x>');
      expect(sent.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(sent.html).toContain('&lt;img src=x&gt;');
    });
  });
});
