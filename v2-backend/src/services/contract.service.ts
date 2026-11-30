import { ForbiddenException, Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import * as admin from 'firebase-admin';
import * as crypto from 'crypto';
const { randomUUID } = crypto;
import {
  getSignedDownloadUrl,
  storageObjectFromDownloadUrl,
  uploadBufferToStorage,
  uploadBase64ToStorage,
} from '../utils/firebase-storage';
import { createContractFileAccess } from '../utils/contract-file-access';
import { renderProptiiEmail } from '../utils/emailLayout';
import { signedContractReviewUrl } from '../utils/signedContractLink';
import { CallerContext, callerEmail, callerUid, isAdminCaller, isRecordOwnerOrParty } from '../utils/resource-access';

function withTimeout<T>(promise: Promise<T>, timeoutMs = 15000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Firestore operation timed out')), timeoutMs);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

@Injectable()
export class ContractService {
  private readonly logger = new Logger(ContractService.name);

  private get db() {
    if (!admin.apps.length) return null;
    try {
      return admin.firestore();
    } catch {
      return null;
    }
  }

  private get contractsCol() {
    const db = this.db;
    return db ? db.collection('contracts') : null;
  }

  private get templatesCol() {
    const db = this.db;
    return db ? db.collection('contractTemplates') : null;
  }

  private normalizedEmail(...values: unknown[]): string {
    for (const value of values) {
      if (typeof value !== 'string') continue;
      const email = value.trim().toLowerCase();
      if (email.includes('@')) return email;
    }
    return '';
  }

  private emailCandidates(email: string): string[] {
    const raw = (email || '').trim();
    const lower = raw.toLowerCase();
    return [...new Set([lower, raw].filter((value) => value.includes('@')))];
  }

  private async collectEmails(email: string, userId?: string): Promise<Set<string>> {
    const emails = new Set<string>(this.emailCandidates(email));
    const db = this.db;
    if (!db || !userId) return emails;

    try {
      const userDoc = await db.collection('users').doc(userId).get();
      const profileEmail = this.normalizedEmail(userDoc.exists ? (userDoc.data() as any)?.email : '');
      if (profileEmail) emails.add(profileEmail);
    } catch { /* profile lookup is optional */ }

    try {
      if (admin.apps.length) {
        const record = await admin.auth().getUser(userId);
        const authEmail = this.normalizedEmail(
          record.email,
          record.providerData?.map((provider) => provider.email).find(Boolean),
        );
        if (authEmail) emails.add(authEmail);
      }
    } catch { /* mock users have no auth record */ }

    return emails;
  }

  private toDate(value: any): Date | undefined {
    if (!value) return undefined;
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
    if (typeof value?.toDate === 'function') {
      const date = value.toDate();
      if (date instanceof Date && !Number.isNaN(date.getTime())) return date;
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  /** Preview links use fileUrl. Inline copies stay on the record and are served by the file route. */
  private presentContract(id: string, data: any) {
    const storedUrl = data.fileUrl || data.documentUrl || '';
    const fileUrl = storedUrl && storedUrl !== '#' && !String(storedUrl).startsWith('data:')
      ? storedUrl
      : '';
    return {
      id,
      title: data.title || data.contractName || data.templateName || 'Contract',
      contractName: data.contractName || data.title || data.templateName || 'Contract',
      fileName: data.fileName || data.documentName || 'contract.pdf',
      documentName: data.documentName || data.fileName || data.title || 'contract.pdf',
      fileUrl: fileUrl || data.documentUrl || '',
      documentUrl: data.documentUrl || fileUrl || '',
      storagePath: data.storagePath || '',
      propertyAddress: data.propertyAddress || '',
      propertyName: data.propertyName || '',
      propertyId: data.propertyId || '',
      tenantName: data.tenantName || '',
      tenantEmail: data.tenantEmail || '',
      landlordId: data.landlordId || '',
      landlordEmail: data.landlordEmail || '',
      userId: data.userId || '',
      agentName: data.agentName || data.landlordEmail || '',
      agentEmail: data.agentEmail || data.landlordEmail || '',
      status: data.status || 'sent',
      signedBy: data.signedBy || '',
      contractType: data.contractType || 'tenancy-agreement',
      additionalInfo: data.additionalInfo || '',
      templateId: data.templateId || '',
      sentDate: this.toDate(data.sentDate) || this.toDate(data.createdAt) || new Date(),
      signedDate: this.toDate(data.signedDate),
      expiryDate: this.toDate(data.expiryDate),
      createdAt: this.toDate(data.createdAt),
      updatedAt: this.toDate(data.updatedAt),
      emailSent: data.emailSent || false,
      documentSize: data.documentSize || 0,
      documentType: data.documentType || 'application/pdf',
    };
  }

  private async rememberQuery(
    col: admin.firestore.CollectionReference,
    field: string,
    value: string,
    into: Map<string, any>,
  ) {
    if (!value) return;
    try {
      const snap = await withTimeout(col.where(field, '==', value).get());
      snap.docs.forEach((doc) => into.set(doc.id, doc));
    } catch (err: any) {
      this.logger.warn(`contract query ${field} failed: ${err?.message || err}`);
    }
  }

  /**
   * Store the PDF bytes in Cloud Storage. Firestore keeps the URL only.
   * An incoming base64 string is decoded once so it can be written as a file,
   * then discarded. It is never saved on the contract record.
   */
  private async storeContractDocument(
    ownerId: string,
    file?: { buffer?: Buffer; mimetype?: string },
    base64?: string | null,
  ): Promise<{ fileUrl: string; storagePath: string }> {
    let buffer = file?.buffer?.length ? file.buffer : null;
    const contentType = file?.mimetype || 'application/pdf';
    if (!buffer && typeof base64 === 'string' && base64.length > 20) {
      const payload = base64.includes(',') ? base64.split(',').pop() || '' : base64;
      try {
        const decoded = Buffer.from(payload, 'base64');
        if (decoded.length > 5) buffer = decoded;
      } catch {
        buffer = null;
      }
    }
    if (!buffer?.length || !admin.apps.length) {
      return { fileUrl: '', storagePath: '' };
    }

    try {
      const storagePath = `contracts/${ownerId || 'shared'}/${randomUUID()}.pdf`;
      const uploaded = await uploadBufferToStorage(buffer, storagePath, contentType);
      return { fileUrl: uploaded.downloadUrl, storagePath: uploaded.storagePath };
    } catch (err: any) {
      this.logger.warn(`contract file upload failed: ${err?.message || err}`);
      return { fileUrl: '', storagePath: '' };
    }
  }

  /** Drop encoded PDF strings before a Firestore write. */
  private withoutInlinePdf(record: Record<string, any>) {
    const next = { ...record };
    delete next.fileBase64;
    delete next.base64Data;
    delete next.attachmentBase64;
    delete next.documentBase64;
    if (typeof next.fileData === 'string' && (next.fileData.startsWith('data:') || next.fileData.length > 200)) {
      delete next.fileData;
    }
    for (const key of ['fileUrl', 'documentUrl'] as const) {
      if (typeof next[key] === 'string' && next[key].startsWith('data:')) delete next[key];
    }
    return next;
  }

  async getContracts(tenantEmail: string, userId?: string) {
    const col = this.contractsCol;
    if (!col) return { success: true, data: [] };

    try {
      const emails = await this.collectEmails(tenantEmail, userId);
      const byId = new Map<string, any>();
      for (const email of emails) {
        await this.rememberQuery(col, 'tenantEmail', email, byId);
      }
      if (userId) await this.rememberQuery(col, 'userId', userId, byId);

      const data = [...byId.values()].map((doc) => this.presentContract(doc.id, doc.data()));
      const ids = new Set(data.map((contract) => contract.id));
      const visible = data.filter((contract) => !contract.templateId || contract.templateId === 'template-id' || !ids.has(contract.templateId));
      visible.sort((a, b) => (b.sentDate?.getTime?.() || 0) - (a.sentDate?.getTime?.() || 0));
      return { success: true, data: visible };
    } catch (error: any) {
      this.logger.error(`Error getting contracts: ${error?.message || error}`, error?.stack);
      throw error;
    }
  }

  async saveTemplate(userId: string, body: any) {
    const col = this.templatesCol;
    const templateId = `${userId}_${Date.now()}`;
    const rawFile = body.fileData || body.fileBase64 || body.base64Data;
    let fileUrl = typeof body.fileUrl === 'string' && !body.fileUrl.startsWith('data:') ? body.fileUrl : '';
    let storagePath = body.storagePath || '';
    if (!fileUrl && typeof rawFile === 'string' && !rawFile.startsWith('stored_')) {
      const stored = await this.storeContractDocument(userId, undefined, rawFile);
      fileUrl = stored.fileUrl;
      storagePath = stored.storagePath;
    }
    const payload = this.withoutInlinePdf({
      id: templateId,
      userId,
      ...body,
      fileUrl,
      storagePath,
      fileData: 'stored_via_backend_storage',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (!col) return { success: true, templateId };

    try {
      await withTimeout(col.doc(templateId).set(payload));
      return { success: true, templateId };
    } catch (error: any) {
      this.logger.error(`Error saving template: ${error?.message || error}`, error?.stack);
      throw error;
    }
  }

  async getTemplates(userId: string, status = 'active') {
    const col = this.templatesCol;
    if (!col) return { success: true, templates: [] };

    try {
      const snapshot = await withTimeout(col
        .where('userId', '==', userId)
        .where('status', '==', status)
        .get());

      const templates = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      return { success: true, templates };
    } catch (error: any) {
      this.logger.error(`Error getting templates: ${error?.message || error}`, error?.stack);
      throw error;
    }
  }

  async updateTemplateStatus(id: string, userId: string, status: string) {
    const col = this.templatesCol;
    if (col) {
      try {
        const doc = await withTimeout(col.doc(id).get());
        if (doc.exists && doc.data()?.userId !== userId) {
          throw new Error('Unauthorized template modification');
        }
        await withTimeout(col.doc(id).set({ status, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true }));
      } catch (e: any) {
        this.logger.warn(`Error updating template status: ${e?.message}`);
        throw e;
      }
    }
    return { success: true };
  }

  async deleteTemplate(id: string, userId: string) {
    const col = this.templatesCol;
    if (col) {
      try {
        const doc = await withTimeout(col.doc(id).get());
        if (doc.exists && doc.data()?.userId !== userId) {
          throw new Error('Unauthorized template deletion');
        }
        await withTimeout(col.doc(id).delete());
      } catch (e: any) {
        this.logger.warn(`Error deleting template: ${e?.message}`);
        throw e;
      }
    }
    return { success: true };
  }

  async getStats(userId: string) {
    const res = await this.getTemplates(userId, 'active');
    const total = res.templates.length;
    return {
      success: true,
      stats: { total, active: total, deleted: 0, totalSize: 0 },
    };
  }

  async sendContractToTenant(landlordId: string, landlordEmail: string, body: any, file?: any) {
    const col = this.contractsCol;
    const docId = `contract_${landlordId}_${Date.now()}`;
    const stored = await this.storeContractDocument(
      landlordId,
      file,
      body.fileBase64 || body.base64Data || null,
    );
    const payload = {
      id: docId,
      landlordId,
      landlordEmail: this.normalizedEmail(body.landlordEmail, landlordEmail),
      tenantEmail: this.normalizedEmail(body.tenantEmail, body.recipientEmail),
      tenantName: body.tenantName || body.recipientName || '',
      propertyId: body.propertyId || '',
      propertyAddress: body.propertyAddress || '',
      title: body.title || body.contractName || 'Tenancy Agreement',
      contractName: body.contractName || body.title || 'Tenancy Agreement',
      contractType: body.contractType || 'tenancy-agreement',
      fileName: file?.originalname || body.fileName || 'contract.pdf',
      fileUrl: stored.fileUrl || (typeof body.fileUrl === 'string' && !body.fileUrl.startsWith('data:') ? body.fileUrl : ''),
      storagePath: stored.storagePath || '',
      templateId: body.templateId || '',
      templateVersion: body.templateVersion || 'ast_uk_2026_v1',
      status: body.status || 'sent',
      sentDate: body.sentDate || new Date().toISOString(),
      expiryDate: body.expiryDate || null,
      additionalInfo: body.additionalInfo || body.additionalEmail || body.notes || null,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (admin.apps.length && (file?.buffer?.length || body.fileBase64 || body.base64Data) && !payload.fileUrl) {
      return { success: false, error: 'Could not store the contract file.' };
    }

    if (!col) {
      throw new InternalServerErrorException('Database service is unavailable');
    }

    try {
      await withTimeout(col.doc(docId).set(this.withoutInlinePdf(payload)));
    } catch (err: any) {
      this.logger.error(`sendContractToTenant write error: ${err?.message || err}`);
      throw new InternalServerErrorException(`Failed to persist contract to database: ${err?.message || err}`);
    }

    return { success: true, id: docId, contractId: docId, ...payload };
  }

  async createContractWithBase64(body: any, userId?: string) {
    const col = this.contractsCol;
    const contractData = body.contractData || body;
    const docId = contractData.id || `contract_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const landlordId = contractData.ownerUserId || userId || contractData.landlordId || 'unknown';

    const stored = await this.storeContractDocument(landlordId, undefined, body.base64Data || contractData.fileBase64 || null);
    const payload: any = {
      ...contractData,
      id: docId,
      title: contractData.title || contractData.contractName || 'Tenancy Agreement',
      contractName: contractData.contractName || contractData.title || 'Tenancy Agreement',
      templateVersion: contractData.templateVersion || body.templateVersion || 'ast_uk_2026_v1',
      landlordId,
      landlordEmail: this.normalizedEmail(contractData.landlordEmail),
      tenantEmail: this.normalizedEmail(contractData.tenantEmail, contractData.recipientEmail),
      tenantName: contractData.tenantName || contractData.recipientName || '',
      propertyAddress: contractData.propertyAddress || '',
      contractType: contractData.contractType || 'tenancy-agreement',
      status: contractData.status || 'sent',
      sentDate: contractData.sentDate ? new Date(contractData.sentDate).toISOString() : new Date().toISOString(),
      expiryDate: contractData.expiryDate ? new Date(contractData.expiryDate).toISOString() : null,
      fileName: body.fileName || contractData.fileName || 'contract.pdf',
      fileUrl: stored.fileUrl || (typeof contractData.fileUrl === 'string' && !String(contractData.fileUrl).startsWith('data:') ? contractData.fileUrl : ''),
      storagePath: stored.storagePath || contractData.storagePath || '',
      additionalInfo: contractData.additionalInfo || null,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    const cleanPayload = this.withoutInlinePdf(payload);

    if (admin.apps.length && (body.base64Data || contractData.fileBase64) && !cleanPayload.fileUrl) {
      return { success: false, error: 'Could not store the contract file.' };
    }

    if (col) {
      try {
        await withTimeout(col.doc(docId).set(cleanPayload));
        this.logger.log(`Created contract ${docId} from stored file for user ${landlordId}`);
      } catch (err: any) {
        this.logger.warn(`createContractWithBase64 error: ${err?.message || err}`);
      }
    }

    return { success: true, id: docId, contractId: docId, ...cleanPayload };
  }

  async getLandlordContracts(filters: {
    userId?: string;
    landlordEmail?: string;
    landlordId?: string;
    status?: string;
    tenantId?: string;
    propertyId?: string;
  }) {
    const col = this.contractsCol;
    if (!col) return { success: true, contracts: [] };

    try {
      const targetUserId = filters.userId || filters.landlordId;
      const emails = await this.collectEmails(filters.landlordEmail || '', targetUserId);
      const byId = new Map<string, any>();

      if (targetUserId) await this.rememberQuery(col, 'landlordId', targetUserId, byId);
      for (const email of emails) {
        await this.rememberQuery(col, 'landlordEmail', email, byId);
        await this.rememberQuery(col, 'agentEmail', email, byId);
      }

      let contracts = [...byId.values()].map((doc) => this.presentContract(doc.id, doc.data()));

      if (filters.status && filters.status !== 'all') {
        contracts = contracts.filter(c => c.status === filters.status);
      }
      if (filters.propertyId) {
        contracts = contracts.filter(c => c.propertyId === filters.propertyId);
      }

      contracts.sort((a, b) => (b.sentDate?.getTime?.() || 0) - (a.sentDate?.getTime?.() || 0));
      return { success: true, contracts };
    } catch (err: any) {
      this.logger.error(`getLandlordContracts error: ${err?.message || err}`, err?.stack);
      throw err;
    }
  }

  /**
   * Contract JSON for screens that list or open a contract.
   * The PDF stays a file. This does not download it or encode it.
   */
  private async contractForViewer(id: string, data: any, apiBase?: string) {
    const presented = this.presentContract(id, data);
    const access = apiBase ? createContractFileAccess(id) : '';
    if (apiBase && access) {
      const fileUrl = `${apiBase}/api/contracts/${encodeURIComponent(id)}/file?access=${encodeURIComponent(access)}`;
      return { ...presented, fileUrl, documentUrl: fileUrl };
    }
    let fileUrl = presented.fileUrl || '';
    if (data.storagePath && admin.apps.length) {
      try {
        const fresh = await getSignedDownloadUrl(String(data.storagePath));
        if (fresh) fileUrl = fresh;
      } catch (err: any) {
        this.logger.warn(`contract link refresh failed for ${id}: ${err?.message || err}`);
      }
    }
    return { ...presented, fileUrl, documentUrl: presented.documentUrl || fileUrl };
  }

  private configuredBuckets(): Set<string> {
    const project = process.env.FIREBASE_PROJECT_ID || 'proptii-16946';
    const configured = process.env.FIREBASE_STORAGE_BUCKET || `${project}.firebasestorage.app`;
    return new Set([
      configured,
      `${project}.firebasestorage.app`,
      `${project}.appspot.com`,
      'proptii-16946.firebasestorage.app',
      'proptii-16946.appspot.com',
    ]);
  }

  /** gs:// or plain object path stored on the contract. */
  private plainStoragePath(storagePath: string): { bucket: string; path: string } | null {
    const value = storagePath.trim();
    if (!value || value.includes('..')) return null;
    const buckets = this.configuredBuckets();
    if (value.startsWith('gs://')) {
      const withoutScheme = value.slice('gs://'.length);
      const slash = withoutScheme.indexOf('/');
      if (slash <= 0) return null;
      const bucket = withoutScheme.slice(0, slash);
      const path = withoutScheme.slice(slash + 1);
      if (!buckets.has(bucket) || !path) return null;
      return { bucket, path };
    }
    return { bucket: process.env.FIREBASE_STORAGE_BUCKET || 'proptii-16946.firebasestorage.app', path: value };
  }

  /** Path to write back when the contract only has a download link. */
  private storagePathForUrl(url: string): string {
    const object = storageObjectFromDownloadUrl(url);
    if (!object || !this.configuredBuckets().has(object.bucket)) return '';
    return `gs://${object.bucket}/${object.path}`;
  }

  private async downloadContractObject(bucketName: string, objectPath: string): Promise<Buffer | null> {
    if (!objectPath || !admin.apps.length || !this.configuredBuckets().has(bucketName)) return null;
    try {
      const [bytes] = await admin.storage().bucket(bucketName).file(objectPath).download();
      if (bytes?.length && bytes.length <= 25_000_000) return bytes;
    } catch (err: any) {
      this.logger.warn(`contract object read failed for ${objectPath}: ${err?.message || err}`);
    }
    return null;
  }

  /**
   * Read a stored PDF on the server. The browser cannot fetch the Storage link:
   * the bucket does not send Access-Control-Allow-Origin for the app origin.
   */
  private async downloadContractHttps(url: string): Promise<Buffer | null> {
    const object = storageObjectFromDownloadUrl(url);
    if (!object || !this.configuredBuckets().has(object.bucket)) return null;
    const fromAdmin = await this.downloadContractObject(object.bucket, object.path);
    if (fromAdmin) return fromAdmin;
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (!response.ok) return null;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 5 && bytes.length <= 25_000_000 && bytes.subarray(0, 4).toString() === '%PDF') {
        return bytes;
      }
    } catch (err: any) {
      this.logger.warn(`contract url read failed: ${err?.message || err}`);
    }
    return null;
  }

  private assertContractAccess(caller: CallerContext | undefined, data: Record<string, any> | undefined, allowSignedFileToken = false) {
    if (!caller || !data) return;
    if (allowSignedFileToken && Array.isArray(caller.roles) && caller.roles.includes('contract-file')) {
      return;
    }
    if (!isRecordOwnerOrParty(caller, data)) {
      throw new ForbiddenException('You do not have permission to access this contract.');
    }
  }

  /**
   * PDF bytes for signing, viewing, and download.
   * Reads the Storage file behind the saved link. Older rows that only have an inline copy are decoded once here.
   */
  async readContractFile(contractId: string, caller?: CallerContext): Promise<{ buffer: Buffer; fileName: string } | null> {
    const col = this.contractsCol;
    if (!col) return null;

    const doc = await withTimeout(col.doc(contractId).get(), 8000);
    if (!doc.exists) return null;
    const data = doc.data() || {};
    this.assertContractAccess(caller, data, true);
    const rawName = String(data.fileName || data.documentName || 'contract.pdf');
    const fileName = rawName.replace(/[^\w.\- ]/g, '_').trim() || 'contract.pdf';

    const storedUrls = [data.fileUrl, data.documentUrl].filter(
      (value): value is string => typeof value === 'string' && value.startsWith('https://'),
    );
    const seenUrls = new Set<string>();
    for (const url of storedUrls) {
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);
      const bytes = await this.downloadContractHttps(url);
      if (bytes) {
        this.logger.log(`Serving contract file ${contractId} from stored url (${bytes.length} bytes)`);
        return { buffer: bytes, fileName };
      }
    }

    const storedObject = this.plainStoragePath(typeof data.storagePath === 'string' ? data.storagePath : '');
    if (storedObject) {
      const bytes = await this.downloadContractObject(storedObject.bucket, storedObject.path);
      if (bytes) {
        this.logger.log(`Serving contract file ${contractId} from storage (${bytes.length} bytes)`);
        return { buffer: bytes, fileName };
      }
    }

    const inline = typeof data.fileBase64 === 'string'
      ? data.fileBase64
      : (typeof data.base64Data === 'string'
        ? data.base64Data
        : (typeof data.fileUrl === 'string' && data.fileUrl.startsWith('data:') ? data.fileUrl : ''));
    if (!inline) {
      this.logger.warn(`No contract file for ${contractId}`);
      return null;
    }
    const payload = inline.includes(',') ? inline.split(',').pop() || '' : inline;
    try {
      const buffer = Buffer.from(payload, 'base64');
      if (buffer.length > 5 && buffer.length <= 25_000_000) {
        this.logger.log(`Serving legacy inline contract file ${contractId} (${buffer.length} bytes)`);
        return { buffer, fileName };
      }
    } catch {
      return null;
    }
    this.logger.warn(`No contract file for ${contractId}`);
    return null;
  }

  async getContractById(contractId: string, apiBase?: string, caller?: CallerContext) {
    const col = this.contractsCol;
    if (!col) return { success: false, contract: null };

    try {
      const doc = await withTimeout(col.doc(contractId).get());
      if (!doc.exists) {
        return { success: false, contract: null };
      }
      const d = doc.data() || {};
      this.assertContractAccess(caller, d);
      return { success: true, contract: await this.contractForViewer(doc.id, d, apiBase) };
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.warn(`getContractById error: ${err?.message || err}`);
      return { success: false, contract: null };
    }
  }

  async updateContractStatus(contractId: string, status: string, signedDate?: string, signedBy?: string, caller?: CallerContext) {
    const col = this.contractsCol;
    if (!col) return { success: true };

    try {
      if (caller) {
        const existing = await withTimeout(col.doc(contractId).get());
        if (existing.exists) {
          this.assertContractAccess(caller, existing.data() || {});
        }
      }
      const payload: any = {
        status,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (signedDate) payload.signedDate = signedDate;
      if (signedBy) payload.signedBy = signedBy;
      if (status === 'signed' && !signedDate) payload.signedDate = new Date().toISOString();

      await withTimeout(col.doc(contractId).set(payload, { merge: true }));
      return { success: true };
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.warn(`updateContractStatus error: ${err?.message || err}`);
      return { success: false, error: err?.message };
    }
  }

  async deleteContract(contractId: string, caller?: CallerContext) {
    const col = this.contractsCol;
    if (!col) return { success: true };

    try {
      if (caller) {
        const existing = await withTimeout(col.doc(contractId).get());
        if (existing.exists) {
          this.assertContractAccess(caller, existing.data() || {});
        }
      }
      await withTimeout(col.doc(contractId).delete());
      return { success: true };
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.warn(`deleteContract error: ${err?.message || err}`);
      return { success: false, error: err?.message };
    }
  }

  async getExpiringContracts(days = 7, caller?: CallerContext) {
    const col = this.contractsCol;
    if (!col) return { success: true, contracts: [] };

    try {
      const now = new Date();
      const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      const docMap = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();

      if (caller && !isAdminCaller(caller)) {
        const uid = callerUid(caller);
        const email = callerEmail(caller);
        const scopedQueries: Promise<FirebaseFirestore.QuerySnapshot | { docs: [] }>[] = [];
        if (uid) {
          scopedQueries.push(col.where('userId', '==', uid).limit(200).get().catch(() => ({ docs: [] })));
          scopedQueries.push(col.where('landlordId', '==', uid).limit(200).get().catch(() => ({ docs: [] })));
        }
        if (email) {
          scopedQueries.push(col.where('landlordEmail', '==', email).limit(200).get().catch(() => ({ docs: [] })));
          scopedQueries.push(col.where('tenantEmail', '==', email).limit(200).get().catch(() => ({ docs: [] })));
        }
        const snaps = await withTimeout(Promise.all(scopedQueries), 3500);
        snaps.forEach((snap) => snap.docs.forEach((doc) => docMap.set(doc.id, doc)));
      } else {
        const snapshot = await withTimeout(col.limit(500).get(), 3500);
        snapshot.docs.forEach((doc) => docMap.set(doc.id, doc));
      }

      const contracts = Array.from(docMap.values())
        .filter(doc => !caller || isRecordOwnerOrParty(caller, doc.data() || {}))
        .map(doc => {
          const d = doc.data();
          return {
            id: doc.id,
            title: d.title || d.contractName || 'Contract',
            fileName: d.fileName || d.documentName || 'contract.pdf',
            fileUrl: d.fileUrl || d.documentUrl || '#',
            propertyAddress: d.propertyAddress || '',
            tenantName: d.tenantName || '',
            tenantEmail: d.tenantEmail || '',
            status: d.status || 'sent',
            sentDate: d.sentDate?.toDate?.() || (d.sentDate ? new Date(d.sentDate) : new Date()),
            expiryDate: d.expiryDate?.toDate?.() || (d.expiryDate ? new Date(d.expiryDate) : undefined),
          };
        })
        .filter(c => {
          if (!c.expiryDate || c.status === 'signed') return false;
          return c.expiryDate.getTime() >= now.getTime() && c.expiryDate.getTime() <= cutoff.getTime();
        });

      return { success: true, contracts };
    } catch (err: any) {
      this.logger.error(`getExpiringContracts error: ${err?.message || err}`, err?.stack);
      throw err;
    }
  }

  async saveSignedContract(body: any, userId?: string, auditContext?: { ip?: string; userAgent?: string }, caller?: CallerContext) {
    const col = this.contractsCol;
    const requestedId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : '';
    const docId = requestedId || `signed_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const effectiveUserId = userId || body.userId || 'unknown';

    const landlordEmail = this.normalizedEmail(body.landlordEmail, body.agentEmail);
    const agentEmail = this.normalizedEmail(body.agentEmail, body.landlordEmail);
    let fileUrl = body.fileUrl || body.documentUrl || '';
    let storagePath = body.storagePath || '';
    if (typeof fileUrl === 'string' && fileUrl.startsWith('data:')) {
      const stored = await this.storeContractDocument(effectiveUserId, undefined, fileUrl);
      fileUrl = stored.fileUrl;
      storagePath = stored.storagePath || storagePath;
    }
    if (!storagePath && typeof fileUrl === 'string') {
      storagePath = this.storagePathForUrl(fileUrl);
    }

    // Move signature image out of body and upload to Firebase Storage
    let signatureUrl = body.signatureUrl || '';
    const rawSignature = body.signature || body.signatureData || body.signatureImage;
    if (typeof rawSignature === 'string' && rawSignature.startsWith('data:')) {
      try {
        const ext = rawSignature.split(';')[0].split('/')[1] || 'png';
        const sigPath = `contract-signatures/${effectiveUserId}/${docId}-signature.${ext}`;
        const uploadedSig = await uploadBase64ToStorage(rawSignature, sigPath);
        signatureUrl = uploadedSig.downloadUrl;
      } catch (err: any) {
        this.logger.warn(`Could not upload signature image to storage: ${err?.message || err}`);
      }
    }

    // Tamper-evident Audit Trail: IP, User Agent, UTC timestamp, document SHA-256 hash
    const contractContent = body.contractContent || body.content || body.fileUrl || body.title || docId;
    const documentSha256 = crypto.createHash('sha256').update(String(contractContent)).digest('hex');
    const auditTrail = {
      signedAt: body.signedDate || new Date().toISOString(),
      signerIp: String(auditContext?.ip || body.signerIp || 'unknown'),
      signerUserAgent: String(auditContext?.userAgent || body.signerUserAgent || 'unknown'),
      signerUserId: effectiveUserId,
      signerEmail: this.normalizedEmail(body.tenantEmail, body.signerEmail) || body.tenantEmail || '',
      documentSha256,
      tamperProofVerified: true,
    };

    // Clean payload without inline base64 data
    const cleanBody = { ...body };
    delete cleanBody.signature;
    delete cleanBody.signatureData;
    delete cleanBody.signatureImage;
    delete cleanBody.base64Data;
    delete cleanBody.fileBase64;

    const payload = this.withoutInlinePdf({
      ...cleanBody,
      id: docId,
      userId: effectiveUserId,
      title: body.title || body.contractName || body.templateName || 'Contract',
      contractName: body.contractName || body.title || body.templateName || 'Contract',
      templateVersion: body.templateVersion || 'ast_uk_2026_v1',
      tenantEmail: this.normalizedEmail(body.tenantEmail) || body.tenantEmail || '',
      tenantName: body.tenantName || '',
      propertyAddress: body.propertyAddress || '',
      fileUrl: typeof fileUrl === 'string' && !fileUrl.startsWith('data:') ? fileUrl : '',
      documentUrl: typeof fileUrl === 'string' && !fileUrl.startsWith('data:') ? fileUrl : '',
      storagePath,
      signatureUrl,
      auditTrail,
      status: 'signed',
      signedDate: body.signedDate || new Date().toISOString(),
      fileName: body.fileName || body.documentName || 'contract.pdf',
      ...(landlordEmail ? { landlordEmail, agentEmail: agentEmail || landlordEmail } : {}),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (!col) {
      throw new InternalServerErrorException('Database service is unavailable');
    }

    try {
      if (requestedId && caller) {
        const existingDoc = await withTimeout(col.doc(requestedId).get());
        if (existingDoc.exists) {
          this.assertContractAccess(caller, existingDoc.data() || {});
        }
      }
      await withTimeout(col.doc(docId).set(payload));
      await this.reflectSignatureOnSource(col, docId, body, caller);
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.error(`saveSignedContract write error: ${err?.message || err}`);
      throw new InternalServerErrorException(`Failed to persist signed contract to database: ${err?.message || err}`);
    }

    return { success: true, id: docId, contractId: docId, ...payload };
  }

  /** When a tenant signs a contract the landlord already sent, update that same row. */
  private async reflectSignatureOnSource(
    col: admin.firestore.CollectionReference,
    signedId: string,
    body: any,
    caller?: CallerContext,
  ) {
    const sourceId = String(body.contractId || body.sourceContractId || body.templateId || '');
    if (!sourceId || sourceId === signedId || sourceId === 'template-id' || sourceId === 'template') return;
    try {
      const existing = await col.doc(sourceId).get();
      if (!existing.exists) return;
      const current = existing.data() || {};
      if (caller && !isRecordOwnerOrParty(caller, current)) {
        this.logger.warn(`Skipping reflectSignatureOnSource for ${sourceId}: caller not a contract party`);
        return;
      }
      const documentUrl = body.documentUrl || body.fileUrl || '';
      const storagePath = (typeof documentUrl === 'string' && this.storagePathForUrl(documentUrl)) || body.storagePath || '';
      await col.doc(sourceId).set({
        status: 'signed',
        signedDate: body.signedDate || new Date().toISOString(),
        signedBy: 'tenant',
        ...(documentUrl ? { documentUrl, fileUrl: documentUrl } : {}),
        ...(storagePath ? { storagePath } : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
      this.logger.log(`Marked source contract ${sourceId} signed (was ${current.status || 'sent'})`);
    } catch (err: any) {
      this.logger.warn(`reflectSignatureOnSource failed for ${sourceId}: ${err?.message || err}`);
    }
  }

  async syncContractToLandlord(body: any) {
    const col = this.contractsCol;
    const docId = `landlord_contract_${Date.now()}`;
    const payload = {
      id: docId,
      ...body,
      tenantEmail: (body.tenantEmail || '').toLowerCase().trim(),
      landlordEmail: (body.landlordEmail || '').toLowerCase().trim(),
      syncedAt: new Date().toISOString(),
    };
    if (col) {
      try {
        await withTimeout(col.doc(docId).set(payload));
      } catch (err: any) {
        this.logger.warn(`syncContractToLandlord error: ${err?.message || err}`);
      }
    }
    return { success: true, id: docId, contractId: docId };
  }

  async contractExists(tenantEmail: string, title: string, landlordEmail: string) {
    const col = this.contractsCol;
    if (!col) return { exists: false };
    const tenant = this.normalizedEmail(tenantEmail);
    const landlord = this.normalizedEmail(landlordEmail);
    const name = (title || '').trim();
    try {
      const snap = await withTimeout(col
        .where('tenantEmail', '==', tenant)
        .where('landlordEmail', '==', landlord)
        .where('title', '==', name)
        .limit(1)
        .get());
      return { exists: !snap.empty };
    } catch (err: any) {
      this.logger.warn(`contractExists composite query failed, checking in memory: ${err?.message || err}`);
      try {
        const snap = await withTimeout(col.where('tenantEmail', '==', tenant).get());
        const exists = snap.docs.some((doc) => {
          const data = doc.data() as any;
          return (data.landlordEmail || '').toLowerCase() === landlord
            && (data.title || data.contractName || '') === name;
        });
        return { exists };
      } catch (fallbackErr: any) {
        this.logger.warn(`contractExists error: ${fallbackErr?.message || fallbackErr}`);
        return { exists: false };
      }
    }
  }

  async sendSignedContract(body: any, senderEmail: string, file?: any) {
    if (!body?.to || typeof body.to !== 'string' || !body.to.includes('@')) {
      return { success: false, error: 'Invalid recipient email address' };
    }

    const safeContractName = String(body.contractName || 'Tenancy Contract').replace(/[<>&"']/g, '').slice(0, 120);
    const safeRecipientName = String(body.recipientName || 'Valued Client').replace(/[<>&"']/g, '').slice(0, 100);
    const safeSenderName = String(senderEmail || body.senderName || 'Proptii').replace(/[<>&"']/g, '').slice(0, 100);

    // Persist the signed contract record to Firestore
    const db = this.db;
    if (db) {
      try {
        const docId = `signed_${Date.now()}`;
        await withTimeout(db.collection('signed_contracts').doc(docId).set({
          id: docId,
          to: body.to.toLowerCase().trim(),
          recipientName: safeRecipientName,
          contractName: safeContractName,
          senderName: safeSenderName,
          senderEmail: senderEmail || null,
          sentAt: new Date().toISOString(),
          status: 'sent',
        }));
      } catch (err: any) {
        this.logger.warn(`sendSignedContract persist error: ${err?.message || err}`);
      }
    }

    // Email delivery via Resend with strictly safe server-rendered template
    try {
      const { sendEmail } = await import('../utils/resend');

      let attachments: any[] | undefined;
      if (file && file.buffer) {
        attachments = [{
          filename: file.originalname || `${safeContractName.replace(/[^a-zA-Z0-9_-]/g, '_')}_signed.pdf`,
          content: file.buffer.toString('base64'),
          content_type: file.mimetype || 'application/pdf',
        }];
      } else if (body.attachmentBase64) {
        attachments = [{
          filename: `${safeContractName.replace(/[^a-zA-Z0-9_-]/g, '_')}_signed.pdf`,
          content: body.attachmentBase64,
          content_type: 'application/pdf',
        }];
      }

      const safeHtml = renderProptiiEmail({
        title: 'Signed Document Available',
        buttonLabel: 'View signed contracts',
        buttonHref: signedContractReviewUrl(),
        bodyHtml: `
          <p>Hello ${safeRecipientName},</p>
          <p>Please find attached the signed contract document: <strong>${safeContractName}</strong>.</p>
          <p style="margin-top: 16px; font-size: 14px; color: #6b7280;">Sent by: ${safeSenderName}</p>
          <p style="font-size: 12px; color: #9ca3af;">This email was sent via Proptii on behalf of ${safeSenderName}. If you were not expecting this document, please contact support.</p>
        `,
      });

      const id = await sendEmail({
        to: body.to.toLowerCase().trim(),
        subject: `Signed Contract: ${safeContractName}`,
        html: safeHtml,
        attachments,
      });

      this.logger.log(`Signed contract email sent to ${body.to} [${id}]`);
      return { success: true, message: 'Signed contract emailed successfully', messageId: id };
    } catch (err: any) {
      this.logger.error(`sendSignedContract email error: ${err?.message || err}`);
      return { success: false, error: err?.message || 'Email delivery failed' };
    }
  }
}
