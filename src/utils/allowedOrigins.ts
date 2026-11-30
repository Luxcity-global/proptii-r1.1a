const STATIC_TRUSTED_ORIGINS = [
  'https://proptii.co',
  'https://www.proptii.co',
  'https://proptii-frontend.onrender.com',
  'https://proptii-r1-1a-5347.onrender.com',
];

function parseEnvOrigins(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.startsWith('https://') || o.startsWith('http://'))
    .filter((o) => !o.includes('*'));
}

export function getTrustedOrigins(extraEnvRaw?: string): Set<string> {
  const origins = new Set<string>(STATIC_TRUSTED_ORIGINS);
  if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
    origins.add(window.location.origin);
  }
  const envRaw =
    extraEnvRaw ??
    ((typeof import.meta !== 'undefined' ? (import.meta as any)?.env?.VITE_ALLOWED_AUTH_ORIGINS : undefined) as
      | string
      | undefined);
  for (const origin of parseEnvOrigins(envRaw)) {
    origins.add(origin);
  }
  return origins;
}

export function isTrustedOrigin(origin: string, extraEnvRaw?: string): boolean {
  if (!origin || origin === 'null') return false;
  if (getTrustedOrigins(extraEnvRaw).has(origin)) {
    return true;
  }
  const isDev = typeof import.meta !== 'undefined' && Boolean((import.meta as any)?.env?.DEV);
  if (isDev && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    return true;
  }
  return false;
}

export function resolveParentTargetOrigin(): string {
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      const refOrigin = new URL(document.referrer).origin;
      if (isTrustedOrigin(refOrigin)) {
        return refOrigin;
      }
    } catch {
      // Fall through to window.location.origin
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
    return window.location.origin;
  }
  return 'https://proptii.co';
}
