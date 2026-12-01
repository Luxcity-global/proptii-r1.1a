import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';

/** Synchronizes authoritative subscription state across Firestore (`subscriptions`, `users`) and Firebase Auth claims. */
@Injectable()
export class BillingEntitlementService {
  private readonly logger = new Logger(BillingEntitlementService.name);

  private get db(): admin.firestore.Firestore | null {
    if (!admin.apps.length) return null;
    try {
      return admin.firestore();
    } catch {
      return null;
    }
  }

  async grantSubscription(
    userId: string,
    planId: string,
    cycle: string,
    extra: Record<string, any> = {},
  ): Promise<void> {
    const db = this.db;
    if (!db) {
      this.logger.error('[BillingEntitlementService] Cannot grant subscription — DB unavailable');
      return;
    }
    const now = admin.firestore.FieldValue.serverTimestamp();
    const batch = db.batch();
    batch.set(
      db.collection('subscriptions').doc(userId),
      {
        userId,
        planId,
        plan: planId,
        cycle,
        status: 'active',
        updatedAt: now,
        ...extra,
      },
      { merge: true },
    );
    batch.set(
      db.collection('users').doc(userId),
      {
        subscriptionStatus: 'active',
        subscriptionTier: planId,
        plan: planId,
        isSubscribed: true,
        billingCadence: cycle,
        updatedAt: now,
      },
      { merge: true },
    );
    await batch.commit();
    await this.syncUserProClaim(userId, true);
  }

  async updateSubscriptionStatus(userId: string, fields: Record<string, any>): Promise<void> {
    const db = this.db;
    if (!db) return;
    const now = admin.firestore.FieldValue.serverTimestamp();
    const batch = db.batch();
    batch.set(
      db.collection('subscriptions').doc(userId),
      { ...fields, updatedAt: now },
      { merge: true },
    );
    if (fields.status) {
      batch.set(
        db.collection('users').doc(userId),
        {
          subscriptionStatus: fields.status,
          ...(fields.planId ? { subscriptionTier: fields.planId, plan: fields.planId } : {}),
          updatedAt: now,
        },
        { merge: true },
      );
    }
    await batch.commit();

    if (fields.status) {
      const isPro = fields.status === 'active' || fields.status === 'trialing';
      await this.syncUserProClaim(userId, isPro);
    }
  }

  async syncUserProClaim(userId: string, isPro: boolean): Promise<void> {
    if (!admin.apps.length || !userId) return;
    try {
      const userRecord = await admin.auth().getUser(userId);
      const existingClaims = userRecord.customClaims || {};
      await admin.auth().setCustomUserClaims(userId, {
        ...existingClaims,
        hasPro: isPro,
      });
      this.logger.log(`[BillingEntitlementService] Updated hasPro=${isPro} claim for user ${userId}`);
    } catch (err: any) {
      this.logger.warn(`[BillingEntitlementService] Could not set hasPro claim for ${userId}: ${err?.message}`);
    }
  }
}
