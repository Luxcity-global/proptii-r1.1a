/** Pure normalization and completeness helpers shared across referencing services. */

export function normalizedEmail(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const email = value.trim().toLowerCase();
    if (email.includes('@')) return email;
  }
  return '';
}

export function emailCandidates(email: string): string[] {
  const raw = (email || '').trim();
  const lower = raw.toLowerCase();
  return [...new Set([lower, raw].filter((value) => value.includes('@')))];
}

export function stripBlobs(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map((i) => stripBlobs(i));
  const out: any = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'string' && v.startsWith('data:')) {
      out[k] = '[document uploaded]';
    } else {
      out[k] = stripBlobs(v);
    }
  }
  return out;
}

/** Section saves live on the document root; submit nests the same sections under formData. */
export function flattenPassportForm(doc: any): Record<string, any> {
  if (!doc || typeof doc !== 'object') return {};
  const nested =
    doc.formData && typeof doc.formData === 'object' && !Array.isArray(doc.formData)
      ? doc.formData
      : {};
  const keys = ['identity', 'employment', 'residential', 'financial', 'guarantor', 'creditCheck', 'agentDetails'];
  const form: Record<string, any> = {};
  for (const key of keys) {
    const top = doc[key];
    const inner = nested[key];
    const topObj = top && typeof top === 'object' && !Array.isArray(top) ? top : null;
    const innerObj = inner && typeof inner === 'object' && !Array.isArray(inner) ? inner : null;
    if (topObj || innerObj) form[key] = { ...(innerObj || {}), ...(topObj || {}) };
  }
  return stripBlobs(form);
}

export function sectionHasContent(section: any): boolean {
  if (!section || typeof section !== 'object') return false;
  return Object.values(section).some((value) => {
    if (value == null || value === '' || value === false) return false;
    if (typeof value === 'object') return Object.keys(value).length > 0;
    return true;
  });
}

export function passportIsComplete(doc: any, form: Record<string, any>): boolean {
  const raw = String(doc?.status || '').toLowerCase();
  if (doc?.isSubmitted === true || raw === 'submitted' || raw === 'complete') return true;
  const steps = doc?.stepStatus;
  if (steps && [1, 2, 3, 4].every((step) => steps[step] === 'complete')) return true;
  const identity = form.identity || {};
  const employment = form.employment || {};
  const residential = form.residential || {};
  const financial = form.financial || {};
  return Boolean(
    identity.firstName &&
      identity.lastName &&
      identity.email &&
      (employment.employmentStatus || employment.companyDetails || employment.jobPosition) &&
      residential.currentAddress &&
      (financial.monthlyIncome || financial.proofOfIncomeDocument || financial.proofOfIncomeType),
  );
}

export function landlordStatus(doc: any, form: Record<string, any>): 'not-started' | 'in-progress' | 'complete' {
  if (!doc) return 'not-started';
  if (passportIsComplete(doc, form)) return 'complete';
  const raw = String(doc.status || '').toLowerCase();
  const filled = ['identity', 'employment', 'residential', 'financial', 'guarantor']
    .some((key) => sectionHasContent(form[key]));
  if (filled || raw === 'draft' || raw === 'in-progress' || raw === 'partial') return 'in-progress';
  return 'not-started';
}

export function passportEnvelope(id: string, doc: any) {
  const formData = flattenPassportForm(doc);
  const status = landlordStatus(doc, formData);
  return {
    status,
    submissionId: id,
    data: {
      userId: doc.userId || id,
      propertyId: doc.propertyId || '',
      formData,
      isSubmitted: status === 'complete',
      currentStep: doc.currentStep ?? 0,
      stepStatus: doc.stepStatus || {},
      createdAt: doc.createdAt || null,
      updatedAt: doc.updatedAt || null,
      submittedAt: doc.submittedAt || null,
      lastSaved: doc.updatedAt || doc.lastSaved || null,
    },
  };
}

export function scorePassport(doc: any): number {
  const form = flattenPassportForm(doc);
  const status = landlordStatus(doc, form);
  const sections = ['identity', 'employment', 'residential', 'financial', 'guarantor']
    .filter((key) => sectionHasContent(form[key])).length;
  return (status === 'complete' ? 100 : status === 'in-progress' ? 10 : 0) + sections;
}
