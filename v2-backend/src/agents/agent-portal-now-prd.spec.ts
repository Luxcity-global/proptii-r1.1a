/**
 * Backend Acceptance Judge Suite — Estate Agent Portal NOW Implementation PRD
 *
 * Boots the REAL compiled NestJS AppModule (with all domain modules, real
 * FirebaseAuthGuard, real RolesGuard, real ValidationPipe with whitelist +
 * transform + forbidNonWhitelisted, real AllExceptionsFilter) backed by a
 * stateful in-memory Firestore + Firebase Auth spy.
 *
 * Judges every backend requirement across Stages C–G and PRD §6 Friday Smoke Path.
 */
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { portalUrl } from '../utils/portalLinks';
import { signedContractReviewUrl } from '../utils/signedContractLink';

// Ensure compiled dist/ exists so TypeScript emitDecoratorMetadata is preserved.
const distPath = path.resolve(__dirname, '../../dist/app.module.js');
if (!fs.existsSync(distPath)) {
  execSync('npm run build', { cwd: path.resolve(__dirname, '../..'), stdio: 'pipe' });
}

// ─── Stateful in-memory Firestore + Auth mock ────────────────────────────────

function createInMemoryFirestore() {
  const collections = new Map<string, Map<string, Record<string, any>>>();
  let seq = 1;

  const bucket = (name: string) => {
    let col = collections.get(name);
    if (!col) {
      col = new Map();
      collections.set(name, col);
    }
    return col;
  };

  const resolveField = (obj: any, fieldPath: string) =>
    fieldPath.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);

  const applyTransform = (existingVal: any, nextVal: any) => {
    if (nextVal && typeof nextVal === 'object' && nextVal.__op === 'increment') {
      return (Number(existingVal) || 0) + Number(nextVal.delta || 0);
    }
    if (nextVal && typeof nextVal === 'object' && nextVal.__op === 'timestamp') {
      return new Date().toISOString();
    }
    return nextVal;
  };

  const docRef = (colName: string, id: string): any => ({
    id,
    path: `${colName}/${id}`,
    get: async () => {
      const data = bucket(colName).get(id);
      return {
        id,
        ref: docRef(colName, id),
        exists: data !== undefined,
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (payload: Record<string, any>, opts?: { merge?: boolean }) => {
      const existing = opts?.merge ? bucket(colName).get(id) || {} : {};
      const next: Record<string, any> = { ...existing };
      for (const [k, v] of Object.entries(payload || {})) {
        if (v && typeof v === 'object' && (v as any).__op === 'delete') {
          delete next[k];
          continue;
        }
        next[k] = applyTransform(existing[k], v);
      }
      bucket(colName).set(id, next);
    },
    update: async (payload: Record<string, any>) => {
      const existing = bucket(colName).get(id);
      if (!existing) throw new Error(`Document missing: ${colName}/${id}`);
      const next: Record<string, any> = { ...existing };
      for (const [k, v] of Object.entries(payload || {})) {
        if (v && typeof v === 'object' && (v as any).__op === 'delete') {
          delete next[k];
          continue;
        }
        next[k] = applyTransform(existing[k], v);
      }
      bucket(colName).set(id, next);
    },
    delete: async () => {
      bucket(colName).delete(id);
    },
  });

  const makeQuery = (
    colName: string,
    filters: Array<{ field: string; op: string; value: any }>,
    orderField?: string,
    orderDir?: 'asc' | 'desc',
    limitCount?: number,
  ): any => ({
    where: (field: string, op: string, value: any) =>
      makeQuery(colName, [...filters, { field, op, value }], orderField, orderDir, limitCount),
    orderBy: (field: string, dir: 'asc' | 'desc' = 'asc') =>
      makeQuery(colName, filters, field, dir, limitCount),
    limit: (n: number) => makeQuery(colName, filters, orderField, orderDir, n),
    startAfter: () => makeQuery(colName, filters, orderField, orderDir, limitCount),
    get: async () => {
      let rows = Array.from(bucket(colName).entries()).filter(([, data]) =>
        filters.every(({ field, op, value }) => {
          const actual = resolveField(data, field);
          if (op === '==') return actual === value;
          if (op === 'in' && Array.isArray(value)) return value.includes(actual);
          return false;
        }),
      );
      if (orderField) {
        rows.sort(([, a], [, b]) => {
          const av = String(resolveField(a, orderField) ?? '');
          const bv = String(resolveField(b, orderField) ?? '');
          return orderDir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
        });
      }
      if (typeof limitCount === 'number') {
        rows = rows.slice(0, limitCount);
      }
      const docs = rows.map(([id, data]) => ({
        id,
        ref: docRef(colName, id),
        exists: true,
        data: () => ({ ...data }),
      }));
      return {
        docs,
        empty: docs.length === 0,
        forEach: (fn: (d: any) => void) => docs.forEach(fn),
      };
    },
  });

  const db = {
    collection: (name: string) => ({
      doc: (id?: string) => docRef(name, id || `${name}_${seq++}`),
      where: (field: string, op: string, value: any) => makeQuery(name, [{ field, op, value }]),
      orderBy: (field: string, dir: 'asc' | 'desc' = 'asc') => makeQuery(name, [], field, dir),
      limit: (n: number) => makeQuery(name, [], undefined, undefined, n),
      get: () => makeQuery(name, []).get(),
    }),
    batch: () => {
      const ops: Array<() => Promise<void>> = [];
      return {
        set: (ref: any, data: any, opts?: any) => ops.push(() => ref.set(data, opts)),
        update: (ref: any, data: any) => ops.push(() => ref.update(data)),
        delete: (ref: any) => ops.push(() => ref.delete()),
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
  };

  return { collections, bucket, db };
}

// Install CJS hooks on firebase-admin & EmailService before importing dist/app.module
const admin = require('firebase-admin');
const mem = createInMemoryFirestore();
const tokens = new Map<string, { uid: string; email: string; role: string }>();

const firestoreFn: any = () => mem.db;
firestoreFn.FieldValue = {
  serverTimestamp: () => ({ __op: 'timestamp' }),
  increment: (delta: number) => ({ __op: 'increment', delta }),
  delete: () => ({ __op: 'delete' }),
};

vi.spyOn(admin, 'apps', 'get').mockReturnValue([{ name: 'prd-e2e' }] as any);
vi.spyOn(admin, 'firestore').mockImplementation(firestoreFn);
vi.spyOn(admin, 'auth').mockImplementation(() => ({
  verifyIdToken: async (token: string) => {
    const user = tokens.get(token);
    if (!user) throw new Error('Invalid test token');
    return {
      uid: user.uid,
      sub: user.uid,
      email: user.email,
      email_verified: true,
      role: user.role,
    };
  },
  getUser: async () => {
    throw new Error('auth/user-not-found');
  },
  getUserByEmail: async () => {
    throw new Error('auth/user-not-found');
  },
}));

const { EmailService } = require('../../dist/services/email.service');
const sendAgentInviteSpy = vi
  .spyOn(EmailService.prototype, 'sendAgentLandlordInvitation')
  .mockResolvedValue(undefined);

const { AppModule } = require('../../dist/app.module');
const { AllExceptionsFilter } = require('../../dist/filters/all-exceptions.filter');

describe('PRD Acceptance Judge — Estate Agent Portal NOW Implementation (Real AppModule)', () => {
  let app: INestApplication;
  let baseUrl: string;

  const TOK_AGENT_1 = 'tok-agent-111';
  const TOK_AGENT_2 = 'tok-agent-222';
  const TOK_TENANT_1 = 'tok-tenant-111';
  const TOK_OLIVER_LL = 'tok-oliver-ll';

  const AGENT_1 = { uid: 'agent-111', email: 'hello@bennettlets.example', role: 'agent' };
  const AGENT_2 = { uid: 'agent-222', email: 'rival@otheragency.example', role: 'agent' };
  const TENANT_1 = { uid: 'tenant-111', email: 'alice.renter@example.com', role: 'tenant' };
  const OLIVER_LL = { uid: 'oliver-auth-uid', email: 'oliver.owner@example.com', role: 'landlord' };

  beforeAll(async () => {
    tokens.set(TOK_AGENT_1, AGENT_1);
    tokens.set(TOK_AGENT_2, AGENT_2);
    tokens.set(TOK_TENANT_1, TENANT_1);
    tokens.set(TOK_OLIVER_LL, OLIVER_LL);

    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.listen(0);
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    if (app) await app.close();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    mem.collections.clear();
    sendAgentInviteSpy.mockClear();
  });

  async function api(
    apiPath: string,
    opts: {
      method?: string;
      body?: any;
      token?: string | null;
    } = {},
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (opts.token) {
      headers.Authorization = `Bearer ${opts.token}`;
    }
    const res = await fetch(`${baseUrl}/api${apiPath}`, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: res.status, data: json };
  }

  it('passes the complete PRD §6 Friday Smoke Path and enforces security invariants', async () => {
    // ── Stage C: Agency onboarding persistence ──────────────────────────────
    const meBefore = await api('/auth/me', { token: TOK_AGENT_1 });
    expect(meBefore.status).toBe(200);
    expect(meBefore.data).toMatchObject({
      uid: AGENT_1.uid,
      role: 'agent',
      onboardingCompleted: false,
    });

    const onboardBefore = await api('/agents/onboarding', { token: TOK_AGENT_1 });
    expect(onboardBefore.status).toBe(200);
    expect(onboardBefore.data.onboardingCompleted).toBe(false);

    // Strict ValidationPipe rejects invalid operatingTrack
    const badOnboard = await api('/agents/onboarding', {
      method: 'PUT',
      token: TOK_AGENT_1,
      body: { companyName: 'Bennett & Co', operatingTrack: 'crypto' },
    });
    expect(badOnboard.status).toBe(400);

    // Persist onboarding via /user/company-profile (existing FE endpoint)
    const saveOnboard = await api('/user/company-profile', {
      method: 'PUT',
      token: TOK_AGENT_1,
      body: {
        companyName: 'Bennett & Co Lettings',
        operatingTrack: 'rent',
        officeAddress: '42 King Street, Manchester',
        redressScheme: 'The Property Ombudsman',
        redressNumber: 'TPO-4455',
        cmpProvider: 'Client Money Protect',
        cmpNumber: 'CMP-9988',
        amlNumber: 'AML-7766',
      },
    });
    expect(saveOnboard.status).toBe(200);
    expect(saveOnboard.data.onboardingCompleted).toBe(true);

    // Simulate browser reload / second device (no localStorage)
    const meAfter = await api('/auth/me', { token: TOK_AGENT_1 });
    expect(meAfter.data).toMatchObject({
      role: 'agent',
      onboardingCompleted: true,
      companyName: 'Bennett & Co Lettings',
      operatingTrack: 'rent',
    });

    const profileAfter = await api('/users/me', { token: TOK_AGENT_1 });
    expect(profileAfter.status).toBe(200);
    expect(profileAfter.data.onboardingCompleted).toBe(true);
    expect(profileAfter.data.companyProfile.redressNumber).toBe('TPO-4455');

    // Mass-assignment privilege escalation stays blocked on /users/me
    const escAttempt = await api('/users/me', {
      method: 'PUT',
      token: TOK_AGENT_1,
      body: { bio: 'Trusted agency', role: 'admin', subscriptionTier: 'enterprise' },
    });
    expect(escAttempt.status).toBe(400);

    // ── Stage F: Live Clients (Landlords / Owners) ───────────────────────────
    const addClient1 = await api('/clients/landlords', {
      method: 'POST',
      token: TOK_AGENT_1,
      body: {
        name: 'Oliver Owner',
        email: 'oliver.owner@example.com',
        phone: '+447700900111',
        companyName: 'Owner Estates Ltd',
        sendInvite: true,
      },
    });
    expect(addClient1.status).toBe(201);
    expect(addClient1.data.status).toBe('created');
    expect(addClient1.data.invitationToken).toBeTruthy();
    const landlordId = addClient1.data.id;
    const rawInviteToken = addClient1.data.invitationToken;

    expect(sendAgentInviteSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientEmail: 'oliver.owner@example.com',
        loginUrl: expect.stringContaining(encodeURIComponent(rawInviteToken)),
      }),
    );

    // Reload client list from both endpoints
    const clientsLegacy = await api('/clients/landlords', { token: TOK_AGENT_1 });
    expect(clientsLegacy.status).toBe(200);
    expect(clientsLegacy.data.users.map((u: any) => u.id)).toContain(landlordId);

    const clientsAgent = await api('/agents/landlords', { token: TOK_AGENT_1 });
    expect(clientsAgent.status).toBe(200);
    expect(clientsAgent.data.landlords.map((u: any) => u.id)).toContain(landlordId);

    // Cross-agency isolation check
    const crossRead = await api(`/clients/landlords/${landlordId}`, { token: TOK_AGENT_2 });
    expect(crossRead.status).toBe(403);
    const crossUpdate = await api(`/agents/landlords/${landlordId}`, {
      method: 'PUT',
      token: TOK_AGENT_2,
      body: { name: 'Hijacked' },
    });
    expect(crossUpdate.status).toBe(403);

    // Public token validate + landlord claim (and tenant rejection)
    const validateRes = await api(`/agents/invitations/validate?token=${encodeURIComponent(rawInviteToken)}`);
    expect(validateRes.status).toBe(200);
    expect(validateRes.data.valid).toBe(true);

    const tenantClaim = await api('/agents/invitations/claim', {
      method: 'POST',
      token: TOK_TENANT_1,
      body: { token: rawInviteToken },
    });
    expect(tenantClaim.status).toBe(403);

    const landlordClaim = await api('/agents/invitations/claim', {
      method: 'POST',
      token: TOK_OLIVER_LL,
      body: { token: rawInviteToken },
    });
    expect(landlordClaim.status).toBe(200);
    expect(landlordClaim.data.success).toBe(true);

    // ── Stage E: Live Properties ─────────────────────────────────────────────
    const createProp1 = await api('/native-properties', {
      method: 'POST',
      token: TOK_AGENT_1,
      body: {
        title: '2-Bed City Apartment',
        address: '15 Deansgate',
        city: 'Manchester',
        postcode: 'M3 4LQ',
        price: 1650,
        bedrooms: 2,
        bathrooms: 2,
        type: 'flat',
        landlordId,
      },
    });
    expect(createProp1.status).toBe(201);
    const prop1Id = createProp1.data.id;
    expect(createProp1.data.landlordId).toBe(landlordId);
    expect(createProp1.data.agencyId).toBe(AGENT_1.uid);
    expect(createProp1.data.listingVisibility).toBe('private');

    // Cannot create property for unmanaged landlord
    const spoofProp = await api('/native-properties', {
      method: 'POST',
      token: TOK_AGENT_1,
      body: {
        title: 'Spoofed Flat',
        address: '1 Fake Rd',
        postcode: 'SW1A 1AA',
        price: 1200,
        landlordId: 'someone-elses-landlord',
      },
    });
    expect(spoofProp.status).toBe(403);

    // Reload properties via both endpoints
    const agentProps = await api(`/native-properties?userId=${AGENT_1.uid}`, { token: TOK_AGENT_1 });
    expect(agentProps.status).toBe(200);
    expect(agentProps.data.map((p: any) => p.id)).toContain(prop1Id);

    const landlordProps = await api(`/agents/landlords/${landlordId}/properties`, { token: TOK_AGENT_1 });
    expect(landlordProps.status).toBe(200);
    expect(landlordProps.data.properties.map((p: any) => p.id)).toContain(prop1Id);

    // Rival agent cannot query AGENT_1's portfolio
    const rivalQuery = await api(`/native-properties?userId=${AGENT_1.uid}`, { token: TOK_AGENT_2 });
    expect(rivalQuery.status).toBe(403);

    // Ready-to-publish works for managing agent and blocks rival agent
    const readyBefore = await api(`/native-properties/${prop1Id}/ready-to-publish`, { token: TOK_AGENT_1 });
    expect(readyBefore.status).toBe(200);
    expect(readyBefore.data.ok).toBe(false);
    expect(readyBefore.data.missing).toEqual(
      expect.arrayContaining(['gas-cert', 'eicr', 'epc', 'deposit-protection']),
    );

    const readyRival = await api(`/native-properties/${prop1Id}/ready-to-publish`, { token: TOK_AGENT_2 });
    expect(readyRival.status).toBe(403);
    // Pre-publish dashboard flags missing safety compliance and live rent book composition
    const earlySummary = await api('/agents/dashboard-summary', { token: TOK_AGENT_1 });
    expect(earlySummary.status).toBe(200);
    expect(earlySummary.data.safetyAttentionCount).toBe(1);
    expect(earlySummary.data.rentListingCount).toBe(1);
    expect(earlySummary.data.rentBookMonthly).toBe(1650);

    // Attach compliance docs and publish to tenant search
    const publishRes = await api(`/native-properties/${prop1Id}`, {
      method: 'PUT',
      token: TOK_AGENT_1,
      body: {
        listingVisibility: 'public',
        status: 'vacant',
        epcRating: 'B',
        depositProtectionConfirmed: true,
        documents: [
          { type: 'gas-cert', name: 'gas.pdf', url: 'https://storage.example/gas.pdf' },
          { type: 'eicr', name: 'eicr.pdf', url: 'https://storage.example/eicr.pdf' },
          { type: 'epc', name: 'epc.pdf', url: 'https://storage.example/epc.pdf', epcRating: 'B' },
        ],
      },
    });
    expect(publishRes.status).toBe(200);
    expect(publishRes.data.listingVisibility).toBe('public');

    const publicSearch = await api('/native-properties/search?q=Deansgate');
    expect(publicSearch.status).toBe(200);
    expect(publicSearch.data.results.some((r: any) => r.id === prop1Id)).toBe(true);
    expect(publicSearch.data.results[0].agent.email).toBe('');

    // ── Stage G: Live Viewings + Role-Aware Deep Links ───────────────────────
    const createViewing = await api('/viewing-requests', {
      method: 'POST',
      token: TOK_TENANT_1,
      body: {
        propertyId: prop1Id,
        landlordId,
        requestedDate: '2026-12-22',
        requestedTime: '14:00',
        notes: 'Looking forward to viewing',
      },
    });
    expect(createViewing.status).toBe(201);
    const viewingId = createViewing.data.id;
    expect(createViewing.data.agentId).toBe(AGENT_1.uid);
    expect(createViewing.data.agencyId).toBe(AGENT_1.uid);

    // Agent sees viewing in queue after reload
    const agentViewings = await api('/viewing-requests', { token: TOK_AGENT_1 });
    expect(agentViewings.status).toBe(200);
    expect(agentViewings.data.map((v: any) => v.id)).toContain(viewingId);

    // Applicant cannot confirm their own viewing
    const tenantConfirmAttempt = await api(`/viewing-requests/${viewingId}`, {
      method: 'PUT',
      token: TOK_TENANT_1,
      body: { status: 'confirmed' },
    });
    expect(tenantConfirmAttempt.status).toBe(403);

    // Rival agent cannot update this viewing
    const rivalViewingAttempt = await api(`/viewing-requests/${viewingId}`, {
      method: 'PUT',
      token: TOK_AGENT_2,
      body: { status: 'confirmed' },
    });
    expect(rivalViewingAttempt.status).toBe(403);

    // Managing agent approves viewing -> persists on reload
    const confirmViewing = await api(`/viewing-requests/${viewingId}`, {
      method: 'PUT',
      token: TOK_AGENT_1,
      body: { status: 'confirmed', agentNotes: 'Meet at reception' },
    });
    expect(confirmViewing.status).toBe(200);
    expect(confirmViewing.data.status).toBe('confirmed');

    const reloadedViewing = await api(`/viewing-requests/${viewingId}`, { token: TOK_AGENT_1 });
    expect(reloadedViewing.status).toBe(200);
    expect(reloadedViewing.data.status).toBe('confirmed');

    // Role-aware email deep links resolve to /agent/*
    expect(portalUrl('agent', '/viewings', 'https://proptii.co')).toBe('https://proptii.co/agent/viewings');
    expect(signedContractReviewUrl('https://proptii.co', 'agent')).toBe(
      'https://proptii.co/agent/contracts?tab=signed',
    );

    // ── Stage D: Live Dashboard Summary ──────────────────────────────────────
    const summary = await api('/agents/dashboard-summary', { token: TOK_AGENT_1 });
    expect(summary.status).toBe(200);
    expect(summary.data).toEqual({
      propertyCount: 1,
      rentListingCount: 1,
      saleListingCount: 0,
      rentBookMonthly: 1650,
      vacantPropertyCount: 1,
      occupiedPropertyCount: 0,
      clientCount: 1,
      pendingViewingsCount: 0,
      upcomingViewingsCount: 1,
      unreadAlertsCount: 0,
      safetyAttentionCount: 0,
      contractsWaitingCount: 0,
    });
    // ── Do-now hardening invariants ────────────────────────────────────────────
    // Rival agency cannot poach the client by re-linking the same email
    const rivalLinkTakeover = await api('/agents/landlords', {
      method: 'POST',
      token: TOK_AGENT_2,
      body: { email: 'oliver.owner@example.com', name: 'Poached Client' },
    });
    expect(rivalLinkTakeover.status).toBe(403);
    // Public landlord check exposes only the minimal projection
    const publicCheck = await api(`/landlords/check?email=${encodeURIComponent('oliver.owner@example.com')}`);
    expect(publicCheck.status).toBe(200);
    expect(publicCheck.data.exists).toBe(true);
    expect(publicCheck.data.role).toBe('landlord');
    expect(publicCheck.data.id).toBeTruthy();
    expect(publicCheck.data.user).toBeUndefined();
    expect(publicCheck.data.phone).toBeUndefined();
    // Agent delete of a claimed (real-account-backed) record unlinks, never destroys
    const unlinkDelete = await api(`/agents/landlords/${landlordId}`, {
      method: 'DELETE',
      token: TOK_AGENT_1,
    });
    expect(unlinkDelete.status).toBe(200);
    expect(unlinkDelete.data.unlinked).toBe(true);
    const survivors = await api('/agents/landlords', { token: TOK_AGENT_1 });
    expect(survivors.status).toBe(200);
    const survivorIds = survivors.data.landlords.map((u: any) => u.id);
    expect(survivorIds).toContain(OLIVER_LL.uid);
    expect(survivorIds).not.toContain(landlordId);

    // Unlinking the active landlord detaches agency attribution from properties & viewings
    // so the agent dashboard has no ghost rows, while the landlord keeps ownership.
    const fullUnlink = await api(`/agents/landlords/${OLIVER_LL.uid}`, {
      method: 'DELETE',
      token: TOK_AGENT_1,
    });
    expect(fullUnlink.status).toBe(200);
    expect(fullUnlink.data.unlinked).toBe(true);
    expect(fullUnlink.data.detached).toMatchObject({ detachedProperties: 1, detachedViewings: 1 });

    const summaryAfterUnlink = await api('/agents/dashboard-summary', { token: TOK_AGENT_1 });
    expect(summaryAfterUnlink.status).toBe(200);
    expect(summaryAfterUnlink.data.propertyCount).toBe(0);
    expect(summaryAfterUnlink.data.clientCount).toBe(0);
    expect(summaryAfterUnlink.data.upcomingViewingsCount).toBe(0);

    const ownerStillOwnsProp = await api(`/native-properties?userId=${OLIVER_LL.uid}`, { token: TOK_OLIVER_LL });
    expect(ownerStillOwnsProp.status).toBe(200);
    expect(ownerStillOwnsProp.data.map((p: any) => p.id)).toContain(prop1Id);
  });
});
