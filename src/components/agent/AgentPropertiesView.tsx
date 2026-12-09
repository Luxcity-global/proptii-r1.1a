import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  KeyRound,
  LayoutGrid,
  List,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import {
  getPropertySafetyHealth,
  LETTINGS_PIPELINE_STAGES,
  SALES_PIPELINE_STAGES,
  useAgentPrototypeStore,
} from '../../services/agentPrototypeStore';
import type { AgentProperty } from '../../types/agentPortal';
import { AddAgentPropertyModal } from './AddAgentPropertyModal';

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

  const toggleMobile = (id: string) => {
    setExpandedMobileIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="w-full">
      <AgentPageHeader
        title="Agency"
        accent="Properties"
        subtitle="One canonical price and occupancy status per home across Lettings, Sales, Viewings, and Clients."
        tipKey="full_vs_long_lease_ownership"
        primaryAction={{
          label: 'Add Property',
          icon: <Plus className="w-4 h-4" />,
          onClick: () => {
            setEditingProperty(null);
            setIsAddOpen(true);
          },
        }}
      />
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">

      {/* Filters + Search + View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          {[
            { id: 'all' as const, label: `All Homes (${state.properties.length})` },
            { id: 'rent' as const, label: 'To Rent' },
            { id: 'sale' as const, label: 'For Sale' },
            { id: 'occupied' as const, label: 'Currently Lived In' },
            { id: 'vacant' as const, label: 'Empty' },
            { id: 'sale_agreed' as const, label: 'Sale Agreed' },
            { id: 'safety_attention' as const, label: 'Safety Renewal Needed' },
          ].map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-archivo font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#136C9E] border-[#136C9E] text-white'
                    : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-slate-50'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search address or owner..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-base md:text-sm text-[#1E293B]"
            />
          </div>
          <div className="inline-flex bg-white rounded-xl border border-[#E2E8F0] p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`min-w-[40px] min-h-[36px] rounded-lg inline-flex items-center justify-center ${
                viewMode === 'grid' ? 'bg-[#E8F3F8] text-[#136C9E]' : 'text-[#64748B]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`min-w-[40px] min-h-[36px] rounded-lg inline-flex items-center justify-center ${
                viewMode === 'table' ? 'bg-[#E8F3F8] text-[#136C9E]' : 'text-[#64748B]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Grid View */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProperties.map((prop) => {
            const owner = ownerMap.get(prop.ownerId);
            const safety = getPropertySafetyHealth(prop);
            const activeDeal = state.pipelineDeals.find((d) => d.propertyId === prop.id);
            return (
              <div
                key={prop.id}
                onClick={() => setDrawerPropertyId(prop.id)}
                className="bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#136C9E] shadow-sm overflow-hidden cursor-pointer flex flex-col transition-all"
              >
                <div className="relative h-44 bg-slate-100">
                  <img
                    src={prop.coverImage || '/assets/property-placeholder.jpg'}
                    alt={prop.address}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold shadow-sm ${
                        prop.listingKind === 'sale'
                          ? 'bg-[#DC5F12] text-white'
                          : 'bg-[#136C9E] text-white'
                      }`}
                    >
                      {prop.listingKind === 'sale' ? 'For Sale' : 'To Rent'}
                    </span>
                    {prop.saleStatus && prop.listingKind === 'sale' && (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-white/95 text-[#14385C] shadow-sm">
                        {prop.saleStatus}
                      </span>
                    )}
                  </div>
                  <div className="absolute top-3 right-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shadow-sm ${
                        prop.occupancy === 'occupied'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      <KeyRound className="w-3 h-3" />
                      {prop.occupancy === 'occupied' ? 'Currently Lived In' : 'Empty'}
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="font-archivo text-lg font-bold text-[#14385C]">
                      £{prop.canonicalPrice.toLocaleString()}
                      {prop.listingKind === 'rent' ? ' / month' : ' Guide Price'}
                    </div>
                    <h3 className="font-archivo text-base font-bold text-[#1E293B] mt-0.5">
                      {prop.address}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Owner: <strong className="text-[#334155]">{owner?.name || '—'}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1">
                      <BedDouble className="w-3.5 h-3.5 text-[#136C9E]" />
                      {prop.bedrooms} beds
                    </span>
                    <span>·</span>
                    <span>{prop.propertyType}</span>
                    {prop.ownershipType && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-[#14385C]">{prop.ownershipType}</span>
                      </>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        safety.status === 'expired'
                          ? 'bg-rose-50 text-rose-700'
                          : safety.status === 'expiring-soon'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {safety.status === 'valid' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {safety.plainLabel}
                    </span>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {activeDeal && onOpenPipeline && (
                        <button
                          type="button"
                          onClick={onOpenPipeline}
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#136C9E] hover:bg-[#E8F3F8]"
                        >
                          Pipeline →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProperty(prop);
                          setIsAddOpen(true);
                        }}
                        aria-label={`Edit ${prop.address}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg border border-[#E2E8F0] inline-flex items-center justify-center text-[#475569] hover:bg-slate-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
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
                      <td className="py-3.5 px-4 text-[#475569]">{owner?.name || '—'}</td>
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
                          <strong className="text-[#1E293B]">{owner?.name || '—'}</strong>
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

      {/* Property Summary Drawer */}
      {drawerProperty && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-stretch md:justify-end"
          onClick={() => setDrawerPropertyId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Property Summary"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md bg-white rounded-t-2xl md:rounded-none md:rounded-l-2xl h-[85dvh] md:h-[100dvh] flex flex-col shadow-2xl overflow-hidden"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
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

              return (
                <>
                  <div className="p-5 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
                    <div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold mb-1 ${
                          drawerProperty.listingKind === 'sale'
                            ? 'bg-orange-50 text-[#DC5F12]'
                            : 'bg-[#E8F3F8] text-[#136C9E]'
                        }`}
                      >
                        {drawerProperty.listingKind === 'sale' ? 'For Sale' : 'To Rent'}
                      </span>
                      <h2 className="font-archivo text-lg font-bold text-[#14385C]">
                        {drawerProperty.address}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        {drawerProperty.propertyType} · {drawerProperty.bedrooms} bed · {drawerProperty.bathrooms} bath
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerPropertyId(null)}
                      aria-label="Close drawer"
                      className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                      <span className="text-xs text-[#64748B] block">Canonical Price</span>
                      <strong className="font-archivo text-2xl text-[#14385C]">
                        £{drawerProperty.canonicalPrice.toLocaleString()}
                        {drawerProperty.listingKind === 'rent' ? ' / month' : ' Guide Price'}
                      </strong>
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Owner</span>
                        <strong className="text-[#1E293B]">{owner?.name || '—'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Occupancy</span>
                        <strong className="text-[#1E293B]">
                          {drawerProperty.occupancy === 'occupied' ? 'Currently Lived In (24h Notice)' : 'Empty'}
                        </strong>
                      </div>
                      {tenant && (
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Current Resident</span>
                          <strong className="text-[#1E293B]">{tenant.name}</strong>
                        </div>
                      )}
                      {drawerProperty.ownershipType && (
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Ownership</span>
                          <strong className="text-[#1E293B]">{drawerProperty.ownershipType}</strong>
                        </div>
                      )}
                      {drawerProperty.leaseYearsRemaining && (
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Lease Remaining</span>
                          <strong className="text-[#1E293B]">{drawerProperty.leaseYearsRemaining} years</strong>
                        </div>
                      )}
                      {drawerProperty.annualServiceCharge && (
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Annual Service Charge</span>
                          <strong className="text-[#1E293B]">£{drawerProperty.annualServiceCharge.toLocaleString()}</strong>
                        </div>
                      )}
                    </div>

                    {drawerProperty.keyFactsSummary && (
                      <div className="rounded-xl bg-orange-50/50 border border-orange-200 p-4 text-xs">
                        <strong className="font-archivo block text-[#14385C] mb-1">
                          Key Property Facts for Buyers
                        </strong>
                        <p className="text-[#334155] leading-relaxed">{drawerProperty.keyFactsSummary}</p>
                      </div>
                    )}

                    <div className="rounded-xl border border-[#E2E8F0] p-4 text-xs space-y-1.5">
                      <strong className="font-archivo block text-[#1E293B]">
                        Safety &amp; Efficiency Status
                      </strong>
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Annual Gas Safety Check</span>
                        <strong className="text-[#1E293B]">{safety.gasLabel}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Electrical Safety Report</span>
                        <strong className="text-[#1E293B]">{safety.electricalLabel}</strong>
                      </div>
                      {drawerProperty.energyRating && (
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Energy Efficiency Rating</span>
                          <strong className="text-[#1E293B]">Band {drawerProperty.energyRating}</strong>
                        </div>
                      )}
                    </div>

                    {dealStageLabel && (
                      <div className="rounded-xl bg-[#E8F3F8] border border-[#136C9E]/20 p-4 text-xs flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[#136C9E] font-bold block">Pipeline Stage</span>
                          <strong className="text-[#14385C] text-sm">{dealStageLabel}</strong>
                        </div>
                        {onOpenPipeline && (
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerPropertyId(null);
                              onOpenPipeline();
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#136C9E] text-white font-semibold"
                          >
                            View Pipeline
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-4 border-t border-[#E2E8F0] flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProperty(drawerProperty);
                        setDrawerPropertyId(null);
                        setIsAddOpen(true);
                      }}
                      className="flex-1 min-h-[44px] rounded-xl bg-[#136C9E] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <Building2 className="w-4 h-4" />
                      Edit Property
                    </button>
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
  );
};

export default AgentPropertiesView;
