import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { ViewingRequestService } from './viewing-request.service';

const h = vi.hoisted(() => {
  const docs = new Map<string, Map<string, Record<string, any>>>();
  const bucket = (name: string) => {
    let col = docs.get(name);
    if (!col) {
      col = new Map();
      docs.set(name, col);
    }
    return col;
  };
  const readPath = (data: any, field: string) =>
    field.split('.').reduce((current, key) => current?.[key], data);
  const refFor = (col: string, id: string) => ({
    path: `${col}/${id}`,
    set: async (data: Record<string, any>) => {
      bucket(col).set(id, { ...data });
    },
    update: async (patch: Record<string, any>) => {
      const current = bucket(col).get(id);
      if (!current) throw new Error(`missing ${col}/${id}`);
      Object.assign(current, patch);
    },
    get: async () => {
      const data = bucket(col).get(id);
      return {
        id,
        ref: refFor(col, id),
        exists: data !== undefined,
        data: () => data,
      };
    },
  });
  const query = (name: string, filters: Array<[string, unknown]>) => {
    const api = {
      where: (field: string, _op: string, value: unknown) => query(name, [...filters, [field, value]]),
      orderBy: () => api,
      limit: () => api,
      get: async () => {
        const rows = Array.from(bucket(name).entries())
          .filter(([, data]) => filters.every(([field, value]) => readPath(data, field) === value))
          .map(([id]) => ({
            id,
            ref: refFor(name, id),
            exists: true,
            data: () => bucket(name).get(id),
          }));
        return { docs: rows, empty: rows.length === 0, forEach: (fn: (doc: any) => void) => rows.forEach(fn) };
      },
    };
    return api;
  };
  const collection = (name: string) => ({
    doc: (id: string) => refFor(name, id),
    where: (field: string, op: string, value: unknown) => query(name, [[field, value]]),
    orderBy: () => query(name, []),
    limit: () => query(name, []),
  });
  return { docs, bucket, collection };
});

vi.mock('firebase-admin', () => ({
  apps: [{ name: 'test' }],
  firestore: () => ({ collection: h.collection }),
  auth: () => ({
    getUser: async () => {
      throw new Error('missing');
    },
    getUserByEmail: async () => {
      throw new Error('missing');
    },
  }),
}));

describe('ViewingRequestService delete', () => {
  const service = new ViewingRequestService();
  const landlord = { uid: 'landlord-1', email: 'landlord@test.com', role: 'landlord' };

  beforeEach(() => {
    h.docs.clear();
  });

  it('removes an older booking stored only in viewingBookings under a different document id', async () => {
    h.bucket('viewingBookings').set('auto-doc', {
      id: 'legacy-viewing',
      landlordId: 'landlord-1',
      status: 'completed',
      propertyTitle: '14 Deansgate',
    });

    const result = await service.cancelViewing('legacy-viewing', landlord.uid, landlord);

    expect(result.success).toBe(true);
    expect(h.bucket('viewingBookings').get('auto-doc')).toMatchObject({
      deleted: true,
      status: 'cancelled',
    });
    const listed = await service.getViewingRequests(landlord.uid, 'landlord', landlord.email);
    expect(listed.map((row) => row.id)).not.toContain('legacy-viewing');
  });

  it('hides the same booking from both the current and the legacy collection', async () => {
    h.bucket('viewings').set('legacy-viewing', {
      id: 'legacy-viewing',
      landlordId: 'landlord-1',
      status: 'completed',
    });
    h.bucket('viewingBookings').set('legacy-viewing', {
      id: 'legacy-viewing',
      landlordId: 'landlord-1',
      status: 'completed',
    });

    await service.cancelViewing('legacy-viewing', landlord.uid, landlord);

    expect(h.bucket('viewings').get('legacy-viewing')?.deleted).toBe(true);
    expect(h.bucket('viewingBookings').get('legacy-viewing')?.deleted).toBe(true);
  });

  it('does not remove a viewing that belongs to someone else', async () => {
    h.bucket('viewings').set('secret', {
      id: 'secret',
      landlordId: 'someone-else',
      tenantId: 'tenant-9',
      status: 'completed',
      propertyTitle: 'Secret House',
    });

    await expect(service.cancelViewing('secret', landlord.uid, landlord)).rejects.toBeInstanceOf(ForbiddenException);
    expect(h.bucket('viewings').get('secret')?.deleted).toBeUndefined();
  });

  it('strictly prevents an applicant from confirming or completing their own viewing', async () => {
    h.bucket('viewings').set('viewing-app-1', {
      id: 'viewing-app-1',
      tenantId: 'tenant-applicant-1',
      tenantEmail: 'tenant@test.com',
      landlordId: 'landlord-1',
      status: 'requested',
      propertyTitle: '10 High St',
    });

    const applicant = { uid: 'tenant-applicant-1', email: 'tenant@test.com', role: 'tenant' };
    await expect(
      service.updateViewingStatus('viewing-app-1', applicant.uid, 'confirmed', undefined, applicant),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.updateViewingStatus('viewing-app-1', applicant.uid, 'confirmed', undefined, applicant),
    ).rejects.toThrow('Applicants may only cancel a viewing request');
  });

  it('allows an applicant to cancel their own viewing request', async () => {
    h.bucket('viewings').set('viewing-app-2', {
      id: 'viewing-app-2',
      tenantId: 'tenant-applicant-2',
      tenantEmail: 'applicant2@test.com',
      landlordId: 'landlord-1',
      status: 'requested',
      propertyTitle: '12 High St',
    });

    const applicant = { uid: 'tenant-applicant-2', email: 'applicant2@test.com', role: 'tenant' };
    const res = await service.updateViewingStatus('viewing-app-2', applicant.uid, 'cancelled', undefined, applicant);
    expect(res.status).toBe('cancelled');
  });

  it('allows landlord or agent to confirm viewing request', async () => {
    h.bucket('viewings').set('viewing-app-3', {
      id: 'viewing-app-3',
      tenantId: 'tenant-applicant-3',
      tenantEmail: 'applicant3@test.com',
      landlordId: 'landlord-1',
      status: 'requested',
      propertyTitle: '14 High St',
    });

    const res = await service.updateViewingStatus('viewing-app-3', landlord.uid, 'confirmed', undefined, landlord);
    expect(res.status).toBe('confirmed');
  });
});

describe('ViewingRequestService agent-managed property scoping', () => {
  const service = new ViewingRequestService();
  const agent = { uid: 'agent-99', email: 'agency@proptii.co', role: 'agent' };
  const otherAgent = { uid: 'agent-other', email: 'other@proptii.co', role: 'agent' };

  beforeEach(() => {
    h.docs.clear();
  });

  it('lists and authorizes viewings on agent-managed landlord stock via agencyId/createdByAgentId', async () => {
    h.bucket('properties').set('prop-managed-1', {
      id: 'prop-managed-1',
      userId: 'landlord_stub_1',
      landlordId: 'landlord_stub_1',
      ownerEmail: 'owner@proptii.co',
      agentId: agent.uid,
      agencyId: agent.uid,
      createdByAgentId: agent.uid,
      createdByAgentEmail: agent.email,
      address: '22 Baker Street',
    });
    h.bucket('viewings').set('viewing-managed-1', {
      id: 'viewing-managed-1',
      propertyId: 'prop-managed-1',
      tenantId: 'tenant-1',
      tenantEmail: 'tenant1@proptii.co',
      status: 'pending',
      propertyTitle: '22 Baker Street',
      createdAt: '2026-12-16T10:00:00.000Z',
    });

    const list = await service.getViewingRequests(agent.uid, 'agent', agent.email);
    expect(list.map((v) => v.id)).toContain('viewing-managed-1');

    const confirmed = await service.updateViewingStatus('viewing-managed-1', agent.uid, 'approved', undefined, agent);
    expect(confirmed.status).toBe('confirmed');

    const declined = await service.updateViewingStatus('viewing-managed-1', agent.uid, 'declined', undefined, agent);
    expect(declined.status).toBe('cancelled');

    await expect(
      service.updateViewingStatus('viewing-managed-1', otherAgent.uid, 'confirmed', undefined, otherAgent),
    ).rejects.toThrow(ForbiddenException);
  });

  it('stamps agent attribution from properties/{propertyId} when tenant books from search', async () => {
    h.bucket('properties').set('prop-search-1', {
      id: 'prop-search-1',
      userId: 'landlord_stub_2',
      landlordId: 'landlord_stub_2',
      ownerEmail: 'll2@proptii.co',
      agentId: agent.uid,
      agencyId: agent.uid,
      createdByAgentId: agent.uid,
      createdByAgentEmail: agent.email,
      address: '9 King Street',
      price: 1500,
    });

    const created = await service.createViewing('tenant-7', 'tenant7@proptii.co', {
      propertyId: 'prop-search-1',
      landlordId: 'landlord_stub_2',
      requestedDate: '2026-12-20',
      requestedTime: '11:00',
    } as any);

    expect(created.agentId).toBe(agent.uid);
    expect(created.agencyId).toBe(agent.uid);
    expect(created.agentEmail).toBe(agent.email);
    expect(created.landlordId).toBe('landlord_stub_2');
    expect(created.landlordEmail).toBe('ll2@proptii.co');
  });
});
