import { describe, it, expect, afterEach } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { AdminGuard, assertAdminAccess, hasVerifiedAdminAccess } from './admin.guard';

function makeContext(user: any): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('AdminGuard unified staff access check', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origAdminEmails = process.env.ADMIN_EMAILS;

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    process.env.ADMIN_EMAILS = origAdminEmails;
  });

  it('allows verified allowlisted staff emails in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.ADMIN_EMAILS = 'ops@partner.org';
    const guard = new AdminGuard();

    expect(
      guard.canActivate(makeContext({ uid: 's1', email: 'staff@proptii.co', email_verified: true })),
    ).toBe(true);
    expect(
      guard.canActivate(makeContext({ uid: 's2', email: 'ops@partner.org', email_verified: true })),
    ).toBe(true);
  });

  it('blocks unverified staff emails and spoofed role: admin non-staff emails in production', () => {
    process.env.NODE_ENV = 'production';
    const guard = new AdminGuard();

    expect(() =>
      guard.canActivate(makeContext({ uid: 'u1', email: 'staff@proptii.co', email_verified: false })),
    ).toThrow(ForbiddenException);

    // Even if Firestore or a token had role='admin', non-staff emails must be rejected
    expect(() =>
      guard.canActivate(
        makeContext({ uid: 'u2', email: 'attacker@gmail.com', role: 'admin', admin: true, email_verified: true }),
      ),
    ).toThrow(ForbiddenException);

    expect(hasVerifiedAdminAccess({ email: 'attacker@gmail.com', role: 'admin', email_verified: true })).toBe(false);
    expect(() => assertAdminAccess(undefined)).toThrow(ForbiddenException);
  });
});
