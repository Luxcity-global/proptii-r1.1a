import { Injectable, NotFoundException, InternalServerErrorException, Optional, BadRequestException } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { UprnMatchService } from '../gov-data/services/uprn-match.service';
import { getRedisClient } from '../utils/redis-client';
import { ReadyToPublishService } from './ready-to-publish.service';
import { OwnershipClaimsService } from './ownership-claims.service';
import { buildAddressMatchKey } from '../utils/address-match-key';
import { isPubliclySearchable } from '../utils/listing-visibility';

const NATIVE_SEARCH_STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'in', 'at', 'on', 'near', 'around', 'by', 'to',
  'for', 'of', 'with', 'without', 'within', 'from', 'under', 'below', 'over',
  'above', 'max', 'min', 'between', 'rent', 'rental', 'let', 'buy', 'sale',
  'purchase', 'pcm', 'pw', 'per', 'month', 'week', 'bed', 'beds', 'bedroom',
  'bedrooms', 'br', 'flat', 'flats', 'apartment', 'apartments', 'house', 'houses',
  'studio', 'studios', 'bungalow', 'bungalows', 'property', 'properties', 'home',
  'homes', 'listing', 'listings', 'good', 'nice', 'great', 'quiet', 'modern',
  'cheap', 'luxury', 'looking', 'find', 'search', 'schools', 'school', 'station',
  'stations', 'shops', 'park', 'parks', 'pet', 'pets', 'friendly', 'bills',
  'included', 'parking', 'garden', 'balcony', 'furnished', 'unfurnished',
]);

function matchesNaturalLanguageQuery(doc: any, rawQuery?: string): boolean {
  const q = (rawQuery || '').toLowerCase().trim();
  if (!q) return true;

  const haystack = [
    doc.title,
    doc.address,
    doc.city,
    doc.postcode,
    doc.description,
    doc.notes,
    doc.propertyType,
    ...(Array.isArray(doc.amenities) ? doc.amenities : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (haystack.includes(q)) return true;

  const isStudio = /\bstudio\b/i.test(q);
  const bedsMatch = q.match(/\b(\d+)\s*(?:bed|beds|bedroom|bedrooms|br)\b/i);
  const requestedBeds = isStudio ? 0 : bedsMatch ? parseInt(bedsMatch[1], 10) : null;

  if (
    requestedBeds !== null &&
    doc.bedrooms !== undefined &&
    doc.bedrooms !== null &&
    doc.bedrooms !== ''
  ) {
    if (Number(doc.bedrooms) !== requestedBeds) return false;
  }

  const tokens = q
    .split(/[\s,;!?/()]+/)
    .map((t) => t.trim())
    .filter((t) => {
      if (!t || NATIVE_SEARCH_STOP_WORDS.has(t)) return false;
      if (/^£?\d+(?:,\d+)*k?(?:pcm|pw)?$/i.test(t)) return false;
      return true;
    });

  if (tokens.length === 0) return true;
  return tokens.every((t) => haystack.includes(t));
}

function filterSearchableDocs(docs: any[], query?: string): any[] {
  return docs.filter((d: any) => isPubliclySearchable(d) && matchesNaturalLanguageQuery(d, query));
}

function isPropertyAuthorized(existing: any, userId?: string, userEmail?: string): boolean {
  if (!existing) return false;

  const uid = (userId || '').trim();
  const email = (userEmail || '').trim().toLowerCase();

  // 1. Direct UID matching across UID-like fields
  if (uid) {
    if (existing.userId && String(existing.userId).trim() === uid) return true;
    if (existing.landlordId && String(existing.landlordId).trim() === uid) return true;
    if (existing.ownerId && String(existing.ownerId).trim() === uid) return true;
    // Agent-managed listings — the agency keeps write access to the portfolio
    if (existing.agentId && String(existing.agentId).trim() === uid) return true;
    if (existing.agencyId && String(existing.agencyId).trim() === uid) return true;
    if (existing.createdByAgentId && String(existing.createdByAgentId).trim() === uid) return true;
  }

  // 2. Direct Email matching across all potential email/user fields
  if (email) {
    const candidateEmails = [
      existing.ownerEmail,
      existing.landlordEmail,
      existing.email,
      existing.userEmail,
      existing.userId,     // often saved as email
      existing.landlordId, // often saved as email
      existing.agentEmail,
      existing.createdByAgentEmail, // agency-side creator of imported listings
    ]
      .filter(Boolean)
      .map(e => String(e).trim().toLowerCase());

    if (candidateEmails.includes(email)) return true;
  }

  // 3. Reverse UID match if UID passed is an email
  if (uid && uid.includes('@')) {
    const uidEmail = uid.toLowerCase();
    const candidateEmails = [
      existing.ownerEmail,
      existing.landlordEmail,
      existing.email,
      existing.userEmail,
      existing.userId,
      existing.landlordId,
    ]
      .filter(Boolean)
      .map(e => String(e).trim().toLowerCase());

    if (candidateEmails.includes(uidEmail)) return true;
  }

  return false;
}

export function checkSpecificationAnomaly(bedrooms?: any, bathrooms?: any): string | null {
  const beds = parseInt(bedrooms, 10);
  const baths = parseInt(bathrooms, 10);
  if (isNaN(beds) || isNaN(baths)) return null;
  if (beds === 0 && baths > 1) {
    return 'Studio property configured with multiple bathrooms';
  }
  if (beds === 1 && baths >= 3) {
    return '1-bedroom property configured with 3 or more bathrooms';
  }
  if (beds >= 2 && baths > beds + 2) {
    return `Bathroom count (${baths}) unusually exceeds bedroom count (${beds})`;
  }
  return null;
}

export interface PaginatedSearchOptions {
  query?: string;
  limit?: number;
  status?: string;
  cursor?: string;
}

@Injectable()
export class NativePropertiesService {
  constructor(
    private readonly readyToPublish: ReadyToPublishService,
    @Optional() private readonly ownershipClaims?: OwnershipClaimsService,
    @Optional() private readonly uprnMatchService?: UprnMatchService,
  ) {}

  /** Reject writes that would make a property publicly searchable without compliance / verification. */
  private async assertReadyToPublishOrThrow(
    landlordId: string,
    propertyId: string | undefined,
    nextStatus: string | undefined | null,
    previousStatus: string | undefined | null,
    documentsHint?: any[],
    nextVisibility?: string | null,
    previousVisibility?: string | null,
    propertyHint?: Record<string, any>,
  ) {
    if (
      !this.readyToPublish.wouldBecomeSearchable(
        nextStatus,
        previousStatus,
        nextVisibility,
        previousVisibility,
      )
    ) {
      return;
    }

    const result = await this.readyToPublish.check(landlordId, propertyId, documentsHint, propertyHint);
    if (result.ok) return;

    throw new BadRequestException({
      message: 'Property cannot be made available until verification items are submitted.',
      code: 'C1_VERIFICATION_REQUIRED',
      missing: result.missing,
    });
  }

  private get db() {
    if (!admin.apps.length) return null;
    try {
      return admin.firestore();
    } catch {
      return null;
    }
  }

  private get collection() {
    const db = this.db;
    return db ? db.collection('properties') : null;
  }

  /**
   * Updates portfolio_summary document for the landlord with FieldValue.increment()
   * Pre-aggregates property count and total monthly rent (Task p4-9)
   */
  private async updateLandlordPortfolioSummary(
    landlordId: string,
    deltas: { properties?: number; monthlyRent?: number; occupied?: number },
  ) {
    const db = this.db;
    if (!db || !landlordId) return;

    try {
      const summaryRef = db.collection('portfolio_summary').doc(landlordId);
      const updatePayload: Record<string, any> = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      if (deltas.properties !== undefined) {
        updatePayload.totalProperties = admin.firestore.FieldValue.increment(deltas.properties);
      }
      if (deltas.monthlyRent !== undefined) {
        updatePayload.monthlyRent = admin.firestore.FieldValue.increment(deltas.monthlyRent);
      }
      if (deltas.occupied !== undefined) {
        updatePayload.occupiedProperties = admin.firestore.FieldValue.increment(deltas.occupied);
      }

      await summaryRef.set(updatePayload, { merge: true });

      // Invalidate Redis portfolio summary cache
      const redis = getRedisClient();
      if (redis) {
        await redis.del(`insights:portfolio:${landlordId}`);
      }
    } catch (err: any) {
      console.warn(`[NativePropertiesService] portfolio_summary pre-aggregation error: ${err?.message || err}`);
    }
  }

  /**
   * Indexed property search with cursor pagination (Task p4-5)
   */
  async searchPublicPaginated(options: PaginatedSearchOptions) {
    const col = this.collection;
    if (!col) return { results: [], nextCursor: null, total: 0 };

    const limitNum = Math.min(Math.max(options.limit || 50, 1), 200);

    try {
      let queryRef: admin.firestore.Query = col;

      if (options.status) {
        queryRef = queryRef.where('status', '==', options.status);
      }

      // Order by createdAt descending for deterministic cursor pagination
      queryRef = queryRef.orderBy('createdAt', 'desc');

      if (options.cursor) {
        const cursorDoc = await col.doc(options.cursor).get();
        if (cursorDoc.exists) {
          queryRef = queryRef.startAfter(cursorDoc);
        }
      }

      queryRef = queryRef.limit(limitNum + 1);

      const snapshot = await queryRef.get();
      let docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

      let nextCursor: string | null = null;
      if (docs.length > limitNum) {
        const lastItem = docs[limitNum - 1];
        nextCursor = lastItem.id;
        docs = docs.slice(0, limitNum);
      }

      // C2: exclude private / non-searchable listings and apply token-aware query filtering.
      docs = filterSearchableDocs(docs, options.query);

      return { results: docs, nextCursor, total: docs.length };
    } catch (err: any) {
      console.warn('[NativePropertiesService] Firestore searchPublicPaginated fallback:', err?.message || err);
      // Fallback to basic query if composite index is pending
      const fallbackSnapshot = await col.limit(limitNum).get();
      const rawFallbackDocs = fallbackSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      const fallbackDocs = filterSearchableDocs(rawFallbackDocs, options.query);
      return { results: fallbackDocs, nextCursor: null, total: fallbackDocs.length };
    }
  }

  async searchPublic(query = '', limit = 50) {
    const res = await this.searchPublicPaginated({ query, limit });
    return res.results;
  }

  async findAllByUser(userId?: string, email?: string) {
    const col = this.collection;
    if (!col) return [];

    try {
      const docMap = new Map<string, any>();

      if (userId) {
        const [s1, s2, s8, s9, s10] = await Promise.all([
          col.where('userId', '==', userId).get().catch(() => ({ docs: [] })),
          col.where('landlordId', '==', userId).get().catch(() => ({ docs: [] })),
          // Agent-managed portfolios — listings created on behalf of client landlords
          col.where('agentId', '==', userId).get().catch(() => ({ docs: [] })),
          col.where('agencyId', '==', userId).get().catch(() => ({ docs: [] })),
          col.where('createdByAgentId', '==', userId).get().catch(() => ({ docs: [] })),
        ]);
        s1.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s2.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s8.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s9.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s10.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
      }

      if (email) {
        const mail = email.toLowerCase().trim();
        const [s3, s4, s5, s6, s7] = await Promise.all([
          col.where('ownerEmail', '==', mail).get().catch(() => ({ docs: [] })),
          col.where('landlordEmail', '==', mail).get().catch(() => ({ docs: [] })),
          col.where('email', '==', mail).get().catch(() => ({ docs: [] })),
          col.where('userId', '==', mail).get().catch(() => ({ docs: [] })),
          col.where('landlordId', '==', mail).get().catch(() => ({ docs: [] })),
        ]);
        s3.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s4.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s5.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s6.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
        s7.docs.forEach((doc: any) => docMap.set(doc.id, { id: doc.id, ...doc.data() }));
      }

      return Array.from(docMap.values());
    } catch (err: any) {
      console.warn('[NativePropertiesService] Firestore findAllByUser error:', err?.message || err);
      return [];
    }
  }

  async findById(id: string) {
    const col = this.collection;
    if (!col) return null;

    try {
      const doc = await col.doc(id).get();
      if (!doc.exists) {
        return null;
      }
      return { id: doc.id, ...doc.data() };
    } catch (err: any) {
      console.warn('[NativePropertiesService] Firestore findById error:', err?.message || err);
      return null;
    }
  }

  async create(data: any) {
    const col = this.collection;
    if (!col) {
      throw new InternalServerErrorException('Firestore database connection is unavailable. Property could not be saved to DB.');
    }

    try {
      const landlordId = data.landlordId || data.userId;
      // C2: new listings are private unless explicitly published to search.
      const listingVisibility = data?.listingVisibility === 'public' ? 'public' : 'private';
      await this.assertReadyToPublishOrThrow(
        landlordId,
        undefined,
        data?.status,
        undefined,
        data?.documents,
        listingVisibility,
        undefined,
        data,
      );

      const docRef = col.doc();
      const specWarning = checkSpecificationAnomaly(data?.bedrooms, data?.bathrooms ?? data?.bathroom_count);
      if (specWarning) {
        console.warn(`[NativePropertiesService] Property specification anomaly: ${specWarning}`);
      }

      // ── Task p4-8: Store resolved UPRN on property document at creation ──────
      let resolvedUprn = data?.uprn || null;
      if (!resolvedUprn && this.uprnMatchService && data?.postcode) {
        try {
          const matchResult = await this.uprnMatchService.match({
            paon: data?.address || '',
            saon: '',
            street: data?.address || '',
            postcode: data?.postcode || '',
          });
          if (matchResult && matchResult.uprn) {
            resolvedUprn = matchResult.uprn;
            console.log(`[NativePropertiesService] Resolved UPRN ${resolvedUprn} for address "${data?.address}, ${data?.postcode}"`);
          }
        } catch (uprnErr: any) {
          console.warn(`[NativePropertiesService] UPRN resolution non-fatal warning: ${uprnErr?.message}`);
        }
      }

      const rentAmount = Number(data?.rentAmount || data?.price || 0);
      const addressMatchKey = buildAddressMatchKey({
        address: data?.address,
        postcode: data?.postcode,
        city: data?.city,
        uprn: resolvedUprn || data?.uprn,
      });

      const propertyData = {
        ...data,
        id: docRef.id,
        listingVisibility,
        ...(listingVisibility === 'public' ? { listingEverPublished: true } : {}),
        addressMatchKey,
        uprn: resolvedUprn,
        price: rentAmount || data?.price,
        rentAmount: rentAmount || data?.price,
        specificationWarning: specWarning || null,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await docRef.set(propertyData);
      console.log(`[NativePropertiesService] Successfully saved property ${docRef.id} to Firestore.`);

      // H4 — hold newcomer publish if another landlord already claims this address.
      // Never auto-unpublish an incumbent; force newcomer private if a claim is opened.
      if (this.ownershipClaims && landlordId) {
        try {
          const hold = await this.ownershipClaims.detectAndHoldNewcomer({
            propertyId: docRef.id,
            landlordId,
            address: data?.address,
            postcode: data?.postcode,
            city: data?.city,
            uprn: resolvedUprn,
            ownerEmail: data?.ownerEmail,
          });
          if (hold.claimInReview) {
            (propertyData as any).claimInReview = true;
            (propertyData as any).claimCaseId = hold.claimCaseId;
            (propertyData as any).addressMatchKey = hold.addressMatchKey;
            (propertyData as any).listingVisibility = 'private';
            await docRef.set(
              { listingVisibility: 'private', claimInReview: true, claimCaseId: hold.claimCaseId },
              { merge: true },
            );
          }
        } catch (claimErr: any) {
          console.warn(`[NativePropertiesService] H4 claim detect non-fatal: ${claimErr?.message || claimErr}`);
        }
      }

      // ── Task p4-9: Pre-aggregate landlord financials with FieldValue.increment() ──
      if (landlordId) {
        await this.updateLandlordPortfolioSummary(landlordId, {
          properties: 1,
          monthlyRent: rentAmount > 0 ? rentAmount : 0,
        });
      }

      return propertyData;
    } catch (err: any) {
      console.error('[NativePropertiesService] Failed to save property to Firestore:', err);
      throw new InternalServerErrorException(`Failed to save property to database: ${err?.message || err}`);
    }
  }

  async update(id: string, userId: string, userEmail: string, data: any) {
    const col = this.collection;
    if (!col) {
      throw new InternalServerErrorException('Firestore database connection is unavailable.');
    }

    const docRef = col.doc(id);
    const doc = await docRef.get();
    if (!doc.exists) {
      throw new NotFoundException('Property not found');
    }

    const existing = doc.data();
    if (!isPropertyAuthorized(existing, userId, userEmail)) {
      throw new NotFoundException('Property not found or unauthorized');
    }

    // Clean undefined values to prevent Firestore driver errors
    const cleanedData = JSON.parse(JSON.stringify(data, (key, value) => value === undefined ? null : value));

    // Match the status coercion below (tenant cleared → vacant) so the C1 gate sees the real outcome.
    let nextStatus =
      cleanedData.status !== undefined && cleanedData.status !== null
        ? cleanedData.status
        : existing?.status;
    if (cleanedData.status === 'vacant' || cleanedData.tenantId === null) {
      nextStatus = cleanedData.status || 'vacant';
    }
    const landlordId = existing?.landlordId || existing?.userId || userId;
    const nextVisibility =
      cleanedData.listingVisibility !== undefined && cleanedData.listingVisibility !== null
        ? cleanedData.listingVisibility
        : existing?.listingVisibility;

    // H4 — block newcomer publish while claim is in review (never auto-unpublish incumbent).
    if (
      this.ownershipClaims &&
      String(nextVisibility || '').toLowerCase() === 'public' &&
      String(existing?.listingVisibility || '').toLowerCase() !== 'public'
    ) {
      await this.ownershipClaims.assertCanPublish(id);
    }

    await this.assertReadyToPublishOrThrow(
      landlordId,
      id,
      nextStatus,
      existing?.status,
      cleanedData.documents ?? existing?.documents,
      nextVisibility,
      existing?.listingVisibility,
      { ...(existing || {}), ...cleanedData },
    );

    // Keep match key fresh on address/postcode edits; re-check duplicates for newcomers.
    if (
      cleanedData.address !== undefined ||
      cleanedData.postcode !== undefined ||
      cleanedData.city !== undefined ||
      cleanedData.uprn !== undefined
    ) {
      cleanedData.addressMatchKey = buildAddressMatchKey({
        address: cleanedData.address ?? existing?.address,
        postcode: cleanedData.postcode ?? existing?.postcode,
        city: cleanedData.city ?? existing?.city,
        uprn: cleanedData.uprn ?? existing?.uprn,
      });
    }

    const mergedBeds = cleanedData.bedrooms !== undefined ? cleanedData.bedrooms : existing?.bedrooms;
    const mergedBaths = cleanedData.bathrooms !== undefined ? cleanedData.bathrooms : (cleanedData.bathroom_count !== undefined ? cleanedData.bathroom_count : (existing?.bathrooms ?? existing?.bathroom_count));
    const specWarning = checkSpecificationAnomaly(mergedBeds, mergedBaths);
    if (specWarning) {
      console.warn(`[NativePropertiesService] Property update specification anomaly: ${specWarning}`);
    }

    const updatedData: Record<string, any> = {
      ...cleanedData,
      specificationWarning: specWarning || null,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    // Once published, keep a sticky flag so the FE can show the visibility toggle
    // even after the listing is later hidden from search.
    if (
      String(nextVisibility || '').toLowerCase() === 'public' ||
      existing?.listingEverPublished === true ||
      String(existing?.listingVisibility || '').toLowerCase() === 'public'
    ) {
      updatedData.listingEverPublished = true;
    }

    if (cleanedData.status === 'vacant' || cleanedData.tenantId === null) {
      updatedData.status = cleanedData.status || 'vacant';
      updatedData.tenantId = null;
      updatedData.tenant = null;
    }

    // Adjust rent delta if price changed
    const oldRent = Number(existing?.price || existing?.rentAmount || 0);
    const newRent = Number(cleanedData?.price || cleanedData?.rentAmount || oldRent);
    const rentDiff = newRent - oldRent;

    await docRef.update(updatedData);

    if (
      this.ownershipClaims &&
      landlordId &&
      (cleanedData.address !== undefined ||
        cleanedData.postcode !== undefined ||
        cleanedData.city !== undefined ||
        cleanedData.uprn !== undefined)
    ) {
      try {
        await this.ownershipClaims.detectAndHoldNewcomer({
          propertyId: id,
          landlordId,
          address: updatedData.address ?? existing?.address,
          postcode: updatedData.postcode ?? existing?.postcode,
          city: updatedData.city ?? existing?.city,
          uprn: updatedData.uprn ?? existing?.uprn,
          ownerEmail: existing?.ownerEmail || userEmail,
        });
      } catch (claimErr: any) {
        console.warn(`[NativePropertiesService] H4 claim re-check non-fatal: ${claimErr?.message || claimErr}`);
      }
    }

    if (landlordId) {
      const wasArchived = existing?.status === 'archived' || existing?.archived === true || existing?.isArchived === true;
      const isNowArchived = updatedData?.status === 'archived' || updatedData?.archived === true || updatedData?.isArchived === true;

      if (!wasArchived && isNowArchived) {
        await this.updateLandlordPortfolioSummary(landlordId, {
          properties: -1,
          monthlyRent: oldRent > 0 ? -oldRent : 0,
        });
      } else if (wasArchived && !isNowArchived) {
        await this.updateLandlordPortfolioSummary(landlordId, {
          properties: 1,
          monthlyRent: newRent > 0 ? newRent : 0,
        });
      } else if (!isNowArchived && rentDiff !== 0) {
        await this.updateLandlordPortfolioSummary(landlordId, {
          monthlyRent: rentDiff,
        });
      }
    }

    return { id, ...existing, ...updatedData };
  }

  async remove(id: string, userId: string, userEmail: string) {
    const col = this.collection;
    if (!col) {
      throw new InternalServerErrorException('Firestore database connection is unavailable.');
    }

    const docRef = col.doc(id);
    const doc = await docRef.get();
    if (!doc.exists) {
      throw new NotFoundException('Property not found');
    }

    const existing = doc.data();
    if (!isPropertyAuthorized(existing, userId, userEmail)) {
      throw new NotFoundException('Property not found or unauthorized');
    }

    const rentAmount = Number(existing?.price || existing?.rentAmount || 0);
    const landlordId = existing?.landlordId || existing?.userId || userId;

    await docRef.delete();

    // ── Task p4-9: Decrement portfolio summary on property deletion ──────────
    if (landlordId) {
      await this.updateLandlordPortfolioSummary(landlordId, {
        properties: -1,
        monthlyRent: rentAmount > 0 ? -rentAmount : 0,
      });
    }

    // If documents were assigned to this property in landlord_documents, permanently remove them
    try {
      const db = this.db;
      if (db) {
        const snap = await db.collection('landlord_documents').where('propertyId', '==', id).get();
        if (!snap.empty) {
          const batch = db.batch();
          snap.docs.forEach(d => {
            batch.delete(d.ref);
          });
          await batch.commit();
        }
      }
    } catch (docCleanupErr: any) {
      console.warn(`[NativePropertiesService] Could not clean up documents for property ${id}:`, docCleanupErr?.message);
    }

    return { success: true };
  }
}
