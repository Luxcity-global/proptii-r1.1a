import { describe, it, expect } from 'vitest';
import { portalBasePath, portalPath } from '../accountType';

describe('portalBasePath / portalPath', () => {
  it('maps agent role to /agent and landlord to /landlord', () => {
    expect(portalBasePath('agent')).toBe('/agent');
    expect(portalBasePath('landlord')).toBe('/landlord');
    expect(portalBasePath(null)).toBe('/landlord');
  });

  it('builds role-aware subpaths for viewings and dashboard root', () => {
    expect(portalPath('agent', '/viewings')).toBe('/agent/viewings');
    expect(portalPath('landlord', '/viewings')).toBe('/landlord/viewings');
    expect(portalPath('agent', '')).toBe('/agent');
    expect(portalPath('agent', '/dashboard')).toBe('/agent');
  });
});
