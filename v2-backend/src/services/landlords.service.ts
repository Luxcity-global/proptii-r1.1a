import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { serializeUserDates } from '../utils/firestore-date';
import { sanitizeUserProfileUpdate } from '../dto/user-profile.dto';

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

  async getAllLandlords(agencyId?: string, landlordId?: string) {
    const col = this.usersCol;
    if (!col) return { users: [] };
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

      let query: admin.firestore.Query = col.where('role', 'in', ['landlord', 'agent']);
      if (agencyId) {
        query = col.where('agencyId', '==', agencyId);
      }
      const snap = await query.limit(500).get();
      const users = snap.docs.map((doc) => serializeUserDates({ id: doc.id, ...doc.data() }));
      return { users };
    } catch (err: any) {
      this.logger.warn(`getAllLandlords error: ${err?.message || err}`);
      return { users: [] };
    }
  }

  async checkLandlord(email: string) {
    const col = this.usersCol;
    if (!col) return { exists: false };
    try {
      const snap = await col
        .where('email', '==', email.toLowerCase().trim())
        .where('role', 'in', ['landlord', 'agent'])
        .limit(1)
        .get();
      if (snap.empty) return { exists: false };
      const user = { id: snap.docs[0].id, ...snap.docs[0].data() };
      return { exists: true, user };
    } catch (err: any) {
      this.logger.warn(`checkLandlord error: ${err?.message || err}`);
      return { exists: false };
    }
  }

  async registerLandlord(data: any) {
    const col = this.usersCol;
    const docId = data.uid || data.userId || `landlord_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const payload = {
      id: docId,
      ...data,
      email: (data.email || '').toLowerCase().trim(),
      role: data.role || 'landlord',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (col) {
      try {
        await col.doc(docId).set(payload, { merge: true });
      } catch (err: any) {
        this.logger.warn(`registerLandlord error: ${err?.message || err}`);
      }
    }
    return { success: true, id: docId, ...payload };
  }

  async getAllTenants() {
    const col = this.usersCol;
    if (!col) return { users: [] };
    try {
      const snap = await col.where('role', '==', 'tenant').limit(500).get();
      const users = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      return { users };
    } catch (err: any) {
      this.logger.warn(`getAllTenants error: ${err?.message || err}`);
      return { users: [] };
    }
  }

  async getLandlordById(id: string) {
    const col = this.usersCol;
    if (!col) return { success: false, user: null };
    try {
      const doc = await col.doc(id).get();
      if (!doc.exists) return { success: false, user: null };
      return { success: true, user: serializeUserDates({ id: doc.id, ...doc.data() }) };
    } catch (err: any) {
      this.logger.warn(`getLandlordById error: ${err?.message || err}`);
      return { success: false, user: null };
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
    if (!col) return { success: false, error: 'Database unavailable' };
    try {
      const doc = await col.doc(id).get();
      if (!doc.exists) return { success: false, error: 'Landlord not found' };
      const data = doc.data();
      const isOwner = !callerUid || id === callerUid || data?.agencyId === callerUid || data?.userId === callerUid;
      if (!isOwner) {
        return { success: false, error: 'Unauthorized to update this landlord' };
      }
      const safeUpdates = sanitizeUserProfileUpdate(updates, false);
      await col.doc(id).set(
        { ...safeUpdates, updatedAt: admin.firestore.FieldValue.serverTimestamp() },
        { merge: true },
      );
      return { success: true };
    } catch (err: any) {
      this.logger.warn(`updateLandlord error: ${err?.message || err}`);
      return { success: false, error: err?.message };
    }
  }

  async deleteLandlord(id: string, callerUid?: string) {
    const col = this.usersCol;
    if (!col) return { success: false, error: 'Database unavailable' };
    try {
      const doc = await col.doc(id).get();
      if (!doc.exists) return { success: false, error: 'Landlord not found' };
      const data = doc.data();
      const isOwner = !callerUid || id === callerUid || data?.agencyId === callerUid || data?.userId === callerUid;
      if (!isOwner) {
        return { success: false, error: 'Unauthorized to delete this landlord' };
      }
      await col.doc(id).delete();
      return { success: true };
    } catch (err: any) {
      this.logger.warn(`deleteLandlord error: ${err?.message || err}`);
      return { success: false, error: err?.message };
    }
  }
}
