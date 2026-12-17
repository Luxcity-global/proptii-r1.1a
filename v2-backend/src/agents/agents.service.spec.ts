import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AgentsPropertiesService } from './agents-properties.service';
import { AgentInvitationsService } from './agent-invitations.service';
import { AgentsLandlordsService } from './agents-landlords.service';
import * as redisClient from '../utils/redis-client';
import { BadRequestException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

const AGENT_USER = { uid: 'agent-99', email: 'agency@proptii.co', role: 'agent' };
const LANDLORD = {
  id: 'll-1',
  email: 'client@proptii.co',
  name: 'Client Landlord',
  company: 'Client Lets',
};

describe('Section: AgentsPropertiesService ownership stamping', () => {
  let service: AgentsPropertiesService;
  let landlords: any;
  let nativeProperties: any;

  beforeEach(() => {
    landlords = { getManagedLandlord: vi.fn() };
    nativeProperties = { create: vi.fn(), findAllByUser: vi.fn() };
    service = new AgentsPropertiesService(landlords, nativeProperties);
  });

  it('stamps landlord ownership and agent attribution, overriding spoofed body fields', async () => {
    nativeProperties.create.mockResolvedValue({ id: 'prop-1' });

    const row = {
      title: 'Managed Flat',
      address: '1 Test Street',
      postcode: 'SW1A 1AA',
      price: 1200,
      userId: 'victim-uid',
      landlordId: 'victim-uid',
      ownerEmail: 'victim@proptii.co',
      agentId: 'other-agent',
      agencyId: 'other-agency',
      createdByAgentId: 'other-agent',
    };
    const res = await service.createManagedProperty(AGENT_USER, LANDLORD, row);

    const createArg = nativeProperties.create.mock.calls[0][0];
    expect(createArg.userId).toBe('ll-1');
    expect(createArg.landlordId).toBe('ll-1');
    expect(createArg.ownerEmail).toBe('client@proptii.co');
    expect(createArg.landlordEmail).toBe('client@proptii.co');
    expect(createArg.agentId).toBe('agent-99');
    expect(createArg.agencyId).toBe('agent-99');
    expect(createArg.createdByAgentId).toBe('agent-99');
    expect(createArg.createdByAgentEmail).toBe('agency@proptii.co');
    expect(createArg.landlordName).toBe('Client Landlord');
    expect(createArg.agentCompany).toBe('Client Lets');
    expect(createArg.title).toBe('Managed Flat');
    expect(res.id).toBe('prop-1');
  });

  it('rejects invalid rows before any Firestore write and continues past write failures', async () => {
    nativeProperties.create.mockImplementation(async (data: any) =>
      data.title === 'Bad Row' ? Promise.reject(new Error('write failed')) : { id: `prop-${data.title}` },
    );

    const rows = [
      { title: 'Row One', address: '1 A Street', postcode: 'SW1A 1AA', price: 1000 },
      { title: 'Bad Row', address: '2 B Street', postcode: 'SW1A 1AA', price: 1100 },
      { title: 'Row Three', address: '3 C Street', postcode: 'SW1A 1AA', price: 1200 },
      { address: 'No Title Street', postcode: 'SW1A 1AA', price: 900 },
    ];
    const res = await service.importProperties(AGENT_USER, LANDLORD, rows);

    expect(res.total).toBe(4);
    expect(res.succeeded).toBe(2);
    expect(res.failed).toBe(2);
    expect(res.results.map((r: any) => r.success)).toEqual([true, false, true, false]);
    // Three rows reach the write path (two succeed, one fails at the store);
    // the missing-title row is rejected before any write is attempted.
    expect(nativeProperties.create).toHaveBeenCalledTimes(3);
  });

  it('lists a managed landlord portfolio from both landlord-keyed and agent-keyed reads', async () => {
    landlords.getManagedLandlord.mockResolvedValue(LANDLORD);
    nativeProperties.findAllByUser
      .mockResolvedValueOnce([
        { id: 'p-1', landlordId: 'll-1', ownerEmail: LANDLORD.email },
        { id: 'p-2', userId: 'll-1' },
      ])
      .mockResolvedValueOnce([
        { id: 'p-3', agentId: 'agent-99' },
        { id: 'p-4', landlordId: 'someone-else', agentId: 'not-this-agent' },
      ]);

    const res = await service.listLandlordProperties('agent-99', 'll-1');
    expect(nativeProperties.findAllByUser).toHaveBeenNthCalledWith(1, 'll-1', LANDLORD.email);
    expect(nativeProperties.findAllByUser).toHaveBeenNthCalledWith(2, 'agent-99');
    // Landlord-keyed rows survive; only agent-owned rows from the agency read are kept.
    expect(res.map((p: any) => p.id)).toEqual(['p-1', 'p-2', 'p-3']);
  });

  it('delegates the agent portfolio read to the shared property service', async () => {
    nativeProperties.findAllByUser.mockResolvedValue([{ id: 'p-1', agencyId: 'agent-99' }]);
    const res = await service.listManagedProperties('agent-99');
    expect(nativeProperties.findAllByUser).toHaveBeenCalledWith('agent-99');
    expect(res).toHaveLength(1);
  });
});

describe('Section: AgentInvitationsService claim guards', () => {
  it('rejects tenant-role claims and missing tokens before touching the database', async () => {
    const service = new AgentInvitationsService(undefined as any);
    await expect(
      service.claimInvitation({ uid: 'tenant-1', role: 'tenant' }, 'tok'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.claimInvitation({ uid: 'll-1', role: 'landlord' }, ''),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces invitation rate limit via Redis when REDIS_URL is configured and falls back in-memory otherwise', async () => {
    const prevRedisUrl = process.env.REDIS_URL;
    process.env.REDIS_URL = 'redis://localhost:6379';
    const incr = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(31);
    const expire = vi.fn().mockResolvedValue(1);
    const redisSpy = vi.spyOn(redisClient, 'getRedisClient').mockReturnValue({
      status: 'ready',
      incr,
      expire,
    } as any);

    try {
      const service = new AgentInvitationsService(undefined as any);
      await expect((service as any).assertInviteRateLimit('agent-redis-1')).resolves.toBeUndefined();
      expect(incr).toHaveBeenCalledWith('throttle:agent_invite:agent-redis-1');
      expect(expire).toHaveBeenCalledWith('throttle:agent_invite:agent-redis-1', 3600);

      await expect((service as any).assertInviteRateLimit('agent-redis-1')).rejects.toThrow(BadRequestException);

      delete process.env.REDIS_URL;
      for (let i = 0; i < 30; i++) {
        await (service as any).assertInviteRateLimit('agent-mem-1');
      }
      await expect((service as any).assertInviteRateLimit('agent-mem-1')).rejects.toThrow(BadRequestException);
    } finally {
      redisSpy.mockRestore();
      if (prevRedisUrl === undefined) delete process.env.REDIS_URL;
      else process.env.REDIS_URL = prevRedisUrl;
    }
  });
});

describe('Section: AgentsLandlordsService managedByAgentId lookup', () => {
  it('merges agencyId and managedByAgentId records without duplicates and excludes tenants', async () => {
    const mockUsers = new Map<string, any>([
      ['ll-1', { id: 'll-1', role: 'landlord', agencyId: 'agent-99', email: 'one@proptii.co' }],
      ['ll-2', { id: 'll-2', role: 'landlord', managedByAgentId: 'agent-99', email: 'two@proptii.co' }],
      ['ll-both', { id: 'll-both', role: 'landlord', agencyId: 'agent-99', managedByAgentId: 'agent-99', email: 'both@proptii.co' }],
      ['t-1', { id: 't-1', role: 'tenant', managedByAgentId: 'agent-99', email: 'tenant@proptii.co' }],
    ]);
    const mockCol = {
      where: (field: string, _op: string, value: string) => ({
        limit: () => ({
          get: async () => ({
            docs: Array.from(mockUsers.entries())
              .filter(([, data]) => data[field] === value)
              .map(([id, data]) => ({ id, data: () => data })),
          }),
        }),
      }),
    };
    const svc = new AgentsLandlordsService({} as any);
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol);

    const res = await svc.listManagedLandlords('agent-99');
    expect(res.map((r) => r.id)).toEqual(['ll-1', 'll-both', 'll-2']);
  });
});

describe('Section: AgentsLandlordsService link and delete safety', () => {
  const buildMockUsers = (
    store: Map<string, any>,
    writes: Array<{ id: string; patch: any; opts?: any }>,
    deletes: string[],
  ) => ({
    where: (field: string, _op: string, value: string) => ({
      limit: () => ({
        get: async () => ({
          docs: Array.from(store.entries())
            .filter(([, data]) => data[field] === value)
            .map(([id, data]) => ({ id, data: () => data })),
        }),
      }),
    }),
    doc: (id: string) => ({
      get: async () => ({ exists: store.has(id), data: () => store.get(id) }),
      set: async (patch: any, opts?: any) => {
        writes.push({ id, patch, opts });
        store.set(id, { ...(store.get(id) || {}), ...patch });
      },
      delete: async () => {
        deletes.push(id);
        store.delete(id);
      },
    }),
  });

  it('refuses to link a landlord already managed by a rival agency', async () => {
    const store = new Map<string, any>([
      ['real-uid-1', { id: 'real-uid-1', role: 'landlord', email: 'rival@proptii.co', agencyId: 'agent-other' }],
    ]);
    const writes: any[] = [];
    const deletes: string[] = [];
    const mockCol = buildMockUsers(store, writes, deletes) as any;
    const svc = new AgentsLandlordsService({} as any);
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol);
    await expect(
      svc.addManagedLandlord('agent-99', { email: 'rival@proptii.co' } as any),
    ).rejects.toThrow(ForbiddenException);
    expect(writes).toHaveLength(0);
  });

  it('links an unmanaged existing landlord and stamps agency ownership fields', async () => {
    const store = new Map<string, any>([
      ['real-uid-2', { id: 'real-uid-2', role: 'landlord', email: 'free@proptii.co' }],
    ]);
    const writes: any[] = [];
    const deletes: string[] = [];
    const mockCol = buildMockUsers(store, writes, deletes) as any;
    const svc = new AgentsLandlordsService({} as any);
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol);
    const res = await svc.addManagedLandlord('agent-99', {
      email: 'free@proptii.co',
      entityType: 'company',
      companyRegNumber: '09876543',
      purpose: 'rent',
      taxResidency: 'uk_resident',
      serviceTier: 'Full management',
    } as any);
    expect(res).toEqual({ status: 'linked', id: 'real-uid-2' });
    expect(writes[0].patch.agencyId).toBe('agent-99');
    expect(writes[0].patch.managedByAgentId).toBe('agent-99');
    expect(writes[0].patch.entityType).toBe('company');
    expect(writes[0].patch.serviceTier).toBe('Full management');
  });

  it('unlinks claimed landlord records instead of deleting the user document', async () => {
    const store = new Map<string, any>([
      ['landlord_stub_1', {
        id: 'landlord_stub_1',
        role: 'landlord',
        email: 'claimed@proptii.co',
        agencyId: 'agent-99',
        managedByAgentId: 'agent-99',
        status: 'claimed',
        authUid: 'real-uid-3',
      }],
    ]);
    const writes: any[] = [];
    const deletes: string[] = [];
    const mockCol = buildMockUsers(store, writes, deletes) as any;
    const svc = new AgentsLandlordsService({} as any);
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol);
    const res = await svc.deleteManagedLandlord('agent-99', 'landlord_stub_1');
    expect(res).toEqual({ success: true, id: 'landlord_stub_1', unlinked: true });
    expect(deletes).toHaveLength(0);
    expect(store.has('landlord_stub_1')).toBe(true);
  });

  it('removes unclaimed agency stubs outright', async () => {
    const store = new Map<string, any>([
      ['landlord_stub_2', {
        id: 'landlord_stub_2',
        role: 'landlord',
        email: 'invited@proptii.co',
        agencyId: 'agent-99',
        status: 'invited',
      }],
    ]);
    const writes: any[] = [];
    const deletes: string[] = [];
    const mockCol = buildMockUsers(store, writes, deletes) as any;
    const svc = new AgentsLandlordsService({} as any);
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol);
    const res = await svc.deleteManagedLandlord('agent-99', 'landlord_stub_2');
    expect(res).toEqual({ success: true, id: 'landlord_stub_2', unlinked: false });
    expect(deletes).toEqual(['landlord_stub_2']);
  });

  it('rejects managed-landlord reads with a service error instead of an empty book', async () => {
    const mockCol = {
      where: () => {
        throw new Error('index missing');
      },
      doc: (id: string) => ({
        get: async () => ({ exists: false, data: () => undefined }),
      }),
    };
    const svc = new AgentsLandlordsService({} as any);
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol as any);
    await expect(svc.listManagedLandlords('agent-99')).rejects.toThrow(ServiceUnavailableException);
    await expect(svc.getManagedLandlord('agent-99', 'missing')).rejects.toThrow(NotFoundException);
  });
});
