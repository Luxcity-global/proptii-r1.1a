import * as admin from 'firebase-admin';

const BATCH_CHUNK_SIZE = 400;

/** Auth-style uids are 20+ alphanumeric characters; agency stubs use landlord_<ts>_<rand>. */
export function looksLikeRealAccountId(id: string): boolean {
  return /^[A-Za-z0-9]{20,}$/.test(String(id || ''));
}

/**
 * Identifies records backed by a real user/auth account (including accounts
 * provisioned via invitation claim) so agency deletion unlinks them rather
 * than deleting the user document.
 */
export function isRealAccountRecord(id: string, data?: Record<string, any> | null): boolean {
  return (
    Boolean(data?.authUid) ||
    Boolean(data?.uid) ||
    Boolean(data?.linkedLandlordRecordId) ||
    Boolean(data?.roleSource) ||
    data?.status === 'linked' ||
    data?.status === 'claimed' ||
    data?.role === 'agent' ||
    looksLikeRealAccountId(id)
  );
}

/**
 * Shared agency ownership check for landlord/user records.
 * Returns true when `agentUid` matches `agencyId`, `managedByAgentId`, `userId`, or the record ID itself.
 */
export function isManagedByAgent(
  record: Record<string, any> | null | undefined,
  agentUid: string,
  recordId?: string,
): boolean {
  const uid = String(agentUid || '').trim();
  if (!uid) return false;
  if (recordId && recordId === uid) return true;
  if (!record) return false;
  return (
    record.agencyId === uid ||
    record.managedByAgentId === uid ||
    record.userId === uid ||
    record.id === uid
  );
}

/**
 * Shared owner/managing-agent check for property documents.
 */
export function isPropertyOwnerOrAgent(
  property: Record<string, any> | null | undefined,
  user: { uid?: string; id?: string; email?: string } | null | undefined,
  opts: { allowUidAsEmail?: boolean } = {},
): boolean {
  if (!property || !user) return false;
  const uid = String(user.uid || user.id || '').trim();
  const email = String(user.email || '').trim().toLowerCase();

  if (uid) {
    if (
      String(property.userId || '').trim() === uid ||
      String(property.landlordId || '').trim() === uid ||
      String(property.ownerId || '').trim() === uid ||
      String(property.agentId || '').trim() === uid ||
      String(property.agencyId || '').trim() === uid ||
      String(property.createdByAgentId || '').trim() === uid
    ) {
      return true;
    }
  }

  const emailMatches = (target: string) =>
    [
      property.ownerEmail,
      property.landlordEmail,
      property.email,
      property.userEmail,
      ...(opts.allowUidAsEmail ? [property.userId, property.landlordId] : []),
      property.agentEmail,
      property.createdByAgentEmail,
    ]
      .filter(Boolean)
      .some((v) => String(v).trim().toLowerCase() === target);

  if (email && emailMatches(email)) return true;
  if (opts.allowUidAsEmail && uid && uid.includes('@') && emailMatches(uid.toLowerCase())) {
    return true;
  }
  return false;
}

/**
 * Commits batched Firestore updates in chunks of 400 to stay safely below the
 * 500-operation Firestore WriteBatch limit.
 */
async function commitUpdatesInChunks(
  db: FirebaseFirestore.Firestore,
  updates: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }>,
): Promise<void> {
  for (let i = 0; i < updates.length; i += BATCH_CHUNK_SIZE) {
    const batch = db.batch();
    const slice = updates.slice(i, i + BATCH_CHUNK_SIZE);
    for (const item of slice) {
      batch.set(item.ref, item.data, { merge: true });
    }
    await batch.commit();
  }
}

/**
 * Detaches an agency's attribution from properties, viewings, and contracts
 * belonging to a removed/unlinked landlord so orphaned docs do not linger as
 * ghost rows on the agent's dashboard.
 *
 * Skips detachment if a linked auth user record (`authUid`) is still actively
 * managed by the same agency.
 */
export async function detachAgencyFromLandlordResources(
  db: FirebaseFirestore.Firestore,
  agentUid: string,
  landlordRecordId: string,
  landlordEmail?: string,
  opts: { authUid?: string; archiveUnclaimedStub?: boolean } = {},
): Promise<{ detachedProperties: number; detachedViewings: number; detachedContracts: number }> {
  const uid = String(agentUid || '').trim();
  const normalizedEmail = String(landlordEmail || '').toLowerCase().trim();
  if (!uid || !landlordRecordId) {
    return { detachedProperties: 0, detachedViewings: 0, detachedContracts: 0 };
  }

  // If a claimed stub is unlinked while the real auth user doc remains managed by
  // the same agency, keep the landlord's portfolio attached to the agency.
  if (opts.authUid && opts.authUid !== landlordRecordId) {
    try {
      const authDoc = await db.collection('users').doc(opts.authUid).get();
      if (authDoc.exists && isManagedByAgent(authDoc.data() || {}, uid)) {
        return { detachedProperties: 0, detachedViewings: 0, detachedContracts: 0 };
      }
    } catch {
      // Proceed cautiously; do not block unlink on auxiliary lookup failure.
    }
  }

  const belongsToRemovedLandlord = (data: Record<string, any>): boolean => {
    if (
      data.landlordId === landlordRecordId ||
      data.userId === landlordRecordId ||
      (opts.authUid && (data.landlordId === opts.authUid || data.userId === opts.authUid))
    ) {
      return true;
    }
    if (!normalizedEmail) return false;
    return [data.ownerEmail, data.landlordEmail]
      .filter(Boolean)
      .some((v) => String(v).trim().toLowerCase() === normalizedEmail);
  };

  const collectAgentScopedDocs = async (collectionName: string) => {
    const col = db.collection(collectionName);
    const [byAgent, byAgency, byCreator] = await Promise.all([
      col.where('agentId', '==', uid).limit(500).get().catch(() => ({ docs: [] as any[] })),
      col.where('agencyId', '==', uid).limit(500).get().catch(() => ({ docs: [] as any[] })),
      col.where('createdByAgentId', '==', uid).limit(500).get().catch(() => ({ docs: [] as any[] })),
    ]);
    const docMap = new Map<string, { ref: any; data: Record<string, any> }>();
    for (const snap of [byAgent, byAgency, byCreator]) {
      for (const d of snap.docs || []) {
        if (docMap.has(d.id)) continue;
        const data = typeof d.data === 'function' ? d.data() || {} : {};
        if (belongsToRemovedLandlord(data)) {
          docMap.set(d.id, { ref: d.ref, data });
        }
      }
    }
    return Array.from(docMap.values());
  };

  const del = admin.firestore.FieldValue.delete();
  const baseAgencyClear = {
    agentId: del,
    agencyId: del,
    createdByAgentId: del,
    createdByAgentEmail: del,
    agentEmail: del,
    agentCompany: del,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  const [props, viewings, bookings, contracts] = await Promise.all([
    collectAgentScopedDocs('properties'),
    collectAgentScopedDocs('viewings'),
    collectAgentScopedDocs('viewingBookings'),
    collectAgentScopedDocs('contracts'),
  ]);

  const updates: Array<{ ref: FirebaseFirestore.DocumentReference; data: Record<string, any> }> = [];
  for (const p of props) {
    updates.push({
      ref: p.ref,
      data: {
        ...baseAgencyClear,
        ...(opts.archiveUnclaimedStub ? { listingVisibility: 'private' } : {}),
      },
    });
  }
  for (const v of [...viewings, ...bookings]) {
    updates.push({ ref: v.ref, data: { ...baseAgencyClear } });
  }
  for (const c of contracts) {
    updates.push({ ref: c.ref, data: { ...baseAgencyClear } });
  }

  if (updates.length > 0) {
    await commitUpdatesInChunks(db, updates);
  }

  return {
    detachedProperties: props.length,
    detachedViewings: viewings.length + bookings.length,
    detachedContracts: contracts.length,
  };
}
