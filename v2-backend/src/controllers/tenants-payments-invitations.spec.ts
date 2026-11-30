import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TenantsController } from './tenants.controller';
import { PaymentsController } from './payments.controller';
import { TenantInvitationsController } from './tenant-invitations.controller';
import { NotFoundException, HttpException, HttpStatus } from '@nestjs/common';
import * as admin from 'firebase-admin';

describe('Section 4, 5 & 6: Tenants, Payments & Tenant Invitations Endpoints', () => {
  describe('PaymentsController', () => {
    let controller: PaymentsController;
    let tenantsService: any;

    beforeEach(() => {
      tenantsService = {
        saveBulkPayments: vi.fn(),
        getTenantPayments: vi.fn(),
        getPaymentPeriod: vi.fn(),
        updatePaymentStatus: vi.fn(),
      };
      controller = new PaymentsController(tenantsService);
    });

    it('[POST /payments/bulk] saves batch payment schedules', async () => {
      const writes = [{ id: 'p-1', amount: 1200 }, { id: 'p-2', amount: 1200 }];
      const req = { user: { uid: 'landlord-1', role: 'landlord' } };
      tenantsService.saveBulkPayments.mockResolvedValue({ success: true, count: 2 });

      const res = await controller.saveBulkPayments({ writes }, req);
      expect(tenantsService.saveBulkPayments).toHaveBeenCalledWith(writes, req.user);
      expect(res.success).toBe(true);
    });

    it('[GET /payments/tenant/:tenantId] retrieves all payment schedules for a tenant', async () => {
      const req = { user: { uid: 'landlord-1', role: 'landlord' } };
      tenantsService.getTenantPayments.mockResolvedValue({ success: true, payments: [{ id: 'p-1' }] });
      const res = await controller.getTenantPayments('tenant-100', req);
      expect(tenantsService.getTenantPayments).toHaveBeenCalledWith('tenant-100', req.user);
      expect(res.payments).toHaveLength(1);
    });

    it('[GET /payments/:id] returns single payment period or throws 404', async () => {
      const req = { user: { uid: 'landlord-1', role: 'landlord' } };
      tenantsService.getPaymentPeriod.mockResolvedValueOnce({ id: 'p-1', amount: 1500 });
      const found = await controller.getPaymentPeriod('p-1', req);
      expect(found).toEqual({ success: true, period: { id: 'p-1', amount: 1500 } });

      tenantsService.getPaymentPeriod.mockResolvedValueOnce(null);
      await expect(controller.getPaymentPeriod('missing-p', req)).rejects.toThrow(NotFoundException);
    });

    it('[PUT /payments/:id/status] updates payment status with notes and options', async () => {
      const req = { user: { uid: 'landlord-1', role: 'landlord' } };
      tenantsService.updatePaymentStatus.mockResolvedValue({ success: true });

      const res1 = await controller.updatePaymentStatus('p-1', {
        status: 'paid',
        options: { notes: 'Paid via bank transfer' },
      }, req);
      expect(tenantsService.updatePaymentStatus).toHaveBeenCalledWith('p-1', 'paid', 'Paid via bank transfer', req.user);
      expect(res1.success).toBe(true);

      const res2 = await controller.updatePaymentStatus('p-2', {
        status: 'paid',
        options: { paidAt: '2026-09-30T10:00:00Z', notes: 'Instant checkout' },
      }, req);
      expect(res2.success).toBe(true);
    });
  });

  describe('TenantInvitationsController', () => {
    let controller: TenantInvitationsController;
    let mockSet: any;
    let mockGet: any;

    beforeEach(() => {
      mockSet = vi.fn().mockResolvedValue(undefined);
      mockGet = vi.fn().mockResolvedValue({
        docs: [
          {
            id: 'inv_123',
            data: () => ({ email: 'tenant@test.com', status: 'pending', landlordId: 'll-1' }),
          },
        ],
      });

      const mockCol = {
        doc: vi.fn().mockReturnValue({ set: mockSet }),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnValue({ get: mockGet }),
      };

      vi.spyOn(admin, 'apps', 'get').mockReturnValue([{ name: 'test-app' }] as any);
      const firestoreMock: any = vi.fn().mockReturnValue({
        collection: vi.fn().mockReturnValue(mockCol),
      });
      firestoreMock.FieldValue = { serverTimestamp: () => 'timestamp' };
      vi.spyOn(admin, 'firestore').mockImplementation(firestoreMock);
      (admin.firestore as any).FieldValue = { serverTimestamp: () => 'timestamp' };

      controller = new TenantInvitationsController();
    });

    it('[POST /tenant-invitations] creates and records a tenant invitation in Firestore with a token, hash, and 7-day cap', async () => {
      const req = { user: { uid: 'landlord-1', email: 'll@proptii.co', name: 'John Landlord' } };
      const body = { tenantEmail: 'invited@tenant.com', propertyId: 'prop-1', propertyAddress: '10 High St' };

      const res = await controller.createInvitation(req, body);
      expect(res.success).toBe(true);
      expect(res.id).toMatch(/^inv_/);
      expect(res.token).toBeDefined();
      expect(typeof res.token).toBe('string');
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantEmail: 'invited@tenant.com',
          propertyId: 'prop-1',
          propertyAddress: '10 High St',
          landlordId: 'landlord-1',
          landlordEmail: 'll@proptii.co',
          landlordName: 'John Landlord',
          status: 'pending',
          token: expect.any(String),
          tokenHash: expect.any(String),
          expiresAt: expect.any(String),
        }),
      );

      // Verify expiresAt is capped at maximum 7 days in future
      const expiresMs = new Date(res.invitation.expiresAt).getTime();
      const maxAllowed = Date.now() + 7 * 24 * 60 * 60 * 1000 + 5000;
      expect(expiresMs).toBeLessThanOrEqual(maxAllowed);
    });

    it('[POST /tenant-invitations] rate limits invitation creation to 10 per hour per landlord (429 Too Many Requests)', async () => {
      const req = { user: { uid: 'landlord-rate-test', email: 'spam@proptii.co', name: 'Spam Landlord' } };
      const body = { tenantEmail: 'test@tenant.com', propertyId: 'prop-1', propertyAddress: '10 High St' };

      // Dispatch 10 invites within 1 hour
      for (let i = 0; i < 10; i++) {
        const res = await controller.createInvitation(req, { ...body, tenantEmail: `tenant-${i}@test.com` });
        expect(res.success).toBe(true);
      }

      // 11th invite must be rejected with 429 TOO_MANY_REQUESTS
      await expect(
        controller.createInvitation(req, { ...body, tenantEmail: 'tenant-11@test.com' }),
      ).rejects.toThrow(HttpException);

      try {
        await controller.createInvitation(req, { ...body, tenantEmail: 'tenant-11@test.com' });
      } catch (err: any) {
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect(err.message.toLowerCase()).toContain('rate limit');
      }
    });

    it('[GET /tenant-invitations/validate] validates token successfully', async () => {
      mockGet.mockResolvedValueOnce({
        empty: false,
        docs: [
          {
            id: 'inv_123',
            data: () => ({
              token: 'valid_tok_123',
              status: 'pending',
              propertyId: 'prop-1',
              propertyAddress: '10 High St',
              landlordName: 'John',
              landlordEmail: 'john@test.com',
              tenantEmail: 'tenant@test.com',
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
            }),
          },
        ],
      });

      const res = await controller.validateToken('valid_tok_123');
      expect(res.valid).toBe(true);
      expect(res.invitation?.propertyAddress).toBe('10 High St');
      expect(res.invitation?.landlordName).toBe('John');
    });

    it('[GET /tenant-invitations/validate] rejects missing or expired token', async () => {
      const resMissing = await controller.validateToken();
      expect(resMissing.valid).toBe(false);
      expect(resMissing.reason).toBe('MISSING_TOKEN');

      mockGet.mockResolvedValueOnce({ empty: true, docs: [] });
      const resNotFound = await controller.validateToken('non_existent');
      expect(resNotFound.valid).toBe(false);
      expect(resNotFound.reason).toBe('NOT_FOUND');

      mockGet.mockResolvedValueOnce({
        empty: false,
        docs: [
          {
            id: 'inv_123',
            data: () => ({
              token: 'expired_tok',
              status: 'pending',
              expiresAt: new Date(Date.now() - 10000).toISOString(),
            }),
          },
        ],
      });
      const resExpired = await controller.validateToken('expired_tok');
      expect(resExpired.valid).toBe(false);
      expect(resExpired.reason).toBe('EXPIRED');
    });

    it('[POST /tenant-invitations/claim] successfully claims invitation and links account', async () => {
      mockGet.mockResolvedValueOnce({
        empty: false,
        docs: [
          {
            id: 'inv_123',
            data: () => ({
              token: 'claim_tok',
              status: 'pending',
              propertyId: 'prop-1',
              propertyAddress: '10 High St',
              landlordId: 'll-1',
              tenantEmail: 'tenant@test.com',
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
            }),
          },
        ],
      });

      // Second get for pending tenant check: empty
      mockGet.mockResolvedValueOnce({ empty: true, docs: [] });
      // Third get for conversation check: empty
      mockGet.mockResolvedValueOnce({ empty: true, docs: [] });

      const req = { user: { uid: 'tenant-uid-1', email: 'tenant@test.com', displayName: 'Jane Tenant' } };
      const res = await controller.claimInvitation(req, { token: 'claim_tok' });

      expect(res.success).toBe(true);
      expect(res.propertyId).toBe('prop-1');
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'accepted',
          acceptedByUid: 'tenant-uid-1',
        }),
        { merge: true },
      );
    });

    it('[GET /tenant-invitations] lists invitations for authenticated landlord', async () => {
      const req = { user: { uid: 'll-1' } };
      const res = await controller.getInvitations(req);
      expect(res.invitations).toHaveLength(1);
      expect(res.invitations[0].id).toBe('inv_123');
      expect(res.invitations[0].email).toBe('tenant@test.com');
    });

    it('[PUT /tenant-invitations/:id] updates invitation status to accepted or declined', async () => {
      const res = await controller.updateInvitation('inv_123', { status: 'accepted' });
      expect(res.success).toBe(true);
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'accepted',
        }),
        { merge: true },
      );
    });
  });
});
