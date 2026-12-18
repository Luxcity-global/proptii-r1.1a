/**
 * User-facing date entry format: D/M/Y (day/month/year).
 * Wire/storage format remains ISO YYYY-MM-DD for HTML/API compatibility.
 */

export const DATE_INPUT_PLACEHOLDER = 'D/M/Y';

/** Format ISO `YYYY-MM-DD` (or Date) as `D/M/Y` for display/editing. */
export function formatIsoToDmy(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidYmd(year, month, day)) return '';
  return `${day}/${month}/${year}`;
}

/**
 * Parse a user-entered date into ISO `YYYY-MM-DD`.
 * Accepts D/M/Y, DD/MM/YYYY, and separators `/` `.` `-`.
 * Also accepts ISO `YYYY-MM-DD` for paste/compat.
 */
export function parseDmyToIso(input: string | null | undefined): string | null {
  if (input == null) return null;
  const s = String(input).trim();
  if (!s) return null;

  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidYmd(year, month, day)) return null;
    return toIso(year, month, day);
  }

  const dmyMatch = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (!dmyMatch) return null;

  const day = Number(dmyMatch[1]);
  const month = Number(dmyMatch[2]);
  let year = Number(dmyMatch[3]);
  if (year < 100) year += 2000;

  if (!isValidYmd(year, month, day)) return null;
  return toIso(year, month, day);
}

/** True when the string is a valid D/M/Y or ISO calendar date. */
export function isValidDateInput(input: string | null | undefined): boolean {
  return parseDmyToIso(input) != null;
}

/** Convert ISO or D/M/Y string to local Date at noon (avoids TZ day-shift). */
export function fromIsoDate(value: string | null | undefined): Date | null {
  const iso = parseDmyToIso(value);
  if (!iso) return null;
  const [y, mo, d] = iso.split('-').map(Number);
  return new Date(y, mo - 1, d, 12, 0, 0);
}

export function toIsoDate(d: Date): string {
  return toIso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return false;
  if (year < 1000 || year > 9999) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
}
