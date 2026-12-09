export type ComplianceExpiryStatus = 'valid' | 'expiring-soon' | 'expired';

export interface ComplianceExpiryResult {
  status: ComplianceExpiryStatus;
  plainLabel: 'Up to Date' | 'Expiring Soon' | 'Expired — Needs Renewal';
  daysRemaining: number | null;
}

const MS_PER_DAY = 86_400_000;

/**
 * Compares a compliance certificate expiry date against today's UTC calendar day
 * so status badges and expiry labels never contradict each other.
 */
export function compareExpiryUtc(
  expiryDate?: Date | string | number | null,
  warningWindowDays = 30,
  referenceDate: Date = new Date(),
): ComplianceExpiryResult {
  if (expiryDate === undefined || expiryDate === null || expiryDate === '') {
    return { status: 'valid', plainLabel: 'Up to Date', daysRemaining: null };
  }

  const parsed = expiryDate instanceof Date ? expiryDate : new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) {
    return { status: 'valid', plainLabel: 'Up to Date', daysRemaining: null };
  }

  const expiryUtcDay = Date.UTC(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
  );
  const todayUtcDay = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate(),
  );
  const daysRemaining = Math.round((expiryUtcDay - todayUtcDay) / MS_PER_DAY);

  if (daysRemaining < 0) {
    return {
      status: 'expired',
      plainLabel: 'Expired — Needs Renewal',
      daysRemaining,
    };
  }
  if (daysRemaining <= warningWindowDays) {
    return {
      status: 'expiring-soon',
      plainLabel: 'Expiring Soon',
      daysRemaining,
    };
  }
  return {
    status: 'valid',
    plainLabel: 'Up to Date',
    daysRemaining,
  };
}
