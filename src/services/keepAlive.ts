/**
 * keepAlive.ts
 *
 * Client-side background heartbeat service that periodically pings the backend
 * (/api/health) every 4 minutes to ensure the server dyno/instance never spins down
 * in production environments (Render, Fly, Railway).
 */

import apiService from './api';
import { resolveSearchBackendUrl } from '../utils/searchBackendUrl';

const PING_INTERVAL_MS = 4 * 60 * 1000; // 4 minutes

let timerId: ReturnType<typeof setInterval> | null = null;
let visibilityHandler: (() => void) | null = null;
let lastPingAt = 0;

export function startKeepAlivePing(): void {
  if (timerId) return;

  const isVisible = () =>
    typeof document === 'undefined' || document.visibilityState === 'visible';

  const ping = async () => {
    if (!isVisible()) return;
    lastPingAt = Date.now();
    try {
      // 1. Main API Backend Keep-Alive
      await apiService.get('/health').catch(() => null);

      // 2. Search Service Keep-Alive
      const searchServiceUrl = resolveSearchBackendUrl();

      await fetch(`${searchServiceUrl.replace(/\/$/, '')}/health`, { method: 'GET', mode: 'cors' }).catch(() => null);
    } catch {
      // Ignore background keepalive failures
    }
  };

  // Immediate initial ping when visible
  void ping();

  // Recurring ping loop (only fires HTTP requests when tab is visible)
  timerId = setInterval(() => {
    void ping();
  }, PING_INTERVAL_MS);

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    visibilityHandler = () => {
      if (isVisible() && Date.now() - lastPingAt >= PING_INTERVAL_MS) {
        void ping();
      }
    };
    document.addEventListener('visibilitychange', visibilityHandler);
  }
}

export function stopKeepAlivePing(): void {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  if (visibilityHandler && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }
}
