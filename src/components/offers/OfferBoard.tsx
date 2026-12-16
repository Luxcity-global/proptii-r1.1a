import React from 'react';
import { LayoutGrid, List, MessageSquare, Search } from 'lucide-react';
import { pipelineStageColor } from '../../services/agentPrototypeStore';

export const SALE_OFFER_STAGES = [
  'Offer Logged',
  'Buyer ID & Proof of Funds',
  'Seller Decision',
  'Sale Agreed & Lawyers',
];

export const LETTING_OFFER_STAGES = [
  'Application & Offer',
  '5-Part Passport Check',
  'Agreement & Safety Gate',
  'Move-In Ready / Let',
];

export interface OfferBoardAction {
  label: string;
  onClick: () => void;
  tone?: 'primary' | 'quiet';
}

export type OfferStatusTone = 'progress' | 'waiting' | 'counter' | 'declined' | 'done';

export interface OfferBoardItem {
  id: string;
  track: 'sales' | 'lettings';
  address: string;
  image?: string;
  priceLabel: string;
  price: string;
  askingLabel?: string;
  priceNote?: string;
  offeredOn?: string;
  personName: string;
  personDetail: string;
  handoff?: string;
  messagePreview?: string;
  stages: string[];
  stageIndex: number;
  completed: boolean;
  /** False when the decision is closed and nobody still has to act. */
  open?: boolean;
  statusLabel?: string;
  statusTone?: OfferStatusTone;
  actions?: OfferBoardAction[];
  onMessage?: () => void;
  messageUnread?: boolean;
}

const AVATAR = ['#EEF2FF|#4F46E5', '#FCE7F3|#DB2777', '#FEF3C7|#B45309', '#D1FAE5|#047857', '#E0F2FE|#0369A1'];

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || 'C';
}

function stageOf(item: OfferBoardItem) {
  return item.stages[Math.min(item.stageIndex, item.stages.length - 1)] || item.stages[0];
}

function fillOf(item: OfferBoardItem) {
  return item.stages.length ? ((item.stageIndex + 1) / item.stages.length) * 100 : 0;
}

function barOf(item: OfferBoardItem) {
  return pipelineStageColor(stageOf(item));
}

function statusOf(item: OfferBoardItem): { label: string; tone: OfferStatusTone } {
  if (item.statusLabel && item.statusTone) return { label: item.statusLabel, tone: item.statusTone };
  if (item.completed) return { label: 'Completed', tone: 'done' };
  return { label: 'In progress', tone: 'progress' };
}

const STATUS_CLASS: Record<OfferStatusTone, string> = {
  progress: 'bg-[#FFF7ED] text-[#C2410C]',
  waiting: 'bg-[#E8F3F8] text-[#136C9E]',
  counter: 'bg-[#FFF7ED] text-[#9A3412]',
  declined: 'bg-[#FEF2F2] text-[#B91C1C]',
  done: 'bg-[#ECFDF3] text-[#15803D]',
};

const STATUS_DOT: Record<OfferStatusTone, string> = {
  progress: 'bg-[#F59E0B]',
  waiting: 'bg-[#136C9E]',
  counter: 'bg-[#EA580C]',
  declined: 'bg-[#DC2626]',
  done: 'bg-[#16A34A]',
};

function trackSections(items: OfferBoardItem[]) {
  const byAddress = (a: OfferBoardItem, b: OfferBoardItem) => a.address.localeCompare(b.address) || a.personName.localeCompare(b.personName);
  const sales = items.filter((item) => item.track === 'sales').sort(byAddress);
  const lettings = items.filter((item) => item.track === 'lettings').sort(byAddress);
  return [
    sales.length ? { title: 'Sales', items: sales } : null,
    lettings.length ? { title: 'Lettings', items: lettings } : null,
  ].filter((section): section is { title: string; items: OfferBoardItem[] } => Boolean(section));
}

function StatusPill({ item }: { item: OfferBoardItem }) {
  const status = statusOf(item);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-archivo font-semibold ${STATUS_CLASS[status.tone]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[status.tone]}`} />
      {status.label}
    </span>
  );
}

function MessageIcon({ item }: { item: OfferBoardItem }) {
  if (!item.onMessage) return null;
  return (
    <button
      type="button"
      onClick={item.onMessage}
      aria-label="Message about this offer"
      title="Message about this offer"
      className="relative w-9 h-9 rounded-lg border border-[#E2E8F0] text-[#136C9E] inline-flex items-center justify-center bg-white"
    >
      <MessageSquare className="w-4 h-4" />
      {item.messageUnread && <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#DC5F12]" />}
    </button>
  );
}

const OfferBoardTable: React.FC<{ items: OfferBoardItem[] }> = ({ items }) => (
  <div className="bg-white rounded-2xl border border-[#E6EBF2] overflow-x-auto">
    <table className="w-full min-w-[860px] border-collapse text-left">
      <thead>
        <tr className="bg-[#F8FAFC] border-b border-[#E6EBF2]">
          {['Property', 'Price', 'Person', 'Status', 'Stage', 'Actions'].map((heading) => (
            <th key={heading} className="px-4 py-3 text-xs font-archivo font-semibold text-[#64748B] whitespace-nowrap">
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const [bg, fg] = AVATAR[item.personName.length % AVATAR.length].split('|');
          return (
            <tr key={item.id} className="border-b border-[#EEF2F6] last:border-b-0 align-middle">
              <td className="px-4 py-3">
                <div className="font-archivo text-sm font-semibold text-[#0F172A]">{item.address}</div>
                <div className="mt-1 text-[10px] font-archivo font-bold tracking-[0.08em] text-[#94A3B8]">
                  {item.track === 'sales' ? 'SALES' : 'LETTINGS'}
                </div>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <div className="text-[10px] font-archivo font-bold tracking-[0.08em] uppercase text-[#94A3B8]">{item.priceLabel}</div>
                <div className="font-archivo text-sm font-bold text-[#136C9E]">{item.price}</div>
                {item.priceNote && <div className="font-nunito-sans text-[11px] text-[#475569]">{item.priceNote}</div>}
                {item.askingLabel && <div className="font-nunito-sans text-[11px] text-[#94A3B8]">{item.askingLabel}</div>}
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-[180px]">
                  <span className="w-8 h-8 rounded-full text-[11px] font-archivo font-bold inline-flex items-center justify-center shrink-0" style={{ background: bg, color: fg }}>
                    {initials(item.personName)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-archivo font-semibold text-[#1E293B] truncate">{item.personName}</span>
                    <span className="block font-nunito-sans text-[11px] text-[#94A3B8] truncate">{item.personDetail}</span>
                  </span>
                </div>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <StatusPill item={item} />
                {item.handoff && <div className="mt-1 max-w-[220px] font-nunito-sans text-[11px] text-[#475569] whitespace-normal">{item.handoff}</div>}
              </td>
              <td className="px-4 py-3 min-w-[180px]">
                <div className="font-archivo text-xs font-semibold mb-1.5" style={{ color: barOf(item) }}>{stageOf(item)}</div>
                <div className="h-1.5 rounded-full bg-[#EEF2F6] overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${fillOf(item)}%`, background: barOf(item) }} />
                </div>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <MessageIcon item={item} />
                  {(item.actions || []).map((action) => (
                    <button
                      key={action.label}
                      type="button"
                      onClick={action.onClick}
                      className={`h-9 px-3 rounded-lg text-xs font-archivo font-semibold whitespace-nowrap ${action.tone === 'quiet' ? 'border border-[#E2E8F0] text-[#334155]' : 'bg-[#136C9E] text-white'}`}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

export const OfferBoardCard: React.FC<{ item: OfferBoardItem }> = ({ item }) => {
  const stage = stageOf(item);
  const fill = fillOf(item);
  const [bg, fg] = AVATAR[item.personName.length % AVATAR.length].split('|');
  const bar = barOf(item);

  return (
    <article className="bg-white rounded-2xl border border-[#E6EBF2] shadow-[0_8px_24px_rgba(15,23,42,0.04)] flex flex-col">
      <div className="p-3 pb-0">
        <div className="relative aspect-[3/2] overflow-hidden rounded-xl bg-[#D9DEE7]">
          {item.image && <img src={item.image} alt="" className="w-full h-full object-cover" />}
          <span className="absolute top-3 left-3 px-2 py-1 rounded-md bg-white/95 text-[10px] font-archivo font-bold tracking-[0.08em] text-[#64748B]">
            {item.track === 'sales' ? 'SALES' : 'LETTINGS'}
          </span>
          <span className="absolute top-3 right-3">
            <StatusPill item={item} />
          </span>
        </div>
      </div>
      <div className="p-3 flex flex-col gap-3 flex-1">
        <h3 className="font-archivo text-[15px] font-bold text-[#0F172A] leading-snug">{item.address}</h3>
        <div>
          <div className="flex items-end justify-between gap-3">
            <span className="font-archivo text-[10px] font-bold tracking-[0.08em] uppercase text-[#94A3B8]">{item.priceLabel}</span>
            <span className="font-archivo text-[15px] font-bold text-[#136C9E]">{item.price}</span>
          </div>
          {(item.askingLabel || item.priceNote) && (
            <div className="mt-1 flex items-baseline justify-between gap-3 text-[11px]">
              <span className="font-nunito-sans text-[#64748B]">{item.askingLabel}</span>
              <span className="font-archivo font-semibold text-[#334155] text-right">{item.priceNote}</span>
            </div>
          )}
          {item.offeredOn && <div className="mt-1 font-nunito-sans text-[11px] text-[#94A3B8]">Offered {item.offeredOn}</div>}
        </div>
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full text-[11px] font-archivo font-bold inline-flex items-center justify-center shrink-0" style={{ background: bg, color: fg }}>
            {initials(item.personName)}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-archivo font-semibold text-[#1E293B] truncate">{item.personName}</span>
            <span className="block font-nunito-sans text-[11px] text-[#94A3B8] truncate">{item.personDetail}</span>
          </span>
        </div>
        <div className="mt-auto pt-1">
          <div className="flex items-center justify-between gap-3 text-[11px] mb-1.5">
            <span className="font-nunito-sans text-[#64748B] font-medium">Stage {item.stageIndex + 1} of {item.stages.length}</span>
            <span className="font-archivo font-semibold text-right" style={{ color: bar }}>{stage}</span>
          </div>
          <div className="h-1.5 rounded-full bg-[#EEF2F6] overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${fill}%`, background: bar }} />
          </div>
        </div>
        {item.handoff && (
          <p className="m-0 rounded-lg bg-[#F8FAFC] border border-[#E6EBF2] px-3 py-2 text-xs font-nunito-sans text-[#334155] leading-snug">{item.handoff}</p>
        )}
        {item.messagePreview && (
          <p className="m-0 font-nunito-sans text-[11px] text-[#64748B] truncate">{item.messagePreview}</p>
        )}
        {(item.onMessage || (item.actions && item.actions.length > 0)) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <MessageIcon item={item} />
            {(item.actions || []).map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className={`h-9 px-3 rounded-lg text-xs font-archivo font-semibold ${action.tone === 'quiet' ? 'border border-[#E2E8F0] text-[#334155]' : 'bg-[#136C9E] text-white'}`}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  );
};

export const OfferBoard: React.FC<{
  items: OfferBoardItem[];
  filter: 'all' | 'progress' | 'completed';
  onFilter: (filter: 'all' | 'progress' | 'completed') => void;
  search: string;
  onSearch: (value: string) => void;
  layout: 'grid' | 'list';
  onLayout: (layout: 'grid' | 'list') => void;
}> = ({ items, filter, onFilter, search, onSearch, layout, onLayout }) => {
  const [track, setTrack] = React.useState<'all' | 'sales' | 'lettings'>('all');
  const visible = track === 'all' ? items : items.filter((item) => item.track === track);
  const salesCount = items.filter((item) => item.track === 'sales').length;
  const lettingsCount = items.filter((item) => item.track === 'lettings').length;

  return (
  <div className="space-y-4 font-nunito-sans">
    <div className="bg-white rounded-2xl border border-[#E6EBF2] p-3 flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="inline-flex flex-wrap p-1 bg-[#F1F5F9] rounded-xl">
        {([
          ['all', `All (${items.length})`],
          ['sales', `Sales (${salesCount})`],
          ['lettings', `Lettings (${lettingsCount})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTrack(id)}
            className={`h-9 px-3.5 rounded-lg text-sm font-archivo font-semibold ${track === id ? 'bg-[#136C9E] text-white' : 'text-[#475569]'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 lg:w-64">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search address or name"
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E2E8F0] text-sm font-nunito-sans"
          />
        </div>
        <div className="inline-flex border border-[#E2E8F0] rounded-xl p-1">
          <button type="button" aria-label="Grid" onClick={() => onLayout('grid')} className={`w-9 h-9 rounded-lg inline-flex items-center justify-center ${layout === 'grid' ? 'bg-[#F1F5F9] text-[#0F172A]' : 'text-[#94A3B8]'}`}>
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button type="button" aria-label="Table" onClick={() => onLayout('list')} className={`w-9 h-9 rounded-lg inline-flex items-center justify-center ${layout === 'list' ? 'bg-[#F1F5F9] text-[#0F172A]' : 'text-[#94A3B8]'}`}>
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {([
        ['all', 'All offers'],
        ['progress', 'In progress'],
        ['completed', 'Completed'],
      ] as const).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onFilter(id)}
          className={`h-8 px-4 rounded-full border-[1.5px] border-[#DC5F12] font-archivo text-xs text-[#DC5F12] ${filter === id ? 'bg-[#FFF4EC] font-bold' : 'bg-white font-semibold hover:bg-[#FFF4EC]'}`}
        >
          {label}
        </button>
      ))}
    </div>
    {visible.length === 0 ? (
      <div className="bg-white rounded-2xl border border-dashed border-[#CBD5E1] p-10 text-center text-sm text-[#64748B]">
        Nothing in this view yet.
      </div>
    ) : (
      <div className="space-y-6">
        {trackSections(visible).map((section) => (
          <section key={section.title} className="space-y-3">
            <h2 className="font-archivo text-sm font-bold text-[#1E293B] m-0">{section.title}</h2>
            {layout === 'list' ? (
              <OfferBoardTable items={section.items} />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {section.items.map((item) => <OfferBoardCard key={item.id} item={item} />)}
              </div>
            )}
          </section>
        ))}
      </div>
    )}
  </div>
  );
};
