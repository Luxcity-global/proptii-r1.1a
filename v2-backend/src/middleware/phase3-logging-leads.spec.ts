import { describe, it, expect, vi, afterEach } from 'vitest';
import { LoggingMiddleware } from './logging.middleware';
import { LeadsService } from '../leads/leads.service';
import * as admin from 'firebase-admin';

describe('Phase 3 logging PII redaction & LeadsService hardening', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origLeadSecret = process.env.LEAD_HMAC_SECRET;

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    if (origLeadSecret === undefined) delete process.env.LEAD_HMAC_SECRET;
    else process.env.LEAD_HMAC_SECRET = origLeadSecret;
    vi.restoreAllMocks();
  });

  it('redacts PII body fields and token query params in LoggingMiddleware', () => {
    const mw = new LoggingMiddleware();
    const logged: string[] = [];
    vi.spyOn((mw as any).logger, 'log').mockImplementation((msg: string) => logged.push(msg));

    const req: any = {
      path: '/api/users/profile',
      method: 'POST',
      originalUrl: '/api/events?token=secret-jwt-123&foo=bar',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'vitest', 'x-correlation-id': 'cid-1' },
      body: { email: 'alice@example.com', password: 'pw', safeField: 'hello' },
    };
    const res: any = {
      statusCode: 200,
      setHeader: vi.fn(),
      on: vi.fn(),
    };
    const next = vi.fn();

    mw.use(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(logged[0]).not.toContain('alice@example.com');
    expect(logged[0]).not.toContain('secret-jwt-123');
    expect(logged[0]).toContain('[REDACTED]');
    expect(logged[0]).toContain('safeField');
  });

  it('fails closed in production when LEAD_HMAC_SECRET is unset and neutralizes CSV formula injection', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.LEAD_HMAC_SECRET;
    expect(() => new LeadsService()).toThrow(/LEAD_HMAC_SECRET/);

    process.env.NODE_ENV = 'test';
    process.env.LEAD_HMAC_SECRET = 'test-secret-only';

    vi.spyOn(admin, 'firestore').mockReturnValue({
      collection: () => ({
        orderBy: () => ({
          get: async () => ({
            docs: [
              {
                id: 'lead-1',
                data: () => ({
                  name: '=cmd|"/C calc"!A0',
                  phone: '+447700900123',
                  email: '@attacker',
                  role: 'landlord',
                  propertyCount: '5',
                  timeSinks: ['Admin'],
                  adminHours: '10',
                  biggestGain: 'Speed',
                  frustration: '-1+2',
                  activated: false,
                }),
              },
            ],
          }),
        }),
      }),
    } as any);

    const leads = new LeadsService();
    const csv = await leads.exportLeadsCsv();
    expect(csv).toContain("\"'=cmd|\"\"/C calc\"\"!A0\"");
    expect(csv).toContain("\"'+447700900123\"");
    expect(csv).toContain("\"'@attacker\"");
    expect(csv).toContain("\"'-1+2\"");
  });
});
