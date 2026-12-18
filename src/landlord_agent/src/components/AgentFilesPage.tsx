import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { Property, UserProfile } from '../App';
import { isPropertyArchived } from '../utils/portfolioStats';
import { AgentEmptyPanel, AgentPageHeader } from './AgentPageHeader';

type Tab = 'properties' | 'agency' | 'signed';

interface AgentFilesPageProps {
  properties: Property[];
  userProfile: UserProfile | null;
  onAddProperty: () => void;
  onOpenProperty?: (property: Property) => void;
  onOpenContracts?: () => void;
}

function fmtDate(value: unknown): string {
  if (!value) return 'Not on file';
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return 'Not on file';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function isExpired(value: unknown): boolean {
  if (!value) return true;
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return true;
  return d.getTime() < Date.now();
}

function certDates(p: Property) {
  const docs = p.documents || [];
  const gasDoc = docs.find((d) => /gas/i.test(String(d.type || d.name || '')));
  const elecDoc = docs.find((d) => /eicr|electrical/i.test(String(d.type || d.name || '')));
  return {
    gas: (p as any).gasSafetyExpiry ?? gasDoc?.expiryDate,
    electrical: (p as any).electricalReportExpiry ?? elecDoc?.expiryDate,
  };
}

export function AgentFilesPage({
  properties,
  userProfile,
  onAddProperty,
  onOpenProperty,
  onOpenContracts,
}: AgentFilesPageProps) {
  const [tab, setTab] = useState<Tab>('properties');
  const active = useMemo(() => properties.filter((p) => !isPropertyArchived(p)), [properties]);

  const profile = (userProfile?.companyProfile || {}) as Record<string, any>;
  const redress = [profile.redressScheme, profile.redressNumber].filter(Boolean).join(' · ') || 'Not set';
  const cmp = [profile.cmpProvider, profile.cmpNumber].filter(Boolean).join(' · ') || 'Not set';

  const tabs: { id: Tab; label: string }[] = [
    { id: 'properties', label: `Property Safety Certificates (${active.length})` },
    { id: 'agency', label: 'Agency Legal Certificates' },
    { id: 'signed', label: 'Signed Agreements' },
  ];

  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <AgentPageHeader
        title="Files"
        subtitle={
          <span className="text-[#136C9E]">
            Certificate dates on this page are what block a Standard Rental Agreement under Contracts.
          </span>
        }
        actions={
          <>
            {onOpenContracts ? (
              <button
                type="button"
                onClick={onOpenContracts}
                className="min-h-[44px] px-4 py-2 rounded-full border border-[#136C9E] bg-white hover:bg-[#E8F3F8] text-[#136C9E] font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                Check Contracts Gate
              </button>
            ) : null}
            <button
              type="button"
              onClick={onAddProperty}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add Property
            </button>
          </>
        }
      />
      <div className="agent-page-inset space-y-5">
        <div className="inline-flex flex-wrap bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold ${
                tab === t.id ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'properties' &&
          (active.length === 0 ? (
            <AgentEmptyPanel
              title="No safety certificates yet"
              description="Add properties to track Annual Gas Safety and Electrical Safety Report dates."
              action={
                <button
                  type="button"
                  onClick={onAddProperty}
                  className="min-h-[44px] px-5 rounded-full bg-[#DC5F12] text-white font-archivo text-sm font-semibold"
                >
                  Add Property
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {active.map((p) => {
                const { gas, electrical } = certDates(p);
                const gasBad = isExpired(gas);
                const elecBad = isExpired(electrical);
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-3"
                  >
                    <button
                      type="button"
                      className="font-archivo text-base font-bold text-[#1E293B] text-left hover:text-[#136C9E]"
                      onClick={() => onOpenProperty?.(p)}
                    >
                      {p.address || 'Untitled property'}
                    </button>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-[#64748B]">Annual Gas Safety Check</span>
                      <span className={`font-semibold ${gasBad ? 'text-rose-600' : 'text-[#1E293B]'}`}>
                        {fmtDate(gas)}
                        {gasBad ? ' · Expired' : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-[#64748B]">Electrical Safety Report</span>
                      <span className={`font-semibold ${elecBad ? 'text-rose-600' : 'text-[#1E293B]'}`}>
                        {fmtDate(electrical)}
                        {elecBad ? ' · Expired' : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

        {tab === 'agency' && (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-[#64748B]">Client Money Protect</span>
              <strong>{cmp}</strong>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-[#64748B]">Consumer Redress Scheme</span>
              <strong>{redress}</strong>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#64748B]">Company number</span>
              <strong>{profile.companyNumber || profile.registrationNumber || 'Not set'}</strong>
            </div>
          </div>
        )}

        {tab === 'signed' && (
          <AgentEmptyPanel
            title="No signed agreements yet"
            description="Signed rental agreements and sale summaries will appear here once contracts are completed."
          />
        )}
      </div>
    </div>
  );
}

export default AgentFilesPage;
