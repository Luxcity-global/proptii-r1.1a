import React, { useMemo } from 'react';
import { Plus, Kanban, Building2 } from 'lucide-react';
import type { Property } from '../App';
import { isPropertyArchived } from '../utils/portfolioStats';

interface AgentOffersPageProps {
  properties: Property[];
  onOpenPipeline: () => void;
  onOpenProperties: () => void;
}

/**
 * Offers & Sales screen — shell matches agent-dashboard-html/07-offers.html.
 * Lists sale-oriented stock as the offer pack surface until a dedicated offers API lands.
 */
export function AgentOffersPage({
  properties,
  onOpenPipeline,
  onOpenProperties,
}: AgentOffersPageProps) {
  const saleCandidates = useMemo(
    () =>
      properties.filter((p) => {
        if (isPropertyArchived(p)) return false;
        const kind = String((p as any).listingKind || (p as any).propertyUse || '').toLowerCase();
        return kind.includes('sale') || kind.includes('sell');
      }),
    [properties],
  );

  return (
    <div className="w-full font-nunito-sans">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        <div className="agent-page-inset agent-page-inset--header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0">
              Offers &amp; Sales
            </h1>
            <p className="font-nunito-sans text-xs text-[#136C9E] mt-1.5 mb-0 line-clamp-2 max-w-xl">
              Seller decisions happen with the landlord. Your branch keeps the offer pack and issues the Sale Agreed Summary.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPipeline}
              className="min-h-[44px] px-4 py-2 rounded-full border border-[#136C9E] bg-white hover:bg-[#E8F3F8] text-[#136C9E] font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <Kanban className="w-4 h-4" />
              Sales Pipeline
            </button>
            <button
              type="button"
              onClick={onOpenProperties}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Log Buyer Offer
            </button>
          </div>
        </div>
      </header>

      <div className="agent-page-inset space-y-5">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: 'Open offers', value: 0 },
            { label: 'Awaiting seller', value: 0 },
            { label: 'Sale stock', value: saleCandidates.length },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{card.label}</div>
              <div className="font-archivo text-2xl font-bold text-[#1E293B] mt-1 tabular-nums">{card.value}</div>
            </div>
          ))}
        </section>

        <section className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <h2 className="font-archivo text-base font-bold text-[#1E293B] m-0">Offer pack</h2>
            <button
              type="button"
              onClick={onOpenProperties}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#136C9E] hover:underline"
            >
              <Building2 className="w-3.5 h-3.5" />
              Properties
            </button>
          </div>

          {saleCandidates.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-archivo text-sm font-semibold text-[#1E293B] m-0">No buyer offers logged yet</p>
              <p className="text-xs text-[#64748B] mt-2 max-w-md mx-auto">
                When you mark stock for sale and log an offer, it will appear here with ID &amp; funds checks.
              </p>
              <button
                type="button"
                onClick={onOpenProperties}
                className="mt-5 min-h-[44px] px-5 rounded-full bg-[#DC5F12] text-white font-archivo text-sm font-semibold"
              >
                Open properties
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2F6]">
              {saleCandidates.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={onOpenProperties}
                    className="w-full text-left px-4 sm:px-5 py-4 hover:bg-[#F8FAFC] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                        {p.address || 'Untitled property'}
                      </div>
                      <div className="text-xs text-[#64748B] mt-0.5">Ready for offer pack</div>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#E8F3F8] text-[#136C9E]">
                      For sale
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export default AgentOffersPage;
