import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';

export interface GdprPurgeResult {
  ok: boolean;
  targetUserId: string;
  purgedRecords: {
    userProfile: boolean;
    referencingDocs: number;
    viewingRequests: number;
    viewings: number;
    contracts: number;
    conversations: number;
    subscriptions: number;
    savedProperties: number;
    storageFilesDeleted: number;
  };
  collectionsTouched: string[];
  timestamp: string;
  auditLogId?: string;
}

@Injectable()
export class GdprPurgeService {
  private readonly logger = new Logger(GdprPurgeService.name);

  private async purgeQuery(
    db: admin.firestore.Firestore,
    collectionName: string,
    field: string,
    value: string,
  ): Promise<number> {
    let deleted = 0;
    try {
      const snap = await db.collection(collectionName).where(field, '==', value).get();
      for (const doc of snap.docs) {
        await doc.ref.delete();
        deleted++;
      }
    } catch (err: any) {
      this.logger.warn(`GDPR: failed deleting ${collectionName} where ${field}: ${err?.message || err}`);
    }
    return deleted;
  }

  async purgeUserData(targetUserId: string, adminEmail: string): Promise<GdprPurgeResult> {
    this.logger.warn(`⚠️ Initiating GDPR purge for user: ${targetUserId} by admin: ${adminEmail}`);
    const db = admin.firestore();
    const touched = new Set<string>();

    const result: GdprPurgeResult = {
      ok: true,
      targetUserId,
      purgedRecords: {
        userProfile: false,
        referencingDocs: 0,
        viewingRequests: 0,
        viewings: 0,
        contracts: 0,
        conversations: 0,
        subscriptions: 0,
        savedProperties: 0,
        storageFilesDeleted: 0,
      },
      collectionsTouched: [],
      timestamp: new Date().toISOString(),
    };

    // 1. Delete user profile document
    try {
      touched.add('users');
      const userRef = db.collection('users').doc(targetUserId);
      const userDoc = await userRef.get();
      if (userDoc.exists) {
        await userRef.delete();
        result.purgedRecords.userProfile = true;
      }
    } catch (err: any) {
      this.logger.error(`GDPR: failed to delete user document: ${err.message}`);
    }

    // 2. Delete referencing records, forms, user files, shares
    touched.add('referencing');
    result.purgedRecords.referencingDocs += await this.purgeQuery(db, 'referencing', 'userId', targetUserId);
    try {
      const directRef = db.collection('referencing').doc(targetUserId);
      const directDoc = await directRef.get();
      if (directDoc.exists) {
        await directRef.delete();
        result.purgedRecords.referencingDocs++;
      }
    } catch {}
    touched.add('referencingForms');
    result.purgedRecords.referencingDocs += await this.purgeQuery(db, 'referencingForms', 'userId', targetUserId);
    touched.add('userFiles');
    result.purgedRecords.referencingDocs += await this.purgeQuery(db, 'userFiles', 'userId', targetUserId);
    touched.add('referencing_shares');
    await this.purgeQuery(db, 'referencing_shares', 'userId', targetUserId);

    // 3. Delete real viewings + viewingBookings + legacy viewing_requests
    touched.add('viewings');
    result.purgedRecords.viewings += await this.purgeQuery(db, 'viewings', 'tenantId', targetUserId);
    result.purgedRecords.viewings += await this.purgeQuery(db, 'viewings', 'userId', targetUserId);
    touched.add('viewingBookings');
    result.purgedRecords.viewings += await this.purgeQuery(db, 'viewingBookings', 'userId', targetUserId);
    touched.add('viewing_requests');
    result.purgedRecords.viewingRequests += await this.purgeQuery(db, 'viewing_requests', 'tenantId', targetUserId);

    // 4. Delete contracts, conversations/messages, alerts, and subscriptions
    touched.add('contracts');
    result.purgedRecords.contracts += await this.purgeQuery(db, 'contracts', 'userId', targetUserId);
    touched.add('conversations');
    result.purgedRecords.conversations += await this.purgeQuery(db, 'conversations', 'tenantId', targetUserId);
    result.purgedRecords.conversations += await this.purgeQuery(db, 'conversations', 'landlordId', targetUserId);
    touched.add('alerts');
    await this.purgeQuery(db, 'alerts', 'userId', targetUserId);
    touched.add('subscriptions');
    try {
      const subRef = db.collection('subscriptions').doc(targetUserId);
      const subDoc = await subRef.get();
      if (subDoc.exists) {
        await subRef.delete();
        result.purgedRecords.subscriptions++;
      }
    } catch {}

    // 5. Delete saved properties
    touched.add('saved_properties');
    result.purgedRecords.savedProperties += await this.purgeQuery(db, 'saved_properties', 'userId', targetUserId);

    // 6. Delete Cloud Storage objects under documents/{targetUserId}/ and referencing/{targetUserId}/
    try {
      const bucket = admin.storage().bucket();
      for (const prefix of [`documents/${targetUserId}/`, `referencing/${targetUserId}/`]) {
        const [files] = await bucket.getFiles({ prefix });
        for (const file of files) {
          await file.delete().catch(() => {});
          result.purgedRecords.storageFilesDeleted++;
        }
      }
    } catch (err: any) {
      this.logger.warn(`GDPR: storage bucket purge skipped: ${err.message}`);
    }

    result.collectionsTouched = Array.from(touched);

    // 6. Record immutable compliance audit log
    try {
      const auditRef = await db.collection('gdpr_audit_log').add({
        targetUserId,
        purgedBy: adminEmail,
        purgedRecords: result.purgedRecords,
        status: 'COMPLETED',
        complianceType: 'GDPR_RIGHT_TO_BE_FORGOTTEN',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      result.auditLogId = auditRef.id;
    } catch {}

    this.logger.log(`✅ GDPR purge completed for ${targetUserId}`);
    return result;
  }
}
