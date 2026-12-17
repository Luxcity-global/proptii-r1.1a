import {
  ForbiddenException,
  Injectable,
  Logger,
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

@Injectable()
export class LandlordsService {
  private readonly logger = new Logger(LandlordsService.name);

  private get db() {
    if (!admin.apps.length) return null;
    try { return admin.firestore(); } catch { return null; }
  }

  private get usersCol() {
    const db = this.db;
    return db ? db.collection('users') : null;
  }

  private unavailable(): never {
    throw new ServiceUnavailableException('Database service is currently unavailable');
  }

  async getAllLandlords(agencyId?: string, landlordId?: string) {
    const col = this.usersCol;
    if (!col) this.unavailable();
    try {
      if (landlordId) {
        const doc = await col.doc(landlordId).get();
        if (doc.exists) {
          return { users: [serializeUserDates({ id: doc.id, ...doc.data() })] };
        }
        const snap = await col.where('userId', '==', landlordId).limit(200).get();
        const users = snap.docs.map((d) => serializeUserDates({ id: d.id, ...d.data() }));
        return { users };
      }

      if (agencyId) {
        const [byAgency, byManagedBy] = await Promise.all([
          col.where('agencyId', '==', agencyId).limit(500).get(),
          col.where('managedByAgentId', '==', agencyId).limit(500).get(),
        ]);
        const docMap = new Map<string, any>();
        for (const doc of [...byAgency.docs, ...byManagedBy.docs]) {
          if (docMap.has(doc.id)) continue;
          const record = serializeUserDates({ id: doc.id, ...doc.data() }) as any;
          if (!record.role || record.role === 'landlord' || record.role === 'agent') {
            docMap.set(doc.id, record);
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
        return { users: records.filter((r) => !supersededStubIds.has(r.id)) };
      }

      const snap = await col.where('role', 'in', ['landlord', 'agent']).limit(500).get();
      const users = snap.docs.map((doc) => serializeUserDates({ id: doc.id, ...doc.data() }));
      return { users };
    } catch (err: any) {
      this.logger.warn(`getAllLandlords error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to load the landlord directory');
    }
  }

  /**
   * Public existence check. Returns the minimum the frontend needs to route a
   * viewing notification (role + record id) — never the full user document.
   */
  async checkLandlord(email: string) {
    const col = this.usersCol;
    if (!col) this.unavailable();
    try {
      const snap = await col
        .where('email', '==', email.toLowerCase().trim())
        .where('role', 'in', ['landlord', 'agent'])
        .limit(1)
        .get();
      if (snap.empty) return { exists: false };
      return {
        exists: true,
        id: snap.docs[0].id,
        role: String((snap.docs[0].data() as any)?.role || ''),
      };
    } catch (err: any) {
      this.logger.warn(`checkLandlord error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to verify the landlord directory');
    }
  }

  async registerLandlord(data: any) {
    const col = this.usersCol;
    if (!col) this.unavailable();
    const docId = data.uid || data.userId || `landlord_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const payload = {
      id: docId,
      ...data,
      email: (data.email || '').toLowerCase().trim(),
      role: data.role || 'landlord',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    try {
      await col.doc(docId).set(payload, { merge: true });
    } catch (err: any) {
      this.logger.warn(`registerLandlord error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to save the landlord record');
    }
    return { success: true, id: docId, ...payload };
  }

  async getAllTenants() {
    const col = this.usersCol;
    if (!col) this.unavailable();
    try {
      const snap = await col.where('role', '==', 'tenant').limit(500).get();
      const users = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      return { users };
    } catch (err: any) {
      this.logger.warn(`getAllTenants error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to load the tenant directory');
    }
  }

  /** Returns the serialized record, or null when no such landlord exists. */
  async getLandlordById(id: string) {
    const col = this.usersCol;
    if (!col) this.unavailable();
    try {
      const doc = await col.doc(id).get();
      if (!doc.exists) return null;
      return serializeUserDates({ id: doc.id, ...doc.data() });
    } catch (err: any) {
      this.logger.warn(`getLandlordById error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to load the landlord record');
    }
  }

  async updateLandlord(id: string, callerUidOrUpdates: any, maybeUpdates?: any) {
    let callerUid = id;
    let updates = callerUidOrUpdates;
    if (maybeUpdates !== undefined) {
      callerUid = callerUidOrUpdates;
      updates = maybeUpdates;
    }
    const col = this.usersCol;
    if (!col) this.unavailable();
    try {
      const doc = await col.doc(id).get();
      if (!doc.exists) throw new NotFoundException('Landlord not found');
      const data = doc.data();
      const isOwner = !callerUid || isManagedByAgent(data, callerUid, id);
      if (!isOwner) {
        throw new ForbiddenException('Unauthorized to update this landlord');
      }
      const safeUpdates = sanitizeUserProfileUpdate(updates, false);
      await col.doc(id).set(
        { ...safeUpdates, updatedAt: admin.firestore.FieldValue.serverTimestamp() },
        { merge: true },
      );
      return { success: true };
    } catch (err: any) {
      if (err instanceof ForbiddenException || err instanceof NotFoundException) throw err;
      this.logger.warn(`updateLandlord error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to update the landlord record');
    }
  }

  /**
   * Agency-side delete. Only unclaimed agency stubs are removed; records that
   * back a real account (authUid / linked / claimed / auth-shaped id / agent)
   * are unlinked from the agency instead of destroying the user document.
   */
  async deleteLandlord(id: string, callerUid?: string) {
    const col = this.usersCol;
    if (!col) this.unavailable();
    try {
      const doc = await col.doc(id).get();
      if (!doc.exists) throw new NotFoundException('Landlord not found');
      const data: any = doc.data() || {};
      const isOwner = !callerUid || isManagedByAgent(data, callerUid, id);
      if (!isOwner) {
        throw new ForbiddenException('Unauthorized to delete this landlord');
      }
      const isAgencyUnlink =
        Boolean(callerUid) &&
        callerUid !== id &&
        (data?.agencyId === callerUid || data?.managedByAgentId === callerUid);
      const backsRealAccount = isRealAccountRecord(id, data);
      if (backsRealAccount) {
        await col.doc(id).set(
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
        const detached = isAgencyUnlink && this.db
          ? await detachAgencyFromLandlordResources(this.db, callerUid!, id, data?.email, {
              authUid: data?.authUid,
            })
          : undefined;
        return { success: true, unlinked: true, ...(detached ? { detached } : {}) };
      }
      await col.doc(id).delete();
      const detached = isAgencyUnlink && this.db
        ? await detachAgencyFromLandlordResources(this.db, callerUid!, id, data?.email, {
            archiveUnclaimedStub: true,
          })
        : undefined;
      return { success: true, unlinked: false, ...(detached ? { detached } : {}) };
    } catch (err: any) {
      if (err instanceof ForbiddenException || err instanceof NotFoundException) throw err;
      this.logger.warn(`deleteLandlord error: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to delete the landlord record');
    }
  }
}
