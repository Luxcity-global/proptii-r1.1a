/**
 * BulkTenantImport — exact match to drive-download-20261002T082209Z-1-001/index.html
 *
 * VIEW B from the template: left sidebar (stepper-card) + right wide form-card
 * Exact CSS classes: .stepper-card, .form-card.form-card-wide, .csv-dropzone,
 * .csv-table, .csv-table-wrapper, .mode-option-card, .dossier-box, .btn-save-orange,
 * .btn-primary-blue, .btn-outline-blue, .btn-ghost-sm, .status-pill-valid
 *
 * Colors: --primary-blue #136C9E, --primary-orange #DC5F12
 * Fonts: Archivo (headings/buttons), Nunito Sans (body/inputs)
 */
import React, { useState, useCallback, useRef } from 'react';
import Papa from 'papaparse';
import {
  ArrowLeft, Upload, Download, CheckCircle, XCircle,
  AlertTriangle, Loader2, X, ChevronDown, ChevronUp, RotateCcw,
} from 'lucide-react';
import type { Property, UserProfile } from '../App';
import { tenantService } from '../services/tenantService';
import { DateInput } from '../../../components/ui/DateInput';
import { fromIsoDate, parseDmyToIso } from '../../../utils/dateInputFormat';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface BulkTenantRow {
  _row: number;
  name: string;
  email: string;
  phone: string;
  propertyAddress?: string;
  rentAmount: string;
  paymentFrequency?: string;
  leaseStart: string;
  leaseEnd: string;
  firstPaymentDate?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  emergencyRelationship?: string;
  employmentType?: string;
  employer?: string;
  annualIncome?: string;
  notes?: string;
  /** Resolved at parse time — ID of matched existing property */
  _matchedPropertyId?: string;
  /** Resolved at parse time — display address of matched property */
  _matchedPropertyDisplay?: string;
  /** Set at parse time if this email already exists in the landlord's tenant list */
  _isDuplicate?: boolean;
  /** Name of the existing tenant this duplicates */
  _duplicateOf?: string;
  _errors?: string[];
  _status?: 'pending' | 'success' | 'error';
  _resultMessage?: string;
}

interface BulkTenantImportProps {
  properties: Property[];
  existingTenants?: Tenant[];
  userProfile: UserProfile | null;
  userId: string;
  onBack: () => void;
  onComplete: () => void;
}

type Step = 'upload' | 'preview' | 'results';

const REQUIRED_COLS = ['name', 'email', 'phone', 'rentAmount', 'leaseStart', 'leaseEnd'];
const MAX_ROWS = 500;
const FREQ_OPTIONS = ['monthly', 'yearly', 'fixed-time'];

function validateRow(row: BulkTenantRow): string[] {
  const errs: string[] = [];
  if (!row.name?.trim() || row.name.trim().length < 2) errs.push('Name required (min 2 chars)');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email?.trim() || '')) errs.push('Valid email required');
  if (!/^[\+]?[\d\s\-\(\)]{7,}$/.test(row.phone?.trim() || '')) errs.push('Valid phone required');
  const rent = parseFloat(row.rentAmount);
  if (!row.rentAmount || isNaN(rent) || rent <= 0) errs.push('Rent must be a positive number');
  // Dates are entered as D/M/Y (CSV) and compared as ISO YYYY-MM-DD. Never use Date.parse here:
  // it reads D/M/Y as US M/D/Y.
  const startIso = parseDmyToIso(row.leaseStart);
  const endIso = parseDmyToIso(row.leaseEnd);
  if (!startIso) errs.push('Rent start invalid (D/M/Y)');
  if (!endIso) errs.push('Rent end invalid (D/M/Y)');
  else if (startIso && endIso <= startIso) errs.push('End must be after start');
  return errs;
}

/**
 * Fuzzy address match — normalise both strings (lowercase, strip punctuation,
 * collapse whitespace) then check:
 *   1. Exact normalised match
 *   2. One contains the other (handles truncated CSV addresses)
 *   3. First word (house number) + first meaningful token match
 */
function normaliseAddr(s: string): string {
  return s.toLowerCase().replace(/[.,\/#!$%^&*;:{}=\-_`~()]/g, '').replace(/\s+/g, ' ').trim();
}

function fuzzyMatchProperty(csvAddr: string, properties: Property[]): Property | null {
  if (!csvAddr?.trim()) return null;
  const norm = normaliseAddr(csvAddr);

  // 1. Exact normalised match
  let match = properties.find(p => normaliseAddr(p.address) === norm);
  if (match) return match;

  // 2. Contains — csv address is a prefix/substring of stored address or vice versa
  match = properties.find(p => {
    const pa = normaliseAddr(p.address);
    return pa.includes(norm) || norm.includes(pa);
  });
  if (match) return match;

  // 3. First token match (house number + street name first word)
  const csvTokens = norm.split(' ').filter(Boolean);
  if (csvTokens.length >= 2) {
    const csvPrefix = csvTokens.slice(0, 2).join(' ');
    match = properties.find(p => {
      const pTokens = normaliseAddr(p.address).split(' ').filter(Boolean);
      return pTokens.length >= 2 && pTokens.slice(0, 2).join(' ') === csvPrefix;
    });
    if (match) return match;
  }

  return null;
}

/** Normalise a CSV/user date (D/M/Y or ISO) to ISO; keep the raw text if it can't be parsed. */
function normaliseDateField(value: string): string {
  const v = (value || '').trim();
  return parseDmyToIso(v) ?? v;
}

function fmtDate(s?: string): string {
  if (!s) return '—';
  const iso = parseDmyToIso(s);
  const d = iso ? new Date(`${iso}T12:00:00`) : new Date(NaN);
  return isNaN(d.getTime()) ? s : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function initials(name: string): string {
  return name.trim().split(/\s+/).map(n => n[0] || '').join('').toUpperCase().slice(0, 2) || '?';
}

// ─── Shared inline styles mirroring the template CSS vars ────────────────────

const CARD_SHADOW = '0 20px 45px -12px rgba(19,108,158,0.08),0 4px 16px -2px rgba(0,0,0,0.04)';
const CARD_RADIUS = 28;
const PRIMARY_BLUE = '#136C9E';
const PRIMARY_ORANGE = '#DC5F12';
const FONT_HEADING = 'Archivo,sans-serif';
const FONT_BODY = 'Nunito Sans,sans-serif';

const inputStyle: React.CSSProperties = {
  width: '100%',
  height: 48,
  background: '#fff',
  border: '1.5px solid #e2e8f0',
  borderRadius: 14,
  padding: '0 16px',
  fontFamily: FONT_BODY,
  fontSize: 14,
  color: '#1e293b',
  outline: 'none',
};

export function BulkTenantImport({ properties, existingTenants, userProfile, userId, onBack, onComplete }: BulkTenantImportProps) {
  const [step, setStep] = useState<Step>('upload');
  const [rows, setRows] = useState<BulkTenantRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validRows   = rows.filter(r => !r._errors?.length && !r._isDuplicate);
  const invalidRows = rows.filter(r => r._errors?.length);
  const dupeRows    = rows.filter(r => r._isDuplicate && !r._errors?.length);
  const succeeded   = rows.filter(r => r._status === 'success').length;
  const failed      = rows.filter(r => r._status === 'error').length;

  // ── Parse ──────────────────────────────────────────────────────────────────

  const parseFile = useCallback((file: File) => {
    setParseError(null);
    if (!file.name.endsWith('.csv') && file.type !== 'text/csv') {
      setParseError('Only .CSV files are supported.');
      return;
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().replace(/\s+/g, '').replace(/^"|"$/g, ''),
      complete: (res) => {
        const headers = res.meta.fields || [];
        const missing = REQUIRED_COLS.filter(c => !headers.includes(c));
        if (missing.length) { setParseError(`Missing columns: ${missing.join(', ')}`); return; }
        if (res.data.length > MAX_ROWS) { setParseError(`Max ${MAX_ROWS} rows — file has ${res.data.length}.`); return; }
        if (res.data.length === 0) { setParseError('File is empty.'); return; }

        const parsed: BulkTenantRow[] = res.data.map((raw, i) => {
          const row: BulkTenantRow = {
            _row: i + 2,
            name:             (raw.name || '').trim(),
            email:            (raw.email || '').trim().toLowerCase(),
            phone:            (raw.phone || '').trim(),
            propertyAddress:  (raw.propertyAddress || '').trim(),
            rentAmount:       (raw.rentAmount || '').trim(),
            paymentFrequency: (raw.paymentFrequency || 'monthly').trim().toLowerCase(),
            leaseStart:       normaliseDateField(raw.leaseStart || ''),
            leaseEnd:         normaliseDateField(raw.leaseEnd || ''),
            firstPaymentDate: normaliseDateField(raw.firstPaymentDate || raw.leaseStart || ''),
            emergencyName:    (raw.emergencyName || '').trim(),
            emergencyPhone:   (raw.emergencyPhone || '').trim(),
            emergencyRelationship: (raw.emergencyRelationship || '').trim(),
            employmentType:   (raw.employmentType || '').trim(),
            employer:         (raw.employer || '').trim(),
            annualIncome:     (raw.annualIncome || '').trim(),
            notes:            (raw.notes || '').trim(),
            _status: 'pending',
          };
          // Fuzzy-match against existing properties at parse time
          const csvAddr = (raw.propertyAddress || '').trim();
          if (csvAddr) {
            const matched = fuzzyMatchProperty(csvAddr, properties);
            if (matched) {
              row._matchedPropertyId      = matched.id;
              row._matchedPropertyDisplay = matched.address;
            }
          }
          // Duplicate check — flag rows whose email already exists in the tenant list
          if (existingTenants?.length) {
            const normEmail = row.email.toLowerCase().trim();
            const dupe = existingTenants.find(
              t => (t.email || '').toLowerCase().trim() === normEmail
            );
            if (dupe) {
              row._isDuplicate  = true;
              row._duplicateOf  = dupe.name;
            }
          }
          // Also flag within-CSV duplicates (same email appears twice in the file)
          const seenEmails = new Set<string>();
          // (done after the map, see below)
          row._errors = validateRow(row);
          return row;
        });
        // Flag within-CSV duplicate emails
        const seenEmails = new Set<string>();
        parsed.forEach(r => {
          if (!r._isDuplicate) {
            if (seenEmails.has(r.email)) {
              r._isDuplicate = true;
              r._duplicateOf = 'another row in this file';
            } else {
              seenEmails.add(r.email);
            }
          }
        });
        setRows(parsed);
        setStep('preview');
      },
      error: (err) => setParseError(`Parse error: ${err.message}`),
    });
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) parseFile(file);
  }, [parseFile]);

  const onFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parseFile(file);
    e.target.value = '';
  }, [parseFile]);

  // ── Import ─────────────────────────────────────────────────────────────────

  async function runImport() {
    setIsImporting(true);
    const updated = [...rows];

    for (let i = 0; i < updated.length; i++) {
      const row = updated[i];
      if (row._errors?.length) {
        updated[i] = { ...row, _status: 'error', _resultMessage: 'Skipped — validation errors' };
        continue;
      }
      if (row._isDuplicate) {
        updated[i] = { ...row, _status: 'error', _resultMessage: `Skipped — duplicate of ${row._duplicateOf || 'existing tenant'}` };
        continue;
      }
      try {
        const matchedProp = row._matchedPropertyId
          ? properties.find(p => p.id === row._matchedPropertyId)
          : fuzzyMatchProperty(row.propertyAddress || '', properties);
        const startIso = parseDmyToIso(row.leaseStart) as string;
        const endIso = parseDmyToIso(row.leaseEnd) as string;
        const firstPayIso = parseDmyToIso(row.firstPaymentDate) || startIso;
        const payload: any = {
          name:             row.name,
          email:            row.email,
          phone:            row.phone,
          propertyId:       matchedProp?.id || '',
          propertyAddress:  matchedProp?.address || row.propertyAddress || '',
          rentAmount:       parseFloat(row.rentAmount),
          paymentFrequency: row.paymentFrequency || 'monthly',
          firstPaymentDate: fromIsoDate(firstPayIso) ?? new Date(),
          leaseStart:       fromIsoDate(startIso) ?? new Date(),
          leaseEnd:         fromIsoDate(endIso) ?? new Date(),
          status: 'active', referencingStatus: 'not-started', paymentStatus: 'current', userId,
          defaultRiskScore: 75,
          ...(row.emergencyName && { emergencyContact: { name: row.emergencyName, phone: row.emergencyPhone || '', relationship: row.emergencyRelationship || '' } }),
          ...(row.employmentType && { employmentType: row.employmentType }),
          ...(row.employer     && { employer:       row.employer }),
          ...(row.annualIncome && { annualIncome:   parseFloat(row.annualIncome) }),
          ...(row.notes        && { notes:          row.notes }),
        };
        await tenantService.createTenant(payload, userId);
        updated[i] = { ...row, _status: 'success', _resultMessage: 'Imported successfully' };
      } catch (err: any) {
        updated[i] = { ...row, _status: 'error', _resultMessage: err?.message || 'Import failed' };
      }
      setRows([...updated]);
    }

    setIsImporting(false);
    setStep('results');
  }

  // ── Download error report ──────────────────────────────────────────────────

  function downloadErrorReport() {
    const bad = rows.filter(r => r._status === 'error' || r._errors?.length);
    if (!bad.length) return;
    const csv = bad.map(r => [r._row, r.name, r.email, r._errors?.join('; ') || r._resultMessage || ''].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + 'row,name,email,errors\n' + csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'tenant-import-errors.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  }

  function editRow(idx: number, field: keyof BulkTenantRow, value: string) {
    setRows(prev => prev.map((r, i) => {
      if (i !== idx) return r;
      const u = { ...r, [field]: value };
      // Re-run property fuzzy match when address changes
      if (field === 'propertyAddress') {
        const matched = value.trim() ? fuzzyMatchProperty(value, properties) : null;
        u._matchedPropertyId      = matched?.id;
        u._matchedPropertyDisplay = matched?.address;
      }
      // Allow manual property selection via a special synthetic field
      if (field === '_matchedPropertyId') {
        const prop = properties.find(p => p.id === value);
        u._matchedPropertyDisplay = prop?.address;
        u.propertyAddress = prop?.address || r.propertyAddress;
      }
      u._errors = validateRow(u);
      return u;
    }));
  }

  function removeRow(idx: number) {
    setRows(prev => prev.filter((_, i) => i !== idx));
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#f7fafc', backgroundImage: "url('/assets/bg-mesh.png')", backgroundSize: 'cover', backgroundAttachment: 'fixed', fontFamily: FONT_BODY }}>

      {/* Navbar — exact match to .top-navbar */}
      <header style={{ height: 68, padding: '0 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', backdropFilter: 'blur(12px)', background: 'rgba(255,255,255,0.72)', borderBottom: '1px solid rgba(226,232,240,0.65)', position: 'sticky', top: 0, zIndex: 50 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button type="button" onClick={onBack} style={{ width: 36, height: 36, borderRadius: '50%', border: '1px solid #e2e8f0', background: '#fff', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <ArrowLeft size={16} strokeWidth={2.5} />
          </button>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#64748b', fontWeight: 500 }}>
            <span style={{ color: '#94a3b8', fontSize: 11 }}>/</span>
            <span style={{ color: '#64748b', cursor: 'pointer' }}>Clients</span>
            <span style={{ color: '#94a3b8', fontSize: 11 }}>/</span>
            <span style={{ color: '#1e293b', fontWeight: 700, fontFamily: FONT_HEADING }}>Bulk Tenant Import</span>
          </nav>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <a href="/templates/tenant-import-template.csv" download style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9999, padding: '6px 14px', fontSize: 12.5, fontWeight: 600, color: '#64748b', fontFamily: FONT_HEADING, display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}>
            <Download size={14} /> Download Template
          </a>
        </div>
      </header>

      {/* Body — .main-wrapper */}
      <main style={{ flex: 1, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 24px 60px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 36, width: '100%', maxWidth: 1060 }}>

          {/* LEFT SIDEBAR — .stepper-card */}
          <aside style={{ width: 300, background: '#fff', borderRadius: CARD_RADIUS, boxShadow: CARD_SHADOW, padding: '24px 20px', flexShrink: 0, position: 'sticky', top: 100 }}>
            <div style={{ padding: '4px 12px 16px', borderBottom: '1px solid #f1f5f9', marginBottom: 16 }}>
              <div style={{ fontFamily: FONT_HEADING, fontSize: 15, fontWeight: 700, color: '#1e293b' }}>Bulk Import</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Import multiple tenants via CSV</div>
            </div>

            {/* Sidebar guide cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16, padding: 16 }}>
                <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>1</span>
                  <span>Download Template</span>
                </div>
                <p style={{ color: '#64748b', fontSize: 12, lineHeight: 1.4, marginBottom: 12 }}>Use the official Proptii CSV template with required headers.</p>
                <a href="/templates/tenant-import-template.csv" download style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%', padding: '8px 14px', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9999, fontSize: 12.5, fontWeight: 600, color: '#64748b', fontFamily: FONT_HEADING, textDecoration: 'none' }}>
                  <Download size={14} /> Download .CSV Template
                </a>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16, padding: 16 }}>
                <div style={{ fontWeight: 700, color: '#1e293b', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>2</span>
                  <span>Required Columns</span>
                </div>
                <ul style={{ color: '#64748b', fontSize: 11.5, lineHeight: 1.6, paddingLeft: 18, margin: 0 }}>
                  <li>name *</li>
                  <li>email *</li>
                  <li>phone *</li>
                  <li>rentAmount *</li>
                  <li>leaseStart * (D/M/Y)</li>
                  <li>leaseEnd * (D/M/Y)</li>
                  <li>propertyAddress (optional)</li>
                  <li>paymentFrequency, firstPaymentDate (D/M/Y)</li>
                  <li>emergencyName, employer, notes…</li>
                </ul>
              </div>
            </div>

            <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px dashed #e2e8f0', textAlign: 'center' }}>
              <button type="button" onClick={onBack} style={{ background: 'transparent', border: 'none', color: '#64748b', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: FONT_HEADING }}>
                <ArrowLeft size={14} /> Back to Single Tenant Form
              </button>
            </div>
          </aside>

          {/* RIGHT CARD — .form-card.form-card-wide */}
          <section style={{ flex: 1, minWidth: 0, background: '#fff', borderRadius: CARD_RADIUS, boxShadow: CARD_SHADOW, padding: '40px 42px 44px' }}>

            {/* ── UPLOAD step ──────────────────────────────────── */}
            {step === 'upload' && (
              <div>
                <h1 style={{ fontFamily: FONT_HEADING, fontSize: 24, fontWeight: 700, textAlign: 'center', color: '#1e293b', letterSpacing: '-0.02em', marginBottom: 4 }}>Import multiple tenants</h1>
                <p style={{ fontSize: 13.5, color: '#64748b', textAlign: 'center', marginBottom: 28 }}>Upload a spreadsheet to assign multiple tenants in one go</p>

                {/* .csv-dropzone */}
                <div
                  onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={onDrop}
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    border: `2px dashed ${isDragging ? PRIMARY_BLUE : '#cbd5e1'}`,
                    borderRadius: 20,
                    padding: '38px 24px',
                    textAlign: 'center',
                    background: isDragging ? '#f0f7fc' : '#fafcff',
                    cursor: 'pointer',
                    marginBottom: 20,
                    transition: 'all 0.2s ease',
                  }}
                >
                  {/* .csv-upload-icon-box */}
                  <div style={{ width: 56, height: 56, borderRadius: 16, background: '#eaf4fb', color: PRIMARY_BLUE, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', boxShadow: '0 4px 12px rgba(19,108,158,0.1)' }}>
                    <Upload size={26} />
                  </div>
                  {/* .btn-import-csv */}
                  <button type="button" onClick={e => { e.stopPropagation(); fileInputRef.current?.click(); }} style={{ background: PRIMARY_BLUE, color: '#fff', borderRadius: 12, padding: '11px 24px', fontWeight: 600, fontFamily: FONT_HEADING, display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, border: 'none', cursor: 'pointer', boxShadow: '0 4px 12px rgba(19,108,158,0.25)', marginBottom: 8 }}>
                    <Upload size={16} /> Import CSV
                  </button>
                  <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>or drag and drop your spreadsheet file here</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12 }}>
                    {['.CSV', 'Max 500 rows'].map(t => (
                      <span key={t} style={{ background: '#f1f5f9', color: '#475569', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600 }}>{t}</span>
                    ))}
                  </div>
                </div>
                <input ref={fileInputRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={onFileChange} />

                {parseError && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: 12, border: '1px solid #fecaca', background: '#fef2f2', marginTop: 16 }}>
                    <AlertTriangle size={16} style={{ color: '#dc2626', marginTop: 2, flexShrink: 0 }} />
                    <p style={{ fontSize: 13, color: '#b91c1c', margin: 0 }}>{parseError}</p>
                  </div>
                )}

                {/* Helper note */}
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 16, padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginTop: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: '#1e293b', fontFamily: FONT_HEADING }}>Property field is optional</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>Leave propertyAddress blank — use Bulk Assign from the Properties page after import.</div>
                  </div>
                </div>
              </div>
            )}

            {/* ── PREVIEW step ─────────────────────────────────── */}
            {step === 'preview' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <h1 style={{ fontFamily: FONT_HEADING, fontSize: 22, fontWeight: 700, color: '#1e293b' }}>Review & Confirm</h1>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', padding: '4px 12px', borderRadius: 9999, fontSize: 12, fontWeight: 700 }}>
                      <CheckCircle size={14} /> {validRows.length} Ready
                    </span>
                    {invalidRows.length > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff1f2', color: '#e11d48', border: '1px solid #fecdd3', padding: '4px 12px', borderRadius: 9999, fontSize: 12, fontWeight: 700 }}>
                        <AlertTriangle size={14} /> {invalidRows.length} Errors
                      </span>
                    )}
                    {dupeRows.length > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', padding: '4px 12px', borderRadius: 9999, fontSize: 12, fontWeight: 700 }}>
                        <AlertTriangle size={14} /> {dupeRows.length} Duplicate{dupeRows.length > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>

                {/* .csv-table-wrapper */}
                <div style={{ maxHeight: 380, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 14, background: '#fff', marginBottom: 20 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        {['#', 'Tenant Name', 'Email & Phone', 'Rent', 'Lease Period', 'Property Match', 'Status', ''].map(h => (
                          <th key={h} style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', borderBottom: '1px solid #e2e8f0', fontFamily: FONT_HEADING, position: 'sticky', top: 0, background: '#f8fafc', zIndex: 2 }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, idx) => {
                        const hasErr = (row._errors?.length || 0) > 0;
                        const isExpanded = expandedRow === idx;
                        const hasAddr = !!row.propertyAddress?.trim();
                        const isMatched = !!row._matchedPropertyId;
                        return (
                          <React.Fragment key={idx}>
                            <tr style={{ background: hasErr ? '#fff8f8' : '#fff', borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '10px 14px', color: '#94a3b8', fontSize: 11.5 }}>{row._row}</td>
                              <td style={{ padding: '10px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <div style={{ width: 28, height: 28, borderRadius: 8, background: hasErr ? '#fee2e2' : '#e0f2fe', color: hasErr ? '#dc2626' : '#0284c7', fontWeight: 700, fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT_HEADING, flexShrink: 0 }}>{initials(row.name)}</div>
                                  <div>
                                    {hasErr
                                      ? <input value={row.name} onChange={e => editRow(idx, 'name', e.target.value)} style={{ ...inputStyle, height: 34, width: 160, fontSize: 12, borderColor: '#fca5a5' }} />
                                      : <div style={{ fontWeight: 700, color: '#1e293b' }}>{row.name || '—'}</div>}
                                  </div>
                                </div>
                              </td>
                              <td style={{ padding: '10px 14px' }}>
                                {hasErr
                                  ? <input value={row.email} onChange={e => editRow(idx, 'email', e.target.value)} style={{ ...inputStyle, height: 34, width: 180, fontSize: 12 }} />
                                  : <>
                                    <div style={{ color: '#334155' }}>{row.email}</div>
                                    <div style={{ color: '#94a3b8', fontSize: 11.5 }}>{row.phone}</div>
                                  </>}
                              </td>
                              <td style={{ padding: '10px 14px', fontWeight: 700, color: PRIMARY_BLUE }}>
                                £{parseFloat(row.rentAmount || '0').toLocaleString()}<span style={{ fontSize: 11, fontWeight: 400, color: '#64748b' }}>/{row.paymentFrequency || 'mo'}</span>
                              </td>
                              <td style={{ padding: '10px 14px', fontSize: 11.5, color: '#64748b' }}>
                                {fmtDate(row.leaseStart)} – {fmtDate(row.leaseEnd)}
                              </td>

                              {/* ── Property match column ── */}
                              <td style={{ padding: '10px 14px', maxWidth: 160 }}>
                                {!hasAddr ? (
                                  <span style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic' }}>No address given</span>
                                ) : isMatched ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 4, color: '#059669', fontSize: 11.5 }}>
                                    <CheckCircle size={12} style={{ flexShrink: 0, marginTop: 1 }} />
                                    <span style={{ fontWeight: 600, lineHeight: 1.3, wordBreak: 'break-word' }}>{row._matchedPropertyDisplay?.split(',')[0]}</span>
                                  </span>
                                ) : (
                                  <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 4, color: '#b45309', fontSize: 11.5 }}>
                                    <AlertTriangle size={12} style={{ flexShrink: 0, marginTop: 1 }} />
                                    <span style={{ lineHeight: 1.3, wordBreak: 'break-word' }}>No match<br/><span style={{ fontSize: 10, color: '#94a3b8' }}>Expand to assign</span></span>
                                  </span>
                                )}
                              </td>

                              <td style={{ padding: '10px 14px' }}>
                                {hasErr
                                  ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fee2e2', color: '#dc2626', padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700 }}><XCircle size={11} /> {row._errors!.length} error{row._errors!.length > 1 ? 's' : ''}</span>
                                  : row._isDuplicate
                                  ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#fffbeb', color: '#b45309', padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700 }}><AlertTriangle size={11} /> Duplicate</span>
                                  : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 700 }}><CheckCircle size={11} /> Ready</span>}
                              </td>
                              <td style={{ padding: '10px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <button type="button" onClick={() => setExpandedRow(expandedRow === idx ? null : idx)} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc', color: '#64748b', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                  </button>
                                  <button type="button" onClick={() => removeRow(idx)} style={{ width: 28, height: 28, borderRadius: 8, border: 'none', background: 'transparent', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <X size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr style={{ background: hasErr ? '#fff8f8' : '#f8fafc', borderBottom: '1px solid #f1f5f9' }}>
                                <td colSpan={8} style={{ padding: '8px 14px 14px' }}>
                                  {hasErr && row._errors!.map((e, i) => (
                                    <p key={i} style={{ fontSize: 12, color: '#dc2626', display: 'flex', alignItems: 'center', gap: 6, margin: '2px 0 4px' }}><AlertTriangle size={11} /> {e}</p>
                                  ))}
                                  {row._isDuplicate && (
                                    <p style={{ fontSize: 12, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 8px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '6px 10px' }}>
                                      <AlertTriangle size={12} />
                                      Already exists as: <strong>{row._duplicateOf}</strong> — this row will be skipped. Remove the row or change the email to force-import.
                                    </p>
                                  )}
                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
                                    <div>
                                      <label style={{ fontSize: 11, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }}>Phone</label>
                                      <input value={row.phone} onChange={e => editRow(idx, 'phone', e.target.value)} style={{ ...inputStyle, height: 36, fontSize: 12 }} />
                                    </div>
                                    <div>
                                      <label style={{ fontSize: 11, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }}>Rent End</label>
                                      <DateInput value={row.leaseEnd} onChange={e => editRow(idx, 'leaseEnd', e.target.value)} style={{ ...inputStyle, height: 36, fontSize: 12 } as React.CSSProperties} />
                                    </div>
                                  </div>
                                  {/* Property assignment — show for ALL rows (not just errors) */}
                                  <div style={{ marginTop: 10 }}>
                                    <label style={{ fontSize: 11, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 4 }}>
                                      Assign to Property
                                      {row._matchedPropertyId && (
                                        <span style={{ marginLeft: 8, color: '#059669', fontWeight: 400 }}>
                                          ✓ Auto-matched
                                        </span>
                                      )}
                                    </label>
                                    <select
                                      value={row._matchedPropertyId || ''}
                                      onChange={e => editRow(idx, '_matchedPropertyId', e.target.value)}
                                      style={{ ...inputStyle, height: 36, fontSize: 12, appearance: 'none', cursor: 'pointer',
                                        borderColor: row._matchedPropertyId ? '#86efac' : '#e2e8f0',
                                        background: row._matchedPropertyId ? '#f0fdf4' : '#fff' }}
                                    >
                                      <option value="">— No property (assign later) —</option>
                                      {properties.map(p => (
                                        <option key={p.id} value={p.id}>
                                          {p.address}{p.status === 'vacant' ? ' · Vacant' : p.status === 'occupied' ? ' · Occupied' : ''}
                                        </option>
                                      ))}
                                    </select>
                                    {row._matchedPropertyId && (
                                      <p style={{ fontSize: 11, color: '#059669', marginTop: 3 }}>
                                        Matched to: {row._matchedPropertyDisplay}
                                      </p>
                                    )}
                                    {!row._matchedPropertyId && row.propertyAddress?.trim() && (
                                      <p style={{ fontSize: 11, color: '#b45309', marginTop: 3 }}>
                                        "{row.propertyAddress}" wasn't matched — select a property above or leave blank
                                      </p>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                  <div style={{ display: 'flex', gap: 14 }}>
                    {/* .btn-save-orange */}
                    <button type="button" onClick={runImport} disabled={isImporting || validRows.length === 0}
                      style={{ flex: 1, height: 50, background: PRIMARY_ORANGE, color: '#fff', border: 'none', borderRadius: 14, fontFamily: FONT_HEADING, fontSize: 15, fontWeight: 600, cursor: isImporting || validRows.length === 0 ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: '0 4px 14px rgba(220,95,18,0.32)', opacity: validRows.length === 0 ? 0.5 : 1 }}>
                      {isImporting ? <><Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> Importing…</> : <><CheckCircle size={18} /> Import {validRows.length} Tenant{validRows.length !== 1 ? 's' : ''}</>}
                    </button>
                    {/* .btn-outline-blue */}
                    <button type="button" onClick={() => { setRows([]); setStep('upload'); }}
                      style={{ height: 50, padding: '0 24px', background: '#fff', color: PRIMARY_BLUE, border: `1.5px solid ${PRIMARY_BLUE}`, borderRadius: 14, fontFamily: FONT_HEADING, fontSize: 14.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                      <RotateCcw size={15} /> Upload New File
                    </button>
                  </div>
                  {(invalidRows.length > 0 || dupeRows.length > 0) && validRows.length > 0 && (
                    <p style={{ fontSize: 12, color: '#94a3b8', textAlign: 'center', margin: 0 }}>
                      {[
                        invalidRows.length > 0 && `${invalidRows.length} error${invalidRows.length > 1 ? 's' : ''}`,
                        dupeRows.length > 0 && `${dupeRows.length} duplicate${dupeRows.length > 1 ? 's' : ''}`,
                      ].filter(Boolean).join(' · ')} will be skipped.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ── RESULTS step ─────────────────────────────────── */}
            {step === 'results' && (
              <div style={{ textAlign: 'center' }}>
                {/* .success-icon-wrap */}
                <div style={{ width: 72, height: 72, borderRadius: '50%', background: succeeded > 0 ? '#dcfce7' : '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px', boxShadow: `0 6px 20px ${succeeded > 0 ? 'rgba(22,163,74,0.18)' : 'rgba(220,38,38,0.14)'}` }}>
                  {succeeded > 0 ? <CheckCircle size={36} style={{ color: '#16a34a' }} /> : <XCircle size={36} style={{ color: '#dc2626' }} />}
                </div>
                <h2 style={{ fontFamily: FONT_HEADING, fontSize: 24, fontWeight: 700, color: '#1e293b', letterSpacing: '-0.02em' }}>
                  {succeeded} Tenant{succeeded !== 1 ? 's' : ''} Successfully Imported!
                </h2>
                <p style={{ fontSize: 13.5, color: '#64748b', marginTop: 4, marginBottom: 0 }}>
                  {failed > 0 && <><strong style={{ color: '#dc2626' }}>{failed} failed</strong> — </>}all records have been processed.
                </p>

                {/* .dossier-box — stats */}
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 18, padding: 20, textAlign: 'left', margin: '24px 0' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, textAlign: 'center', paddingBottom: 16, borderBottom: '1px solid #e2e8f0', marginBottom: 16 }}>
                    <div>
                      <div style={{ color: '#94a3b8', fontSize: 11.5, textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.04em' }}>Imported</div>
                      <div style={{ fontWeight: 700, color: PRIMARY_BLUE, fontSize: 20, marginTop: 2 }}>{succeeded}</div>
                    </div>
                    <div>
                      <div style={{ color: '#94a3b8', fontSize: 11.5, textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.04em' }}>Failed</div>
                      <div style={{ fontWeight: 700, color: failed > 0 ? '#dc2626' : '#16a34a', fontSize: 20, marginTop: 2 }}>{failed}</div>
                    </div>
                    <div>
                      <div style={{ color: '#94a3b8', fontSize: 11.5, textTransform: 'uppercase', fontWeight: 600, letterSpacing: '0.04em' }}>Total Rent</div>
                      <div style={{ fontWeight: 700, color: '#16a34a', fontSize: 20, marginTop: 2 }}>
                        £{rows.filter(r => r._status === 'success').reduce((s, r) => s + parseFloat(r.rentAmount || '0'), 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  {/* Mini list of imported tenants */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                    {rows.filter(r => r._status === 'success').slice(0, 6).map((r, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: '#fff', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12.5 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 28, height: 28, borderRadius: 8, background: '#e0f2fe', color: '#0284c7', fontWeight: 700, fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT_HEADING }}>{initials(r.name)}</div>
                          <div>
                            <div style={{ fontWeight: 700, color: '#1e293b' }}>{r.name}</div>
                            <div style={{ color: '#64748b', fontSize: 11 }}>{r.propertyAddress || 'No property assigned'}</div>
                          </div>
                        </div>
                        <div style={{ fontWeight: 700, color: PRIMARY_BLUE }}>£{parseFloat(r.rentAmount).toLocaleString()}/mo</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', gap: 14 }}>
                    <button type="button" onClick={onComplete} style={{ flex: 1, height: 50, background: PRIMARY_BLUE, color: '#fff', border: 'none', borderRadius: 14, fontFamily: FONT_HEADING, fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: '0 4px 14px rgba(19,108,158,0.28)' }}>
                      View Clients Dashboard
                    </button>
                    {failed > 0 && (
                      <button type="button" onClick={downloadErrorReport} style={{ height: 50, padding: '0 20px', background: '#fff', color: '#64748b', border: '1.5px solid #e2e8f0', borderRadius: 14, fontFamily: FONT_HEADING, fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Download size={15} /> Error Report
                      </button>
                    )}
                  </div>
                  <button type="button" onClick={() => { setRows([]); setStep('upload'); }} style={{ background: 'transparent', border: 'none', color: '#64748b', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, margin: '0 auto', fontFamily: FONT_HEADING }}>
                    <Upload size={14} /> Import Another CSV
                  </button>
                </div>
              </div>
            )}

          </section>
        </div>
      </main>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default BulkTenantImport;
