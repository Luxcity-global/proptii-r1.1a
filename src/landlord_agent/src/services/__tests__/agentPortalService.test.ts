import { beforeEach, describe, expect, it, vi } from 'vitest';

const put = vi.fn();
const post = vi.fn();
const get = vi.fn();
const del = vi.fn();

vi.mock('../../../../services/api', () => ({
  default: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
    put: (...args: unknown[]) => put(...args),
    delete: (...args: unknown[]) => del(...args),
  },
}));

import { agentPortalService } from '../agentPortalService';

describe('agentPortalService landlord update payload', () => {
  beforeEach(() => {
    put.mockReset();
    post.mockReset();
    get.mockReset();
    del.mockReset();
    put.mockResolvedValue({ data: { success: true } });
    post.mockResolvedValue({ data: { id: 'll-1' } });
  });

  it('strips email and sendInvite from PUT /agents/landlords/:id', async () => {
    await agentPortalService.updateLandlord('ll-1', {
      name: 'James Whitaker',
      phone: '07000000000',
      email: 'must-not-send@example.com',
      sendInvite: true,
      purpose: 'rent',
    } as any);

    expect(put).toHaveBeenCalledTimes(1);
    const [path, body] = put.mock.calls[0];
    expect(path).toBe('/agents/landlords/ll-1');
    expect(body).toMatchObject({
      name: 'James Whitaker',
      phone: '07000000000',
      purpose: 'rent',
    });
    expect(body).not.toHaveProperty('email');
    expect(body).not.toHaveProperty('sendInvite');
  });

  it('keeps email on create landlord POST', async () => {
    await agentPortalService.addLandlord({
      name: 'New Owner',
      email: 'owner@example.com',
      sendInvite: true,
    });

    expect(post).toHaveBeenCalledWith('/agents/landlords', {
      name: 'New Owner',
      email: 'owner@example.com',
      sendInvite: true,
    });
  });
});
