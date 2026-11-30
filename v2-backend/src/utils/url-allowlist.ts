const STATIC_APPROVED_HOSTS = new Set([
  'proptii.co',
  'www.proptii.co',
  'proptii.com',
  'www.proptii.com',
  'proptii-frontend.onrender.com',
  'proptii-frontend-staging.onrender.com',
  'proptii-frontend-pweq.onrender.com',
]);

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

function approvedHostSet(): Set<string> {
  const hosts = new Set(STATIC_APPROVED_HOSTS);
  const envUrls = [
    process.env.FRONTEND_URL,
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
  ];
  for (const raw of envUrls) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname) hosts.add(parsed.hostname.toLowerCase());
    } catch {
      // Ignore malformed env entries
    }
  }
  return hosts;
}

/**
 * Verifies a redirect or email-CTA URL belongs strictly to an approved Proptii domain.
 * Prevents prefix bypasses like `https://proptii.co.evil.com` or `javascript:` URIs.
 */
export function isApprovedProptiiUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (LOCAL_HOSTS.has(host)) {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    if (parsed.protocol !== 'https:') return false;
    return approvedHostSet().has(host);
  } catch {
    return false;
  }
}
