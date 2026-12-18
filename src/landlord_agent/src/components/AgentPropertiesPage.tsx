import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  Building2,
  PoundSterling,
  AlertTriangle,
  BedDouble,
  Bath,
  User,
  Pencil,
} from 'lucide-react';
import type { Property } from '../App';
import { isPropertyArchived } from '../utils/portfolioStats';
import '../styles/propertiesPage.css';
import '../styles/agentPageShell.css';

type FilterId =
  | 'all'
  | 'rent'
  | 'sale'
  | 'occupied'
  | 'vacant'
  | 'sale_agreed'
  | 'safety_attention';

type ViewMode = 'grid' | 'table';

interface AgentPropertiesPageProps {
  properties: Property[];
  isPortfolioLoading?: boolean;
  onAddProperty: () => void;
  onViewProperty: (property: Property) => void;
  onEditProperty: (property: Property) => void;
}

function formatGBP(amount: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function listingKindOf(p: Property): 'rent' | 'sale' {
  const kind = String((p as any).listingKind || (p as any).propertyUse || 'rent').toLowerCase();
  return kind.includes('sale') || kind.includes('sell') ? 'sale' : 'rent';
}

function occupancyOf(p: Property): 'occupied' | 'vacant' {
  return String(p.status || '').toLowerCase() === 'occupied' ? 'occupied' : 'vacant';
}

function priceOf(p: Property): number {
  return Number((p as any).canonicalPrice ?? p.rent ?? (p as any).price ?? (p as any).rentAmount ?? 0) || 0;
}

function coverOf(p: Property): string | undefined {
  const photos = p.photos || [];
  const cover = photos.find((ph) => ph.isCover) || photos[0];
  return cover?.url || (p as any).coverImage || undefined;
}

function ownerNameOf(p: Property): string {
  return (
    (p as any).landlordName ||
    (p as any).ownerName ||
    (p as any).landlordEmail ||
    (p as any).ownerEmail ||
    '—'
  );
}

function compareExpiry(expiryDate: unknown, warningWindowDays = 30) {
  if (expiryDate === undefined || expiryDate === null || expiryDate === '') {
    return { status: 'valid' as const, plainLabel: 'Up to Date' };
  }
  const parsed = expiryDate instanceof Date ? expiryDate : new Date(String(expiryDate));
  if (Number.isNaN(parsed.getTime())) {
    return { status: 'valid' as const, plainLabel: 'Up to Date' };
  }
  const MS_PER_DAY = 86400000;
  const expiryUtcDay = Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
  const ref = new Date();
  const todayUtcDay = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  const daysRemaining = Math.round((expiryUtcDay - todayUtcDay) / MS_PER_DAY);
  if (daysRemaining < 0) {
    return { status: 'expired' as const, plainLabel: 'Expired - Needs Renewal' };
  }
  if (daysRemaining <= warningWindowDays) {
    return { status: 'expiring-soon' as const, plainLabel: 'Expiring Soon' };
  }
  return { status: 'valid' as const, plainLabel: 'Up to Date' };
}

function safetyOf(p: Property) {
  const docs = p.documents || [];
  const gasDoc = docs.find((d) => /gas/i.test(String(d.type || d.name || '')));
  const elecDoc = docs.find((d) => /eicr|electrical/i.test(String(d.type || d.name || '')));
  const gas = compareExpiry((p as any).gasSafetyExpiry ?? gasDoc?.expiryDate);
  const elec = compareExpiry((p as any).electricalReportExpiry ?? elecDoc?.expiryDate);
  const rank = { valid: 0, 'expiring-soon': 1, expired: 2 } as const;
  return rank[gas.status] >= rank[elec.status] ? gas : elec;
}

function safetyBadgeClass(status: string): string {
  if (status === 'expired') return 'bg-rose-50 text-rose-700';
  if (status === 'expiring-soon') return 'bg-amber-50 text-amber-800';
  return 'bg-emerald-50 text-emerald-700';
}

/**
 * Agent Properties — visual parity with agent-dashboard-html/03-properties.html,
 * backed by live /agents/properties data (no template seed).
 */
export function AgentPropertiesPage({
  properties,
  isPortfolioLoading = false,
  onAddProperty,
  onViewProperty,
  onEditProperty,
}: AgentPropertiesPageProps) {
  const [filter, setFilter] = useState<FilterId>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const active = useMemo(
    () => properties.filter((p) => !isPropertyArchived(p)),
    [properties],
  );

  const kpis = useMemo(() => {
    const rentals = active.filter((p) => listingKindOf(p) === 'rent');
    const occupiedRentals = rentals.filter((p) => occupancyOf(p) === 'occupied').length;
    const occupancyPct = rentals.length ? Math.round((occupiedRentals / rentals.length) * 100) : 0;
    const averageRent = rentals.length
      ? Math.round(rentals.reduce((sum, p) => sum + priceOf(p), 0) / rentals.length)
      : 0;
    const saleCount = active.filter((p) => listingKindOf(p) === 'sale').length;
    const safetyCount = active.filter((p) => safetyOf(p).status !== 'valid').length;
    return { occupancyPct, occupiedRentals, rentalsCount: rentals.length, averageRent, saleCount, safetyCount };
  }, [active]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return active.filter((p) => {
      const kind = listingKindOf(p);
      const occ = occupancyOf(p);
      const safety = safetyOf(p);
      if (filter === 'rent' && kind !== 'rent') return false;
      if (filter === 'sale' && kind !== 'sale') return false;
      if (filter === 'occupied' && occ !== 'occupied') return false;
      if (filter === 'vacant' && occ !== 'vacant') return false;
      if (filter === 'sale_agreed' && String((p as any).saleStatus || '') !== 'Sale Agreed') return false;
      if (filter === 'safety_attention' && safety.status === 'valid') return false;
      if (!q) return true;
      return (
        (p.address || '').toLowerCase().includes(q) ||
        ownerNameOf(p).toLowerCase().includes(q) ||
        String((p as any).postcode || '').toLowerCase().includes(q)
      );
    });
  }, [active, filter, search]);

  const pills: { id: FilterId; label: string }[] = [
    { id: 'all', label: `All (${active.length})` },
    { id: 'rent', label: 'To Rent' },
    { id: 'sale', label: 'For Sale' },
    { id: 'occupied', label: 'Lived In' },
    { id: 'vacant', label: 'Empty' },
    { id: 'sale_agreed', label: 'Sale Agreed' },
    { id: 'safety_attention', label: 'Safety Attention' },
  ];

  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        <div className="agent-page-inset agent-page-inset--header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0">
              Properties
            </h1>
            <p className="font-nunito-sans text-xs sm:text-sm text-[#64748B] mt-0.5 mb-0">
              Occupancy on this page decides whether a viewing needs a 24-hour written notice.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onAddProperty}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Property
            </button>
          </div>
        </div>
      </header>

      {/* Match HTML: shell zeros landlord page padding; inset from .agent-page-inset (not missing Tailwind utils). */}
      <div className="ll-props agent-page-shell">
        <div className="agent-page-inset">
          <div className="ll-props-body space-y-5">
        {isPortfolioLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-28 rounded-2xl border border-slate-200 bg-white skeleton-box" />
            ))}
          </div>
        ) : active.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 sm:p-14 text-center shadow-sm">
            <Building2 className="w-12 h-12 text-[#136C9E] mx-auto mb-4" />
            <h2 className="font-archivo text-xl font-bold text-[#1E293B] m-0">No properties yet</h2>
            <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto m-0">
              Add your first home to start lettings or sales. Occupancy here drives viewing notice rules.
            </p>
            <button
              type="button"
              onClick={onAddProperty}
              className="mt-6 min-h-[44px] px-5 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add Property
            </button>
          </div>
        ) : (
          <>
            <section className="ll-props-kpi-grid">
              <article className="ll-props-kpi">
                <div className="ll-props-kpi-top">
                  <span className="ll-props-kpi-label">Lettings occupancy</span>
                  <div className="ll-props-kpi-icon green">
                    <Building2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="ll-props-kpi-value">{kpis.occupancyPct}%</div>
                <div className="ll-props-sub">
                  {kpis.occupiedRentals} of {kpis.rentalsCount} rentals lived in
                </div>
              </article>
              <article className="ll-props-kpi">
                <div className="ll-props-kpi-top">
                  <span className="ll-props-kpi-label">Average rent</span>
                  <div className="ll-props-kpi-icon blue">
                    <PoundSterling className="w-4 h-4" />
                  </div>
                </div>
                <div className="ll-props-kpi-value">{formatGBP(kpis.averageRent)}</div>
                <div className="ll-props-sub">Across homes to rent</div>
              </article>
              <article className="ll-props-kpi">
                <div className="ll-props-kpi-top">
                  <span className="ll-props-kpi-label">For sale</span>
                  <div className="ll-props-kpi-icon blue">
                    <Building2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="ll-props-kpi-value">{kpis.saleCount}</div>
                <div className="ll-props-sub">Instructions on the sales book</div>
              </article>
              <article className="ll-props-kpi">
                <div className="ll-props-kpi-top">
                  <span className="ll-props-kpi-label">Safety renewal</span>
                  <div className="ll-props-kpi-icon rose">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                </div>
                <div className="ll-props-kpi-value">{kpis.safetyCount}</div>
                <div className="ll-props-sub">Gas or electrical checks due</div>
              </article>
            </section>

            <div className="ll-props-toolbar">
              <div className="ll-props-tabs">
                {pills.map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilter(pill.id)}
                    className={`ll-props-tab${filter === pill.id ? ' active' : ''}`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
              <div className="ll-props-toolbar-right">
                <div className="ll-props-search">
                  <Search className="w-4 h-4 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search address or owner"
                    aria-label="Search address or owner"
                  />
                </div>
                <div className="ll-props-view-switch">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`ll-props-view-btn${viewMode === 'grid' ? ' active' : ''}`}
                  >
                    <LayoutGrid className="w-4 h-4" /> Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`ll-props-view-btn${viewMode === 'table' ? ' active' : ''}`}
                  >
                    <List className="w-4 h-4" /> Table
                  </button>
                </div>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B]">
                No properties match your filters.
              </div>
            ) : viewMode === 'grid' ? (
              <div className="ll-props-grid">
                {filtered.map((prop) => {
                  const kind = listingKindOf(prop);
                  const livedIn = occupancyOf(prop) === 'occupied';
                  const street = (prop.address.split(',')[0] || prop.address).trim();
                  const cover = coverOf(prop);
                  const owner = ownerNameOf(prop);
                  return (
                    <article
                      key={prop.id}
                      className="ll-props-card"
                      style={{ cursor: 'pointer' }}
                      onClick={() => onViewProperty(prop)}
                    >
                      <div className="ll-props-card-img">
                        {cover ? (
                          <img src={cover} alt={prop.address} />
                        ) : (
                          <div className="ll-props-card-img-empty">
                            <Building2 className="w-8 h-8" />
                          </div>
                        )}
                        <div
                          className="ll-props-badge"
                          style={{
                            background: kind === 'sale' ? '#0C3A5E' : '#136C9E',
                            color: '#fff',
                          }}
                        >
                          {kind === 'sale' ? 'For Sale' : 'To Rent'}
                        </div>
                        {!livedIn ? <div className="ll-props-vacant-overlay">Empty</div> : null}
                      </div>
                      <div className="ll-props-card-body">
                        <div className="ll-props-card-price-row">
                          <div className="ll-props-card-price">
                            {formatGBP(priceOf(prop))}{' '}
                            <span>{kind === 'rent' ? '/ month' : 'guide'}</span>
                          </div>
                          {(prop as any).saleStatus && kind === 'sale' ? (
                            <span className="ll-props-card-time">{(prop as any).saleStatus}</span>
                          ) : null}
                        </div>
                        <div className="ll-props-card-name">{street}</div>
                        <div className="ll-props-card-addr">{prop.address}</div>
                        <div className="ll-props-card-specs">
                          <span>
                            <BedDouble className="w-3.5 h-3.5 inline" /> {prop.bedrooms || 0} Bedrooms
                          </span>
                          <span>
                            <Bath className="w-3.5 h-3.5 inline" /> {prop.bathrooms || 0}{' '}
                            {(prop.bathrooms || 0) === 1 ? 'Bath' : 'Baths'}
                          </span>
                        </div>
                        <div className="ll-props-card-tags">
                          <span className="ll-props-tag">{prop.type || 'Home'}</span>
                        </div>
                        <div className={`ll-props-tenant-box ${livedIn ? 'occupied' : 'vacant'}`}>
                          <div className="ll-props-tenant-label">
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: 99,
                                background: livedIn ? '#10b981' : '#94a3b8',
                                display: 'inline-block',
                              }}
                            />
                            {livedIn ? 'Lived in' : 'Empty'}
                          </div>
                          <div className="ll-props-tenant-name">
                            <User className="w-3.5 h-3.5 inline" /> {livedIn ? 'Current resident' : 'No current resident'}
                          </div>
                          <div className="ll-props-tenant-dates">
                            <span>Owner: {owner}</span>
                          </div>
                        </div>
                        <div
                          className="ll-props-card-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="ll-props-card-view"
                            onClick={() => onViewProperty(prop)}
                          >
                            View Details
                          </button>
                          <button
                            type="button"
                            className="ll-props-icon-btn"
                            title="Edit"
                            aria-label={`Edit ${prop.address}`}
                            onClick={() => onEditProperty(prop)}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#64748B] font-archivo">
                        <th className="py-3.5 px-4">Property</th>
                        <th className="py-3.5 px-4">Track</th>
                        <th className="py-3.5 px-4">Owner</th>
                        <th className="py-3.5 px-4">Canonical Price</th>
                        <th className="py-3.5 px-4">Occupancy</th>
                        <th className="py-3.5 px-4">Safety Status</th>
                        <th className="py-3.5 px-4 text-right">Edit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-sm">
                      {filtered.map((prop) => {
                        const kind = listingKindOf(prop);
                        const occ = occupancyOf(prop);
                        const safety = safetyOf(prop);
                        return (
                          <tr
                            key={prop.id}
                            className="hover:bg-[#F8FAFC] cursor-pointer"
                            onClick={() => onViewProperty(prop)}
                          >
                            <td className="py-3.5 px-4 font-semibold text-[#1E293B]">{prop.address}</td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                  kind === 'sale'
                                    ? 'bg-orange-50 text-[#DC5F12]'
                                    : 'bg-[#E8F3F8] text-[#136C9E]'
                                }`}
                              >
                                {kind === 'sale' ? 'For Sale' : 'To Rent'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-[#475569]">{ownerNameOf(prop)}</td>
                            <td className="py-3.5 px-4 font-archivo font-bold text-[#14385C]">
                              {formatGBP(priceOf(prop))}
                              {kind === 'rent' ? ' / mo' : ''}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                  occ === 'occupied'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {occ === 'occupied' ? 'Currently Lived In' : 'Empty'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-semibold ${safetyBadgeClass(
                                  safety.status,
                                )}`}
                              >
                                {safety.plainLabel}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => onEditProperty(prop)}
                                className="min-h-[36px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#1E293B]"
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="md:hidden divide-y divide-[#E2E8F0]">
                  {filtered.map((prop) => {
                    const kind = listingKindOf(prop);
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => onViewProperty(prop)}
                        className="w-full p-4 text-left min-h-[44px]"
                      >
                        <span className="text-xs font-bold text-[#136C9E]">
                          {kind === 'sale' ? 'For Sale' : 'To Rent'} · {formatGBP(priceOf(prop))}
                          {kind === 'rent' ? '/mo' : ''}
                        </span>
                        <div className="font-archivo text-sm font-bold text-[#1E293B] truncate">
                          {prop.address}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AgentPropertiesPage;
