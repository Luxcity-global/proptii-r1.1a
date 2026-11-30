import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';

const DEFAULT_STAFF_DOMAINS = ['proptii.com', 'proptii.co', 'theluxcity.co.uk'];

/**
 * Staff-only gate for the internal admin dashboard.
 * Additive — not used by any existing product routes.
 *
 * Allow:
 *  - emails listed in ADMIN_EMAILS (comma-separated)
 *  - emails on ADMIN_EMAIL_DOMAINS (default: proptii.com, proptii.co, theluxcity.co.uk)
 *  - local mock tokens when NODE_ENV !== production AND ADMIN_ALLOW_DEV !== 'false'
 */
export function isStaffEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase().trim();
  if (!lower.includes('@')) return false;

  const extraRaw = `${process.env.ADMIN_EMAILS || ''},${process.env.ADMIN_EMAIL || ''}`;
  const extra = extraRaw
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (extra.includes(lower)) return true;

  const domain = lower.split('@')[1];
  const domains = (process.env.ADMIN_EMAIL_DOMAINS || DEFAULT_STAFF_DOMAINS.join(','))
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (domain && domains.includes(domain)) return true;

  const isProd = process.env.NODE_ENV === 'production' || !!process.env.RENDER_EXTERNAL_URL;
  if (!isProd && process.env.ADMIN_ALLOW_DEV !== 'false') {
    if (lower.endsWith('@test.proptii.co')) return true;
  }

  return false;
}

/**
 * Unified admin / staff authorization check used by AdminGuard and inline helpers.
 * - Requires verified email in production (prevents unverified account takeover)
 * - Requires email in ADMIN_EMAILS / ADMIN_EMAIL / approved staff domains
 * - Rejects unverified custom claims or role spoofing on non-staff emails
 */
export function hasVerifiedAdminAccess(user: any): boolean {
  if (!user) return false;
  const isProd = process.env.NODE_ENV === 'production' || !!process.env.RENDER_EXTERNAL_URL;
  if (isProd && user.email_verified !== true) {
    return false;
  }
  return isStaffEmail(user.email);
}

export function assertAdminAccess(user: any, message = 'Access denied: Administrative privileges required.'): void {
  const isProd = process.env.NODE_ENV === 'production' || !!process.env.RENDER_EXTERNAL_URL;
  if (isProd && user && user.email_verified !== true) {
    throw new ForbiddenException('Staff email address must be verified');
  }
  if (!hasVerifiedAdminAccess(user)) {
    throw new ForbiddenException(message);
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    assertAdminAccess(request?.user, 'Staff access only');
    return true;
  }
}
