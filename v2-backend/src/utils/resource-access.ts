import { ForbiddenException } from '@nestjs/common';

export interface CallerContext {
  uid?: string;
  sub?: string;
  id?: string;
  email?: string;
  role?: string;
  roles?: string[];
  admin?: boolean;
}

export function isAdminCaller(user?: CallerContext | null): boolean {
  return Boolean(user && (user.admin === true || user.role === 'admin'));
}

export function callerUid(user?: CallerContext | null): string {
  return String(user?.uid || user?.sub || user?.id || '').trim();
}

export function callerEmail(user?: CallerContext | null): string {
  return String(user?.email || '').trim().toLowerCase();
}

export function emailsInclude(caller: CallerContext | null | undefined, candidates: unknown[]): boolean {
  const email = callerEmail(caller);
  if (!email) return false;
  return candidates.some((c) => typeof c === 'string' && c.trim().toLowerCase() === email);
}

/**
 * Checks whether a caller owns or is a party on a Firestore resource document.
 * Checks UID fields (`userId`, `landlordId`, `agentId`, `tenantId`, `tenantUserId`, `authUid`,
 * `uploadedBy`) and email fields (`email`, `landlordEmail`, `agentEmail`, `tenantEmail`, `recipientEmail`).
 */
export function isRecordOwnerOrParty(
  caller: CallerContext | null | undefined,
  data: Record<string, any> | null | undefined,
  extraUidFields: string[] = [],
  extraEmailFields: string[] = [],
): boolean {
  if (!caller || !data) return false;
  if (isAdminCaller(caller)) return true;

  const uid = callerUid(caller);
  const uidFields = [
    'userId',
    'landlordId',
    'agentId',
    'tenantId',
    'tenantUserId',
    'authUid',
    'uploadedBy',
    ...extraUidFields,
  ];
  if (uid && uidFields.some((f) => data[f] && String(data[f]) === uid)) {
    return true;
  }

  const emailFields = [
    'email',
    'landlordEmail',
    'agentEmail',
    'tenantEmail',
    'recipientEmail',
    'guestEmail',
    ...extraEmailFields,
  ];
  const candidateValues = emailFields.map((f) => data[f]);
  if (data.auditTrail && typeof data.auditTrail === 'object') {
    if (uid && data.auditTrail.signerUserId === uid) return true;
    candidateValues.push(data.auditTrail.signerEmail);
  }
  return emailsInclude(caller, candidateValues);
}

export function assertRecordAccess(
  caller: CallerContext | null | undefined,
  data: Record<string, any> | null | undefined,
  message = 'You do not have permission to access this record.',
): void {
  if (!isRecordOwnerOrParty(caller, data)) {
    throw new ForbiddenException(message);
  }
}
