import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LandlordsController } from './landlords.controller';
import { LandlordsService } from '../services/landlords.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('Section 7: Landlords & Clients Landlords Endpoints', () => {
  let controller: LandlordsController;
  let service: any;

  beforeEach(() => {
    service = {
      getAllLandlords: vi.fn(),
      checkLandlord: vi.fn(),
      registerLandlord: vi.fn(),
      getLandlordById: vi.fn(),
      updateLandlord: vi.fn(),
      deleteLandlord: vi.fn(),
    };
    controller = new LandlordsController(service);
  });

  it('[GET /landlords] returns all registered landlords and agents', async () => {
    service.getAllLandlords.mockResolvedValue([
      { id: 'll-1', name: 'Landlord One', email: 'one@test.com' },
    ]);
    const res = await controller.getAllLandlords();
    expect(res).toHaveLength(1);
    expect(res[0].name).toBe('Landlord One');
  });

  it('[GET /landlords/check] verifies email existence in landlord directory', async () => {
    service.checkLandlord.mockResolvedValue({ exists: true, role: 'landlord' });
    const res1 = await controller.checkLandlord('valid@test.com');
    expect(res1.exists).toBe(true);

    const res2 = await controller.checkLandlord('');
    expect(res2).toEqual({ exists: false });
  });

  it('[POST /landlords/register] registers a new landlord profile', async () => {
    service.registerLandlord.mockResolvedValue({ success: true, id: 'll-new' });
    const res = await controller.registerLandlord({ name: 'Agency Pro', email: 'agency@test.com' });
    expect(service.registerLandlord).toHaveBeenCalledWith({ name: 'Agency Pro', email: 'agency@test.com' });
    expect(res.id).toBe('ll-new');
  });

  it('[GET /clients/landlords] frontend alias returns landlord collection', async () => {
    service.getAllLandlords.mockResolvedValue([{ id: 'll-2' }]);
    const res = await controller.getClientLandlords();
    expect(service.getAllLandlords).toHaveBeenCalled();
    expect(res).toHaveLength(1);
  });

  it('[POST /clients/landlords] frontend alias creates landlord record', async () => {
    service.registerLandlord.mockResolvedValue({ success: true, id: 'll-client-1' });
    const res = await controller.createClientLandlord({ name: 'Client LL' });
    expect(res.id).toBe('ll-client-1');
  });

  it('[POST /clients/landlords] delegates to AgentsLandlordsService when email is provided by an agent', async () => {
    const agentsLandlordsService = {
      addManagedLandlord: vi.fn().mockResolvedValue({ status: 'linked', id: 'll-existing' }),
    };
    const bridgedController = new LandlordsController(service, agentsLandlordsService as any);
    const agentReq = { user: { uid: 'agent-99', role: 'agent' } };
    const res = await bridgedController.createClientLandlord(
      { email: 'owner@proptii.co', name: 'Owner', companyName: 'Owner Ltd' },
      agentReq,
    );
    expect(agentsLandlordsService.addManagedLandlord).toHaveBeenCalledWith(
      'agent-99',
      { email: 'owner@proptii.co', name: 'Owner', phone: undefined, company: 'Owner Ltd', notes: undefined },
      { sendEmail: false },
    );
    expect(res.id).toBe('ll-existing');
  });

  it('[GET /clients/landlords/:id] returns single landlord by ID', async () => {
    service.getLandlordById.mockResolvedValue({ id: 'll-1', name: 'John Doe' });
    const res = await controller.getClientLandlordById('ll-1');
    expect(service.getLandlordById).toHaveBeenCalledWith('ll-1');
    expect(res.name).toBe('John Doe');
  });

  it('[GET /landlords] scopes landlord directory to calling agency UID when role is agent', async () => {
    service.getAllLandlords.mockResolvedValue([
      { id: 'll-agent-1', agencyId: 'agency-99' },
    ]);
    const agentReq = { user: { uid: 'agency-99', role: 'agent' } };
    const res = await controller.getAllLandlords(agentReq);
    expect(service.getAllLandlords).toHaveBeenCalledWith('agency-99');
    expect(res).toHaveLength(1);
  });

  it('[GET /landlords] scopes landlord directory to individual landlord UID when role is landlord', async () => {
    service.getAllLandlords.mockResolvedValue([
      { id: 'll-self', name: 'Self Landlord' },
    ]);
    const landlordReq = { user: { uid: 'll-self', role: 'landlord' } };
    const res = await controller.getAllLandlords(landlordReq);
    expect(service.getAllLandlords).toHaveBeenCalledWith(undefined, 'll-self');
    expect(res).toHaveLength(1);
  });

  it('[GET /clients/landlords/:id] blocks landlord from reading another landlord profile', async () => {
    const landlordReq = { user: { uid: 'll-attacker', role: 'landlord' } };
    await expect(
      controller.getClientLandlordById('ll-victim', landlordReq),
    ).rejects.toThrow(ForbiddenException);
  });

  it('[GET /clients/landlords/:id] allows landlord to view their own profile', async () => {
    service.getLandlordById.mockResolvedValue({ id: 'll-self', name: 'Self Landlord' });
    const landlordReq = { user: { uid: 'll-self', role: 'landlord' } };
    const res = await controller.getClientLandlordById('ll-self', landlordReq);
    expect(res.name).toBe('Self Landlord');
  });

  it('[GET /clients/landlords/:id] allows agent to view a landlord managed via agencyId or managedByAgentId', async () => {
    service.getLandlordById.mockResolvedValueOnce({
      success: true,
      user: { id: 'll-1', name: 'Managed One', agencyId: 'agent-99' },
    });
    const agentReq = { user: { uid: 'agent-99', role: 'agent' } };
    const res1 = await controller.getClientLandlordById('ll-1', agentReq);
    expect((res1 as any).user.name).toBe('Managed One');

    service.getLandlordById.mockResolvedValueOnce({
      success: true,
      user: { id: 'll-2', name: 'Managed Two', managedByAgentId: 'agent-99' },
    });
    const res2 = await controller.getClientLandlordById('ll-2', agentReq);
    expect((res2 as any).user.name).toBe('Managed Two');
  });

  it('[GET /clients/landlords/:id] blocks agent from reading another agency landlord record', async () => {
    service.getLandlordById.mockResolvedValue({
      success: true,
      user: { id: 'll-foreign', name: 'Other Agency Landlord', agencyId: 'agent-other' },
    });
    const agentReq = { user: { uid: 'agent-99', role: 'agent' } };
    await expect(
      controller.getClientLandlordById('ll-foreign', agentReq),
    ).rejects.toThrow(ForbiddenException);
  });

  it('[GET /clients/landlords/:id] blocks tenant from reading a landlord record', async () => {
    const tenantReq = { user: { uid: 'tenant-1', role: 'tenant' } };
    await expect(
      controller.getClientLandlordById('ll-victim', tenantReq),
    ).rejects.toThrow(ForbiddenException);
  });

  it('[POST /landlords/register] links landlord profile to authenticated caller UID and email', async () => {
    service.registerLandlord.mockResolvedValue({ success: true, id: 'll-new' });
    const authReq = { user: { uid: 'auth-user-123', email: 'registered@proptii.co' } };
    const body = { name: 'New Landlord' };

    const res = await controller.registerLandlord(body, authReq);
    expect(service.registerLandlord).toHaveBeenCalledWith({
      name: 'New Landlord',
      uid: 'auth-user-123',
      userId: 'auth-user-123',
      email: 'registered@proptii.co',
    });
    expect(res.id).toBe('ll-new');
  });

  it('[PUT /clients/landlords/:id] updates landlord details with authenticated callerUid', async () => {
    service.updateLandlord.mockResolvedValue({ success: true });
    const authReq = { user: { uid: 'agent-owner-1', role: 'agent' } };
    const res = await controller.updateClientLandlord('ll-1', { phone: '07123456789' }, authReq);
    expect(service.updateLandlord).toHaveBeenCalledWith('ll-1', 'agent-owner-1', { phone: '07123456789' });
    expect(res.success).toBe(true);
  });

  it('[DELETE /clients/landlords/:id] deletes landlord record with authenticated callerUid', async () => {
    service.deleteLandlord.mockResolvedValue({ success: true });
    const authReq = { user: { uid: 'agent-owner-1', role: 'agent' } };
    const res = await controller.deleteClientLandlord('ll-1', authReq);
    expect(service.deleteLandlord).toHaveBeenCalledWith('ll-1', 'agent-owner-1');
    expect(res.success).toBe(true);
  });
});

describe('LandlordsService agency scoping & error semantics', () => {
  it('getAllLandlords(agencyId) merges agencyId and managedByAgentId records without duplicates', async () => {
    const mockUsers = new Map<string, any>([
      ['ll-1', { id: 'll-1', role: 'landlord', agencyId: 'agent-1', email: 'one@proptii.co' }],
      ['ll-2', { id: 'll-2', role: 'landlord', managedByAgentId: 'agent-1', email: 'two@proptii.co' }],
      ['t-1', { id: 't-1', role: 'tenant', agencyId: 'agent-1', email: 'tenant@proptii.co' }],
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
    const svc = new LandlordsService();
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol);

    const res = await svc.getAllLandlords('agent-1');
    expect(res.users.map((u: any) => u.id)).toEqual(['ll-1', 'll-2']);
  });

  it('updateLandlord and deleteLandlord allow managedByAgentId and throw Forbidden/NotFound', async () => {
    const store = new Map<string, any>([
      ['ll-managed', { id: 'll-managed', managedByAgentId: 'agent-1', email: 'll@proptii.co' }],
    ]);
    const mockCol = {
      doc: (id: string) => ({
        get: async () => ({
          exists: store.has(id),
          data: () => store.get(id),
        }),
        set: async (patch: any) => {
          store.set(id, { ...store.get(id), ...patch });
        },
        delete: async () => {
          store.delete(id);
        },
      }),
    };
    const svc = new LandlordsService();
    vi.spyOn(svc as any, 'usersCol', 'get').mockReturnValue(mockCol);

    await expect(svc.updateLandlord('missing-id', 'agent-1', { name: 'X' })).rejects.toThrow(NotFoundException);
    await expect(svc.updateLandlord('ll-managed', 'agent-other', { name: 'X' })).rejects.toThrow(ForbiddenException);
    await expect(svc.updateLandlord('ll-managed', 'agent-1', { name: 'Updated' })).resolves.toEqual({ success: true });
    expect(store.get('ll-managed')?.name).toBe('Updated');

    await expect(svc.deleteLandlord('ll-managed', 'agent-other')).rejects.toThrow(ForbiddenException);
    await expect(svc.deleteLandlord('ll-managed', 'agent-1')).resolves.toEqual({ success: true, unlinked: false });
    expect(store.has('ll-managed')).toBe(false);
  });
});
