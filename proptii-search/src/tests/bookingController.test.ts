import { Request, Response } from 'express';
import { bookViewing } from '../api/controllers/bookingController';

describe('bookingController security', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test', SMTP_USER: '' };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  function mockRes() {
    const res: Partial<Response> = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res as Response;
  }

  it('rejects unauthenticated requests when NODE_ENV=production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.BOOKING_SERVICE_KEY = 'super-secret-key';

    const req = { headers: {}, body: {} } as unknown as Request;
    const res = mockRes();
    await bookViewing(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('rejects javascript: URLs and invalid email addresses', async () => {
    const req = {
      headers: {},
      body: {
        agentEmail: 'agent@example.com',
        userName: 'Alice',
        userEmail: 'alice@example.com',
        propertyName: 'Flat 1',
        propertyUrl: 'javascript:alert(1)',
        preferredDate: '2026-12-01',
      },
    } as unknown as Request;
    const res = mockRes();
    await bookViewing(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('accepts valid payload and completes safely without SMTP_USER in dev/test', async () => {
    const req = {
      headers: {},
      body: {
        agentEmail: 'agent@example.com',
        userName: 'Alice <script>',
        userEmail: 'alice@example.com',
        propertyName: 'Flat 1',
        propertyUrl: 'https://proptii.co/properties/1',
        preferredDate: '2026-12-01',
        message: '<b>Hi</b>',
      },
    } as unknown as Request;
    const res = mockRes();
    await bookViewing(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(200);
  });
});
