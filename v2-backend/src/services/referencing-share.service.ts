import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import { randomUUID } from 'crypto';
import { EmailService } from './email.service';
import { renderProptiiEmail } from '../utils/emailLayout';
import { emailCandidates, flattenPassportForm, normalizedEmail } from './referencing-passport.utils';

function escapeHtmlText(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface ReferencingPassportReader {
  getFormData(userId: string): Promise<any>;
  passportForUser(userId?: string): Promise<any>;
}

/** Manages tenant referencing passport shares, invite/claim tokens, applicant access checks, and landlord requests. */
@Injectable()
export class ReferencingShareService {
  private readonly logger = new Logger(ReferencingShareService.name);

  constructor(@Optional() private readonly emailService?: EmailService) {}

  private get db() {
    try {
      const apps = (admin as any)?.apps;
      if (!Array.isArray(apps) || !apps.length) return null;
      return admin.firestore();
    } catch {
      return null;
    }
  }

  private get sharesCollection() {
    const db = this.db;
    return db ? db.collection('referencing_shares') : null;
  }

  async shareReferencingPassport(
    userId: string,
    shareData: any,
    passportReader: ReferencingPassportReader,
  ) {
    const col = this.sharesCollection;
    const db = this.db;

    const viewToken = randomUUID();
    const claimToken = randomUUID();
    const shareId = viewToken;
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const recipientEmail = (shareData.recipientEmail || '').toLowerCase().trim();

    let tenantName = shareData.tenantName || '';
    let tenantEmail = shareData.tenantEmail || '';
    if (db && (!tenantName || !tenantEmail)) {
      try {
        const userDoc = await db.collection('users').doc(userId).get();
        if (userDoc.exists) {
          const u = userDoc.data() as any;
          if (!tenantName) tenantName = u.name || u.displayName || '';
          if (!tenantEmail) tenantEmail = u.email || '';
        }
      } catch { /* non-blocking */ }
    }
    if (!tenantName || !tenantEmail) {
      try {
        const form = flattenPassportForm(await passportReader.getFormData(userId));
        const identity = form.identity || {};
        if (!tenantName) {
          tenantName = [identity.firstName, identity.lastName].filter(Boolean).join(' ').trim();
        }
        if (!tenantEmail) tenantEmail = identity.email || '';
      } catch { /* non-blocking */ }
    }
    if (!tenantName) tenantName = tenantEmail;

    let hasAccount = false;
    if (db && recipientEmail) {
      try {
        const snap = await db.collection('users').where('email', '==', recipientEmail).limit(1).get();
        hasAccount = !snap.empty;
      } catch { /* non-blocking */ }
    }

    const payload = {
      id: shareId,
      userId,
      tenantName,
      tenantEmail,
      recipientName: shareData.recipientName || '',
      recipientEmail,
      recipientPhone: shareData.recipientPhone || '',
      recipientRole: shareData.recipientRole || 'agent',
      agencyName: shareData.agencyName || '',
      propertyAddress: shareData.propertyAddress || '',
      notes: shareData.notes || '',
      viewToken,
      claimToken,
      expiresAt,
      hasAccount,
      status: 'sent',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (!col) {
      throw new ServiceUnavailableException('Could not save this referencing link. Database unavailable.');
    }
    try {
      await col.doc(shareId).set(payload);
    } catch (err: any) {
      this.logger.warn(`shareReferencingPassport Firestore write failed: ${err?.message || err}`);
      throw new InternalServerErrorException('Could not save this referencing link. Please try again.');
    }

    if (this.emailService) {
      this.emailService
        .sendReferencingShareNotification({
          recipientEmail,
          recipientName: shareData.recipientName || '',
          tenantName,
          propertyAddress: shareData.propertyAddress || '',
          notes: shareData.notes || '',
          viewToken,
          claimToken,
          expiresAt,
          hasAccount,
        })
        .catch((err) => {
          this.logger.error(`Referencing share email failed: ${err?.message || err}`);
        });
    }

    return {
      success: true,
      share: { ...payload, id: shareId, createdAt: new Date().toISOString() },
      viewToken,
      claimToken,
      expiresAt,
    };
  }

  async getPublicPassportByToken(viewToken: string, passportReader: ReferencingPassportReader) {
    const col = this.sharesCollection;
    if (!col) return null;

    try {
      let shareDoc: FirebaseFirestore.DocumentSnapshot | null = null;
      const direct = await col.doc(viewToken).get();
      if (direct.exists) {
        shareDoc = direct;
      } else {
        try {
          const snap = await col.where('viewToken', '==', viewToken).limit(1).get();
          if (!snap.empty) shareDoc = snap.docs[0];
        } catch (err: any) {
          this.logger.warn(`passport token query failed: ${err?.message || err}`);
        }
      }
      if (!shareDoc?.exists) return null;

      const shareData = shareDoc.data() as any;
      if (shareData.expiresAt && new Date(shareData.expiresAt) < new Date()) {
        return { expired: true };
      }

      if (shareData.status === 'sent') {
        shareDoc.ref
          .set({ status: 'viewed', updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true })
          .catch(() => {});
      }

      const rawForm = await passportReader.getFormData(shareData.userId).catch(() => ({} as any));
      const safeFormData = flattenPassportForm(rawForm);

      return {
        expired: false,
        share: {
          id: shareDoc.id,
          tenantName: shareData.tenantName,
          recipientName: shareData.recipientName,
          propertyAddress: shareData.propertyAddress,
          notes: shareData.notes,
          status: shareData.status === 'sent' ? 'viewed' : shareData.status,
          expiresAt: shareData.expiresAt,
          claimToken: shareData.claimToken,
        },
        formData: safeFormData,
      };
    } catch (err: any) {
      this.logger.warn(`getPublicPassportByToken error: ${err?.message || err}`);
      return null;
    }
  }

  async validateInviteToken(token: string) {
    const db = this.db;
    if (!token) return { valid: false, error: 'No token provided' };

    try {
      if (db) {
        const reqDoc = await db.collection('referencing_requests').doc(token).get();
        if (reqDoc.exists) {
          const d = reqDoc.data() as any;
          return {
            valid: true,
            requestId: reqDoc.id,
            inviteToken: token,
            tenantName: d.tenantName || '',
            tenantEmail: d.tenantEmail || '',
            propertyAddress: d.propertyAddress || '',
            landlordName: d.landlordName || 'Landlord',
            landlordId: d.landlordId || '',
            status: d.status || 'valid',
            expiresAt: d.expiresAt || new Date(Date.now() + 30 * 86400000).toISOString(),
          };
        }

        const reqSnap = await db.collection('referencing_requests').where('inviteToken', '==', token).limit(1).get();
        if (!reqSnap.empty) {
          const doc = reqSnap.docs[0];
          const d = doc.data() as any;
          return {
            valid: true,
            requestId: doc.id,
            inviteToken: token,
            tenantName: d.tenantName || '',
            tenantEmail: d.tenantEmail || '',
            propertyAddress: d.propertyAddress || '',
            landlordName: d.landlordName || 'Landlord',
            landlordId: d.landlordId || '',
            status: d.status || 'valid',
            expiresAt: d.expiresAt || new Date(Date.now() + 30 * 86400000).toISOString(),
          };
        }

        const shareSnap = await db.collection('referencing_shares').where('claimToken', '==', token).limit(1).get();
        if (!shareSnap.empty) {
          const doc = shareSnap.docs[0];
          const d = doc.data() as any;
          return {
            valid: true,
            requestId: doc.id,
            inviteToken: token,
            tenantName: d.tenantName || '',
            tenantEmail: d.recipientEmail || '',
            propertyAddress: d.propertyAddress || '',
            landlordName: d.tenantName || 'Applicant',
            landlordId: d.userId || '',
            status: 'valid',
            expiresAt: d.expiresAt || new Date(Date.now() + 30 * 86400000).toISOString(),
          };
        }
      }

      return { valid: false, error: 'Invalid or unknown invitation token' };
    } catch (err: any) {
      this.logger.warn(`validateInviteToken error for ${token}: ${err?.message || err}`);
      return { valid: false, error: 'Could not validate invitation token' };
    }
  }

  async validateClaimToken(claimToken: string) {
    const col = this.sharesCollection;
    if (!col) return { valid: false };
    try {
      const snap = await col.where('claimToken', '==', claimToken).limit(1).get();
      if (snap.empty) return { valid: false };
      const d = snap.docs[0].data() as any;
      if (d.expiresAt && new Date(d.expiresAt) < new Date()) return { valid: false, expired: true };
      if (d.claimedBy) return { valid: false, alreadyClaimed: true };
      return {
        valid: true,
        tenantName: d.tenantName || '',
        recipientName: d.recipientName || '',
        propertyAddress: d.propertyAddress || '',
        expiresAt: d.expiresAt || '',
        shareId: snap.docs[0].id,
      };
    } catch (err: any) {
      this.logger.warn(`validateClaimToken error: ${err?.message || err}`);
      return { valid: false };
    }
  }

  async claimShare(claimToken: string, landlordId: string, landlordEmail: string) {
    const col = this.sharesCollection;
    const db = this.db;
    if (!col || !db) throw new ServiceUnavailableException('Service unavailable');

    try {
      const snap = await col.where('claimToken', '==', claimToken).limit(1).get();
      if (snap.empty) throw new NotFoundException('Invalid claim token');

      const shareDoc = snap.docs[0];
      const shareData = shareDoc.data() as any;

      if (shareData.expiresAt && new Date(shareData.expiresAt) < new Date()) {
        throw new BadRequestException('This invitation has expired');
      }
      if (shareData.claimedBy) throw new ConflictException('Already claimed');

      await shareDoc.ref.set(
        {
          claimedBy: landlordId,
          claimedEmail: landlordEmail,
          status: 'claimed',
          claimedAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      const userRef = db.collection('users').doc(landlordId);
      const existingUser = await userRef.get();
      const profileData = existingUser.exists ? (existingUser.data() as any) : {};
      const existingRole = String(profileData.role || '').toLowerCase();
      const existingRoles = Array.isArray(profileData.roles)
        ? profileData.roles.map((role: unknown) => String(role).toLowerCase())
        : [];
      const alreadyTenant = existingRole === 'tenant' || existingRoles.includes('tenant');
      const alreadyManager =
        existingRole === 'landlord' ||
        existingRole === 'agent' ||
        existingRoles.includes('landlord') ||
        existingRoles.includes('agent');
      const profile: Record<string, unknown> = {
        uid: landlordId,
        email: landlordEmail,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (!alreadyTenant && !alreadyManager) profile.role = 'landlord';
      await userRef.set(profile, { merge: true });

      const tenantId = shareData.userId;
      const propertyTitle = shareData.propertyAddress || 'Rental Application';
      let conversationId = '';

      const convCol = db.collection('conversations');
      const existing = await convCol
        .where('tenantId', '==', tenantId)
        .where('landlordId', '==', landlordId)
        .limit(1)
        .get();

      if (!existing.empty) {
        conversationId = existing.docs[0].id;
      } else {
        conversationId = randomUUID();
        await convCol.doc(conversationId).set({
          id: conversationId,
          tenantId,
          landlordId,
          propertyTitle,
          tenantName: shareData.tenantName || '',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          lastMessageAt: new Date().toISOString(),
          isDeleted: false,
          fromReferencing: true,
        });
      }

      return {
        success: true,
        conversationId,
        tenantName: shareData.tenantName || '',
        propertyAddress: shareData.propertyAddress || '',
      };
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`claimShare error: ${err?.message || err}`);
      throw new InternalServerErrorException(err?.message || 'Failed to claim share');
    }
  }

  async getReferencingShares(userId: string) {
    const col = this.sharesCollection;
    if (!col) return { success: true, data: [] };
    try {
      const snapshot = await col.where('userId', '==', userId).get();
      const shares = snapshot.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          ...d,
          createdAt: (d.createdAt as any)?.toDate
            ? (d.createdAt as any).toDate().toISOString()
            : d.createdAt || new Date().toISOString(),
        };
      });
      return { success: true, data: shares };
    } catch (err: any) {
      this.logger.warn(`getReferencingShares failed for ${userId}: ${err?.message || err}`);
      return { success: true, data: [] };
    }
  }

  async deleteReferencingShare(userId: string, shareId: string) {
    const col = this.sharesCollection;
    if (!col) return { success: true };
    try {
      const existing = await col.doc(shareId).get();
      if (existing.exists) {
        const ownerId = (existing.data() as any)?.userId;
        if (ownerId && ownerId !== userId) {
          throw new ForbiddenException('You do not have permission to revoke this share');
        }
      }
      await col.doc(shareId).delete();
      return { success: true };
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.warn(`deleteReferencingShare failed for ${shareId}: ${err?.message || err}`);
      return { success: true };
    }
  }

  async hasApplicantAccess(
    targetUid: string,
    caller: { uid?: string; email?: string; role?: string; admin?: boolean },
  ): Promise<boolean> {
    if (!targetUid || !caller) return false;
    if (caller.admin === true || caller.role === 'admin') return true;
    const callerUid = String(caller.uid || '').trim();
    const callerEmail = String(caller.email || '').trim().toLowerCase();
    if (!callerUid && !callerEmail) return false;

    const sharesCol = this.sharesCollection;
    if (sharesCol) {
      try {
        const snap = await sharesCol.where('userId', '==', targetUid).get();
        const now = Date.now();
        for (const doc of snap.docs) {
          const d = doc.data() as any;
          if (d.expiresAt && new Date(d.expiresAt).getTime() < now) continue;
          if (callerUid && (d.claimedByUid === callerUid || d.recipientId === callerUid)) {
            return true;
          }
          if (
            callerEmail &&
            (String(d.recipientEmail || '').toLowerCase() === callerEmail ||
              String(d.claimedByEmail || '').toLowerCase() === callerEmail)
          ) {
            return true;
          }
        }
      } catch { /* fail closed below */ }
    }

    const db = this.db;
    if (db) {
      try {
        const reqCol = db.collection('referencing_requests');
        if (callerUid) {
          const reqSnap = await reqCol
            .where('landlordId', '==', callerUid)
            .where('tenantUid', '==', targetUid)
            .limit(1)
            .get();
          if (!reqSnap.empty) return true;
        }
      } catch { /* fail closed below */ }
    }
    return false;
  }

  async hasApplicantEmailAccess(
    tenantEmail: string,
    caller: { uid?: string; email?: string; role?: string; admin?: boolean },
  ): Promise<boolean> {
    const normalized = String(tenantEmail || '').trim().toLowerCase();
    if (!normalized || !caller) return false;
    if (caller.admin === true || caller.role === 'admin') return true;
    const callerEmail = String(caller.email || '').trim().toLowerCase();
    if (callerEmail && callerEmail === normalized) return true;
    if (caller.role !== 'landlord' && caller.role !== 'agent') return false;

    const db = this.db;
    const callerUid = String(caller.uid || '').trim();
    if (db && callerUid) {
      try {
        const reqSnap = await db
          .collection('referencing_requests')
          .where('landlordId', '==', callerUid)
          .where('tenantEmail', '==', normalized)
          .limit(1)
          .get();
        if (!reqSnap.empty) return true;
      } catch {}
    }

    const sharesCol = this.sharesCollection;
    if (sharesCol) {
      try {
        const shareSnap = await sharesCol.where('tenantEmail', '==', normalized).get();
        for (const doc of shareSnap.docs) {
          const d = doc.data() as any;
          if (callerUid && (d.claimedByUid === callerUid || d.recipientId === callerUid)) return true;
          if (callerEmail && String(d.recipientEmail || '').toLowerCase() === callerEmail) return true;
        }
      } catch {}
    }
    return false;
  }

  async sendReferencingRequest(payload: {
    tenantEmail: string;
    tenantName: string;
    propertyAddress: string;
    landlordName: string;
    landlordId: string;
  }) {
    const { tenantEmail, tenantName, propertyAddress, landlordName, landlordId } = payload;

    if (!tenantEmail) {
      return { success: false, error: 'tenantEmail is required' };
    }

    const frontendUrl = process.env.FRONTEND_URL || 'https://proptii.co';
    const referencingUrl = `${frontendUrl}/dashboard/tenant-referencing`;

    const db = this.db;
    const saveRecord = async () => {
      if (!db) return;
      const reqId = `req_${landlordId}_${Date.now()}`;
      try {
        await db.collection('referencing_requests').doc(reqId).set({
          id: reqId,
          landlordId,
          landlordName,
          tenantEmail: tenantEmail.toLowerCase().trim(),
          tenantName,
          propertyAddress,
          status: 'sent',
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      } catch (err: any) {
        this.logger.warn(`Failed to save referencing request record: ${err?.message}`);
      }
    };

    const safeTenantName = escapeHtmlText(tenantName);
    const safeLandlordName = escapeHtmlText(landlordName);
    const safePropertyAddress = escapeHtmlText(propertyAddress);
    const addressLine = safePropertyAddress
      ? `<p style="margin:0 0 16px;">They are requesting your referencing details in connection with the property at <strong>${safePropertyAddress}</strong>.</p>`
      : '';

    const html = renderProptiiEmail({
      title: 'Referencing Request',
      buttonLabel: 'Complete My Referencing',
      buttonHref: referencingUrl,
      bodyHtml: `
        <p style="margin:0 0 16px;">Hello ${safeTenantName},</p>
        <p style="margin:0 0 16px;">
          <strong>${safeLandlordName}</strong> has asked you to complete your referencing on Proptii.
        </p>
        ${addressLine}
        <p style="margin:0 0 24px;">
          Proptii referencing is quick to complete. Fill it in once and share it with as many landlords or agents as you need — no re-filling required.
        </p>
        <p style="font-size:13px;color:#6b7280;">
          If the button doesn't work, copy this link into your browser:<br/>
          <a href="${referencingUrl}" style="color:#136C9E;">${referencingUrl}</a>
        </p>
        <p style="font-size:12px;color:#9ca3af;">
          This request was sent via Proptii on behalf of ${safeLandlordName}.
          If you did not expect this email you can safely ignore it.
        </p>
      `,
    });

    try {
      const { sendEmail } = await import('../utils/resend');
      const safeSubjectLandlord = String(landlordName || 'A landlord').replace(/[\r\n]/g, ' ');
      const id = await sendEmail({
        to: tenantEmail,
        subject: `${safeSubjectLandlord} has requested your referencing on Proptii`,
        html,
      });
      this.logger.log(`Referencing request email sent to ${tenantEmail} [${id}]`);
      await saveRecord();
      return { success: true, message: 'Referencing request sent successfully' };
    } catch (err: any) {
      this.logger.error(`sendReferencingRequest email failed for ${tenantEmail}: ${err?.message || err}`);
      return { success: false, error: err?.message || 'Failed to send email' };
    }
  }

  async getSentReferencingRequests(landlordId: string) {
    const db = this.db;
    if (!db || !landlordId) return { success: true, data: [] };
    try {
      const snap = await db.collection('referencing_requests').where('landlordId', '==', landlordId).get();
      const data = snap.docs
        .map((doc) => {
          const row = doc.data() as any;
          return {
            id: doc.id,
            tenantEmail: row.tenantEmail || '',
            tenantName: row.tenantName || '',
            propertyAddress: row.propertyAddress || '',
            landlordName: row.landlordName || '',
            status: row.status || 'sent',
            createdAt: row.createdAt?.toDate
              ? row.createdAt.toDate().toISOString()
              : row.createdAt || new Date().toISOString(),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return { success: true, data };
    } catch (err: any) {
      this.logger.warn(`getSentReferencingRequests failed for ${landlordId}: ${err?.message || err}`);
      return { success: true, data: [] };
    }
  }

  private async recipientEmailsForLandlord(recipientEmail: string, landlordId?: string): Promise<Set<string>> {
    const emails = new Set<string>();
    for (const candidate of emailCandidates(recipientEmail)) emails.add(candidate);

    const db = this.db;
    if (!db || !landlordId) return emails;

    try {
      const userDoc = await db.collection('users').doc(landlordId).get();
      const profileEmail = normalizedEmail(userDoc.exists ? (userDoc.data() as any)?.email : '');
      if (profileEmail) emails.add(profileEmail);
    } catch { /* non-blocking */ }

    try {
      if (admin.apps.length) {
        const record = await admin.auth().getUser(landlordId);
        const authEmail = normalizedEmail(
          record.email,
          record.providerData?.map((provider) => provider.email).find(Boolean),
        );
        if (authEmail) emails.add(authEmail);
      }
    } catch { /* mock users and missing auth records are expected */ }

    return emails;
  }

  async getReceivedReferencings(
    recipientEmail: string,
    passportReader: ReferencingPassportReader,
    landlordId?: string,
  ) {
    const col = this.sharesCollection;
    if (!col) return { success: true, data: [] };

    try {
      const emails = await this.recipientEmailsForLandlord(recipientEmail, landlordId);
      const byId = new Map<string, any>();

      for (const email of emails) {
        try {
          const snap = await col.where('recipientEmail', '==', email).get();
          snap.docs.forEach((doc) => byId.set(doc.id, doc));
        } catch (err: any) {
          this.logger.warn(`received share lookup failed for ${email}: ${err?.message || err}`);
        }
      }

      if (landlordId) {
        try {
          const claimed = await col.where('claimedBy', '==', landlordId).get();
          claimed.docs.forEach((doc) => byId.set(doc.id, doc));
        } catch (err: any) {
          this.logger.warn(`claimed share lookup failed for ${landlordId}: ${err?.message || err}`);
        }
      }

      const shares = await Promise.all(
        [...byId.values()].map(async (doc) => {
          const d = doc.data() as any;
          const passport = await passportReader.passportForUser(d.userId);
          const formData = passport?.data?.formData || {};
          const identity = formData.identity || {};
          const identityName = [identity.firstName, identity.lastName].filter(Boolean).join(' ').trim();
          return {
            id: doc.id,
            userId: d.userId || '',
            tenantName: d.tenantName || identityName || '',
            tenantEmail: d.tenantEmail || identity.email || '',
            phone: identity.phoneNumber || identity.phone || '',
            propertyAddress: d.propertyAddress || '',
            notes: d.notes || '',
            recipientRole: d.recipientRole || 'landlord',
            status: d.status || 'sent',
            passportStatus: passport?.status || 'not-started',
            formData,
            viewToken: d.viewToken || '',
            claimToken: d.claimToken || '',
            expiresAt: d.expiresAt || '',
            claimedBy: d.claimedBy || null,
            createdAt: d.createdAt?.toDate
              ? d.createdAt.toDate().toISOString()
              : d.createdAt || new Date().toISOString(),
          };
        }),
      );

      return {
        success: true,
        data: shares.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
      };
    } catch (err: any) {
      this.logger.warn(`getReceivedReferencings error for ${recipientEmail}: ${err?.message || err}`);
      return { success: true, data: [] };
    }
  }
}
