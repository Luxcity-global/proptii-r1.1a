import { describe, it, expect } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import {
  isAdminCaller,
  callerUid,
  callerEmail,
  emailsInclude,
  isRecordOwnerOrParty,
  assertRecordAccess,
} from './resource-access';

describe('resource-access ownership helpers', () => {
  it('identifies admin callers safely', () => {
    expect(isAdminCaller({ uid: 'a1', admin: true })).toBe(true);
    expect(isAdminCaller({ uid: 'a2', role: 'admin' })).toBe(true);
    expect(isAdminCaller({ uid: 'u1', role: 'landlord' })).toBe(false);
    expect(isAdminCaller(null)).toBe(false);
  });

  it('normalizes caller uid and email', () => {
    expect(callerUid({ sub: 'sub-1' })).toBe('sub-1');
    expect(callerUid({ uid: 'uid-1', sub: 'sub-1' })).toBe('uid-1');
    expect(callerEmail({ email: '  Alice@Example.COM ' })).toBe('alice@example.com');
    expect(emailsInclude({ email: 'alice@example.com' }, ['bob@example.com', 'ALICE@example.com'])).toBe(true);
  });

  it('grants access to owners, parties, and signers while blocking outsiders', () => {
    const record = {
      landlordId: 'landlord-1',
      tenantEmail: 'tenant@example.com',
      auditTrail: { signerUserId: 'signer-1' },
    };

    expect(isRecordOwnerOrParty({ uid: 'landlord-1', role: 'landlord' }, record)).toBe(true);
    expect(isRecordOwnerOrParty({ uid: 't-99', email: 'TENANT@example.com' }, record)).toBe(true);
    expect(isRecordOwnerOrParty({ uid: 'signer-1' }, record)).toBe(true);
    expect(isRecordOwnerOrParty({ uid: 'admin-1', role: 'admin' }, record)).toBe(true);

    expect(isRecordOwnerOrParty({ uid: 'intruder-1', email: 'intruder@example.com', role: 'landlord' }, record)).toBe(false);
    expect(isRecordOwnerOrParty(undefined, record)).toBe(false);
    expect(isRecordOwnerOrParty({ uid: 'landlord-1' }, null)).toBe(false);
  });

  it('throws ForbiddenException when assertRecordAccess denies caller', () => {
    expect(() =>
      assertRecordAccess({ uid: 'intruder', role: 'tenant' }, { userId: 'victim' }),
    ).toThrow(ForbiddenException);

    expect(() =>
      assertRecordAccess({ uid: 'victim', role: 'tenant' }, { userId: 'victim' }),
    ).not.toThrow();
  });
});
