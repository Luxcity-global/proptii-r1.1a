import {
  Injectable,
  Logger,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import { serializeUserDates } from '../utils/firestore-date';
import { sanitizeUserProfileUpdate } from '../dto/user-profile.dto';
import {
  detachAgencyFromLandlordResources,
  isManagedByAgent,
  isRealAccountRecord,
} from '../utils/agency-access';
import { AgentInvitationsService } from './agent-invitations.service';

/** Import size caps for the agency-side bulk endpoints. */
export const IMPORT_MAX_LANDLORD_ROWS = 200;

/** Contract statuses treated as "awaiting recipient action" on the agent dashboard. */
const CONTRACT_WAITING_STATUSES = ['sent', 'pending', 'waiting'];

export interface ManagedLandlordRecord {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  company?: string;
  status?: string;
  agencyId?: string;
}

export interface ImportLandlordRow {
  email: string;
  name?: string;
  phone?: string;
  company?: string;
  notes?: string;
  entityType?: 'individual' | 'company' | 'joint';
  companyRegNumber?: string;
  purpose?: 'rent' | 'sale' | 'both';
  taxResidency?: 'uk_resident' | 'overseas';
  serviceTier?: string;
}

export interface ImportLandlordRowResult {
  index: number;
  email: string;
  status: 'created' | 'linked' | 'duplicate_in_batch' | 'failed';
  id?: string;
  invitationToken?: string;
  error?: string;
}

/** Owner classification fields shared by add / update / import paths. */
function ownerFieldPatch(row: ImportLandlordRow): Record<string, any> {
  const patch: Record<string, any> = {};
  if (row.entityType) patch.entityType = row.entityType;
  if (row.companyRegNumber) patch.companyRegNumber = row.companyRegNumber;
  if (row.purpose) patch.purpose = row.purpose;
  if (row.taxResidency) patch.taxResidency = row.taxResidency;
  if (row.serviceTier) patch.serviceTier = row.serviceTier;
  return patch;
}

/**
 * AgentsLandlordsService — the agency-side landlord book.
 *
 * Owns the `users` records that represent landlords managed by an agent:
 * listing them, verifying agency ownership of a record, and linking or
 * inviting landlords during single-add and bulk-import flows. Invitation
 * lifecycle (tokens, emails, claims) is delegated to AgentInvitationsService;
 * property writes live in AgentsPropertiesService.
 */
@Injectable()
export class AgentsLandlordsService {
  private readonly logger = new Logger(AgentsLandlordsService.name);

  constructor(private readonly invitations: AgentInvitationsService) {}

  private get db() {
    if (!admin.apps.length) return null;
    try { return admin.firestore(); } catch { return null; }
  }
  private get usersCol() {
    const db = this.db;
    return db ? db.collection('users') : null;
  }

  get importLimit(): number {
    return IMPORT_MAX_LANDLORD_ROWS;
  }

  private unavailable(): never {
    throw new ServiceUnavailableException('Database service is currently unavailable');
  }

  /** Landlord records (users docs) managed by the calling agent. */
  async listManagedLandlords(agentUid: string): Promise<ManagedLandlordRecord[]> {
    const col = this.usersCol;
    if (!col) this.unavailable();
    try {
      const [byAgency, byManagedBy] = await Promise.all([
        col.where('agencyId', '==', agentUid).limit(500).get(),
        col.where('managedByAgentId', '==', agentUid).limit(500).get(),
      ]);
      const docMap = new Map<string, any>();
      for (const d of [...byAgency.docs, ...byManagedBy.docs]) {
        if (docMap.has(d.id)) continue;
        const record = serializeUserDates({ id: d.id, ...d.data() }) as any;
        if (!record.role || record.role === 'landlord' || record.role === 'agent') {
          docMap.set(d.id, record);
        }
      }
      const records = Array.from(docMap.values());
      const supersededStubIds = new Set<string>();
      for (const r of records) {
        if (r.linkedLandlordRecordId && docMap.has(r.id)) {
          supersededStubIds.add(r.linkedLandlordRecordId);
        }
        if (r.status === 'claimed' && r.authUid && docMap.has(r.authUid)) {
          supersededStubIds.add(r.id);
        }
      }
      return records.filter((r) => !supersededStubIds.has(r.id));
    } catch (err: any) {
      this.logger.warn(`listManagedLandlords error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to load the managed landlord book');
    }
  }

  /**
   * Load a landlord record and verify the calling agent manages it.
   * Ownership: record.agencyId === agentUid, record id === agentUid (agent's own profile),
   * or record.managedByAgentId === agentUid.
   */
  async getManagedLandlord(agentUid: string, landlordRecordId: string): Promise<ManagedLandlordRecord> {
    const col = this.usersCol;
    if (!col) this.unavailable();
    const doc = await col.doc(landlordRecordId).get();
    if (!doc.exists) throw new NotFoundException('Landlord record not found');
    const data: any = doc.data() || {};
    if (!isManagedByAgent(data, agentUid, landlordRecordId)) {
      throw new ForbiddenException('This landlord is not managed by your agency');
    }
    return {
      id: doc.id,
      email: String(data.email || '').toLowerCase().trim(),
      name: data.name || data.displayName || undefined,
      phone: data.phone || undefined,
      company: data.company || data.companyName || undefined,
      status: data.status || undefined,
      agencyId: data.agencyId,
    };
  }

  /**
   * Add one landlord to the agent's book.
   * - Existing users doc with that email (landlord/agent) → link it to the agency,
   *   unless another agency already manages it.
   * - No account yet → create an invited stub record the landlord can claim later.
   */
  async addManagedLandlord(
    agentUid: string,
    row: ImportLandlordRow,
    opts: { sendEmail?: boolean } = {},
  ): Promise<{ status: 'created' | 'linked'; id: string; invitationToken?: string }> {
    const col = this.usersCol;
    if (!col) this.unavailable();
    const email = String(row.email || '').toLowerCase().trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('A valid landlord email is required');
    }

    // 1. Link an existing account when one already exists for the email.
    const existing = await col.where('email', '==', email).limit(5).get();
    const existingDoc = existing.docs.find((d) => {
      const r: any = d.data() || {};
      return r.role === 'landlord' || r.role === 'agent';
    });
    if (existingDoc) {
      const recordId = existingDoc.id;
      const record: any = existingDoc.data() || {};
      const alreadyManagedBy =
        record.agencyId || record.managedByAgentId;
      if (
        recordId !== agentUid &&
        alreadyManagedBy &&
        record.agencyId !== agentUid &&
        record.managedByAgentId !== agentUid
      ) {
        throw new ForbiddenException('This landlord is already managed by another agency');
      }
      await col.doc(recordId).set(
        {
          agencyId: agentUid,
          managedByAgentId: agentUid,
          agencyLinkedAt: new Date().toISOString(),
          status: 'linked',
          ...(row.name ? { name: row.name } : {}),
          ...(row.phone ? { phone: row.phone } : {}),
          ...(row.company ? { company: row.company } : {}),
          ...(row.notes ? { agencyNotes: row.notes } : {}),
          ...ownerFieldPatch(row),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return { status: 'linked', id: recordId };
    }

    // 2. No account — create an invited stub owned by the agency.
    const stubId = `landlord_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
    await col.doc(stubId).set({
      id: stubId,
      email,
      name: row.name || '',
      phone: row.phone || '',
      company: row.company || '',
      role: 'landlord',
      status: 'invited',
      source: 'agent_import',
      agencyId: agentUid,
      managedByAgentId: agentUid,
      agencyNotes: row.notes || '',
      ...ownerFieldPatch(row),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    const invitationToken = await this.invitations.issueInvitation(agentUid, stubId, email, {
      sendEmail: opts.sendEmail !== false,
    });
    return { status: 'created', id: stubId, invitationToken };
  }

  /** Update a managed landlord record after verifying agency ownership. */
  async updateManagedLandlord(
    agentUid: string,
    landlordRecordId: string,
    updates: {
      name?: string;
      phone?: string;
      company?: string;
      notes?: string;
      address?: string;
      entityType?: 'individual' | 'company' | 'joint';
      companyRegNumber?: string;
      purpose?: 'rent' | 'sale' | 'both';
      taxResidency?: 'uk_resident' | 'overseas';
      serviceTier?: string;
    },
  ): Promise<{ success: boolean; id: string }> {
    const col = this.usersCol;
    if (!col) this.unavailable();
    await this.getManagedLandlord(agentUid, landlordRecordId);

    const safeUpdates = sanitizeUserProfileUpdate(updates, false);
    if (updates?.company !== undefined) safeUpdates.company = updates.company;
    if (updates?.notes !== undefined) safeUpdates.agencyNotes = updates.notes;
    Object.assign(safeUpdates, ownerFieldPatch(updates as ImportLandlordRow));

    try {
      await col.doc(landlordRecordId).set(
        {
          ...safeUpdates,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    } catch (err: any) {
      this.logger.warn(`updateManagedLandlord error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to update the managed landlord record');
    }
    return { success: true, id: landlordRecordId };
  }

  /**
   * Delete a managed landlord record after verifying agency ownership.
   * Only unclaimed agency stubs are removed; records backing a real account are
   * unlinked from the agency so the landlord's profile document survives.
   */
  async deleteManagedLandlord(
    agentUid: string,
    landlordRecordId: string,
  ): Promise<{ success: boolean; id: string; unlinked: boolean; detached?: { detachedProperties: number; detachedViewings: number; detachedContracts: number } }> {
    const col = this.usersCol;
    if (!col) this.unavailable();
    const record = await this.getManagedLandlord(agentUid, landlordRecordId);
    const doc = await col.doc(landlordRecordId).get();
    const data: any = doc.data() || {};
    if (landlordRecordId === agentUid) {
      throw new BadRequestException('Cannot delete your own agency account.');
    }
    const backsRealAccount = isRealAccountRecord(landlordRecordId, data);
    try {
      if (backsRealAccount) {
        await col.doc(landlordRecordId).set(
          {
            agencyId: admin.firestore.FieldValue.delete(),
            managedByAgentId: admin.firestore.FieldValue.delete(),
            agencyLinkedAt: admin.firestore.FieldValue.delete(),
            agencyNotes: admin.firestore.FieldValue.delete(),
            status: admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        const detached = this.db
          ? await detachAgencyFromLandlordResources(this.db, agentUid, landlordRecordId, record.email, {
              authUid: data?.authUid,
            })
          : undefined;
        return { success: true, id: landlordRecordId, unlinked: true, ...(detached ? { detached } : {}) };
      }
      await col.doc(landlordRecordId).delete();
      const detached = this.db
        ? await detachAgencyFromLandlordResources(this.db, agentUid, landlordRecordId, record.email, {
            archiveUnclaimedStub: true,
          })
        : undefined;
      return { success: true, id: landlordRecordId, unlinked: false, ...(detached ? { detached } : {}) };
    } catch (err: any) {
      this.logger.warn(`deleteManagedLandlord error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to delete the managed landlord record');
    }
  }

  /**
   * Count contracts awaiting recipient action that carry this agent's
   * attribution (agentId / agencyId / createdByAgentId stamping).
   */
  async countWaitingContracts(agentUid: string): Promise<number> {
    const db = this.db;
    if (!db) return 0;
    try {
      const contracts = db.collection('contracts');
      const [byAgent, byAgency, byCreator] = await Promise.all([
        contracts.where('agentId', '==', agentUid).where('status', 'in', CONTRACT_WAITING_STATUSES).limit(500).get(),
        contracts.where('agencyId', '==', agentUid).where('status', 'in', CONTRACT_WAITING_STATUSES).limit(500).get(),
        contracts.where('createdByAgentId', '==', agentUid).where('status', 'in', CONTRACT_WAITING_STATUSES).limit(500).get(),
      ]);
      const ids = new Set<string>();
      for (const snap of [byAgent, byAgency, byCreator]) {
        for (const d of snap.docs) ids.add(d.id);
      }
      return ids.size;
    } catch (err: any) {
      this.logger.warn(`countWaitingContracts error: ${err?.message || err}`);
      return 0;
    }
  }

  /** Bulk import landlords; dedupes by email inside the payload and continues on row errors. */
  async importLandlords(
    agentUid: string,
    rows: ImportLandlordRow[],
    opts: { sendEmails?: boolean } = {},
  ): Promise<{
    total: number;
    created: number;
    linked: number;
    duplicatesInBatch: number;
    failed: number;
    results: ImportLandlordRowResult[];
  }> {
    const limited = rows.slice(0, IMPORT_MAX_LANDLORD_ROWS);
    const seenEmails = new Set<string>();
    const results: ImportLandlordRowResult[] = [];
    let created = 0;
    let linked = 0;
    let duplicates = 0;
    let failed = 0;

    for (let index = 0; index < limited.length; index++) {
      const row = limited[index];
      const email = String(row?.email || '').toLowerCase().trim();
      if (!email) {
        failed++;
        results.push({ index, email: '', status: 'failed', error: 'Missing landlord email' });
        continue;
      }
      if (seenEmails.has(email)) {
        duplicates++;
        results.push({ index, email, status: 'duplicate_in_batch' });
        continue;
      }
      seenEmails.add(email);
      try {
        const outcome = await this.addManagedLandlord(agentUid, row, {
          sendEmail: opts.sendEmails === true,
        });
        if (outcome.status === 'created') created++;
        else linked++;
        results.push({
          index,
          email,
          status: outcome.status,
          id: outcome.id,
          invitationToken: outcome.invitationToken,
        });
      } catch (err: any) {
        failed++;
        results.push({ index, email, status: 'failed', error: err?.message || 'Unknown error' });
      }
    }

    return {
      total: rows.length,
      created,
      linked,
      duplicatesInBatch: duplicates,
      failed,
      results,
    };
  }
}
