import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as admin from 'firebase-admin';
import { EmailService } from './email.service';
import { UserProfileService } from './user-profile.service';

@Injectable()
export class NotificationSchedulerService {
  private readonly logger = new Logger(NotificationSchedulerService.name);

  constructor(
    private readonly emailService: EmailService,
    private readonly userProfileService: UserProfileService,
  ) {}

  private get db(): FirebaseFirestore.Firestore | null {
    if (!admin.apps.length) return null;
    try {
      return admin.firestore();
    } catch {
      return null;
    }
  }

  /**
   * Runs every hour. Finds conversations with unread messages that have not
   * had a reminder sent in the last 24 hours, then emails the relevant party.
   *
   * Uses lastNotifiedAt (24h dedup for scheduler) which is separate from
   * immediateNotifiedAt (10-min dedup for per-send notifications in CommunicationService).
   */
  @Cron('0 * * * *')
  async checkUnreadReminders(): Promise<void> {
    const isExplicitlyDisabled =
      process.env.DISABLE_UNREAD_REMINDERS === 'true' ||
      process.env.ENABLE_UNREAD_REMINDERS === 'false';

    if (isExplicitlyDisabled) {
      this.logger.log('[scheduler] Unread message reminders are disabled by configuration');
      return;
    }

    const db = this.db;
    if (!db) {
      this.logger.warn('[scheduler] Firestore unavailable — skipping unread reminder check');
      return;
    }

    this.logger.log('[scheduler] Starting unread reminder check');

    try {
      const conversationsCol = db.collection('conversations');

      // Firestore does not support OR queries across different fields, so we
      // run two separate queries and de-duplicate by document ID using a Map.
      const [tenantSnap, landlordSnap] = await Promise.all([
        conversationsCol.where('unreadForTenant', '>', 0).get(),
        conversationsCol.where('unreadForLandlord', '>', 0).get(),
      ]);

      const convMap = new Map<string, admin.firestore.QueryDocumentSnapshot>();
      tenantSnap.docs.forEach(doc => convMap.set(doc.id, doc));
      landlordSnap.docs.forEach(doc => convMap.set(doc.id, doc));

      this.logger.log(`[scheduler] Checking ${convMap.size} conversation(s) with unread messages`);

      const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
      const MAX_REMINDERS = 2; // Cap reminders to 2 per unread thread to avoid spamming
      const MAX_UNREAD_AGE_MS = 7 * 24 * 60 * 60 * 1000; // Stop reminders for messages older than 7 days

      for (const [, doc] of convMap) {
        try {
          const conv = doc.data();
          if (conv.isDeleted === true) continue;

          // 1. Cap: Do not spam indefinitely; stop after MAX_REMINDERS
          const reminderCount: number = typeof conv.reminderCount === 'number' ? conv.reminderCount : 0;
          if (reminderCount >= MAX_REMINDERS) {
            this.logger.debug(
              `[scheduler] Skipping conversation ${doc.id} — reached max reminders (${reminderCount}/${MAX_REMINDERS})`,
            );
            continue;
          }

          // 2. Cutoff: Do not send reminder for stale conversations older than 7 days
          const lastActivity = conv.lastMessageAt || conv.updatedAt || conv.createdAt;
          if (lastActivity) {
            const ageMs = Date.now() - new Date(lastActivity).getTime();
            if (!isNaN(ageMs) && ageMs > MAX_UNREAD_AGE_MS) {
              this.logger.debug(
                `[scheduler] Skipping conversation ${doc.id} — unread messages exceed 7 days cutoff`,
              );
              continue;
            }
          }

          // 3. Determine if the 24-hour threshold has been crossed since the last reminder
          const lastNotifiedAt: string | null = conv.lastNotifiedAt ?? null;
          const needsReminder =
            !lastNotifiedAt ||
            Date.now() - new Date(lastNotifiedAt).getTime() >= TWENTY_FOUR_HOURS_MS;

          if (!needsReminder) continue;

          // 4. Re-fetch the conversation to close the race window between the initial
          //    query and the actual send. The user may have read messages since we
          //    fetched the unread counters above.
          const freshSnap = await conversationsCol.doc(doc.id).get();
          if (!freshSnap.exists) continue;
          const freshConv = freshSnap.data()!;

          if ((freshConv.unreadForTenant ?? 0) === 0 && (freshConv.unreadForLandlord ?? 0) === 0) {
            this.logger.debug(
              `[scheduler] Skipping conversation ${doc.id} — messages already read since initial fetch`,
            );
            continue;
          }

          // Re-check cap and 24h window on the fresh data in case another scheduler
          // instance ran concurrently (e.g. during a deploy restart)
          const freshReminderCount: number =
            typeof freshConv.reminderCount === 'number' ? freshConv.reminderCount : 0;
          if (freshReminderCount >= MAX_REMINDERS) continue;

          const freshLastNotifiedAt: string | null = freshConv.lastNotifiedAt ?? null;
          const freshNeedsReminder =
            !freshLastNotifiedAt ||
            Date.now() - new Date(freshLastNotifiedAt).getTime() >= TWENTY_FOUR_HOURS_MS;
          if (!freshNeedsReminder) continue;

          let notified = false;

          // Notify tenant if they have unread messages
          if ((freshConv.unreadForTenant ?? 0) > 0 && freshConv.tenantId) {
            const profile = await this.userProfileService.getProfile(freshConv.tenantId);
            const recipientEmail: string = profile?.email || '';
            const recipientName: string = profile?.name || profile?.displayName || freshConv.tenantName || 'Tenant';

            if (recipientEmail) {
              await this.emailService.sendUnreadReminderNotification({
                recipientEmail,
                recipientName,
                propertyTitle: freshConv.propertyTitle || 'a property',
                unreadCount: freshConv.unreadForTenant,
                recipientRole: profile?.role || 'tenant',
              });
              notified = true;
            }
          }

          // Notify landlord if they have unread messages
          if ((freshConv.unreadForLandlord ?? 0) > 0 && freshConv.landlordId) {
            const profile = await this.userProfileService.getProfile(freshConv.landlordId);
            const recipientEmail: string = profile?.email || '';
            const recipientName: string = profile?.name || profile?.displayName || 'Landlord';

            if (recipientEmail) {
              await this.emailService.sendUnreadReminderNotification({
                recipientEmail,
                recipientName,
                propertyTitle: freshConv.propertyTitle || 'a property',
                unreadCount: freshConv.unreadForLandlord,
                recipientRole: profile?.role || 'landlord',
              });
              notified = true;
            }
          }

          // Update lastNotifiedAt and increment reminderCount after at least one reminder was sent
          if (notified) {
            await conversationsCol.doc(doc.id).set(
              {
                lastNotifiedAt: new Date().toISOString(),
                reminderCount: admin.firestore.FieldValue.increment(1),
              },
              { merge: true },
            );
          }
        } catch (err: any) {
          this.logger.error(
            `[scheduler] Error processing conversation ${doc.id}: ${err?.message || err}`,
          );
          // Continue to next conversation rather than aborting the entire run
        }
      }

      this.logger.log('[scheduler] Unread reminder check complete');
    } catch (err: any) {
      this.logger.error(`[scheduler] Fatal error in checkUnreadReminders: ${err?.message || err}`);
    }
  }
}
