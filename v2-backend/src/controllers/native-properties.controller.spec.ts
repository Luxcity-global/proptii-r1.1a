import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { NativePropertiesController } from './native-properties.controller';

describe('NativePropertiesController agent ownership checks', () => {
  let controller: NativePropertiesController;
  let propertiesService: any;
  let readyToPublish: any;

  const managedProperty = {
    id: 'prop-managed-1',
    userId: 'landlord_stub_1',
    landlordId: 'landlord_stub_1',
    ownerEmail: 'owner@proptii.co',
    agentId: 'agent-99',
    agencyId: 'agent-99',
    createdByAgentId: 'agent-99',
    createdByAgentEmail: 'agency@proptii.co',
    status: 'draft',
    documents: [],
  };

  beforeEach(() => {
    propertiesService = {
      findById: vi.fn().mockResolvedValue(managedProperty),
      create: vi.fn().mockImplementation(async (doc: any) => ({ id: 'prop-new', ...doc })),
    };
    readyToPublish = {
      check: vi.fn().mockResolvedValue({ ok: true, missing: [], gateEnabled: false }),
    };
    controller = new NativePropertiesController(propertiesService, readyToPublish);
  });

  it('[GET /native-properties/:id/ready-to-publish] allows the managing agent', async () => {
    const req = { user: { uid: 'agent-99', email: 'agency@proptii.co', role: 'agent' } };
    const res = await controller.readyToPublishCheck(req, 'prop-managed-1');
    expect(readyToPublish.check).toHaveBeenCalledWith('agent-99', 'prop-managed-1', []);
    expect(res.ok).toBe(true);
  });

  it('[GET /native-properties/:id/ready-to-publish] blocks an unrelated agent', async () => {
    const req = { user: { uid: 'agent-other', email: 'other@agency.example', role: 'agent' } };
    await expect(controller.readyToPublishCheck(req, 'prop-managed-1')).rejects.toThrow(ForbiddenException);
  });

  it('[GET /native-properties/:id] allows the managing agent to view private/draft stock', async () => {
    const req = { user: { uid: 'agent-99', email: 'agency@proptii.co', role: 'agent' } };
    const res = await controller.getById('prop-managed-1', req);
    expect(res.id).toBe('prop-managed-1');
  });

  it('[POST /native-properties] stamps managed landlord ownership when agent passes managed landlordId', async () => {
    vi.spyOn(controller as any, 'resolveManagedLandlord').mockResolvedValue({
      email: 'client@proptii.co',
      name: 'Client Owner',
      company: 'Client Lets',
    });
    const req = { user: { uid: 'agent-99', email: 'agency@proptii.co', role: 'agent' } };
    const res = await controller.create(req, {
      title: '2 Bed Flat',
      address: '10 High St',
      postcode: 'SW1A 1AA',
      price: 1500,
      landlordId: 'll-managed-1',
    } as any);

    expect(res.userId).toBe('ll-managed-1');
    expect(res.landlordId).toBe('ll-managed-1');
    expect(res.ownerEmail).toBe('client@proptii.co');
    expect(res.agentId).toBe('agent-99');
    expect(res.agencyId).toBe('agent-99');
  });

  it('[POST /native-properties] blocks agent from creating property for an unmanaged landlordId', async () => {
    vi.spyOn(controller as any, 'resolveManagedLandlord').mockResolvedValue(null);
    const req = { user: { uid: 'agent-99', email: 'agency@proptii.co', role: 'agent' } };
    await expect(
      controller.create(req, {
        title: '2 Bed Flat',
        address: '10 High St',
        postcode: 'SW1A 1AA',
        price: 1500,
        landlordId: 'll-foreign',
      } as any),
    ).rejects.toThrow(ForbiddenException);
  });
});
