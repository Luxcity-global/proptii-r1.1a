import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  Optional,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import { EmailService } from './email.service';
import { ComplianceTransformService } from '../gov-data/services/compliance-transform.service';
import { ReferencingFilesService } from './referencing-files.service';
import { ReferencingShareService } from './referencing-share.service';
import { ReferencingExtractionService } from './referencing-extraction.service';
import {
  emailCandidates,
  normalizedEmail,
  passportEnvelope,
  scorePassport,
} from './referencing-passport.utils';

const SECTION_FILE_KEYS = new Set([
  'identity',
  'employment',
  'residential',
  'financial',
  'guarantor',
  'creditCheck',
]);

/**
 * Orchestrates tenant referencing passports (CRUD, completeness checks, status lookups)
 * while delegating file handling, token/share flows, and AI extraction to focused services.
 */
@Injectable()
export class ReferencingService {
  private readonly logger = new Logger(ReferencingService.name);
  private readonly filesService: ReferencingFilesService;
  private readonly shareService: ReferencingShareService;
  private readonly extractionService: ReferencingExtractionService;

  constructor(
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly complianceTransform?: ComplianceTransformService,
    @Optional() filesService?: ReferencingFilesService,
    @Optional() shareService?: ReferencingShareService,
    @Optional() extractionService?: ReferencingExtractionService,
  ) {
    this.filesService = filesService || new ReferencingFilesService(this.complianceTransform);
    this.shareService = shareService || new ReferencingShareService(this.emailService);
    this.extractionService = extractionService || new ReferencingExtractionService();
  }

  private get db() {
    try {
      const apps = (admin as any)?.apps;
      if (!Array.isArray(apps) || !apps.length) return null;
      return admin.firestore();
    } catch {
      return null;
    }
  }

  private get collection() {
    const db = this.db;
    return db ? db.collection('referencing') : null;
  }

  private async sanitizePayloadFiles(userId: string, rawPayload: Record<string, any> | undefined) {
    const safeData: Record<string, any> = {};
    for (const [key, value] of Object.entries(rawPayload ?? {})) {
      if (value && typeof value === 'object' && SECTION_FILE_KEYS.has(key)) {
        const uploaded = await this.filesService.uploadSectionFiles(userId, key, value as Record<string, any>);
        safeData[key] = this.filesService.stripRawBase64(uploaded);
      } else {
        safeData[key] = this.filesService.stripRawBase64(value);
      }
    }
    return safeData;
  }

  // ── Form data ──────────────────────────────────────────────────────────────

  async getFormData(userId: string) {
    const col = this.collection;
    if (!col) return {};
    try {
      const doc = await col.doc(userId).get();
      return doc.exists ? (doc.data() || {}) : {};
    } catch (err: any) {
      this.logger.warn(`getFormData failed for ${userId}: ${err?.message || err}`);
      return {};
    }
  }

  async saveSectionData(userId: string, section: string, data: any) {
    const col = this.collection;
    const sectionWithUrls = await this.filesService.uploadSectionFiles(userId, section, data ?? {});
    const safeSection = this.filesService.stripRawBase64(sectionWithUrls);
    const emailLower = section === 'identity' ? normalizedEmail(safeSection?.email) : '';

    const payload: Record<string, any> = {
      userId,
      [section]: safeSection,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    if (emailLower) payload.email = emailLower;

    if (!col) return { success: true, section, data: safeSection };

    try {
      await col.doc(userId).set(payload, { merge: true });
      return { success: true, section, data: safeSection };
    } catch (err: any) {
      this.logger.warn(`saveSectionData failed for ${section}/${userId}: ${err?.message || err}`);
      return { success: true, section, data: safeSection };
    }
  }

  async saveFormData(formId: string, data: any) {
    const col = this.collection;
    if (!col) return { success: true };

    try {
      const safeData = await this.sanitizePayloadFiles(formId, data);
      const emailLower = normalizedEmail(
        safeData?.email,
        safeData?.identity?.email,
        safeData?.formData?.identity?.email,
      );
      const payload = {
        ...safeData,
        ...(emailLower ? { email: emailLower } : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      await col.doc(formId).set(payload, { merge: true });
      return { success: true };
    } catch (err: any) {
      this.logger.error(`saveFormData failed for ${formId}: ${err?.message || err}`);
      throw new InternalServerErrorException(`Failed to save referencing draft: ${err?.message || err}`);
    }
  }

  async submitApplication(userId: string, formData: any) {
    const col = this.collection;
    const safeFormData = await this.sanitizePayloadFiles(userId, formData);

    const emailLower = normalizedEmail(
      safeFormData?.email,
      safeFormData?.identity?.email,
      safeFormData?.formData?.identity?.email,
    );
    const payload = {
      userId,
      ...safeFormData,
      ...(emailLower ? { email: emailLower } : {}),
      status: 'submitted',
      submittedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (!col) {
      this.logger.error(`submitApplication failed for ${userId}: Database connection unavailable`);
      throw new InternalServerErrorException('Database service is unavailable');
    }

    let existingData: any = {};
    try {
      const existingDoc = await col.doc(userId).get();
      if (existingDoc && existingDoc.exists) {
        existingData = existingDoc.data() || {};
      }
    } catch {}

    const merged = { ...existingData, ...safeFormData };
    const missing: string[] = [];

    const identity = merged?.identity || merged?.formData?.identity || {};
    if (!identity.fullName && !identity.firstName && !identity.name) missing.push('identity.fullName');
    if (!identity.email && !merged.email) missing.push('identity.email');
    if (!identity.dateOfBirth && !identity.dob) missing.push('identity.dateOfBirth');
    if (!identity.identityProof && !identity.proofDocument && !identity.idDocument) missing.push('identity.identityProof');

    const residential = merged?.residential || merged?.formData?.residential || {};
    if (!residential.currentAddress && !residential.address && !residential.street) missing.push('residential.currentAddress');
    if (!residential.residentialStatus && !residential.status) missing.push('residential.residentialStatus');
    if (!residential.proofDocument && !residential.proofOfAddress) missing.push('residential.proofDocument');

    const employment = merged?.employment || merged?.formData?.employment || {};
    if (!employment.employmentStatus && !employment.status) missing.push('employment.employmentStatus');
    if (!employment.employerName && !employment.companyName && !employment.accountantName) missing.push('employment.employerName');
    if (!employment.annualIncome && !employment.salary && !employment.income) missing.push('employment.annualIncome');
    if (!employment.proofDocument && !employment.payslip && !employment.employmentContract) missing.push('employment.proofDocument');

    const financial = merged?.financial || merged?.formData?.financial || {};
    if (!financial.monthlyIncome && !financial.annualIncome && !financial.income && !financial.bankName) missing.push('financial.incomeDetails');
    if (!financial.proofOfIncomeDocument && !financial.proofDocument && !financial.bankStatement) missing.push('financial.proofOfIncomeDocument');

    const requiresGuarantor = merged?.requiresGuarantor || merged?.hasGuarantor || identity?.requiresGuarantor;
    const guarantor = merged?.guarantor || merged?.formData?.guarantor;
    if (requiresGuarantor && !guarantor?.name && !guarantor?.fullName && !guarantor?.email) {
      missing.push('guarantor.details (guarantor required)');
    }

    if (missing.length > 0) {
      throw new BadRequestException(
        `Referencing application is incomplete. All 5 stages and required documents must be provided before submission: ${missing.join(', ')}`,
      );
    }

    try {
      await col.doc(userId).set(payload, { merge: true });
      return { success: true, message: 'Application submitted successfully', status: 'submitted' };
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      this.logger.error(`submitApplication failed for ${userId}: ${err?.message || err}`);
      throw new InternalServerErrorException(`Failed to submit referencing application: ${err?.message || err}`);
    }
  }

  // ── Passport lookups ───────────────────────────────────────────────────────

  private async readReferencingDoc(docId: string): Promise<{ id: string; data: any } | null> {
    const col = this.collection;
    if (!col || !docId) return null;
    try {
      const snap = await col.doc(docId).get();
      if (!snap.exists) return null;
      return { id: snap.id, data: snap.data() };
    } catch (err: any) {
      this.logger.warn(`readReferencingDoc failed for ${docId}: ${err?.message || err}`);
      return null;
    }
  }

  private async findReferencingByEmail(email: string): Promise<{ id: string; data: any } | null> {
    const col = this.collection;
    const db = this.db;
    if (!col || !db) return null;

    const candidates = emailCandidates(email);
    if (!candidates.length) return null;

    const found = new Map<string, any>();
    const remember = (id: string, data: any) => {
      if (id && data) found.set(id, data);
    };

    for (const candidate of candidates) {
      try {
        const users = await db.collection('users').where('email', '==', candidate).limit(5).get();
        for (const user of users.docs) {
          for (const docId of [user.id, `general_${user.id}`]) {
            const doc = await this.readReferencingDoc(docId);
            if (doc) remember(doc.id, doc.data);
          }
        }
      } catch (err: any) {
        this.logger.warn(`users email lookup failed: ${err?.message || err}`);
      }
    }

    const fields = ['email', 'tenantEmail', 'identity.email', 'formData.identity.email'];
    for (const field of fields) {
      for (const candidate of candidates) {
        try {
          const snap = await col.where(field, '==', candidate).limit(5).get();
          snap.docs.forEach((doc) => remember(doc.id, doc.data()));
        } catch (err: any) {
          this.logger.warn(`referencing query ${field} failed: ${err?.message || err}`);
        }
      }
    }

    let best: { id: string; data: any; score: number } | null = null;
    for (const [id, data] of found) {
      const score = scorePassport(data);
      if (!best || score > best.score) best = { id, data, score };
    }
    return best ? { id: best.id, data: best.data } : null;
  }

  private async passportForUser(userId?: string) {
    if (!userId) return null;
    let best: { id: string; data: any; score: number } | null = null;
    for (const docId of [userId, `general_${userId}`]) {
      const doc = await this.readReferencingDoc(docId);
      if (!doc) continue;
      const score = scorePassport(doc.data);
      if (!best || score > best.score) best = { id: doc.id, data: doc.data, score };
    }
    return best ? passportEnvelope(best.id, best.data) : null;
  }

  async getReferencingStatusByEmail(email: string) {
    const empty = { status: 'not-started' as const, submissionId: null, data: null };
    if (!this.collection) return empty;
    try {
      const match = await this.findReferencingByEmail(email);
      if (!match) return empty;
      return passportEnvelope(match.id, match.data);
    } catch (err: any) {
      this.logger.warn(`getReferencingStatusByEmail error for ${email}: ${err?.message || err}`);
      return empty;
    }
  }

  // ── Delegated file operations ──────────────────────────────────────────────

  getUserFiles(userId: string) {
    return this.filesService.getUserFiles(userId);
  }

  saveUserFile(userId: string, file: Express.Multer.File | undefined, fileData: any) {
    return this.filesService.saveUserFile(userId, file, fileData);
  }

  deleteUserFile(userId: string, fileId: string) {
    return this.filesService.deleteUserFile(userId, fileId);
  }

  refreshFileDownloadUrl(userId: string, fileId: string, callerEmail?: string) {
    return this.filesService.refreshFileDownloadUrl(
      userId,
      fileId,
      (targetUid, caller) => this.hasApplicantAccess(targetUid, caller),
      callerEmail,
    );
  }

  // ── Delegated share & request operations ───────────────────────────────────

  private get passportReader() {
    return {
      getFormData: (userId: string) => this.getFormData(userId),
      passportForUser: (userId?: string) => this.passportForUser(userId),
    };
  }

  shareReferencingPassport(userId: string, shareData: any) {
    return this.shareService.shareReferencingPassport(userId, shareData, this.passportReader);
  }

  getPublicPassportByToken(viewToken: string) {
    return this.shareService.getPublicPassportByToken(viewToken, this.passportReader);
  }

  validateInviteToken(token: string) {
    return this.shareService.validateInviteToken(token);
  }

  validateClaimToken(claimToken: string) {
    return this.shareService.validateClaimToken(claimToken);
  }

  claimShare(claimToken: string, landlordId: string, landlordEmail: string) {
    return this.shareService.claimShare(claimToken, landlordId, landlordEmail);
  }

  getReferencingShares(userId: string) {
    return this.shareService.getReferencingShares(userId);
  }

  deleteReferencingShare(userId: string, shareId: string) {
    return this.shareService.deleteReferencingShare(userId, shareId);
  }

  hasApplicantAccess(
    targetUid: string,
    caller: { uid?: string; email?: string; role?: string; admin?: boolean },
  ) {
    return this.shareService.hasApplicantAccess(targetUid, caller);
  }

  hasApplicantEmailAccess(
    tenantEmail: string,
    caller: { uid?: string; email?: string; role?: string; admin?: boolean },
  ) {
    return this.shareService.hasApplicantEmailAccess(tenantEmail, caller);
  }

  sendReferencingRequest(payload: {
    tenantEmail: string;
    tenantName: string;
    propertyAddress: string;
    landlordName: string;
    landlordId: string;
  }) {
    return this.shareService.sendReferencingRequest(payload);
  }

  getSentReferencingRequests(landlordId: string) {
    return this.shareService.getSentReferencingRequests(landlordId);
  }

  getReceivedReferencings(recipientEmail: string, landlordId?: string) {
    return this.shareService.getReceivedReferencings(recipientEmail, this.passportReader, landlordId);
  }

  // ── Delegated AI extraction ────────────────────────────────────────────────

  extractDocumentData(file?: Express.Multer.File, body?: any) {
    return this.extractionService.extractDocumentData(file, body);
  }
}
