import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { randomUUID } from 'crypto';
import { sendEmail } from '../utils/resend';
import { escapeEmailHtml, renderProptiiEmail } from '../utils/emailLayout';

@Injectable()
export class RefereeGuarantorService {
  private readonly logger = new Logger(RefereeGuarantorService.name);
  private readonly frontendUrl: string;

  constructor() {
    this.frontendUrl = process.env.FRONTEND_URL || 'https://proptii.co';
  }

  private get db() {
    if (!admin.apps.length) return null;
    try { return admin.firestore(); } catch { return null; }
  }

  async getResponses(userId: string) {
    const db = this.db;
    if (!db) return { responses: [] };
    try {
      const snap = await db.collection('referee_guarantor_responses')
        .where('tenantId', '==', userId)
        .orderBy('createdAt', 'desc')
        .get();
      return { responses: snap.docs.map(doc => ({ id: doc.id, ...doc.data() })) };
    } catch (err: any) {
      this.logger.warn(`getResponses error: ${err?.message || err}`);
      return { responses: [] };
    }
  }

  /**
   * Fetch all referee and guarantor responses for a tenant identified by email.
   * Used by landlords/agents to view a tenant's referencing responses.
   */
  async getResponsesByEmail(tenantEmail: string) {
    const empty = { responses: [] as any[], data: { refereeResponses: [] as any[], guarantorResponses: [] as any[] } };
    const db = this.db;
    if (!db) return empty;
    const raw = (tenantEmail || '').trim();
    const lower = raw.toLowerCase();
    const candidates = [...new Set([lower, raw].filter((value) => value.includes('@')))];
    if (!candidates.length) return empty;

    const byId = new Map<string, any>();
    const pull = async (field: string, value: string) => {
      const snap = await db.collection('referee_guarantor_responses').where(field, '==', value).get();
      snap.docs.forEach((doc) => byId.set(doc.id, { id: doc.id, ...doc.data() }));
    };

    try {
      for (const candidate of candidates) {
        await pull('tenantEmail', candidate);
        await pull('applicantEmail', candidate);
        const users = await db.collection('users').where('email', '==', candidate).limit(3).get();
        for (const user of users.docs) {
          await pull('tenantId', user.id);
        }
      }
    } catch (err: any) {
      this.logger.warn(`getResponsesByEmail error: ${err?.message || err}`);
    }

    const responses = [...byId.values()].sort((a, b) => {
      const at = new Date(a.createdAt || a.submittedAt || 0).getTime();
      const bt = new Date(b.createdAt || b.submittedAt || 0).getTime();
      return bt - at;
    });
    const isGuarantor = (row: any) => `${row?.responseType || ''} ${row?.type || ''}`.toLowerCase().includes('guarantor');
    return {
      responses,
      data: {
        refereeResponses: responses.filter((row) => !isGuarantor(row)),
        guarantorResponses: responses.filter((row) => isGuarantor(row)),
      },
    };
  }

  /**
   * Save an incoming referee or guarantor response, auto-update tenant's passport,
   * and send notification emails to both tenant and guarantor.
   */
  async saveResponse(data: any) {
    const db = this.db;
    const docId = `ref_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const payload = {
      id: docId,
      ...data,
      createdAt: new Date().toISOString(),
    };

    if (db) {
      try {
        await db.collection('referee_guarantor_responses').doc(docId).set(payload);
        this.logger.log(`✅ Saved response ${docId} for type ${data.responseType || data.type}`);

        // If this is a guarantor response, automatically reflect in tenant's referencing passport
        if (data.responseType === 'guarantor' || data.type === 'guarantor_response') {
          if (data.token) {
            try {
              await db.collection('guarantor_invitations').doc(data.token).set({
                status: 'completed',
                completedAt: new Date().toISOString(),
                guarantorResponseId: docId
              }, { merge: true });
            } catch (invErr: any) {
              this.logger.warn(`Could not update guarantor_invitation status: ${invErr?.message || invErr}`);
            }
          }
          await this.reflectGuarantorInReferencing(data);
          await this.sendGuarantorCompletionEmails(data);
        }
      } catch (err: any) {
        this.logger.warn(`saveResponse error: ${err?.message || err}`);
      }
    }
    return { success: true, id: docId };
  }

  /**
   * Update tenant's referencing form in Firestore so guarantor details immediately reflect
   */
  private async reflectGuarantorInReferencing(data: any) {
    const db = this.db;
    if (!db) return;

    try {
      const tenantId = data.tenantId;
      const tenantEmail = (data.tenantEmail || data.applicantEmail || '').toLowerCase().trim();

      const guarantorData = {
        firstName: data.firstName || '',
        lastName: data.lastName || '',
        email: data.email || '',
        phoneNumber: data.phoneNumber || data.phone || '',
        address: data.address || '',
        employmentStatus: data.employmentStatus || '',
        annualIncome: data.annualIncome || '',
        relationship: data.relationship || '',
        consent: data.consent || 'agree',
        reason: data.reason || '',
        submittedAt: new Date().toISOString(),
        verifiedViaLink: true,
        identityDocument: data.identityDocument || (data.documentUrl ? {
          name: data.documentName || 'Guarantor_ID_Document',
          url: data.documentUrl,
          type: data.documentType || 'application/pdf',
          size: data.documentSize || 0,
          lastModified: Date.now()
        } : null)
      };

      // 1. If tenantId is provided, update propertyId = general_{tenantId}
      if (tenantId) {
        const formId = `general_${tenantId}`;
        const formRef = db.collection('referencing').doc(formId);
        const doc = await formRef.get();

        if (doc.exists) {
          const currentData = doc.data() || {};
          const updatedFormData = {
            ...(currentData.formData || {}),
            guarantor: guarantorData,
            guarantorInvitation: {
              ...(currentData.formData?.guarantorInvitation || {}),
              status: 'completed',
              completedAt: new Date().toISOString(),
              guarantorEmail: data.email
            }
          };
          const updatedStepStatus = {
            ...(currentData.stepStatus || {}),
            5: 'complete'
          };

          await formRef.set({
            ...currentData,
            formData: updatedFormData,
            stepStatus: updatedStepStatus,
            updatedAt: new Date().toISOString()
          }, { merge: true });
          this.logger.log(`✅ Reflected guarantor response directly in referencing form ${formId}`);
          return;
        }
      }

      // 2. Alternatively search by indexed tenantEmail fields instead of scanning the collection
      if (tenantEmail) {
        const refCol = db.collection('referencing');
        const emailQueries = [
          refCol.where('tenantEmail', '==', tenantEmail).limit(5).get().catch(() => null),
          refCol.where('formData.identity.email', '==', tenantEmail).limit(5).get().catch(() => null),
        ];
        const rawEmail = (data.tenantEmail || data.applicantEmail || '').trim();
        if (rawEmail && rawEmail !== tenantEmail) {
          emailQueries.push(refCol.where('tenantEmail', '==', rawEmail).limit(5).get().catch(() => null));
          emailQueries.push(refCol.where('formData.identity.email', '==', rawEmail).limit(5).get().catch(() => null));
        }

        const snaps = await Promise.all(emailQueries);
        const candidates = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
        for (const snap of snaps) {
          snap?.docs.forEach((d) => candidates.set(d.id, d));
        }

        for (const doc of candidates.values()) {
          const d = doc.data() as any;
          const emailInDoc = (d.formData?.identity?.email || d.tenantEmail || '').toLowerCase().trim();
          if (emailInDoc === tenantEmail) {
            const updatedFormData = {
              ...(d.formData || {}),
              guarantor: guarantorData,
              guarantorInvitation: {
                ...(d.formData?.guarantorInvitation || {}),
                status: 'completed',
                completedAt: new Date().toISOString(),
                guarantorEmail: data.email
              }
            };
            const updatedStepStatus = {
              ...(d.stepStatus || {}),
              5: 'complete'
            };

            await doc.ref.set({
              formData: updatedFormData,
              stepStatus: updatedStepStatus,
              updatedAt: new Date().toISOString()
            }, { merge: true });
            this.logger.log(`✅ Found & updated referencing form for email ${tenantEmail} in ${doc.id}`);
            return;
          }
        }
      }
    } catch (err: any) {
      this.logger.error(`Failed to reflect guarantor in referencing: ${err?.message || err}`);
    }
  }

  /**
   * Send notification emails when a guarantor submits their details
   */
  private async sendGuarantorCompletionEmails(data: any) {
    const tenantEmail = data.tenantEmail || data.applicantEmail;
    const tenantName = data.applicantName || data.tenantName || 'Tenant';
    const guarantorName = `${data.firstName || ''} ${data.lastName || ''}`.trim() || 'Guarantor';
    const guarantorEmail = data.email;

    // 1. Email to Tenant
    if (tenantEmail) {
      const subjectToTenant = `Great news! ${guarantorName} has completed their Guarantor Form`;
      const htmlToTenant = renderProptiiEmail({
        title: 'Guarantor Verification Received',
        buttonLabel: 'View Referencing Passport',
        buttonHref: `${this.frontendUrl}/dashboard/tenant-referencing`,
        bodyHtml: `
          <p>Hi ${tenantName},</p>
          <p>Your guarantor, <strong>${guarantorName}</strong> (<em>${guarantorEmail}</em>), has successfully submitted their guarantor details and verification on Proptii.</p>
          <div class="details">
            <p style="margin: 0; color: #166534; font-weight: bold;">Status: Guarantor Section Complete</p>
            <p style="margin: 6px 0 0 0; color: #15803d; font-size: 14px;">Your referencing passport has been automatically updated with their submitted details.</p>
          </div>
        `,
      });
      try {
        await sendEmail({ to: tenantEmail, subject: subjectToTenant, html: htmlToTenant });
        this.logger.log(`Guarantor completion notification email sent to tenant: ${tenantEmail}`);
      } catch (err: any) {
        this.logger.warn(`Could not email tenant on guarantor completion: ${err?.message || err}`);
      }
    }

    // 2. Receipt email to Guarantor
    if (guarantorEmail) {
      const subjectToGuarantor = `Confirmation: Guarantor Submission for ${tenantName}`;
      const htmlToGuarantor = renderProptiiEmail({
        title: 'Thank You for Your Submission',
        buttonLabel: 'Open Proptii',
        buttonHref: this.frontendUrl,
        bodyHtml: `
          <p>Hi ${guarantorName},</p>
          <p>Thank you for submitting your guarantor verification and information for <strong>${tenantName}</strong>'s rental application.</p>
          <p>Your details have been securely recorded and attached to the application.</p>
          <p style="font-size: 12px; color: #9ca3af;">If you have any questions or did not authorize this, please contact <a href="mailto:contactus@theluxcity.co.uk">contactus@theluxcity.co.uk</a>.</p>
        `,
      });
      try {
        await sendEmail({ to: guarantorEmail, subject: subjectToGuarantor, html: htmlToGuarantor });
        this.logger.log(`Guarantor completion confirmation sent to guarantor: ${guarantorEmail}`);
      } catch (err: any) {
        this.logger.warn(`Could not email guarantor confirmation: ${err?.message || err}`);
      }
    }
  }

  /**
   * Send an invitation to a guarantor with a dedicated link, and notify the tenant
   */
  async inviteGuarantor(payload: {
    tenantId: string;
    tenantName: string;
    tenantEmail: string;
    guarantorName: string;
    guarantorEmail: string;
    guarantorPhone?: string;
    message?: string;
    frontendUrl?: string;
  }) {
    const {
      tenantId,
      tenantName,
      tenantEmail,
      guarantorName,
      guarantorEmail,
      guarantorPhone = '',
      message = '',
      frontendUrl
    } = payload;

    const baseUrl = (frontendUrl || this.frontendUrl).replace(/\/$/, '');
    const token = randomUUID();
    const formUrl = `${baseUrl}/guarantor-reference?token=${token}&tenantId=${encodeURIComponent(tenantId)}&tenantEmail=${encodeURIComponent(tenantEmail)}&tenantName=${encodeURIComponent(tenantName)}&email=${encodeURIComponent(guarantorEmail)}&name=${encodeURIComponent(guarantorName)}&phone=${encodeURIComponent(guarantorPhone)}`;

    const db = this.db;
    if (db) {
      try {
        // Record invitation in Firestore
        await db.collection('guarantor_invitations').doc(token).set({
          token,
          tenantId,
          tenantName,
          tenantEmail,
          guarantorName,
          guarantorEmail,
          guarantorPhone,
          message,
          status: 'invited',
          createdAt: new Date().toISOString()
        });

        // Update referencing form draft with invite info
        const formRef = db.collection('referencing').doc(`general_${tenantId}`);
        const doc = await formRef.get();
        if (doc.exists) {
          const currentData = doc.data() || {};
          await formRef.set({
            formData: {
              ...(currentData.formData || {}),
              guarantorInvitation: {
                token,
                guarantorName,
                guarantorEmail,
                guarantorPhone,
                status: 'invited',
                invitedAt: new Date().toISOString()
              }
            }
          }, { merge: true });
        }
      } catch (err: any) {
        this.logger.warn(`Error storing guarantor invitation in Firestore: ${err?.message || err}`);
      }
    }

    const safeTenantName = escapeEmailHtml(tenantName || 'a tenant');
    const safeGuarantorName = escapeEmailHtml(guarantorName || 'there');
    const safeGuarantorEmail = escapeEmailHtml(guarantorEmail);
    const safeMessage = escapeEmailHtml(message);
    const safeFormUrl = escapeEmailHtml(formUrl);

    // 1. Send invitation email to Guarantor
    const subjectToGuarantor = `Guarantor Request from ${(tenantName || 'a tenant').replace(/[\r\n]+/g, ' ').trim()} on Proptii`;
    const htmlToGuarantor = renderProptiiEmail({
      title: 'Guarantor Request',
      buttonLabel: 'Complete Guarantor Form',
      buttonHref: formUrl,
      bodyHtml: `
        <p>Hi ${safeGuarantorName},</p>
        <p><strong>${safeTenantName}</strong> has listed you as their guarantor for their rental application on Proptii.</p>
        ${message ? `<div class="details"><p style="font-style: italic; color: #334155;">"${safeMessage}"</p></div>` : ''}
        <p>Please click the button below to review the request, enter your details, and securely upload your ID document.</p>
        <p style="font-size: 13px; color: #64748b;">If the button above does not work, copy and paste this link into your browser:<br/>
          <a href="${safeFormUrl}" style="color: #136C9E; word-break: break-all;">${safeFormUrl}</a>
        </p>
        <p style="font-size: 12px; color: #9ca3af;">This request was generated via Proptii Referencing. If you did not expect this, please contact <a href="mailto:contactus@theluxcity.co.uk">contactus@theluxcity.co.uk</a>.</p>
      `,
    });

    let emailSent = false;
    let emailError: string | undefined;

    try {
      await sendEmail({ to: guarantorEmail, subject: subjectToGuarantor, html: htmlToGuarantor });
      this.logger.log(`Guarantor invite email sent to ${guarantorEmail}`);
      emailSent = true;
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      this.logger.error(`Failed to send invite email to guarantor: ${errMsg}`);
      emailError = errMsg.includes('quota') || errMsg.includes('429')
        ? 'Email provider daily limit reached. Please copy and share the direct link below.'
        : `Email delivery failed: ${errMsg}`;
    }

    // 2. Send confirmation email to Tenant
    if (tenantEmail) {
      const subjectToTenant = `Guarantor Invitation Sent to ${(guarantorName || '').replace(/[\r\n]+/g, ' ').trim()}`;
      const htmlToTenant = renderProptiiEmail({
        title: 'Guarantor Invitation Dispatched',
        buttonLabel: 'Open Proptii',
        buttonHref: this.frontendUrl,
        bodyHtml: `
          <p>Hi ${safeTenantName},</p>
          <p>We've sent an invitation email to your guarantor, <strong>${safeGuarantorName}</strong> (<em>${safeGuarantorEmail}</em>), with instructions to complete their guarantor section.</p>
          <p>You can also share this direct link with them if needed:</p>
          <div class="details" style="word-break: break-all; font-size: 13px;">
            ${safeFormUrl}
          </div>
          <p>We will notify you via email as soon as ${safeGuarantorName} completes their submission.</p>
        `,
      });

      try {
        await sendEmail({ to: tenantEmail, subject: subjectToTenant, html: htmlToTenant });
        this.logger.log(`Guarantor invite confirmation email sent to tenant: ${tenantEmail}`);
      } catch (err: any) {
        this.logger.warn(`Could not email tenant on invite dispatch: ${err?.message || err}`);
      }
    }

    return {
      success: true,
      emailSent,
      error: emailError,
      message: emailSent
        ? `Invitation successfully sent to ${guarantorEmail}`
        : (emailError || 'Direct link created. Please copy and send it to your guarantor.'),
      formUrl,
      token
    };
  }

  async sendReferencingEmail(payload: {
    to: string;
    tenantName: string;
    type: 'referee' | 'guarantor';
    formUrl: string;
    senderName?: string;
  }) {
    const { to, tenantName, type, formUrl, senderName = 'Proptii Team' } = payload;

    const subject = type === 'referee'
      ? `Reference Request for ${tenantName}`
      : `Guarantor Request for ${tenantName}`;

    const htmlBody = renderProptiiEmail({
      title: 'Proptii Referencing Request',
      buttonLabel: `Complete ${type === 'referee' ? 'Reference' : 'Guarantor'} Form`,
      buttonHref: formUrl,
      bodyHtml: `
        <p>Hi,</p>
        <p>You have been asked to provide a <strong>${type === 'referee' ? 'reference' : 'guarantor confirmation'}</strong> for <strong>${tenantName}</strong> as part of their rental application.</p>
        <p>Please click the link below to complete the form.</p>
        <p>If you have any questions, please contact us at <a href="mailto:contactus@theluxcity.co.uk">contactus@theluxcity.co.uk</a>.</p>
        <p>Sent by ${senderName}.</p>
      `,
    });

    try {
      const id = await sendEmail({ to, subject, html: htmlBody });
      this.logger.log(`Referencing email sent to ${to} (${type}) [${id}]`);
      return { success: true, message: 'Email sent successfully' };
    } catch (err: any) {
      this.logger.error(`sendReferencingEmail error: ${err?.message || err}`);
      return { success: false, error: err?.message || 'Failed to send email' };
    }
  }

  /**
   * Look up a guarantor invitation by its token
   */
  async getGuarantorInvite(token: string) {
    const db = this.db;
    if (!token) return { success: false, error: 'Token is required' };
    if (!db) return { success: false, error: 'Database unavailable' };

    try {
      const doc = await db.collection('guarantor_invitations').doc(token).get();
      if (!doc.exists) {
        return { success: false, error: 'Invitation not found or expired' };
      }
      return { success: true, invitation: doc.data() };
    } catch (err: any) {
      this.logger.warn(`getGuarantorInvite error: ${err?.message || err}`);
      return { success: false, error: err?.message || 'Failed to fetch invitation' };
    }
  }
}
