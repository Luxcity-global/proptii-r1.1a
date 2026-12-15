import { describe, expect, it } from 'vitest';
import { compareExpiryUtc } from '../complianceExpiry';

describe('compareExpiryUtc', () => {
  const ref = new Date('2026-12-09T10:00:00Z');

  it('marks past UTC dates as expired', () => {
    const result = compareExpiryUtc('2026-11-26', 30, ref);
    expect(result.status).toBe('expired');
    expect(result.plainLabel).toBe('Expired - Needs Renewal');
    expect(result.daysRemaining).toBe(-13);
  });

  it('marks dates within the 30-day UTC window as expiring-soon', () => {
    const result = compareExpiryUtc('2026-12-25', 30, ref);
    expect(result.status).toBe('expiring-soon');
    expect(result.plainLabel).toBe('Expiring Soon');
    expect(result.daysRemaining).toBe(16);
  });

  it('marks dates beyond the 30-day UTC window as valid', () => {
    const result = compareExpiryUtc('2027-06-01', 30, ref);
    expect(result.status).toBe('valid');
    expect(result.plainLabel).toBe('Up to Date');
    expect(result.daysRemaining).toBeGreaterThan(30);
  });
});
