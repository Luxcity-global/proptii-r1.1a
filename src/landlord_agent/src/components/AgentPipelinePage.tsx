import React, { useMemo } from 'react';
import { Plus, CalendarDays, Building2 } from 'lucide-react';
import type { Property } from '../App';
import { isPropertyArchived } from '../utils/portfolioStats';

interface AgentPipelinePageProps {
  properties: Property[];
  onOpenViewings: () => void;
  onOpenProperties: () => void;
  onAddProperty: () => void;
}

const LETTING_STAGES = [
  { id: 'viewings', label: 'Viewings', color: '#EA580C' },
  { id: 'passport', label: 'Passport', color: '#0891B2' },
  { id: 'agreement', label: 'Agreement', color: '#DC2626' },
  { id: 'let', label: 'Let', color: '#16A34A' },
] as const;

const SALE_STAGES = [
  { id: 'id-funds', label: 'ID & Funds', color: '#DB2777' },
  { id: 'seller-review', label: 'Seller Review', color: '#CA8A04' },
  { id: 'sale-agreed', label: 'Sale Agreed', color: '#6D28D9' },
] as const;

/**
 * Agent lettings/sales pipeline board — shell matches agent-dashboard-html/02-pipeline.html.
 * Cards are composed from live portfolio stock (vacant/occupied) until a dedicated pipeline API lands.
 */
export function AgentPipelinePage({
  properties,
  onOpenViewings,
  onOpenProperties,
  onAddProperty,
}: AgentPipelinePageProps) {
  const active = useMemo(
    () => properties.filter((p) => !isPropertyArchived(p)),
    [properties],
  );

  const vacant = active.filter((p) => String(p.status || '').toLowerCase() === 'vacant');
  const occupied = active.filter((p) => String(p.status || '').toLowerCase() === 'occupied');

  return (
    <div className="w-full">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        <div className="agent-page-inset agent-page-inset--header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0">
              Lettings &amp; Sales <span className="text-[#136C9E]">Pipeline</span>
            </h1>
            <p className="font-nunito-sans text-xs text-[#136C9E] mt-1.5 mb-0 line-clamp-2 max-w-xl">
              Lettings follow the tenant journey. Sales follow the offer into completion, then back here for Sale Agreed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenViewings}
              className="min-h-[44px] px-4 py-2 rounded-full border border-[#136C9E] bg-white hover:bg-[#E8F3F8] text-[#136C9E] font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <CalendarDays className="w-4 h-4" />
              Open Viewings
            </button>
            <button
              type="button"
              onClick={onAddProperty}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Track New Progression
            </button>
          </div>
        </div>
      </header>

      <div className="agent-page-inset space-y-5">
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <div className="font-archivo text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                Rental book
              </div>
              <h2 className="font-archivo text-xl font-bold text-[#1E293B] m-0 mt-1">Lettings</h2>
            </div>
            <span className="font-archivo text-[11px] font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-[#E8F3F8] text-[#136C9E]">
              {active.length} homes
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {LETTING_STAGES.map((stage) => {
              const cards =
                stage.id === 'viewings'
                  ? vacant.slice(0, 6)
                  : stage.id === 'let'
                    ? occupied.slice(0, 6)
                    : [];
              return (
                <div key={stage.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 min-h-[180px]">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-archivo text-xs font-bold uppercase tracking-wide" style={{ color: stage.color }}>
                      {stage.label}
                    </span>
                    <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: stage.color }}>
                      {String(cards.length).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {cards.length === 0 ? (
                      <p className="text-xs text-[#94A3B8] py-6 text-center">No cards yet</p>
                    ) : (
                      cards.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={onOpenProperties}
                          className="w-full text-left rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 hover:border-[#136C9E]"
                        >
                          <div className="font-archivo text-xs font-semibold text-[#1E293B] truncate">
                            {p.address || 'Untitled property'}
                          </div>
                          <div className="text-[11px] text-[#64748B] mt-0.5">
                            {p.bedrooms != null ? `${p.bedrooms} bed` : '—'}
                            {p.rent != null ? ` · £${Number(p.rent).toLocaleString()}/mo` : ''}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <div className="font-archivo text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                Sales book
              </div>
              <h2 className="font-archivo text-xl font-bold text-[#1E293B] m-0 mt-1">Sales</h2>
            </div>
            <button
              type="button"
              onClick={onOpenProperties}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#136C9E] hover:underline"
            >
              <Building2 className="w-3.5 h-3.5" />
              Manage stock
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {SALE_STAGES.map((stage) => (
              <div key={stage.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 min-h-[160px]">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-archivo text-xs font-bold uppercase tracking-wide" style={{ color: stage.color }}>
                    {stage.label}
                  </span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: stage.color }}>
                    00
                  </span>
                </div>
                <p className="text-xs text-[#94A3B8] py-6 text-center">No sale cards yet</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default AgentPipelinePage;
