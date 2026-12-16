import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  generateAgentEmailTemplate,
  generateUserEmailTemplate,
} from '../../components/viewings/services/emailTemplates';
import { startKeepAlivePing, stopKeepAlivePing } from '../../services/keepAlive';

describe('Phase 3 security & reliability invariants', () => {
  afterEach(() => {
    stopKeepAlivePing();
    vi.restoreAllMocks();
  });

  it('defines CSP, HSTS, X-Frame-Options, and nosniff headers in firebase.json', () => {
    const raw = readFileSync(resolve(process.cwd(), 'firebase.json'), 'utf8');
    const cfg = JSON.parse(raw);
    const headers: Array<{ key: string; value: string }> = cfg.hosting?.headers?.[0]?.headers ?? [];
    const keys = headers.map((h) => h.key);
    expect(keys).toContain('Content-Security-Policy');
    expect(keys).toContain('Strict-Transport-Security');
    expect(keys).toContain('X-Frame-Options');
    expect(keys).toContain('X-Content-Type-Options');
  });

  it('does not ping keepAlive endpoints when the browser tab is hidden', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });

    startKeepAlivePing();
    await Promise.resolve();
    expect(fetchSpy).not.toHaveBeenCalled();

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  it('escapes HTML tags inside viewing email template fields', () => {
    const htmlAgent = generateAgentEmailTemplate({
      property: {
        street: '<img src=x onerror=alert(1)> Flat 2',
        agent: { name: '<b>Bob</b>', email: 'bob@example.com' },
      } as any,
      viewing: { date: '2026-12-01T10:00:00Z', time: '10:30' } as any,
      user: { name: '<script>evil()</script>', email: 'u@example.com', phoneNumber: '07700' },
    });

    expect(htmlAgent).not.toContain('<script>evil()</script>');
    expect(htmlAgent).not.toContain('<img src=x onerror=alert(1)>');
    expect(htmlAgent).toContain('&lt;script&gt;evil()&lt;/script&gt;');
    expect(htmlAgent).toContain('&lt;img src=x onerror=alert(1)&gt;');

    const htmlUser = generateUserEmailTemplate({
      property: { street: '<u>10 High St</u>', agent: { name: '<i>Agent</i>' } } as any,
      viewing: { date: '2026-12-01T10:00:00Z', time: '10:30' } as any,
      user: { name: '<svg onload=alert(1)>' },
    });
    expect(htmlUser).not.toContain('<svg');
    expect(htmlUser).toContain('&lt;svg');
  });

  it('routes agent viewing email links to /agent/viewings and landlord links to /landlord/viewings', () => {
    const htmlAgent = generateAgentEmailTemplate({
      property: { street: '10 High St', agent: { name: 'Jane', email: 'jane@agency.co' } } as any,
      viewing: { date: '2026-12-20T10:00:00Z', time: '10:30' } as any,
      user: { name: 'Tenant', email: 't@example.com' },
      recipientRole: 'agent',
    });
    expect(htmlAgent).toContain('/agent/viewings');
    expect(htmlAgent).toContain('/agent-onboarding');
    expect(htmlAgent).not.toContain('/landlord/viewings');

    const htmlLandlord = generateAgentEmailTemplate({
      property: { street: '10 High St', agent: { name: 'John', email: 'john@owner.co' } } as any,
      viewing: { date: '2026-12-20T10:00:00Z', time: '10:30' } as any,
      user: { name: 'Tenant', email: 't@example.com' },
      recipientRole: 'landlord',
    });
    expect(htmlLandlord).toContain('/landlord/viewings');
  });
});
