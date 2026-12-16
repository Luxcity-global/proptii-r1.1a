import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserProfileService } from './user-profile.service';
import { sanitizeUserProfileUpdate } from '../dto/user-profile.dto';

describe('UserProfileService agency onboarding & sanitization', () => {
  let service: UserProfileService;
  let store: Map<string, any>;

  beforeEach(() => {
    store = new Map();
    service = new UserProfileService();
    const mockCol = {
      doc: (id: string) => ({
        get: async () => ({
          exists: store.has(id),
          id,
          data: () => store.get(id),
        }),
        set: async (patch: any) => {
          store.set(id, { ...(store.get(id) || {}), ...patch });
        },
      }),
    };
    vi.spyOn(service as any, 'usersCol', 'get').mockReturnValue(mockCol);
  });

  it('returns fallbackRole and onboardingCompleted=false when profile doc does not exist yet', async () => {
    const profile = await service.getProfile('agent-new', 'agent');
    expect(profile).toEqual({
      uid: 'agent-new',
      role: 'agent',
      onboardingCompleted: false,
    });
  });

  it('saveCompanyOnboarding persists companyProfile, top-level fields, and onboardingCompleted=true', async () => {
    const saved = await service.saveCompanyOnboarding(
      'agent-1',
      {
        companyName: 'Bennett & Co Lettings',
        operatingTrack: 'rent',
        redressScheme: 'The Property Ombudsman',
        redressNumber: 'TPO-999',
        cmpProvider: 'CMP',
        cmpNumber: 'CMP-100',
        amlNumber: 'AML-42',
      },
      { email: 'Agency@Proptii.co', role: 'agent' },
    );

    expect(saved.onboardingCompleted).toBe(true);
    expect(saved.companyName).toBe('Bennett & Co Lettings');
    expect(saved.operatingTrack).toBe('rent');
    expect(saved.email).toBe('agency@proptii.co');

    const reloaded = await service.getProfile('agent-1', 'agent');
    expect(reloaded.onboardingCompleted).toBe(true);
    expect(reloaded.companyProfile.redressNumber).toBe('TPO-999');
  });

  it('sanitizeUserProfileUpdate permits operatingTrack while blocking privileged escalation fields', () => {
    const clean = sanitizeUserProfileUpdate({
      operatingTrack: 'both',
      companyName: 'Safe Agency',
      role: 'admin',
      subscriptionTier: 'enterprise',
    });
    expect(clean).toEqual({
      operatingTrack: 'both',
      companyName: 'Safe Agency',
    });
  });
});
