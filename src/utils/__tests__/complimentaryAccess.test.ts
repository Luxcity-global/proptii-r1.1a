import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  complimentaryPlanForRole,
  isComplimentaryAccessEmail,
} from '../complimentaryAccess';

describe('isComplimentaryAccessEmail', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_COMPLIMENTARY_EMAIL_DOMAINS', 'staff.example.co.uk');
    vi.stubEnv('VITE_COMPLIMENTARY_EMAILS', 'vip.tester@gmail.com');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('grants addresses matching configured VITE_COMPLIMENTARY_EMAIL_DOMAINS', () => {
    expect(isComplimentaryAccessEmail('alex@staff.example.co.uk')).toBe(true);
    expect(isComplimentaryAccessEmail('Alex@Staff.Example.co.uk')).toBe(true);
  });

  it('grants individually listed VITE_COMPLIMENTARY_EMAILS without opening their whole domain', () => {
    expect(isComplimentaryAccessEmail('vip.tester@gmail.com')).toBe(true);
    expect(isComplimentaryAccessEmail(' VIP.Tester@Gmail.com ')).toBe(true);
    expect(isComplimentaryAccessEmail('someone.else@gmail.com')).toBe(false);
  });

  it('rejects unconfigured domains, default hardcoded emails, and empty values', () => {
    vi.unstubAllEnvs();
    expect(isComplimentaryAccessEmail('boluoyin.work@gmail.com')).toBe(false);
    expect(isComplimentaryAccessEmail('alex@gmail.com')).toBe(false);
    expect(isComplimentaryAccessEmail('')).toBe(false);
    expect(isComplimentaryAccessEmail(null)).toBe(false);
  });
});

describe('complimentaryPlanForRole', () => {
  it('returns the highest plan per role', () => {
    expect(complimentaryPlanForRole('agent')).toBe('enterprise');
    expect(complimentaryPlanForRole('landlord')).toBe('elite');
    expect(complimentaryPlanForRole('renter')).toBe('buyer_pro');
    expect(complimentaryPlanForRole('buyer')).toBe('buyer_pro');
    expect(complimentaryPlanForRole(null)).toBe('buyer_pro');
  });
});
