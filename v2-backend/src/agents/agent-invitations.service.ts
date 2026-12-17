import { Injectable, Logger, BadRequestException, ForbiddenException, NotFoundException, Optional } from '@nestjs/common';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
import { EmailService } from '../services/email.service';
import { getRedisClient } from '../utils/redis-client';

/** Per-agent invitation throttle (shared by single add, import and reissue endpoints). */
const INVITE_LIMIT_PER_HOUR = 30;
const INVITE_WINDOW_SECONDS = 60 * 60;
const INVITATION_TTL_DAYS = 7;

/**
 * AgentInvitationsService — lifecycle of agency-issued landlord invitations.
 *
 * Tokens are returned once to the caller and stored only as SHA-256 hashes in
 * the `agent_landlord_invitations` collection. Validation and claiming are the
 * only public-facing operations; issuing always goes through the agent-guarded
 * controller routes.
 */
@Injectable()
export class AgentInvitationsService {
  private readonly logger = new Logger(AgentInvitationsService.name);
  private readonly inviteTimestamps = new Map<string, number[]>();

  constructor(@Optional() private readonly emailService?: EmailService) {}

  private get db() {
    if (!admin.apps.length) return null;
    try { return admin.firestore(); } catch { return null; }
  }
  private get usersCol() {
    const db = this.db;
    return db ? db.collection('users') : null;
  }
  private get invitationsCol() {
    const db = this.db;
    return db ? db.collection('agent_landlord_invitations') : null;
  }

  private async assertInviteRateLimit(agentUid: string): Promise<void> {
    if (process.env.REDIS_URL) {
      try {
        const redis = getRedisClient();
        if (redis && redis.status !== 'close') {
          const key = `throttle:agent_invite:${agentUid}`;
          const count = await redis.incr(key);
          if (typeof count === 'number') {
            if (count === 1) {
              await redis.expire(key, INVITE_WINDOW_SECONDS);
            }
            if (count > INVITE_LIMIT_PER_HOUR) {
              throw new BadRequestException(
                `Invitation rate limit reached: maximum ${INVITE_LIMIT_PER_HOUR} invitations per hour.`,
              );
            }
            return;
          }
        }
      } catch (err: any) {
        if (err instanceof BadRequestException) throw err;
        this.logger.warn(`Redis invite rate-limit fallback to memory: ${err?.message || err}`);
      }
    }

    const now = Date.now();
    const oneHour = INVITE_WINDOW_SECONDS * 1000;
    const stamps = (this.inviteTimestamps.get(agentUid) || []).filter((ts) => now - ts < oneHour);
    if (stamps.length >= INVITE_LIMIT_PER_HOUR) {
      throw new BadRequestException(
        `Invitation rate limit reached: maximum ${INVITE_LIMIT_PER_HOUR} invitations per hour.`,
      );
    }
    stamps.push(now);
    this.inviteTimestamps.set(agentUid, stamps);
  }

  /** Issue (or reissue) an invitation for a managed landlord record. Returns the one-time raw token. */
  async issueInvitation(
    agentUid: string,
    landlordRecordId: string,
    landlordEmail: string,
    opts: { sendEmail?: boolean } = {},
  ): Promise<string | undefined> {
    const col = this.invitationsCol;
    if (!col) throw new BadRequestException('Database service is unavailable');
    await this.assertInviteRateLimit(agentUid);

    const landlord = await this.readLandlordRecord(landlordRecordId);
    const recipientEmail = landlord.email || String(landlordEmail || '').toLowerCase().trim();

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const invId = `agent_inv_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;

    const agentProfile = await this.getAgentProfile(agentUid);
    await col.doc(invId).set({
      id: invId,
      tokenHash,
      landlordRecordId,
      landlordEmail: recipientEmail,
      landlordName: landlord.name || '',
      agentId: agentUid,
      agentName: agentProfile.name || '',
      agentCompany: agentProfile.company || '',
      sentAt: new Date().toISOString(),
      expiresAt,
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // Keep the stub record's invite status fresh for agency-side dashboards.
    const usersCol = this.usersCol;
    if (usersCol) {
      await usersCol.doc(landlordRecordId).set(
        {
          status: 'invited',
          invitationIssuedAt: new Date().toISOString(),
          invitationExpiresAt: expiresAt,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    if (opts.sendEmail !== false && this.emailService && recipientEmail) {
      try {
        await this.emailService.sendAgentLandlordInvitation({
          recipientEmail,
          recipientName: landlord.name || '',
          agentName: agentProfile.name || 'Your letting agent',
          agencyName: agentProfile.company || '',
          loginUrl: `${(process.env.FRONTEND_URL || 'https://proptii.co').replace(/\/+$/, '')}/login?redirect=${encodeURIComponent(`/landlord?inviteToken=${encodeURIComponent(rawToken)}`)}`,
        });
      } catch (emailErr: any) {
        this.logger.warn(`Invitation email failed for ${recipientEmail}: ${emailErr?.message || emailErr}`);
      }
    }

    return rawToken;
  }

  /** Public token validation used by the frontend before signup/login. */
  async validateInvitationToken(token: string): Promise<{
    valid: boolean;
    reason?: string;
    message?: string;
    invitation?: Record<string, any>;
  }> {
    const col = this.invitationsCol;
    if (!token) return { valid: false, reason: 'MISSING_TOKEN', message: 'No invitation token was provided.' };
    if (!col) return { valid: false, reason: 'SERVICE_UNAVAILABLE', message: 'Database service is currently unavailable.' };
    try {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const snap = await col.where('tokenHash', '==', tokenHash).limit(1).get();
      if (snap.empty) return { valid: false, reason: 'NOT_FOUND', message: 'This invitation link is invalid.' };
      const data: any = snap.docs[0].data() || {};
      if (data.status === 'accepted') {
        return { valid: false, reason: 'ALREADY_ACCEPTED', message: 'This invitation has already been accepted.' };
      }
      if (data.expiresAt && new Date(data.expiresAt).getTime() < Date.now()) {
        return { valid: false, reason: 'EXPIRED', message: 'This invitation has expired.' };
      }
      return {
        valid: true,
        invitation: {
          landlordRecordId: data.landlordRecordId || '',
          landlordEmail: data.landlordEmail || '',
          landlordName: data.landlordName || '',
          agentName: data.agentName || '',
          agentCompany: data.agentCompany || '',
          expiresAt: data.expiresAt || '',
        },
      };
    } catch (err: any) {
      this.logger.warn(`validateInvitationToken error: ${err?.message || err}`);
      return { valid: false, reason: 'ERROR', message: 'Failed to validate invitation token.' };
    }
  }

  /**
   * Landlord claims an agent-issued invitation with their authenticated account.
   * Links the auth uid onto the stub record and persists the canonical landlord role.
   */
  async claimInvitation(user: any, token: string): Promise<{
    success: boolean;
    landlordRecordId: string;
    message: string;
  }> {
    if (!token) throw new BadRequestException('Invitation token is required');

    // Tenants cannot switch profiles (same rule the /auth/role endpoint enforces).
    if (user?.role === 'tenant') {
      throw new ForbiddenException('Tenants cannot claim a landlord profile.');
    }

    const col = this.invitationsCol;
    const db = this.db;
    if (!col || !db) throw new BadRequestException('Database service is unavailable');

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const snap = await col.where('tokenHash', '==', tokenHash).limit(1).get();
    if (snap.empty) throw new NotFoundException('Invitation not found or invalid');
    const invDoc = snap.docs[0];
    const inv: any = invDoc.data() || {};

    if (inv.status === 'accepted') {
      return { success: true, landlordRecordId: inv.landlordRecordId, message: 'Invitation was already accepted' };
    }
    if (inv.expiresAt && new Date(inv.expiresAt).getTime() < Date.now()) {
      throw new BadRequestException('This invitation link has expired');
    }

    const uid = String(user?.uid || user?.id || '').trim();
    const email = String(user?.email || '').toLowerCase().trim();
    const name = user?.name || user?.displayName || inv.landlordName || 'Landlord';

    // The invitation is bound to one landlord email — block claim attempts from other accounts.
    if (inv.landlordEmail && email && inv.landlordEmail.toLowerCase().trim() !== email) {
      throw new BadRequestException('This invitation was issued to a different email address.');
    }

    await col.doc(invDoc.id).set(
      {
        status: 'accepted',
        acceptedAt: new Date().toISOString(),
        acceptedByUid: uid,
        acceptedByEmail: email,
      },
      { merge: true },
    );

    // 1. Mark the agency-created stub record as claimed and attach the auth uid.
    const usersCol = db.collection('users');
    if (inv.landlordRecordId) {
      await usersCol.doc(inv.landlordRecordId).set(
        {
          authUid: uid,
          status: 'claimed',
          claimedAt: new Date().toISOString(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }

    // 2. Persist the canonical landlord role on the auth user's own doc, keeping agency linkage.
    await usersCol.doc(uid).set(
      {
        uid,
        role: 'landlord',
        email,
        name,
        roleSource: 'agent_invitation_claim',
        roleAssignedAt: new Date().toISOString(),
        ...(inv.agentId ? { agencyId: inv.agentId } : {}),
        ...(inv.landlordRecordId ? { linkedLandlordRecordId: inv.landlordRecordId } : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return {
      success: true,
      landlordRecordId: inv.landlordRecordId || '',
      message: 'Invitation claimed successfully',
    };
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  /** Reads the landlord stub so invitation emails carry real contact details. */
  private async readLandlordRecord(landlordRecordId: string): Promise<{ email: string; name?: string }> {
    const col = this.usersCol;
    if (!col) return { email: '' };
    try {
      const doc = await col.doc(landlordRecordId).get();
      if (!doc.exists) return { email: '' };
      const data: any = doc.data() || {};
      return {
        email: String(data.email || '').toLowerCase().trim(),
        name: data.name || data.displayName || undefined,
      };
    } catch {
      return { email: '' };
    }
  }

  private async getAgentProfile(agentUid: string): Promise<{ name?: string; company?: string }> {
    const col = this.usersCol;
    if (!col) return {};
    try {
      const doc = await col.doc(agentUid).get();
      if (!doc.exists) return {};
      const data: any = doc.data() || {};
      return {
        name: data.name || data.displayName || data.companyName || '',
        company: data.companyName || data.company || data.agencyName || '',
      };
    } catch {
      return {};
    }
  }
}
