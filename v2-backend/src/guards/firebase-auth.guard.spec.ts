import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { FirebaseAuthGuard, OptionalFirebaseAuthGuard } from './firebase-auth.guard';

function makeContext(headers: Record<string, string> = {}) {
  const request: any = {
    headers,
    query: {},
    params: {},
    originalUrl: '/api/insights/portfolio-summary',
  };
  return {
    request,
    ctx: {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as any,
  };
}

describe('FirebaseAuthGuard & OptionalFirebaseAuthGuard mock-token security', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('rejects mock tokens in production for both FirebaseAuthGuard and OptionalFirebaseAuthGuard', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_DEV_MOCK_AUTH;

    const strictGuard = new FirebaseAuthGuard();
    const { ctx: strictCtx } = makeContext({ authorization: 'Bearer mock-landlord-1' });
    await expect(strictGuard.canActivate(strictCtx)).rejects.toThrow(UnauthorizedException);

    const optGuard = new OptionalFirebaseAuthGuard();
    const { ctx: optCtx, request: optReq } = makeContext({ authorization: 'Bearer mock-landlord-1' });
    await expect(optGuard.canActivate(optCtx)).resolves.toBe(true);
    expect(optReq.user).toEqual({ uid: 'guest', role: 'guest' });
  });

  it('rejects mock tokens when RENDER_EXTERNAL_URL is set even if ALLOW_DEV_MOCK_AUTH=true', async () => {
    process.env.NODE_ENV = 'development';
    process.env.RENDER_EXTERNAL_URL = 'https://proptii-v2.onrender.com';
    process.env.ALLOW_DEV_MOCK_AUTH = 'true';

    const optGuard = new OptionalFirebaseAuthGuard();
    const { ctx, request } = makeContext({ authorization: 'Bearer mock_agent_99' });
    await optGuard.canActivate(ctx);
    expect(request.user).toEqual({ uid: 'guest', role: 'guest' });
  });

  it('allows mock tokens only in test/explicit local dev mode', async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.RENDER_EXTERNAL_URL;

    const optGuard = new OptionalFirebaseAuthGuard();
    const { ctx, request } = makeContext({ authorization: 'Bearer mock-landlord-42' });
    await optGuard.canActivate(ctx);
    expect(request.user).toMatchObject({ uid: 'landlord-42', role: 'landlord' });
  });

  it('rejects bearer tokens passed via URL query string (?token= or ?authorization=)', async () => {
    const strictGuard = new FirebaseAuthGuard();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {},
          query: { token: 'some-jwt-in-url', authorization: 'Bearer another-jwt' },
          originalUrl: '/api/alerts/events',
        }),
      }),
    } as any;

    await expect(strictGuard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });
});
