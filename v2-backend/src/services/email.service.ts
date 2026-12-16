import { Injectable, Logger } from '@nestjs/common';
import { sendEmail } from '../utils/resend';
import { escapeEmailHtml, proptiiButton, renderProptiiEmail } from '../utils/emailLayout';
import { portalUrl } from '../utils/portalLinks';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly frontendUrl: string;

  constructor() {
    this.frontendUrl = (process.env.FRONTEND_URL || 'https://proptii.co').replace(/\/+$/, '');
  }

  private truncate(str: string, maxLength: number): string {
    if (!str) return '';
    return str.length > maxLength ? str.substring(0, maxLength - 3) + '...' : str;
  }

  // ─── New Message Notification ─────────────────────────────────────────────
  // Called when a user receives a new message in a conversation thread.
  // Sends to the recipient with a CTA to view/reply. Guest users get a
  // claim-account link; registered users get a login link.

  async sendNewMessageNotification(
    recipientEmail: string,
    recipientName: string,
    senderName: string,
    propertyTitle: string,
    isGuest: boolean,
    guestToken?: string,
    messagePreview?: string,
    recipientRole?: string | null,
  ) {
    if (!recipientEmail) return;

    const safeRecipientName = escapeEmailHtml(this.truncate(recipientName || '', 50));
    const safeSenderName    = escapeEmailHtml(this.truncate(senderName || 'A user', 50));
    const safePropertyTitle = escapeEmailHtml(this.truncate(propertyTitle || 'a property', 60));
    const safePreview       = messagePreview ? escapeEmailHtml(this.truncate(messagePreview, 200)) : null;
    const actionUrl = isGuest && guestToken
      ? `${this.frontendUrl}/claim?token=${encodeURIComponent(guestToken)}`
      : portalUrl(recipientRole, '/messages', this.frontendUrl);
    const greeting = safeRecipientName ? `Hello ${safeRecipientName},` : 'Hello,';
    const subject  = `New message from ${this.truncate(senderName || 'A user', 50)} — ${this.truncate(propertyTitle || 'a property', 60)}`.replace(/[\r\n]/g, ' ');

    const previewBlock = safePreview
      ? `<div style="background:#f8fafc;border-left:4px solid #136C9E;padding:12px 16px;margin:16px 0;border-radius:0 8px 8px 0;color:#334155;font-style:italic;">"${safePreview}"</div>`
      : '';

    const html = renderProptiiEmail({
      title: 'New Message on Proptii',
      buttonLabel: 'View &amp; Reply →',
      buttonHref: actionUrl,
      bodyHtml: `
        <p style="margin:0 0 12px;">${greeting}</p>
        <p style="margin:0 0 8px;">You have a new message from <strong>${safeSenderName}</strong> about <strong>${safePropertyTitle}</strong>:</p>
        ${previewBlock}
        <p style="font-size:0.8em;color:#94a3b8;margin-top:16px;">
          If the button doesn't work: <a href="${actionUrl}" style="color:#136C9E;">${actionUrl}</a>
        </p>
      `,
    });

    try {
      const id = await sendEmail({ to: recipientEmail, subject, html });
      this.logger.log(`New message notification sent to ${recipientEmail} [${id}]`);
    } catch (err: any) {
      this.logger.error(`Failed to send new message notification: ${err?.message || err}`);
    }
  }

  // ─── Unread Message Reminder ─────────────────────────────────────────────
  // Sent by the scheduler when a conversation has had unread messages for >24h.
  // Uses the same renderProptiiEmail wrapper as other notification emails.

  async sendUnreadReminderNotification(opts: {
    recipientEmail: string;
    recipientName: string;
    propertyTitle: string;
    unreadCount: number;
    recipientRole?: string | null;
  }): Promise<void> {
    const { recipientEmail, recipientName, propertyTitle, unreadCount, recipientRole } = opts;
    if (!recipientEmail) return;

    const safeRecipientName = escapeEmailHtml(this.truncate(recipientName || '', 50));
    const safePropertyTitle = escapeEmailHtml(this.truncate(propertyTitle || 'a property', 60));
    const greeting = safeRecipientName ? `Hello ${safeRecipientName},` : 'Hello,';
    const actionUrl = portalUrl(recipientRole, '/messages', this.frontendUrl);
    const messageWord = unreadCount === 1 ? 'message' : 'messages';

    const html = renderProptiiEmail({
      title: 'You have unread messages on Proptii',
      buttonLabel: 'View Messages →',
      buttonHref: actionUrl,
      bodyHtml: `
        <p style="margin:0 0 12px;">${greeting}</p>
        <p style="margin:0 0 8px;">
          You have <strong>${unreadCount} unread ${messageWord}</strong> regarding
          <strong>${safePropertyTitle}</strong> that have been waiting for more than 24 hours.
        </p>
        <p style="margin:8px 0 16px;">Don't leave the conversation hanging — log in to read and reply.</p>
        <p style="font-size:0.8em;color:#94a3b8;margin-top:16px;">
          If the button doesn't work: <a href="${actionUrl}" style="color:#136C9E;">${actionUrl}</a>
        </p>
      `,
    });

    try {
      const id = await sendEmail({ to: recipientEmail, subject: 'You have unread messages on Proptii', html });
      this.logger.log(`Unread reminder sent to ${recipientEmail} [${id}]`);
    } catch (err: any) {
      this.logger.error(`Failed to send unread reminder: ${err?.message || err}`);
    }
  }

  // ─── Guest Claim Account ──────────────────────────────────────────────────
  // Sent to a guest user so they can claim a full Proptii account after
  // receiving messages without being registered.

  async sendClaimAccountEmail(recipientEmail: string, guestToken: string) {
    if (!recipientEmail || !guestToken) return;

    const actionUrl = `${this.frontendUrl}/claim?token=${guestToken}`;

    const html = renderProptiiEmail({
      title: 'Claim your Proptii account',
      buttonLabel: 'Claim Account',
      buttonHref: actionUrl,
      bodyHtml: `
        <p>Click the link below to claim your account and view your messages securely.</p>
        <p style="font-size:0.85em;color:#666;">
          If the button doesn't work, copy and paste this link:<br>
          <a href="${actionUrl}">${actionUrl}</a>
        </p>
      `,
    });

    try {
      const id = await sendEmail({ to: recipientEmail, subject: 'Claim your Proptii account', html });
      this.logger.log(`Claim account email sent to ${recipientEmail} [${id}]`);
    } catch (err: any) {
      this.logger.error(`Failed to send claim account email: ${err?.message || err}`);
    }
  }

  // ─── Agent → Landlord Invitation ──────────────────────────────────────────
  // Sent when an agent imports a landlord without an existing Proptii account.

  async sendAgentLandlordInvitation(opts: {
    recipientEmail: string;
    recipientName: string;
    agentName: string;
    agencyName?: string;
    loginUrl: string;
  }) {
    const { recipientEmail, recipientName, agentName, agencyName, loginUrl } = opts;
    if (!recipientEmail) return;

    const safeRecipient = escapeEmailHtml(this.truncate(recipientName || '', 60));
    const safeAgent = escapeEmailHtml(this.truncate(agentName || 'Your letting agent', 60));
    const safeAgency = escapeEmailHtml(this.truncate(agencyName || '', 60));
    const greeting = safeRecipient ? `Hello ${safeRecipient},` : 'Hello,';
    const actionUrl = loginUrl || `${this.frontendUrl}/login`;
    const subject = `${safeAgent} has added you on Proptii`.replace(/[\r\n]/g, ' ');

    const html = renderProptiiEmail({
      title: 'Your properties are now managed on Proptii',
      buttonLabel: 'Sign in to Proptii',
      buttonHref: actionUrl,
      bodyHtml: `
        <p style="margin:0 0 12px;">${greeting}</p>
        <p style="margin:0 0 8px;">
          <strong>${safeAgent}</strong>${safeAgency ? ` (${safeAgency})` : ''} has added your landlord
          profile and property portfolio to Proptii.
        </p>
        <p style="margin:0 0 8px;">
          Sign in with this email address to view your managed properties, tenancies and compliance
          documents. Your agent keeps managing the portfolio for you until you take it over.
        </p>
        <p style="font-size:0.8em;color:#94a3b8;margin-top:16px;">
          If the button doesn't work: <a href="${actionUrl}" style="color:#136C9E;">${actionUrl}</a>
        </p>
      `,
    });

    try {
      const id = await sendEmail({ to: recipientEmail, subject, html });
      this.logger.log(`Agent landlord invitation sent to ${recipientEmail} [${id}]`);
    } catch (err: any) {
      this.logger.error(`Failed to send agent landlord invitation: ${err?.message || err}`);
    }
  }

  // ─── Referencing Passport Share ───────────────────────────────────────────
  // Sent when a tenant shares their referencing passport with a landlord/agent.
  // Both variants open the public passport page. Login and account creation stay as text links.

  async sendReferencingShareNotification(opts: {
    recipientEmail: string;
    recipientName: string;
    tenantName: string;
    propertyAddress: string;
    notes: string;
    viewToken: string;
    claimToken: string;
    expiresAt: string;
    hasAccount: boolean;
  }) {
    const {
      recipientEmail, recipientName, tenantName, propertyAddress,
      notes, viewToken, claimToken, expiresAt, hasAccount,
    } = opts;

    if (!recipientEmail) return;

    const safeName    = escapeEmailHtml(this.truncate(recipientName || '', 60));
    const rawTenant   = this.truncate(tenantName || 'A tenant', 60);
    const safeTenant  = escapeEmailHtml(rawTenant);
    const safeAddress = escapeEmailHtml(this.truncate(propertyAddress || '', 80));
    const safeNotes   = escapeEmailHtml(this.truncate(notes || '', 200));
    const greeting    = safeName ? `Hello ${safeName},` : 'Hello,';
    // /view-passport is a real published file (see copy-spa-fallbacks). A path
    // param such as /referencing/view/<token> is not, and Render serves 404.html
    // for it. The token stays in the query string so the same page can load.
    const viewPath    = `/view-passport?token=${encodeURIComponent(viewToken)}`;
    const viewUrl     = `${this.frontendUrl}${viewPath}`;
    const claimUrl    = `${this.frontendUrl}/claim-referencing?token=${encodeURIComponent(claimToken)}`;
    const loginUrl    = `${this.frontendUrl}/login?redirect=${encodeURIComponent(viewPath)}`;
    const expiry      = new Date(expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const subject     = `${rawTenant} has shared their referencing passport with you`.replace(/[\r\n]/g, ' ');

    let html: string;

    if (hasAccount) {
      html = renderProptiiEmail({
        title: 'Referencing Passport Received',
        bodyHtml: `
          <p style="margin:0 0 16px;">${greeting}</p>
          <p style="margin:0 0 16px;">
            <strong>${safeTenant}</strong> has shared their referencing passport with you on Proptii.
            ${safeAddress ? `They are interested in the property at <strong>${safeAddress}</strong>.` : ''}
          </p>
          ${safeNotes ? `<div class="details"><p><strong>Message from ${safeTenant}:</strong><br/>${safeNotes}</p></div>` : ''}
          <p style="margin:0 0 24px;">Open the passport to review their referencing details and documents.</p>
          ${proptiiButton('View Referencing Passport', viewUrl)}
          <p style="font-size:13px;color:#6b7280;text-align:center;"><a href="${loginUrl}">Log in</a> to message ${safeTenant} from your dashboard.</p>
          <p style="font-size:12px;color:#9ca3af;">This link expires on <strong>${expiry}</strong>. If you did not expect this email, you can safely ignore it.</p>
        `,
      });
    } else {
      html = renderProptiiEmail({
        title: "You've Received a Referencing Passport",
        bodyHtml: `
          <p style="margin:0 0 16px;">${greeting}</p>
          <p style="margin:0 0 16px;">
            <strong>${safeTenant}</strong> has shared their referencing passport with you via Proptii.
            ${safeAddress ? `They are applying for the property at <strong>${safeAddress}</strong>.` : ''}
          </p>
          ${safeNotes ? `<div class="details"><p><strong>Message from ${safeTenant}:</strong><br/>${safeNotes}</p></div>` : ''}
          ${proptiiButton('View Referencing Passport', viewUrl)}
          <p style="font-size:13px;color:#6b7280;text-align:center;">No account needed to view. <a href="${claimUrl}">Create a free account</a> to message ${safeTenant} and manage their application.</p>
          <p style="font-size:12px;color:#9ca3af;">This link expires on <strong>${expiry}</strong>. If you did not expect this email, you can safely ignore it.</p>
        `,
      });
    }

    try {
      const id = await sendEmail({ to: recipientEmail, subject, html });
      this.logger.log(`Referencing share notification sent to ${recipientEmail} (hasAccount=${hasAccount}) [${id}]`);
    } catch (err: any) {
      this.logger.error(`Failed to send referencing share notification: ${err?.message || err}`);
    }
  }
}
