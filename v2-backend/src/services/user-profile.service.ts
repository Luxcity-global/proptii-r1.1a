import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { ServiceUnavailableException } from '@nestjs/common';
import { serializeUserDates } from '../utils/firestore-date';
import { CompanyProfileDto } from '../dto/user-profile.dto';

@Injectable()
export class UserProfileService {
  private readonly logger = new Logger(UserProfileService.name);

  private get db() {
    if (!admin.apps.length) return null;
    try {
      return admin.firestore();
    } catch {
      return null;
    }
  }

  private get usersCol() {
    const db = this.db;
    return db ? db.collection('users') : null;
  }

  private get reviewsCol() {
    const db = this.db;
    return db ? db.collection('reviews') : null;
  }

  async getProfile(uid: string, fallbackRole?: string): Promise<Record<string, any>> {
    const col = this.usersCol;
    if (!col) return { uid, role: fallbackRole || 'tenant', onboardingCompleted: false };

    try {
      const doc = await col.doc(uid).get();
      if (!doc.exists) {
        return { uid, role: fallbackRole || 'tenant', onboardingCompleted: false };
      }
      const data: any = doc.data() || {};
      return {
        uid: doc.id,
        ...data,
        onboardingCompleted: Boolean(data.onboardingCompleted),
      };
    } catch (err: any) {
      this.logger.warn(`Failed to get user profile for ${uid}: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to load the user profile');
    }
  }

  async saveCompanyOnboarding(
    uid: string,
    dto: CompanyProfileDto,
    caller?: { email?: string; role?: string },
  ): Promise<Record<string, any>> {
    const { onboardingCompleted, ...profileFields } = dto || {};
    const companyName = String(profileFields.companyName || profileFields.agencyName || '').trim();
    const shouldComplete = onboardingCompleted !== false && companyName.length > 0;

    const patch: Record<string, any> = {
      companyProfile: {
        ...profileFields,
        ...(companyName ? { companyName } : {}),
      },
    };
    if (companyName) patch.companyName = companyName;
    if (profileFields.companyNumber) patch.companyNumber = profileFields.companyNumber;
    if (profileFields.branchCity) patch.branchCity = profileFields.branchCity;
    if (profileFields.logo) patch.logo = profileFields.logo;
    if (profileFields.operatingTrack) patch.operatingTrack = profileFields.operatingTrack;
    if (typeof profileFields.rentalManagementFeePct === 'number') {
      patch.rentalManagementFeePct = profileFields.rentalManagementFeePct;
    }
    if (typeof profileFields.singleAgentSaleFeePct === 'number') {
      patch.singleAgentSaleFeePct = profileFields.singleAgentSaleFeePct;
    }
    if (typeof profileFields.multiAgentSaleFeePct === 'number') {
      patch.multiAgentSaleFeePct = profileFields.multiAgentSaleFeePct;
    }
    if (caller?.email) patch.email = String(caller.email).toLowerCase().trim();
    if (caller?.role) patch.role = caller.role;
    if (shouldComplete) {
      patch.onboardingCompleted = true;
      patch.onboardingCompletedAt = new Date().toISOString();
    } else if (onboardingCompleted === false) {
      patch.onboardingCompleted = false;
    }

    return this.updateProfile(uid, patch);
  }

  async updateProfile(uid: string, profileData: any) {
    const col = this.usersCol;
    const payload = {
      uid,
      ...profileData,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (!col) {
      throw new ServiceUnavailableException('Database service is currently unavailable — profile was not saved');
    }

    try {
      await col.doc(uid).set(payload, { merge: true });
      return payload;
    } catch (err: any) {
      this.logger.warn(`Failed to save user profile for ${uid}: ${err?.message || err}`);
      throw new ServiceUnavailableException('Failed to save the user profile — onboarding state was not persisted');
    }
  }

  /** C1 — account-level soft verification (photo ID + proof of address). */
  async getVerification(uid: string): Promise<Record<string, any>> {
    const profile = await this.getProfile(uid);
    const verification = (profile as any)?.verification || {};
    return {
      photoId: verification.photoId
        ? {
            documentType: 'photo_id',
            storagePath: verification.photoId.storagePath || '',
            fileName: verification.photoId.fileName || '',
            contentType: verification.photoId.contentType || '',
            submittedAt: verification.photoId.submittedAt || null,
            replacedAt: verification.photoId.replacedAt || null,
          }
        : null,
      proofOfAddress: verification.proofOfAddress
        ? {
            documentType: 'proof_of_address',
            storagePath: verification.proofOfAddress.storagePath || '',
            fileName: verification.proofOfAddress.fileName || '',
            contentType: verification.proofOfAddress.contentType || '',
            submittedAt: verification.proofOfAddress.submittedAt || null,
            replacedAt: verification.proofOfAddress.replacedAt || null,
          }
        : null,
    };
  }

  async upsertVerificationItem(
    uid: string,
    kind: 'photoId' | 'proofOfAddress',
    meta: {
      storagePath: string;
      fileName: string;
      contentType?: string;
    },
  ) {
    if (!meta?.storagePath || !String(meta.storagePath).startsWith(`documents/${uid}/`)) {
      throw new Error('storagePath must be under documents/{uid}/');
    }

    const existing = await this.getVerification(uid);
    const prev = (existing as any)[kind];
    const now = new Date().toISOString();
    const item = {
      documentType: kind === 'photoId' ? 'photo_id' : 'proof_of_address',
      storagePath: meta.storagePath,
      fileName: meta.fileName || 'document',
      contentType: meta.contentType || 'application/octet-stream',
      submittedAt: prev?.submittedAt || now,
      replacedAt: prev?.submittedAt ? now : undefined,
    };

    await this.updateProfile(uid, {
      verification: {
        ...(existing.photoId ? { photoId: existing.photoId } : {}),
        ...(existing.proofOfAddress ? { proofOfAddress: existing.proofOfAddress } : {}),
        [kind]: item,
      },
    });

    return this.getVerification(uid);
  }

  /** Staff read-only: landlords who have any verification submission. */
  async listVerificationSubmissions(limit = 100): Promise<any[]> {
    const col = this.usersCol;
    if (!col) return [];
    try {
      const snap = await col.limit(Math.min(Math.max(limit, 1), 500)).get();
      const rows: any[] = [];
      for (const doc of snap.docs) {
        const data = doc.data() || {};
        const v = data.verification || {};
        if (!v.photoId && !v.proofOfAddress) continue;
        rows.push({
          uid: doc.id,
          email: data.email || null,
          name: data.name || data.displayName || null,
          role: data.role || null,
          photoIdSubmittedAt: v.photoId?.submittedAt || null,
          proofOfAddressSubmittedAt: v.proofOfAddress?.submittedAt || null,
          hasPhotoId: Boolean(v.photoId?.storagePath),
          hasProofOfAddress: Boolean(v.proofOfAddress?.storagePath),
        });
      }
      return rows;
    } catch (err: any) {
      this.logger.warn(`listVerificationSubmissions error: ${err?.message || err}`);
      return [];
    }
  }

  async getReviews(propertyId?: string, limit = 100, startAfter?: string) {
    const col = this.reviewsCol;
    if (!col) return [];

    try {
      const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
      let query: any = col;
      if (propertyId) {
        query = col.where('propertyId', '==', propertyId);
      }
      if (startAfter) {
        const cursor = await col.doc(startAfter).get();
        if (cursor.exists) {
          query = query.startAfter(cursor);
        }
      }
      const snapshot = await query.limit(safeLimit).get();
      return snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    } catch {
      return [];
    }
  }

  async createReview(userId: string, data: any) {
    const col = this.reviewsCol;
    const docId = `rev_${Date.now()}`;
    const payload = {
      id: docId,
      userId,
      ...data,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (!col) return payload;

    try {
      await col.doc(docId).set(payload);
      return payload;
    } catch {
      return payload;
    }
  }

  /**
   * Whether this address already has a Proptii account.
   * Auth is checked first (case-insensitive). Firestore covers accounts
   * that were stored before they had an Auth user, including mixed-case emails.
   */
  async checkRegisteredEmail(email: string): Promise<{ exists: boolean; name?: string; uncertain?: boolean }> {
    const raw = String(email || '').trim();
    const normalized = raw.toLowerCase();
    if (!normalized.includes('@') || !normalized.split('@')[1]?.includes('.')) {
      return { exists: false };
    }

    let authUnavailable = !admin.apps.length;
    if (admin.apps.length) {
      try {
        const record = await admin.auth().getUserByEmail(normalized);
        if (record?.uid) {
          const name = String(record.displayName || '').trim();
          return { exists: true, name: name || undefined };
        }
      } catch (err: any) {
        const code = String(err?.code || '');
        const missingAccount = code === 'auth/user-not-found' || code === 'auth/invalid-email';
        if (!missingAccount) {
          authUnavailable = true;
          this.logger.warn(`checkRegisteredEmail auth lookup failed: ${err?.message || err}`);
        }
      }
    }

    const col = this.usersCol;
    if (!col) {
      return authUnavailable ? { exists: false, uncertain: true } : { exists: false };
    }

    const candidates = Array.from(new Set([normalized, raw].filter((value) => value.includes('@'))));
    let firestoreFailed = false;
    for (const candidate of candidates) {
      try {
        const snap = await col.where('email', '==', candidate).limit(1).get();
        if (!snap.empty) {
          const data = snap.docs[0].data() || {};
          const name = String(data.name || data.displayName || data.fullName || '').trim();
          return { exists: true, name: name || undefined };
        }
      } catch (err: any) {
        firestoreFailed = true;
        this.logger.warn(`checkRegisteredEmail firestore lookup failed: ${err?.message || err}`);
      }
    }

    if (authUnavailable || firestoreFailed) {
      return { exists: false, uncertain: true };
    }
    return { exists: false };
  }

  async getAllUsers() {
    const col = this.usersCol;
    if (!col) return [];
    try {
      const snap = await col.limit(500).get();
      return snap.docs.map((doc) => serializeUserDates({ id: doc.id, ...doc.data() }));
    } catch (err: any) {
      this.logger.warn(`getAllUsers error: ${err?.message || err}`);
      return [];
    }
  }

  async createUser(data: any) {
    const col = this.usersCol;
    const uid = data.uid || data.id || `user_${Date.now()}`;
    const payload = {
      uid,
      ...data,
      email: (data.email || '').toLowerCase().trim(),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (col) {
      try {
        await col.doc(uid).set(payload, { merge: true });
      } catch (err: any) {
        this.logger.warn(`createUser error: ${err?.message || err}`);
      }
    }
    return payload;
  }

  async deleteUser(uid: string) {
    const col = this.usersCol;
    if (col) {
      try {
        await col.doc(uid).delete();
      } catch (err: any) {
        this.logger.warn(`deleteUser error: ${err?.message || err}`);
      }
    }
    return { success: true };
  }

  async getReviewStats(propertyId?: string) {
    const reviews = await this.getReviews(propertyId);
    const arr = Array.isArray(reviews) ? reviews : [];
    const total = arr.length;
    const avg = total > 0
      ? arr.reduce((sum: number, r: any) => sum + (Number(r.rating) || 0), 0) / total
      : 0;
    const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    arr.forEach((r: any) => {
      const rating = Math.round(Number(r.rating));
      if (rating >= 1 && rating <= 5) breakdown[rating]++;
    });
    return { total, average: Math.round(avg * 10) / 10, breakdown };
  }
}
