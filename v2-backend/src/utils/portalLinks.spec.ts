import { describe, expect, it } from 'vitest';
import { portalBasePathForRole, portalUrl } from './portalLinks';

describe('portalLinks', () => {
  it('maps roles to their portal base paths', () => {
    expect(portalBasePathForRole('agent')).toBe('/agent');
    expect(portalBasePathForRole('AGENT')).toBe('/agent');
    expect(portalBasePathForRole('landlord')).toBe('/landlord');
    expect(portalBasePathForRole('homeowner')).toBe('/homeowner');
    expect(portalBasePathForRole('tenant')).toBe('/dashboard');
    expect(portalBasePathForRole(undefined)).toBe('/dashboard');
    expect(portalBasePathForRole(null)).toBe('/dashboard');
  });

  it('builds role-aware portal URLs without double slashes', () => {
    expect(portalUrl('agent', '/viewings', 'https://proptii.co/')).toBe('https://proptii.co/agent/viewings');
    expect(portalUrl('landlord', 'messages', 'https://proptii.co')).toBe('https://proptii.co/landlord/messages');
    expect(portalUrl('tenant', '/messages', 'https://proptii.co')).toBe('https://proptii.co/dashboard/messages');
  });
});
