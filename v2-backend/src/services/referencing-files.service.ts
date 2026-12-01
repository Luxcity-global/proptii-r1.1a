import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as admin from 'firebase-admin';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { ComplianceTransformService } from '../gov-data/services/compliance-transform.service';
import { validateFileContent } from '../utils/file-content-validator';
import {
  deleteFromStorage,
  getSignedDownloadUrl,
  isBase64DataUri,
  uploadBase64ToStorage,
  uploadBufferToStorage,
} from '../utils/firebase-storage';

const SECTION_FILE_FIELDS: Record<string, string[]> = {
  identity: ['identityProof'],
  employment: ['proofDocument'],
  residential: ['proofDocument'],
  financial: ['proofOfIncomeDocument'],
  guarantor: ['identityDocument'],
  creditCheck: ['additionalDocument'],
};

/** Manages referencing document validation, Firebase Storage uploads, metadata records, and signed URL refreshes. */
@Injectable()
export class ReferencingFilesService {
  private readonly logger = new Logger(ReferencingFilesService.name);

  constructor(
    @Optional() private readonly complianceTransform?: ComplianceTransformService,
  ) {}

  private get db() {
    try {
      const apps = (admin as any)?.apps;
      if (!Array.isArray(apps) || !apps.length) return null;
      return admin.firestore();
    } catch {
      return null;
    }
  }

  private get filesCollection() {
    const db = this.db;
    return db ? db.collection('referencing_files') : null;
  }

  private buildReferencingStoragePath(
    userId: string,
    fileData: any,
    fileName: string,
    mimeType: string,
  ): string {
    const rawExt = path.extname(fileName).replace(/^\./, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const ext = rawExt || (mimeType.includes('/') ? mimeType.split('/')[1] : 'bin').replace(/[^a-z0-9]/g, '');
    const section = (fileData?.section || fileData?.category || 'general').replace(/[^a-zA-Z0-9_-]/g, '_');
    const field = (fileData?.field || 'document').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `referencing/${safeUserId}/${section}/${field}/${randomUUID()}.${ext}`;
  }

  /**
   * Scans a section data object for base64 data URI values, uploads each one
   * to Firebase Storage, and replaces the raw bytes with metadata so Firestore
   * only stores URLs/paths rather than raw file bytes.
   */
  async uploadSectionFiles(
    userId: string,
    section: string,
    data: Record<string, any>,
  ): Promise<Record<string, any>> {
    const fields = SECTION_FILE_FIELDS[section] ?? [];
    if (!fields.length) return data;

    const result = { ...data };

    for (const field of fields) {
      const value = result[field];
      if (!value) continue;

      let rawDataUri: string | null = null;
      if (typeof value === 'string' && isBase64DataUri(value)) {
        rawDataUri = value;
      } else if (typeof value === 'object') {
        const potential = value.dataUrl || value.content || value.base64 || value.fileData;
        if (typeof potential === 'string' && isBase64DataUri(potential)) {
          rawDataUri = potential;
        }
      }

      if (!rawDataUri) continue;

      try {
        const match = rawDataUri.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) continue;
        const declaredMime = match[1];
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length > 25 * 1024 * 1024) {
          this.logger.warn(`File for ${section}.${field} exceeds 25MB limit`);
          continue;
        }
        const validation = validateFileContent(buffer, undefined, declaredMime);
        if (!validation.valid) {
          this.logger.warn(`File for ${section}.${field} prohibited content: ${validation.error}`);
          continue;
        }
        const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeSection = section.replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeField = field.replace(/[^a-zA-Z0-9_-]/g, '_');
        const ext = (validation.detectedType.includes('/')
          ? validation.detectedType.split('/')[1]
          : declaredMime.split('/')[1] || 'bin').replace(/[^a-z0-9]/g, '');
        const storagePath = `referencing/${safeUserId}/${safeSection}/${safeField}/${randomUUID()}.${ext}`;
        const uploaded = await uploadBase64ToStorage(rawDataUri, storagePath, `${safeSection}_${safeField}.${ext}`);

        result[field] = {
          ...(typeof value === 'object' ? value : {}),
          url: uploaded.downloadUrl,
          dataUrl: uploaded.downloadUrl,
          storagePath: uploaded.storagePath,
          contentType: uploaded.contentType,
          size: uploaded.size,
        };
      } catch (err: any) {
        this.logger.error(`Failed to upload ${section}.${field} for user ${userId}: ${err?.message || err}`);
        if (typeof value === 'object') {
          const cleanedObj = { ...value };
          delete cleanedObj.dataUrl;
          delete cleanedObj.content;
          delete cleanedObj.base64;
          delete cleanedObj.fileData;
          result[field] = cleanedObj;
        } else {
          delete result[field];
        }
      }
    }

    return result;
  }

  /** Recursively strips unexpected base64 data URIs before Firestore persistence. */
  stripRawBase64(obj: any): any {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map((i) => this.stripRawBase64(i));
    const out: any = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      if (isBase64DataUri(v)) {
        this.logger.warn(`Stripping unexpected base64 field "${k}" before Firestore write`);
        out[k] = '[file removed — re-upload required]';
      } else {
        out[k] = this.stripRawBase64(v);
      }
    }
    return out;
  }

  /** Strips base64 blobs for public-facing passport views. */
  stripBlobs(obj: any): any {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map((i) => this.stripBlobs(i));
    const out: any = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string' && v.startsWith('data:')) {
        out[k] = '[document uploaded]';
      } else {
        out[k] = this.stripBlobs(v);
      }
    }
    return out;
  }

  async getUserFiles(userId: string) {
    const col = this.filesCollection;
    if (!col) return [];
    try {
      const snapshot = await col.where('userId', '==', userId).get();
      return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    } catch {
      return [];
    }
  }

  async saveUserFile(userId: string, file: Express.Multer.File | undefined, fileData: any) {
    const col = this.filesCollection;
    const docId = `${userId}_${Date.now()}`;
    let storageResult: any = null;

    if (file) {
      if (!file.buffer || file.buffer.length === 0) {
        throw new BadRequestException('Uploaded file is empty');
      }
      if (file.size > 25 * 1024 * 1024) {
        throw new BadRequestException('File exceeds maximum size limit of 25MB');
      }
      const validation = validateFileContent(file.buffer, file.originalname, file.mimetype);
      if (!validation.valid) {
        this.logger.warn(`saveUserFile prohibited upload for ${userId}: ${validation.error}`);
        throw new BadRequestException(validation.error || 'Prohibited or unsupported file format');
      }

      const safeOriginalName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_') || 'document';
      const storagePath = this.buildReferencingStoragePath(
        userId,
        fileData,
        safeOriginalName,
        validation.detectedType || file.mimetype,
      );
      try {
        storageResult = await uploadBufferToStorage(
          file.buffer,
          storagePath,
          validation.detectedType || file.mimetype,
          safeOriginalName,
        );
      } catch (err: any) {
        this.logger.error(`saveUserFile upload failed for ${userId}: ${err?.message || err}`);
      }
    } else if (isBase64DataUri(fileData?.base64 || fileData?.fileData || fileData?.content || fileData?.dataUrl || fileData?.url)) {
      const raw = fileData.base64 || fileData.fileData || fileData.content || fileData.dataUrl || fileData.url;
      const match = typeof raw === 'string' ? raw.match(/^data:([^;]+);base64,(.+)$/) : null;
      if (!match) {
        throw new BadRequestException('Invalid base64 document format');
      }
      const declaredMime = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 25 * 1024 * 1024) {
        throw new BadRequestException('Uploaded file exceeds maximum limit of 25MB');
      }
      const safeOriginalName = path.basename(fileData?.fileName || fileData?.name || 'document').replace(/[^a-zA-Z0-9._-]/g, '_');
      const validation = validateFileContent(buffer, safeOriginalName, declaredMime);
      if (!validation.valid) {
        this.logger.warn(`saveUserFile base64 prohibited upload for ${userId}: ${validation.error}`);
        throw new BadRequestException(validation.error || 'Prohibited or unsupported file format');
      }

      const storagePath = this.buildReferencingStoragePath(
        userId,
        fileData,
        safeOriginalName,
        validation.detectedType || declaredMime,
      );
      try {
        storageResult = await uploadBase64ToStorage(raw, storagePath, safeOriginalName);
      } catch (err: any) {
        this.logger.error(`saveUserFile upload failed for ${userId}: ${err?.message || err}`);
      }
    }

    const cleanFileName = (file?.originalname
      ? path.basename(file.originalname)
      : fileData?.fileName || fileData?.name || 'document').replace(/[^a-zA-Z0-9._-]/g, '_');
    const resolvedMime =
      file?.mimetype ||
      fileData?.contentType ||
      fileData?.type ||
      fileData?.mimeType ||
      storageResult?.contentType ||
      'application/octet-stream';

    const payload: any = {
      id: docId,
      userId,
      section: fileData?.section || fileData?.category || 'general',
      category: fileData?.category || fileData?.section || 'general',
      field: fileData?.field || 'document',
      fileName: cleanFileName,
      name: cleanFileName,
      contentType: resolvedMime,
      type: resolvedMime,
      size: file?.size || fileData?.size || storageResult?.size || 0,
      url: storageResult?.downloadUrl || (fileData?.url && !isBase64DataUri(fileData.url) ? fileData.url : '') || '',
      storagePath: storageResult?.storagePath || fileData?.storagePath || '',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (col) {
      try {
        await col.doc(docId).set(payload);
      } catch (err: any) {
        this.logger.warn(`saveUserFile Firestore write failed: ${err?.message || err}`);
      }
    }

    if (this.complianceTransform) {
      this.complianceTransform.deriveAndUpsert({ ...payload, userId }).catch((err: any) => {
        this.logger.warn(`ComplianceTransform.deriveAndUpsert failed (non-fatal): ${err?.message || err}`);
      });
    }

    return { ...payload, id: docId };
  }

  async deleteUserFile(userId: string, fileId: string) {
    const col = this.filesCollection;
    if (!col) return { success: true };

    try {
      const doc = await col.doc(fileId).get();
      if (doc.exists) {
        const data = doc.data() as any;
        if (data?.userId && data.userId !== userId) {
          throw new ForbiddenException('You do not have permission to delete this file');
        }
        if (data?.storagePath) {
          await deleteFromStorage(data.storagePath);
        }
      }
      await col.doc(fileId).delete();
      return { success: true };
    } catch (err: any) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.warn(`deleteUserFile failed for ${fileId}: ${err?.message || err}`);
      return { success: true };
    }
  }

  async refreshFileDownloadUrl(
    userId: string,
    fileId: string,
    hasApplicantAccess: (
      targetUid: string,
      caller: { uid?: string; email?: string; role?: string; admin?: boolean },
    ) => Promise<boolean>,
    callerEmail?: string,
  ) {
    const col = this.filesCollection;
    if (!col) throw new ServiceUnavailableException('Database service is unavailable');

    try {
      const doc = await col.doc(fileId).get();
      if (!doc.exists) throw new NotFoundException('File not found');

      const data = doc.data() as any;
      if (data?.userId && data.userId !== userId) {
        const shared = await hasApplicantAccess(data.userId, { uid: userId, email: callerEmail });
        if (!shared) {
          throw new ForbiddenException('You do not have permission to access this file');
        }
      }
      if (!data?.storagePath) throw new NotFoundException('No storage path on record');

      const url = await getSignedDownloadUrl(data.storagePath);
      await col.doc(fileId).set({ url }, { merge: true });

      return { success: true, url, fileName: data.fileName, contentType: data.contentType };
    } catch (err: any) {
      if (
        err instanceof ForbiddenException ||
        err instanceof NotFoundException ||
        err instanceof ServiceUnavailableException
      ) {
        throw err;
      }
      this.logger.error(`refreshFileDownloadUrl failed for ${fileId}: ${err?.message || err}`);
      throw new InternalServerErrorException(`Failed to generate signed download URL: ${err?.message || err}`);
    }
  }
}
