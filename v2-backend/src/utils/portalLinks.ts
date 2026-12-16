/**
 * Resolves the frontend portal base path for a given platform role so email CTAs
 * and deep links send agents to `/agent`, landlords to `/landlord`, and tenants
 * to `/dashboard`.
 */
export function portalBasePathForRole(role?: string | null): '/agent' | '/landlord' | '/homeowner' | '/dashboard' {
  const normalized = String(role || '').trim().toLowerCase();
  if (normalized === 'agent') return '/agent';
  if (normalized === 'landlord') return '/landlord';
  if (normalized === 'homeowner') return '/homeowner';
  return '/dashboard';
}

export function portalUrl(
  role?: string | null,
  subpath = '',
  frontendUrl = process.env.FRONTEND_URL || 'https://proptii.co',
): string {
  const base = String(frontendUrl || 'https://proptii.co').replace(/\/+$/, '');
  const prefix = portalBasePathForRole(role);
  const cleanSubpath = subpath ? (subpath.startsWith('/') ? subpath : `/${subpath}`) : '';
  return `${base}${prefix}${cleanSubpath}`;
}
