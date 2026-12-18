declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
    fbq?: FacebookPixelApi;
    _fbq?: FacebookPixelApi;
  }
}

type FacebookPixelApi = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  loaded: boolean;
  version: string;
  push: (...args: unknown[]) => void;
};

const GA_MEASUREMENT_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
/** Public Meta Pixel ID (not a secret). Overridable via env for non-prod. */
const META_PIXEL_ID =
  (import.meta.env.VITE_META_PIXEL_ID as string | undefined)?.trim() || '1135403189293395';

export const ANALYTICS_CONSENT_KEY = 'proptii_consent_analytics';

let gtagLoadPromise: Promise<boolean> | null = null;
let metaPixelLoadPromise: Promise<boolean> | null = null;

const hasMeasurementId = (): boolean =>
  typeof GA_MEASUREMENT_ID === 'string' && GA_MEASUREMENT_ID.trim().length > 0;

const hasMetaPixelId = (): boolean => META_PIXEL_ID.length > 0;

export const hasAnalyticsConsent = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(ANALYTICS_CONSENT_KEY) === 'granted';
  } catch {
    return false;
  }
};

/** GA4 only — requires cookie-notice consent. */
export const isGoogleAnalyticsEnabled = (): boolean =>
  typeof window !== 'undefined' && hasMeasurementId() && hasAnalyticsConsent();

/** Meta Pixel loads for ad conversion measurement without consent. */
export const isMetaPixelEnabled = (): boolean =>
  typeof window !== 'undefined' && hasMetaPixelId();

/** True when any page-view destination is active (Meta always; GA if consented). */
export const isAnalyticsEnabled = (): boolean =>
  isMetaPixelEnabled() || isGoogleAnalyticsEnabled();

const ensureGtagStub = () => {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
};

/** Loads gtag.js once after analytics consent is granted. */
export const loadGoogleAnalytics = (): Promise<boolean> => {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (!hasMeasurementId() || !hasAnalyticsConsent()) return Promise.resolve(false);

  if (typeof window.gtag === 'function' && document.getElementById('proptii-ga4-script')) {
    return Promise.resolve(true);
  }

  if (gtagLoadPromise) return gtagLoadPromise;

  gtagLoadPromise = new Promise((resolve) => {
    ensureGtagStub();
    window.gtag?.('js', new Date());
    window.gtag?.('config', GA_MEASUREMENT_ID, { send_page_view: false });

    if (document.getElementById('proptii-ga4-script')) {
      resolve(true);
      return;
    }

    const script = document.createElement('script');
    script.id = 'proptii-ga4-script';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID!)}`;
    script.onload = () => resolve(true);
    script.onerror = () => {
      gtagLoadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return gtagLoadPromise;
};

const ensureFbqStub = () => {
  if (typeof window === 'undefined') return;
  if (window.fbq) return;

  const fbq = function (...args: unknown[]) {
    const api = fbq as FacebookPixelApi;
    if (api.callMethod) {
      api.callMethod(...args);
    } else {
      api.queue.push(args);
    }
  } as FacebookPixelApi;

  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
};

/** Loads Meta Pixel on boot (no consent gate — used for Meta Ads conversion tracking). */
export const loadMetaPixel = (): Promise<boolean> => {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (!hasMetaPixelId()) return Promise.resolve(false);

  if (typeof window.fbq === 'function' && document.getElementById('proptii-meta-pixel-script')) {
    return Promise.resolve(true);
  }

  if (metaPixelLoadPromise) return metaPixelLoadPromise;

  metaPixelLoadPromise = new Promise((resolve) => {
    ensureFbqStub();
    // PageView is sent via trackPageView so SPA navigations stay accurate (no double-fire on boot).
    window.fbq?.('init', META_PIXEL_ID);

    if (document.getElementById('proptii-meta-pixel-script')) {
      resolve(true);
      return;
    }

    const script = document.createElement('script');
    script.id = 'proptii-meta-pixel-script';
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    script.onload = () => resolve(true);
    script.onerror = () => {
      metaPixelLoadPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return metaPixelLoadPromise;
};

/** Call once on app boot — Meta always; GA if the user already consented. */
export const initAnalytics = async (): Promise<boolean> => {
  const [metaOk, gaOk] = await Promise.all([loadMetaPixel(), loadGoogleAnalytics()]);
  return metaOk || gaOk;
};

export const grantAnalyticsConsent = async (): Promise<void> => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ANALYTICS_CONSENT_KEY, 'granted');
  } catch {
    /* ignore */
  }
  await loadGoogleAnalytics();
};

export const denyAnalyticsConsent = (): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ANALYTICS_CONSENT_KEY, 'denied');
  } catch {
    /* ignore */
  }
};

const safeGtag = (...args: unknown[]) => {
  if (!isGoogleAnalyticsEnabled()) return;
  if (typeof window.gtag !== 'function') return;
  window.gtag(...args);
};

const safeFbq = (...args: unknown[]) => {
  if (!isMetaPixelEnabled()) return;
  if (typeof window.fbq !== 'function') return;
  window.fbq(...args);
};

export const trackPageView = (path: string, title?: string) => {
  const pageTitle = title || (typeof document !== 'undefined' ? document.title : undefined);
  const locationHref = typeof window !== 'undefined' ? window.location.href : undefined;

  safeGtag('event', 'page_view', {
    page_path: path,
    page_title: pageTitle,
    page_location: locationHref,
  });

  // SPA navigations: Meta only auto-fires PageView on initial load.
  safeFbq('track', 'PageView');
};

export const trackEvent = (eventName: string, params?: Record<string, unknown>) => {
  if (!isGoogleAnalyticsEnabled()) return;
  safeGtag('event', eventName, params || {});
};

export const setUserIdentity = (userId: string | null | undefined, anonymousId: string | null | undefined) => {
  if (!isGoogleAnalyticsEnabled()) return;

  const cleanUserId = userId || undefined;
  const cleanAnonId = anonymousId || undefined;

  if (cleanUserId) {
    safeGtag('config', GA_MEASUREMENT_ID, {
      user_id: cleanUserId,
    });
  }

  safeGtag('set', 'user_properties', {
    proptii_anonymous_id: cleanAnonId,
    auth_state: cleanUserId ? 'authenticated' : 'anonymous',
  });
};
