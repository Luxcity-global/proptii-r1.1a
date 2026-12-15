import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bath,
  BedSingle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  PoundSterling,
  Search,
  User,
} from 'lucide-react';
import {
  getPropertySafetyHealth,
  LETTINGS_PIPELINE_STAGES,
  SALES_PIPELINE_STAGES,
  useAgentPrototypeStore,
} from '../../services/agentPrototypeStore';
import type { AgentProperty } from '../../types/agentPortal';
import { AddAgentPropertyModal } from './AddAgentPropertyModal';
import { AgentPageHeader } from './AgentPageHeader';
import '../../landlord_agent/src/styles/propertiesPage.css';
import './agentPageShell.css';

type PropertyFilter =
  | 'all'
  | 'rent'
  | 'sale'
  | 'occupied'
  | 'vacant'
  | 'sale_agreed'
  | 'safety_attention';

interface AgentPropertiesViewProps {
  onOpenPipeline?: () => void;
  openAddInitially?: boolean;
}

export const AgentPropertiesView: React.FC<AgentPropertiesViewProps> = ({
  onOpenPipeline,
  openAddInitially = false,
}) => {
  const { state } = useAgentPrototypeStore();
  const [filter, setFilter] = useState<PropertyFilter>('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [isAddOpen, setIsAddOpen] = useState(openAddInitially);
  const [editingProperty, setEditingProperty] = useState<AgentProperty | null>(null);
  const [drawerPropertyId, setDrawerPropertyId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'details' | 'safety' | 'pipeline'>('details');
  const [expandedMobileIds, setExpandedMobileIds] = useState<Set<string>>(new Set());

  const ownerMap = useMemo(
    () => new Map(state.owners.map((o) => [o.id, o])),
    [state.owners],
  );
  const tenantMap = useMemo(
    () => new Map(state.tenants.map((t) => [t.id, t])),
    [state.tenants],
  );

  const filteredProperties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.properties.filter((p) => {
      const safety = getPropertySafetyHealth(p);
      if (filter === 'rent' && p.listingKind !== 'rent') return false;
      if (filter === 'sale' && p.listingKind !== 'sale') return false;
      if (filter === 'occupied' && p.occupancy !== 'occupied') return false;
      if (filter === 'vacant' && p.occupancy !== 'vacant') return false;
      if (filter === 'sale_agreed' && p.saleStatus !== 'Sale Agreed') return false;
      if (filter === 'safety_attention' && safety.status === 'valid') return false;
      if (!q) return true;
      const owner = ownerMap.get(p.ownerId);
      return (
        p.address.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        (owner?.name || '').toLowerCase().includes(q)
      );
    });
  }, [state.properties, filter, search, ownerMap]);

  const drawerProperty = useMemo(
    () => state.properties.find((p) => p.id === drawerPropertyId) || null,
    [state.properties, drawerPropertyId],
  );

  const rentals = state.properties.filter((p) => p.listingKind === 'rent');
  const occupiedRentals = rentals.filter((p) => p.occupancy === 'occupied').length;
  const occupancyPct = rentals.length ? Math.round((occupiedRentals / rentals.length) * 100) : 0;
  const averageRent = rentals.length
    ? Math.round(rentals.reduce((sum, p) => sum + p.canonicalPrice, 0) / rentals.length)
    : 0;
  const saleCount = state.properties.filter((p) => p.listingKind === 'sale').length;
  const safetyCount = state.properties.filter((p) => getPropertySafetyHealth(p).status !== 'valid').length;

  const toggleMobile = (id: string) => {
    setExpandedMobileIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="w-full font-nunito-sans">
      <AgentPageHeader
        title="Properties"
        subtitle="Occupancy on this page decides whether a viewing needs a 24-hour written notice."
        primaryAction={{
          label: 'Add Property',
          icon: <Plus className="w-4 h-4" />,
          onClick: () => {
            setEditingProperty(null);
            setIsAddOpen(true);
          },
        }}
      />
      <div className="ll-props agent-page-shell">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="ll-props-body">
        <section className="ll-props-kpi-grid">
          <article className="ll-props-kpi">
            <div className="ll-props-kpi-top">
              <span className="ll-props-kpi-label">Lettings occupancy</span>
              <div className="ll-props-kpi-icon green"><Building2 size={16} /></div>
            </div>
            <div className="ll-props-kpi-value">{occupancyPct}%</div>
            <div className="ll-props-sub">{occupiedRentals} of {rentals.length} rentals lived in</div>
          </article>
          <article className="ll-props-kpi">
            <div className="ll-props-kpi-top">
              <span className="ll-props-kpi-label">Average rent</span>
              <div className="ll-props-kpi-icon blue"><PoundSterling size={16} /></div>
            </div>
            <div className="ll-props-kpi-value">£{averageRent.toLocaleString()}</div>
            <div className="ll-props-sub">Across homes to rent</div>
          </article>
          <article className="ll-props-kpi">
            <div className="ll-props-kpi-top">
              <span className="ll-props-kpi-label">For sale</span>
              <div className="ll-props-kpi-icon blue"><Building2 size={16} /></div>
            </div>
            <div className="ll-props-kpi-value">{saleCount}</div>
            <div className="ll-props-sub">Instructions on the sales book</div>
          </article>
          <article className="ll-props-kpi">
            <div className="ll-props-kpi-top">
              <span className="ll-props-kpi-label">Safety renewal</span>
              <div className="ll-props-kpi-icon rose"><AlertTriangle size={16} /></div>
            </div>
            <div className="ll-props-kpi-value">{safetyCount}</div>
            <div className="ll-props-sub">Gas or electrical checks due</div>
          </article>
        </section>

      <div className="ll-props-toolbar">
        <div className="ll-props-tabs">
          {[
            { id: 'all' as const, label: `All (${state.properties.length})` },
            { id: 'rent' as const, label: 'To Rent' },
            { id: 'sale' as const, label: 'For Sale' },
            { id: 'occupied' as const, label: 'Lived In' },
            { id: 'vacant' as const, label: 'Empty' },
            { id: 'sale_agreed' as const, label: 'Sale Agreed' },
            { id: 'safety_attention' as const, label: 'Safety' },
          ].map((pill) => (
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
            <Search size={14} />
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
              <LayoutGrid size={14} /> Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`ll-props-view-btn${viewMode === 'table' ? ' active' : ''}`}
            >
              <List size={14} /> Table
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'grid' ? (
        <div className="ll-props-grid">
          {filteredProperties.map((prop) => {
            const owner = ownerMap.get(prop.ownerId);
            const tenant = prop.currentTenantId ? tenantMap.get(prop.currentTenantId) : null;
            const street = prop.address.split(',')[0]?.trim() || prop.address;
            const livedIn = prop.occupancy === 'occupied';
            return (
              <article key={prop.id} className="ll-props-card" onClick={() => setDrawerPropertyId(prop.id)}>
                <div className="ll-props-card-img">
                  {prop.coverImage ? (
                    <img src={prop.coverImage} alt={prop.address} />
                  ) : (
                    <div className="ll-props-card-img-empty">
                      <Building2 size={36} />
                    </div>
                  )}
                  <div
                    className="ll-props-badge"
                    style={{ background: prop.listingKind === 'sale' ? '#0C3A5E' : '#136C9E', color: '#fff' }}
                  >
                    {prop.listingKind === 'sale' ? 'For Sale' : 'To Rent'}
                  </div>
                  {!livedIn && <div className="ll-props-vacant-overlay">Empty</div>}
                </div>
                <div className="ll-props-card-body">
                  <div className="ll-props-card-price-row">
                    <div className="ll-props-card-price">
                      £{prop.canonicalPrice.toLocaleString()}{' '}
                      <span>{prop.listingKind === 'rent' ? '/ month' : 'guide'}</span>
                    </div>
                    {prop.saleStatus && prop.listingKind === 'sale' && (
                      <span className="ll-props-card-time">{prop.saleStatus}</span>
                    )}
                  </div>
                  <div className="ll-props-card-name">{street}</div>
                  <div className="ll-props-card-addr">{prop.address}</div>
                  <div className="ll-props-card-specs">
                    <span><BedSingle size={14} /> {prop.bedrooms} Bedrooms</span>
                    <span><Bath size={14} /> {prop.bathrooms} {prop.bathrooms === 1 ? 'Bath' : 'Baths'}</span>
                  </div>
                  <div className="ll-props-card-tags">
                    <span className="ll-props-tag">{prop.propertyType}</span>
                    {prop.ownershipType && <span className="ll-props-tag">{prop.ownershipType}</span>}
                  </div>
                  <div className={`ll-props-tenant-box ${livedIn ? 'occupied' : 'vacant'}`}>
                    <div className="ll-props-tenant-label">
                      <span style={{ width: 6, height: 6, borderRadius: 99, background: livedIn ? '#10b981' : '#94a3b8', display: 'inline-block' }} />
                      {livedIn ? 'Lived in' : 'Empty'}
                    </div>
                    <div className="ll-props-tenant-name">
                      <User size={14} />
                      {livedIn ? tenant?.name || owner?.name || 'Current resident' : owner?.name || 'No current resident'}
                    </div>
                    <div className="ll-props-tenant-dates">
                      <span>Owner: {owner?.name || '-'}</span>
                    </div>
                  </div>
                  <div className="ll-props-card-actions" onClick={(e) => e.stopPropagation()}>
                    <button type="button" className="ll-props-card-view" onClick={() => setDrawerPropertyId(prop.id)}>
                      View Details
                    </button>
                    <button
                      type="button"
                      className="ll-props-icon-btn"
                      title="Edit"
                      aria-label={`Edit ${prop.address}`}
                      onClick={() => {
                        setEditingProperty(prop);
                        setIsAddOpen(true);
                      }}
                    >
                      <Edit3 size={16} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Table View + Mobile Accordions */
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
                {filteredProperties.map((prop) => {
                  const owner = ownerMap.get(prop.ownerId);
                  const safety = getPropertySafetyHealth(prop);
                  return (
                    <tr
                      key={prop.id}
                      onClick={() => setDrawerPropertyId(prop.id)}
                      className="hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <td className="py-3.5 px-4 font-semibold text-[#1E293B]">
                        {prop.address}
                        {prop.ownershipType && (
                          <span className="block text-xs font-normal text-[#64748B]">
                            {prop.ownershipType}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            prop.listingKind === 'sale'
                              ? 'bg-orange-50 text-[#DC5F12]'
                              : 'bg-[#E8F3F8] text-[#136C9E]'
                          }`}
                        >
                          {prop.listingKind === 'sale' ? 'For Sale' : 'To Rent'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-[#475569]">{owner?.name || '-'}</td>
                      <td className="py-3.5 px-4 font-archivo font-bold text-[#14385C]">
                        £{prop.canonicalPrice.toLocaleString()}
                        {prop.listingKind === 'rent' ? ' / mo' : ''}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            prop.occupancy === 'occupied'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {prop.occupancy === 'occupied' ? 'Currently Lived In' : 'Empty'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            safety.status === 'expired'
                              ? 'bg-rose-50 text-rose-700'
                              : safety.status === 'expiring-soon'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {safety.plainLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProperty(prop);
                            setIsAddOpen(true);
                          }}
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
            {filteredProperties.map((prop) => {
              const owner = ownerMap.get(prop.ownerId);
              const safety = getPropertySafetyHealth(prop);
              const expanded = expandedMobileIds.has(prop.id);
              return (
                <div key={prop.id} className="p-4">
                  <button
                    type="button"
                    onClick={() => toggleMobile(prop.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[#136C9E]">
                        {prop.listingKind === 'sale' ? 'For Sale' : 'To Rent'} · £{prop.canonicalPrice.toLocaleString()}
                        {prop.listingKind === 'rent' ? '/mo' : ''}
                      </span>
                      <div className="font-archivo text-sm font-bold text-[#1E293B] truncate">
                        {prop.address}
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-[#E8F3F8] text-[#136C9E] inline-flex items-center justify-center shrink-0">
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>
                  {expanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[#64748B] block">Owner</span>
                          <strong className="text-[#1E293B]">{owner?.name || '-'}</strong>
                        </div>
                        <div>
                          <span className="text-[#64748B] block">Occupancy</span>
                          <strong className="text-[#1E293B]">
                            {prop.occupancy === 'occupied' ? 'Currently Lived In' : 'Empty'}
                          </strong>
                        </div>
                      </div>
                      <div className="text-[#475569]">Safety: {safety.plainLabel}</div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setDrawerPropertyId(prop.id)}
                          className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] font-semibold"
                        >
                          Summary
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProperty(prop);
                            setIsAddOpen(true);
                          }}
                          className="flex-1 min-h-[44px] rounded-xl bg-[#136C9E] text-white font-semibold"
                        >
                          Edit Property
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {drawerProperty && (
        <div
          className="fixed inset-0 z-[1200] bg-[#f8fafc] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Property details"
        >
          <div className="min-h-full">
            {(() => {
              const owner = ownerMap.get(drawerProperty.ownerId);
              const tenant = drawerProperty.currentTenantId
                ? tenantMap.get(drawerProperty.currentTenantId)
                : null;
              const safety = getPropertySafetyHealth(drawerProperty);
              const deal = state.pipelineDeals.find((d) => d.propertyId === drawerProperty.id);
              const dealStageLabel = deal
                ? (deal.track === 'lettings' ? LETTINGS_PIPELINE_STAGES : SALES_PIPELINE_STAGES).find(
                    (s) => s.id === deal.stage,
                  )?.label
                : null;

              const card = 'bg-white rounded-2xl border border-slate-200/80 shadow-[0_4px_14px_rgba(0,0,0,0.04)]';
              return (
                <>
                  <header className="bg-white border-b border-slate-200/80 sticky top-0 z-10">
                    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setDrawerPropertyId(null)}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748b]"
                      >
                        <ArrowLeft size={16} /> Properties
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProperty(drawerProperty);
                          setDrawerPropertyId(null);
                          setIsAddOpen(true);
                        }}
                        className="h-10 px-4 rounded-xl bg-[#DC5F12] text-white text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <Edit3 size={15} /> Edit
                      </button>
                    </div>
                  </header>
                  <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 space-y-5">
                    <div>
                      <h1 className="font-archivo text-[28px] font-bold text-slate-900 tracking-tight leading-none">
                        {drawerProperty.address.split(',')[0]}
                      </h1>
                      <p className="text-sm text-slate-500 mt-2">{drawerProperty.address}</p>
                    </div>
                    <div className="w-full rounded-2xl overflow-hidden bg-slate-100" style={{ height: 280 }}>
                      {drawerProperty.coverImage ? (
                        <img src={drawerProperty.coverImage} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <Building2 size={40} />
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 w-fit">
                      {([
                        ['details', 'Details'],
                        ['safety', 'Safety'],
                        ['pipeline', 'Pipeline'],
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setDetailTab(key)}
                          className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold ${
                            detailTab === key ? 'bg-white text-[#136C9E] shadow-sm' : 'text-slate-500'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {detailTab === 'details' && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className={`${card} px-5 py-5`}>
                          <p className="text-[11px] uppercase font-bold tracking-wider text-slate-400 mb-4 font-archivo">Basic information</p>
                          <ul className="space-y-3 text-[13px] text-slate-600">
                            <li className="flex items-center gap-2.5"><MapPin size={14} className="text-slate-400" /> {drawerProperty.address}</li>
                            <li className="flex items-center gap-2.5"><BedSingle size={14} className="text-slate-400" /> {drawerProperty.bedrooms} bedrooms</li>
                            <li className="flex items-center gap-2.5"><Bath size={14} className="text-slate-400" /> {drawerProperty.bathrooms} bathrooms</li>
                            <li className="flex items-center gap-2.5"><PoundSterling size={14} className="text-slate-400" /> £{drawerProperty.canonicalPrice.toLocaleString()} {drawerProperty.listingKind === 'rent' ? 'per month' : 'guide price'}</li>
                            <li className="flex items-center gap-2.5"><Building2 size={14} className="text-slate-400" /> {drawerProperty.propertyType}</li>
                          </ul>
                        </div>
                        <div className={`${card} px-5 py-5`}>
                          <p className="text-[11px] uppercase font-bold tracking-wider text-slate-400 mb-4 font-archivo">Owner and occupancy</p>
                          <ul className="space-y-3 text-[13px] text-slate-600">
                            <li className="flex items-center gap-2.5"><User size={14} className="text-slate-400" /> Owner: {owner?.name || '-'}</li>
                            <li>{drawerProperty.occupancy === 'occupied' ? 'Currently lived in. Viewings need 24-hour written notice.' : 'Empty. Viewings can be booked without a resident notice.'}</li>
                            {tenant && <li>Current resident: {tenant.name}</li>}
                            {drawerProperty.ownershipType && <li>{drawerProperty.ownershipType}</li>}
                            {drawerProperty.leaseYearsRemaining != null && <li>{drawerProperty.leaseYearsRemaining} years remaining on the lease</li>}
                            {drawerProperty.annualServiceCharge != null && <li>Service charge £{drawerProperty.annualServiceCharge.toLocaleString()} a year</li>}
                            {drawerProperty.councilTaxBand && <li>Council tax band {drawerProperty.councilTaxBand}</li>}
                          </ul>
                          {drawerProperty.keyFactsSummary && (
                            <p className="text-[13px] text-slate-600 mt-4 leading-relaxed">{drawerProperty.keyFactsSummary}</p>
                          )}
                        </div>
                      </div>
                    )}
                    {detailTab === 'safety' && (
                      <div className={`${card} px-5 py-5 space-y-3 text-[13px]`}>
                        <p className="text-[11px] uppercase font-bold tracking-wider text-slate-400 font-archivo">Safety and efficiency</p>
                        <div className="flex justify-between gap-3"><span className="text-slate-500">Annual gas safety check</span><strong>{safety.gasLabel}</strong></div>
                        <div className="flex justify-between gap-3"><span className="text-slate-500">Electrical safety report</span><strong>{safety.electricalLabel}</strong></div>
                        <div className="flex justify-between gap-3"><span className="text-slate-500">Energy rating</span><strong>{drawerProperty.energyRating ? `Band ${drawerProperty.energyRating}` : 'Not recorded'}</strong></div>
                        <p className={`text-sm font-semibold ${safety.status === 'valid' ? 'text-emerald-700' : 'text-rose-700'}`}>{safety.plainLabel}</p>
                      </div>
                    )}
                    {detailTab === 'pipeline' && (
                      <div className={`${card} px-5 py-5 flex items-center justify-between gap-3`}>
                        <div>
                          <p className="text-[11px] uppercase font-bold tracking-wider text-slate-400 font-archivo">Pipeline stage</p>
                          <p className="text-lg font-bold text-slate-900 mt-1">{dealStageLabel || 'Not on the pipeline yet'}</p>
                        </div>
                        {onOpenPipeline && dealStageLabel && (
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerPropertyId(null);
                              onOpenPipeline();
                            }}
                            className="h-10 px-4 rounded-xl bg-[#136C9E] text-white text-sm font-semibold"
                          >
                            Open pipeline
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      <AddAgentPropertyModal
        open={isAddOpen}
        initialProperty={editingProperty}
        onClose={() => {
          setIsAddOpen(false);
          setEditingProperty(null);
        }}
      />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentPropertiesView;
