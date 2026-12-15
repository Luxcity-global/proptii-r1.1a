import React, { useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import { ArrowLeft, CheckCircle, Download, Upload, XCircle } from 'lucide-react';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';

interface AgentBulkPropertyImportProps {
  onBack: () => void;
  onComplete: () => void;
}

interface ImportRow {
  row: number;
  address: string;
  city: string;
  postcode: string;
  type: string;
  bedrooms: string;
  bathrooms: string;
  price: string;
  listing: string;
  occupancy: string;
  owner: string;
  errors: string[];
  status?: 'success' | 'error';
}

const TEMPLATE = [
  'address,city,postcode,type,bedrooms,bathrooms,price,listing,occupancy,owner',
  '18 Portland Street,Manchester,M1 4RJ,Detached house,3,2,1750,rent,vacant,',
  '8 Victoria Square,Manchester,M21 9EG,Apartment,2,2,425000,sale,vacant,',
].join('\n');

function cell(record: Record<string, string>, key: string) {
  return (record[key] || '').trim();
}

export const AgentBulkPropertyImport: React.FC<AgentBulkPropertyImportProps> = ({
  onBack,
  onComplete,
}) => {
  const { state, upsertAgentProperty } = useAgentPrototypeStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [imported, setImported] = useState(false);

  const ready = useMemo(() => rows.filter((row) => row.errors.length === 0 && row.status !== 'success'), [rows]);

  const downloadTemplate = () => {
    const blob = new Blob([TEMPLATE], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'proptii-agent-properties.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const parseFile = (file: File) => {
    setParseError(null);
    setImported(false);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setParseError('Only .CSV files are supported.');
      return;
    }
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim().toLowerCase().replace(/\s+/g, ''),
      complete: (result) => {
        const headers = result.meta.fields || [];
        const missing = ['address', 'type', 'bedrooms', 'price'].filter((key) => !headers.includes(key));
        if (missing.length) {
          setRows([]);
          setParseError(`Missing columns: ${missing.join(', ')}`);
          return;
        }
        const next = result.data.slice(0, 500).map((record, index) => {
          const row: ImportRow = {
            row: index + 2,
            address: cell(record, 'address'),
            city: cell(record, 'city'),
            postcode: cell(record, 'postcode'),
            type: cell(record, 'type'),
            bedrooms: cell(record, 'bedrooms'),
            bathrooms: cell(record, 'bathrooms') || '1',
            price: cell(record, 'price') || cell(record, 'rent'),
            listing: (cell(record, 'listing') || 'rent').toLowerCase(),
            occupancy: (cell(record, 'occupancy') || 'vacant').toLowerCase(),
            owner: cell(record, 'owner'),
            errors: [],
          };
          if (row.address.length < 5) row.errors.push('Address is too short');
          if (!row.type) row.errors.push('Property type is required');
          const beds = Number(row.bedrooms);
          if (!row.bedrooms || Number.isNaN(beds) || beds < 0 || beds > 50) row.errors.push('Bedrooms must be 0 to 50');
          const price = Number(row.price);
          if (!row.price || Number.isNaN(price) || price <= 0) row.errors.push('Price must be greater than 0');
          if (row.listing !== 'rent' && row.listing !== 'sale') row.errors.push('Listing must be rent or sale');
          if (row.occupancy !== 'vacant' && row.occupancy !== 'occupied') row.errors.push('Occupancy must be vacant or occupied');
          return row;
        });
        setRows(next);
      },
    });
  };

  const importRows = () => {
    const importedRows = rows.map((row) => {
      if (row.errors.length || row.status === 'success') return row;
      const owner = state.owners.find((item) => item.name.toLowerCase() === row.owner.toLowerCase()) || state.owners[0];
      if (!owner) return { ...row, status: 'error' as const, errors: ['Add an owner before importing'] };
      const listingKind = row.listing === 'sale' ? 'sale' : 'rent';
      upsertAgentProperty({
        ownerId: owner.id,
        address: row.address,
        city: row.city || state.agencyProfile.branchCity || 'Manchester',
        postcode: row.postcode || undefined,
        propertyType: row.type,
        bedrooms: Number(row.bedrooms) || 0,
        bathrooms: Number(row.bathrooms) || 1,
        listingKind,
        canonicalPrice: Number(row.price) || 0,
        occupancy: row.occupancy === 'occupied' ? 'occupied' : 'vacant',
        currentTenantId: null,
        ownershipType: listingKind === 'sale' ? 'Full Ownership' : undefined,
        saleStatus: listingKind === 'sale' ? 'Available' : undefined,
      });
      return { ...row, status: 'success' as const };
    });
    setRows(importedRows);
    setImported(true);
  };

  return (
    <div
      className="min-h-screen flex items-start justify-center px-4 pt-16 pb-16"
      style={{ background: 'url(/images/pti_home_background.png) center/cover no-repeat', fontFamily: 'Nunito Sans, sans-serif' }}
    >
      <div className="w-full max-w-[720px] bg-white rounded-[28px] p-8 sm:p-10 shadow-[0_20px_45px_-12px_rgba(19,108,158,0.08)]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#64748b] hover:text-[#1e293b] mb-5"
        >
          <ArrowLeft size={16} /> Back to single or multiple
        </button>
        <h1 className="text-[24px] font-bold text-[#1e293b] mb-1" style={{ fontFamily: 'Archivo, sans-serif' }}>
          Multiple properties
        </h1>
        <p className="text-[13.5px] text-[#64748b] mb-6">
          Upload a spreadsheet to add up to 500 homes. Use rent or sale in the listing column.
        </p>

        <div className="flex flex-wrap gap-3 mb-5">
          <button
            type="button"
            onClick={downloadTemplate}
            className="min-h-[44px] px-4 rounded-[14px] border border-[#136C9E] text-[#136C9E] font-semibold text-sm inline-flex items-center gap-2"
            style={{ fontFamily: 'Archivo, sans-serif' }}
          >
            <Download size={16} /> Download template
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[44px] px-4 rounded-[14px] bg-[#136C9E] text-white font-semibold text-sm inline-flex items-center gap-2"
            style={{ fontFamily: 'Archivo, sans-serif' }}
          >
            <Upload size={16} /> Choose CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) parseFile(file);
            }}
          />
        </div>

        {parseError && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-4">{parseError}</p>
        )}

        {rows.length > 0 && (
          <>
            <p className="text-sm text-[#334155] mb-3">
              {ready.length} ready, {rows.filter((row) => row.errors.length > 0).length} need a fix, {rows.filter((row) => row.status === 'success').length} added.
            </p>
            <div className="max-h-[320px] overflow-auto border border-[#e2e8f0] rounded-2xl">
              {rows.map((row) => (
                <div key={row.row} className="px-4 py-3 border-b border-[#f1f5f9] last:border-0 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#1e293b]">{row.address || `Row ${row.row}`}</p>
                    <p className="text-xs text-[#64748b]">
                      {row.listing === 'sale' ? 'For sale' : 'To rent'} · {row.type || 'Type missing'} · £{row.price || '0'}
                    </p>
                    {row.errors.length > 0 && <p className="text-xs text-red-700 mt-1">{row.errors.join('. ')}</p>}
                  </div>
                  {row.status === 'success' ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : row.errors.length > 0 ? (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : null}
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={importRows}
                disabled={ready.length === 0}
                className="flex-1 h-[50px] rounded-[14px] bg-[#DC5F12] text-white font-semibold disabled:opacity-50"
                style={{ fontFamily: 'Archivo, sans-serif' }}
              >
                Add {ready.length} {ready.length === 1 ? 'property' : 'properties'}
              </button>
              {imported && (
                <button
                  type="button"
                  onClick={onComplete}
                  className="flex-1 h-[50px] rounded-[14px] border border-[#136C9E] text-[#136C9E] font-semibold"
                  style={{ fontFamily: 'Archivo, sans-serif' }}
                >
                  Done
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
