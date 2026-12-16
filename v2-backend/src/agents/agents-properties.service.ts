import { Injectable, Logger } from '@nestjs/common';
import { NativePropertiesService } from '../services/native-properties.service';
import { sanitizePropertyAmenities } from '../utils/property-amenities';
import { mapWithConcurrency } from '../utils/http-client';
import { AgentsLandlordsService, ManagedLandlordRecord } from './agents-landlords.service';

/** Import size cap for agency-side property imports. */
export const IMPORT_MAX_PROPERTY_ROWS = 500;
const IMPORT_CONCURRENCY = 10;

export interface ImportPropertyRowResult {
  index: number;
  success: boolean;
  id?: string;
  error?: string;
}

/**
 * AgentsPropertiesService — property writes and reads on behalf of managed landlords.
 *
 * Every write stamps landlord ownership (record id + landlord email) and agency
 * attribution (agent id/email), so both the landlord (post-claim, via email
 * matching in NativePropertiesService) and the agent (via agentId/agencyId)
 * stay authorized on the resulting documents. Row-level validation keeps one
 * bad CSV line from failing an entire import.
 */
@Injectable()
export class AgentsPropertiesService {
  private readonly logger = new Logger(AgentsPropertiesService.name);

  constructor(
    private readonly landlords: AgentsLandlordsService,
    private readonly properties: NativePropertiesService,
  ) {}

  get importLimit(): number {
    return IMPORT_MAX_PROPERTY_ROWS;
  }

  /** Every property the agent manages: agency-stamped records plus their own direct listings. */
  async listManagedProperties(agentUid: string): Promise<any[]> {
    const docs = await this.properties.findAllByUser(agentUid);
    return docs;
  }

  /** Properties belonging to one managed landlord record (id and email keyed). */
  async listLandlordProperties(agentUid: string, landlordRecordId: string): Promise<any[]> {
    const landlord = await this.landlords.getManagedLandlord(agentUid, landlordRecordId);
    const landlordDocs = await this.properties.findAllByUser(landlordRecordId, landlord.email);
    const agentDocs = await this.properties.findAllByUser(agentUid);
    const docMap = new Map<string, any>();
    for (const doc of [...landlordDocs, ...agentDocs]) {
      const belongsTo =
        doc.landlordId === landlordRecordId ||
        doc.userId === landlordRecordId ||
        doc.ownerEmail === landlord.email ||
        doc.landlordEmail === landlord.email ||
        doc.agentId === agentUid ||
        doc.agencyId === agentUid;
      if (belongsTo) docMap.set(doc.id, doc);
    }
    return Array.from(docMap.values());
  }

  /**
   * Creates a property owned by the managed landlord but attributable to the agent.
   * Caller-supplied ownership fields are overridden so an agent cannot spoof
   * another landlord's portfolio.
   */
  async createManagedProperty(agentUser: any, landlord: ManagedLandlordRecord, row: any): Promise<any> {
    const agentUid = String(agentUser?.uid || '').trim();
    const agentEmail = String(agentUser?.email || '').toLowerCase().trim();
    const sanitized = sanitizePropertyAmenities(row);
    return await this.properties.create({
      ...sanitized,
      // Landlord owns the listing — id and email keyed so post-claim updates authorise cleanly.
      userId: landlord.id,
      landlordId: landlord.id,
      ownerEmail: landlord.email,
      landlordEmail: landlord.email,
      // Agency attribution keeps the agent authorised for later updates and portfolio reads.
      agentId: agentUid,
      agencyId: agentUid,
      createdByAgentId: agentUid,
      createdByAgentEmail: agentEmail,
      ...(landlord.name ? { landlordName: landlord.name } : {}),
      ...(landlord.company ? { agentCompany: landlord.company } : {}),
    });
  }

  /** Bulk import properties for a managed landlord; continues on row errors. */
  async importProperties(
    agentUser: any,
    landlord: ManagedLandlordRecord,
    rows: any[],
  ): Promise<{
    total: number;
    succeeded: number;
    failed: number;
    results: ImportPropertyRowResult[];
  }> {
    const limited = rows.slice(0, IMPORT_MAX_PROPERTY_ROWS);
    const results = await mapWithConcurrency(limited, IMPORT_CONCURRENCY, async (row, index) => {
      try {
        const rowError = this.validateImportRow(row);
        if (rowError) return { index, success: false, error: rowError };
        const created = await this.createManagedProperty(agentUser, landlord, row);
        return { index, success: true, id: created?.id };
      } catch (err: any) {
        return { index, success: false, error: err?.message || 'Unknown error' };
      }
    });
    const succeeded = results.filter((r) => r.success).length;
    if (results.length !== limited.length) {
      this.logger.warn(
        `importProperties row result mismatch: ${results.length}/${limited.length} for landlord ${landlord.id}`,
      );
    }
    return { total: rows.length, succeeded, failed: limited.length - succeeded, results };
  }

  /** Required-field checks applied before any Firestore write is attempted. */
  private validateImportRow(row: any): string | null {
    if (!row || typeof row !== 'object') return 'Row must be an object';
    if (!row.title || !row.address || !row.postcode) {
      return 'title, address and postcode are required';
    }
    const rent = Number(row.price ?? row.rentAmount ?? row.rent);
    if (!Number.isFinite(rent) || rent <= 0) {
      return 'price / rentAmount must be a positive number';
    }
    return null;
  }

  /**
   * Dashboard safety signal: properties whose gas/electrical compliance is
   * missing, expired, or expiring within 30 days. Uses document-backed
   * compliance when present, falling back to explicit expiry date fields
   * stamped by the agent property forms.
   */
  safetyAttentionCount(properties: any[]): number {
    const now = Date.now();
    const soonWindowMs = 30 * 24 * 60 * 60 * 1000;
    return properties.filter((p: any) => {
      const documents: any[] = Array.isArray(p?.documents) ? p.documents : [];
      const hasDoc = (kind: string) => documents.some((d: any) => String(d?.type || '') === kind);
      const expiryAttention = (value: any): boolean => {
        if (!value) return true;
        const ts = new Date(String(value)).getTime();
        if (Number.isNaN(ts)) return false;
        return ts - now < soonWindowMs;
      };
      const gasOk = hasDoc('gas-cert') || !expiryAttention(p?.gasSafetyExpiry);
      const electricalOk = hasDoc('eicr') || !expiryAttention(p?.electricalReportExpiry);
      return !(gasOk && electricalOk);
    }).length;
  }
}
