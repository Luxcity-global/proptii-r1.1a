import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Kanban,
  Plus,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import {
  getPropertySafetyHealth,
  LETTINGS_PIPELINE_STAGES,
  SALES_PIPELINE_STAGES,
  useAgentPrototypeStore,
} from '../../services/agentPrototypeStore';
import type { PipelineDeal, PipelineStageId } from '../../types/agentPortal';

type PipelineMode = 'lettings' | 'sales' | 'combined';

export const AgentPipelineView: React.FC = () => {
  const { state, createPipelineDeal, movePipelineDealStage, addPipelineDealNote } =
    useAgentPrototypeStore();

  const [mode, setMode] = useState<PipelineMode>('lettings');
  const [search, setSearch] = useState('');
  const [blockersOnly, setBlockersOnly] = useState(false);
  const [mobileStageId, setMobileStageId] = useState<PipelineStageId>('listed');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [expandedAccordionIds, setExpandedAccordionIds] = useState<Set<string>>(new Set());
  const [newNote, setNewNote] = useState('');

  // Create progression modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTrack, setNewTrack] = useState<'lettings' | 'sales'>('lettings');
  const [newPropertyId, setNewPropertyId] = useState<string>('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newBlocker, setNewBlocker] = useState('');

  const activeStages = mode === 'sales' ? SALES_PIPELINE_STAGES : LETTINGS_PIPELINE_STAGES;

  const handleModeChange = (nextMode: PipelineMode) => {
    setMode(nextMode);
    if (nextMode === 'sales') {
      setMobileStageId(SALES_PIPELINE_STAGES[0].id);
    } else if (nextMode === 'lettings') {
      setMobileStageId(LETTINGS_PIPELINE_STAGES[0].id);
    }
  };

  const propertyMap = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties],
  );
  const ownerMap = useMemo(
    () => new Map(state.owners.map((o) => [o.id, o])),
    [state.owners],
  );

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.pipelineDeals.filter((deal) => {
      if (mode === 'lettings' && deal.track !== 'lettings') return false;
      if (mode === 'sales' && deal.track !== 'sales') return false;
      if (blockersOnly && !deal.blockerNote) return false;
      if (!q) return true;
      const prop = propertyMap.get(deal.propertyId);
      const owner = ownerMap.get(deal.ownerId);
      return (
        deal.clientName.toLowerCase().includes(q) ||
        (prop?.address || '').toLowerCase().includes(q) ||
        (owner?.name || '').toLowerCase().includes(q)
      );
    });
  }, [state.pipelineDeals, mode, blockersOnly, search, propertyMap, ownerMap]);

  const trackDeals = useMemo(
    () =>
      mode === 'combined'
        ? filteredDeals
        : filteredDeals.filter((d) => d.track === mode),
    [filteredDeals, mode],
  );

  const selectedDeal = useMemo(
    () => state.pipelineDeals.find((d) => d.id === selectedDealId) || null,
    [state.pipelineDeals, selectedDealId],
  );

  const totalHeadline = trackDeals.reduce((sum, d) => sum + (d.headlineValue || 0), 0);
  const totalFee = trackDeals.reduce((sum, d) => sum + (d.expectedFee || 0), 0);
  const blockerCount = trackDeals.filter((d) => Boolean(d.blockerNote)).length;

  const trackProperties = useMemo(() => {
    const kind = newTrack === 'lettings' ? 'rent' : 'sale';
    return state.properties.filter((p) => p.listingKind === kind);
  }, [state.properties, newTrack]);

  const openCreateModal = () => {
    const defaultTrack = mode === 'sales' ? 'sales' : 'lettings';
    setNewTrack(defaultTrack);
    const matching = state.properties.filter(
      (p) => p.listingKind === (defaultTrack === 'lettings' ? 'rent' : 'sale'),
    );
    setNewPropertyId(matching[0]?.id || state.properties[0]?.id || '');
    setNewClientName('');
    setNewClientEmail('');
    setNewBlocker('');
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPropertyId || !newClientName.trim()) return;
    createPipelineDeal({
      track: newTrack,
      propertyId: newPropertyId,
      clientName: newClientName.trim(),
      clientEmail: newClientEmail.trim(),
      blockerNote: newBlocker.trim() || undefined,
    });
    setIsCreateOpen(false);
    setMode(newTrack);
  };

  const toggleAccordion = (id: string) => {
    setExpandedAccordionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const stageLabelForDeal = (deal: PipelineDeal): string => {
    const list = deal.track === 'lettings' ? LETTINGS_PIPELINE_STAGES : SALES_PIPELINE_STAGES;
    return list.find((s) => s.id === deal.stage)?.label || deal.stage;
  };

  return (
    <div className="w-full">
      <AgentPageHeader
        title="Lettings & Sales"
        accent="Pipeline"
        handoff="Lettings follow the tenant journey. Sales follow the offer into the landlord portal, then back here for the Sale Agreed Summary."
        tipKey={mode === 'sales' ? 'sales_pipeline_stages' : 'lettings_pipeline_stages'}
        primaryAction={{
          label: 'Track New Progression',
          icon: <Plus className="w-4 h-4" />,
          onClick: openCreateModal,
        }}
      />
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">

      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E2E8F0] shadow-sm">
          {[
            { id: 'lettings' as const, label: 'Lettings Pipeline (Rentals)', icon: Kanban },
            { id: 'sales' as const, label: 'Sales Pipeline (For Sale)', icon: Kanban },
            { id: 'combined' as const, label: 'Combined Table View', icon: Table2 },
          ].map(({ id, label, icon: Icon }) => {
            const active = mode === id;
            const activeColor =
              id === 'sales'
                ? 'bg-[#DC5F12] text-white'
                : 'bg-[#136C9E] text-white';
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleModeChange(id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold inline-flex items-center gap-2 transition-colors ${
                  active ? activeColor : 'text-[#475569] hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search address, client, owner..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
            />
          </div>
          <button
            type="button"
            onClick={() => setBlockersOnly((v) => !v)}
            className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              blockersOnly
                ? 'bg-rose-50 border-rose-300 text-rose-800'
                : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            Blockers Only ({blockerCount})
          </button>
        </div>
      </div>

      {/* 4 Summary KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <span className="text-xs font-semibold text-[#64748B]">Active Progressions</span>
          <div className="font-archivo text-2xl font-bold text-[#1E293B] mt-1">{trackDeals.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <span className="text-xs font-semibold text-[#64748B]">
            {mode === 'sales' ? 'Total Offer / Guide Value' : mode === 'lettings' ? 'Monthly Rent Book' : 'Combined Property Value'}
          </span>
          <div className="font-archivo text-2xl font-bold text-[#14385C] mt-1">
            £{totalHeadline.toLocaleString()}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <span className="text-xs font-semibold text-[#64748B]">
            {mode === 'sales' ? 'Expected Sales Commission' : 'Expected Agency Fees'}
          </span>
          <div className="font-archivo text-2xl font-bold text-[#136C9E] mt-1">
            £{totalFee.toLocaleString()}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <span className="text-xs font-semibold text-[#64748B]">Needs Attention / Blockers</span>
          <div className="font-archivo text-2xl font-bold text-[#DC5F12] mt-1">{blockerCount}</div>
        </div>
      </div>

      {/* Kanban Board View (Lettings or Sales) */}
      {mode !== 'combined' ? (
        <>
          {/* Mobile Stage Selector (< lg) */}
          <div className="lg:hidden space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
              {activeStages.map((stage) => {
                const count = trackDeals.filter((d) => d.stage === stage.id).length;
                const active = mobileStageId === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => setMobileStageId(stage.id)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-archivo font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? mode === 'sales'
                          ? 'bg-[#DC5F12] border-[#DC5F12] text-white'
                          : 'bg-[#136C9E] border-[#136C9E] text-white'
                        : 'bg-white border-[#E2E8F0] text-[#475569]'
                    }`}
                  >
                    {stage.shortLabel} ({count})
                  </button>
                );
              })}
            </div>

            <div className="space-y-3">
              {trackDeals.filter((d) => d.stage === mobileStageId).length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-[#E2E8F0] p-6 text-center text-sm text-[#64748B]">
                  No properties in this stage yet.
                </div>
              ) : (
                trackDeals
                  .filter((d) => d.stage === mobileStageId)
                  .map((deal) => {
                    const prop = propertyMap.get(deal.propertyId);
                    const owner = ownerMap.get(deal.ownerId);
                    return (
                      <DealCard
                        key={deal.id}
                        deal={deal}
                        propertyAddress={prop?.address || 'Property'}
                        ownerName={owner?.name || 'Owner'}
                        occupancy={prop?.occupancy}
                        ownershipType={prop?.ownershipType}
                        onSelect={() => setSelectedDealId(deal.id)}
                        onMovePrev={() => movePipelineDealStage(deal.id, 'prev')}
                        onMoveNext={() => movePipelineDealStage(deal.id, 'next')}
                        isFirst={activeStages[0].id === deal.stage}
                        isLast={activeStages[activeStages.length - 1].id === deal.stage}
                      />
                    );
                  })
              )}
            </div>
          </div>

          {/* Desktop Kanban Board (lg+) */}
          <div className="hidden lg:block w-full max-w-full overflow-x-auto pb-3">
            <div className="grid grid-flow-col auto-cols-[minmax(285px,1fr)] gap-4 min-w-[1100px]">
              {activeStages.map((stage, idx) => {
                const stageDeals = trackDeals.filter((d) => d.stage === stage.id);
                const stageFee = stageDeals.reduce((sum, d) => sum + d.expectedFee, 0);
                return (
                  <div
                    key={stage.id}
                    className="bg-slate-100/80 rounded-2xl border border-[#E2E8F0] p-3 flex flex-col min-h-[420px]"
                  >
                    <div className="flex items-start justify-between gap-2 mb-3 px-1">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] font-archivo">
                          Stage {idx + 1}
                        </span>
                        <h3 className="font-archivo text-sm font-bold text-[#1E293B] leading-snug">
                          {stage.label}
                        </h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                          mode === 'sales'
                            ? 'bg-orange-100 text-[#DC5F12]'
                            : 'bg-[#E8F3F8] text-[#136C9E]'
                        }`}
                      >
                        {stageDeals.length}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-[#64748B] px-1 mb-3">
                      £{stageFee.toLocaleString()} {mode === 'sales' ? 'commission' : '/ mo fee'}
                    </div>

                    <div className="space-y-3 flex-1">
                      {stageDeals.map((deal) => {
                        const prop = propertyMap.get(deal.propertyId);
                        const owner = ownerMap.get(deal.ownerId);
                        return (
                          <DealCard
                            key={deal.id}
                            deal={deal}
                            propertyAddress={prop?.address || 'Property'}
                            ownerName={owner?.name || 'Owner'}
                            occupancy={prop?.occupancy}
                            ownershipType={prop?.ownershipType}
                            onSelect={() => setSelectedDealId(deal.id)}
                            onMovePrev={() => movePipelineDealStage(deal.id, 'prev')}
                            onMoveNext={() => movePipelineDealStage(deal.id, 'next')}
                            isFirst={idx === 0}
                            isLast={idx === activeStages.length - 1}
                          />
                        );
                      })}
                      {stageDeals.length === 0 && (
                        <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-[#64748B]">
                          No deals in this stage
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        /* Combined Table View (Desktop Table + Mobile Accordion Cards) */
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#64748B] font-archivo">
                  <th className="py-3.5 px-4">Track</th>
                  <th className="py-3.5 px-4">Property</th>
                  <th className="py-3.5 px-4">Client &amp; Owner</th>
                  <th className="py-3.5 px-4">Current Stage</th>
                  <th className="py-3.5 px-4">Value / Fee</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {trackDeals.map((deal) => {
                  const prop = propertyMap.get(deal.propertyId);
                  const owner = ownerMap.get(deal.ownerId);
                  return (
                    <tr
                      key={deal.id}
                      onClick={() => setSelectedDealId(deal.id)}
                      className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${
                            deal.track === 'sales'
                              ? 'bg-orange-50 text-[#DC5F12]'
                              : 'bg-[#E8F3F8] text-[#136C9E]'
                          }`}
                        >
                          {deal.track === 'sales' ? 'Sales' : 'Lettings'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#1E293B]">
                        {prop?.address || 'Property'}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#1E293B]">{deal.clientName}</div>
                        <div className="text-xs text-[#64748B]">Owner: {owner?.name || '-'}</div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#14385C]">
                        {stageLabelForDeal(deal)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#1E293B]">
                          £{deal.headlineValue.toLocaleString()}
                          {deal.track === 'lettings' ? ' / mo' : ''}
                        </div>
                        <div className="text-xs text-[#64748B]">
                          Fee: £{deal.expectedFee.toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {deal.blockerNote ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 whitespace-nowrap">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            Action Needed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            On Track
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => movePipelineDealStage(deal.id, 'next')}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#136C9E] text-white text-xs font-semibold hover:bg-[#0D4D73]"
                        >
                          Advance →
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Accordion List (< md) */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {trackDeals.map((deal) => {
              const prop = propertyMap.get(deal.propertyId);
              const expanded = expandedAccordionIds.has(deal.id);
              return (
                <div key={deal.id} className="p-4">
                  <button
                    type="button"
                    onClick={() => toggleAccordion(deal.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            deal.track === 'sales'
                              ? 'bg-orange-50 text-[#DC5F12]'
                              : 'bg-[#E8F3F8] text-[#136C9E]'
                          }`}
                        >
                          {deal.track === 'sales' ? 'Sales' : 'Lettings'}
                        </span>
                        <span className="text-xs font-semibold text-[#64748B]">
                          {stageLabelForDeal(deal)}
                        </span>
                      </div>
                      <div className="font-archivo text-sm font-bold text-[#1E293B] truncate">
                        {prop?.address || 'Property'}
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-[#E8F3F8] text-[#136C9E] inline-flex items-center justify-center shrink-0">
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>

                  {expanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[#64748B] block">Client</span>
                          <strong className="text-[#1E293B]">{deal.clientName}</strong>
                        </div>
                        <div>
                          <span className="text-[#64748B] block">Expected Fee</span>
                          <strong className="text-[#136C9E]">£{deal.expectedFee.toLocaleString()}</strong>
                        </div>
                      </div>
                      {deal.blockerNote && (
                        <div className="rounded-lg bg-rose-50 text-rose-800 px-3 py-2 font-medium">
                          {deal.blockerNote}
                        </div>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedDealId(deal.id)}
                          className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] font-semibold text-[#1E293B]"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          onClick={() => movePipelineDealStage(deal.id, 'next')}
                          className="flex-1 min-h-[44px] rounded-xl bg-[#136C9E] text-white font-semibold"
                        >
                          Advance Stage →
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

      {/* Slide-Over Deal Progression Drawer (Bottom Sheet on Mobile) */}
      {selectedDeal && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-stretch md:justify-end"
          onClick={() => setSelectedDealId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Deal Progression Details"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-lg bg-white rounded-t-2xl md:rounded-none md:rounded-l-2xl h-[88dvh] md:h-[100dvh] flex flex-col shadow-2xl overflow-hidden"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {(() => {
              const prop = propertyMap.get(selectedDeal.propertyId);
              const owner = ownerMap.get(selectedDeal.ownerId);
              const stages =
                selectedDeal.track === 'lettings'
                  ? LETTINGS_PIPELINE_STAGES
                  : SALES_PIPELINE_STAGES;
              const safety = prop ? getPropertySafetyHealth(prop) : null;

              return (
                <>
                  <div className="p-5 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold mb-1.5 ${
                          selectedDeal.track === 'sales'
                            ? 'bg-orange-50 text-[#DC5F12]'
                            : 'bg-[#E8F3F8] text-[#136C9E]'
                        }`}
                      >
                        {selectedDeal.track === 'sales' ? 'Sales Progression' : 'Lettings Progression'}
                      </span>
                      <h2 className="font-archivo text-lg font-bold text-[#14385C] truncate">
                        {prop?.address || 'Property'}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Client: {selectedDeal.clientName} · Owner: {owner?.name || '-'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedDealId(null)}
                      aria-label="Close progression drawer"
                      className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                        <span className="text-xs text-[#64748B] block">
                          {selectedDeal.track === 'sales' ? 'Offer / Guide Price' : 'Canonical Monthly Rent'}
                        </span>
                        <strong className="font-archivo text-lg text-[#1E293B]">
                          £{selectedDeal.headlineValue.toLocaleString()}
                          {selectedDeal.track === 'lettings' ? ' / mo' : ''}
                        </strong>
                      </div>
                      <div className="rounded-xl bg-[#E8F3F8]/70 border border-[#136C9E]/20 p-3">
                        <span className="text-xs text-[#136C9E] block">Expected Agency Fee</span>
                        <strong className="font-archivo text-lg text-[#14385C]">
                          £{selectedDeal.expectedFee.toLocaleString()}
                        </strong>
                      </div>
                    </div>

                    {selectedDeal.blockerNote && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-sm text-rose-800">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <strong className="font-archivo block text-xs uppercase tracking-wider">
                            Action Needed
                          </strong>
                          {selectedDeal.blockerNote}
                        </div>
                      </div>
                    )}

                    {safety && selectedDeal.track === 'lettings' && (
                      <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 text-xs flex items-center justify-between">
                        <div>
                          <strong className="font-archivo text-[#1E293B] block">Safety Certificate Gate</strong>
                          <span className="text-[#64748B]">
                            Gas: {safety.gasLabel} · Electrical: {safety.electricalLabel}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-semibold ${
                            safety.status === 'expired'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {safety.plainLabel}
                        </span>
                      </div>
                    )}

                    {/* Interactive 6-Step Stage Selector */}
                    <div>
                      <h3 className="font-archivo text-sm font-bold text-[#1E293B] mb-2.5">
                        Move Progression Stage
                      </h3>
                      <div className="space-y-2">
                        {stages.map((s, idx) => {
                          const current = selectedDeal.stage === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => movePipelineDealStage(selectedDeal.id, s.id)}
                              className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                                current
                                  ? 'bg-[#E8F3F8] border-[#136C9E] text-[#14385C] font-bold'
                                  : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-slate-50'
                              }`}
                            >
                              <span className="text-xs sm:text-sm">
                                {idx + 1}. {s.label}
                              </span>
                              {current && (
                                <span className="text-[11px] font-bold uppercase text-[#136C9E]">
                                  Current
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Activity Notes */}
                    <div>
                      <h3 className="font-archivo text-sm font-bold text-[#1E293B] mb-2">
                        Activity &amp; Handoff Notes
                      </h3>
                      <div className="flex gap-2 mb-3">
                        <input
                          type="text"
                          value={newNote}
                          onChange={(e) => setNewNote(e.target.value)}
                          placeholder="Add an update note..."
                          className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            addPipelineDealNote(selectedDeal.id, newNote);
                            setNewNote('');
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-[#136C9E] text-white font-archivo text-xs font-semibold hover:bg-[#0D4D73]"
                        >
                          Save
                        </button>
                      </div>
                      <div className="space-y-2">
                        {selectedDeal.notes.map((n) => (
                          <div key={n.id} className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs">
                            <p className="text-[#1E293B] mb-1">{n.text}</p>
                            <span className="text-[#64748B]">
                              {new Date(n.createdAt).toLocaleString('en-GB')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Track New Progression Modal */}
      {isCreateOpen && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
          onClick={() => setIsCreateOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Track New Progression"
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-archivo text-lg font-bold text-[#14385C]">
                Track New Progression
              </h2>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['lettings', 'sales'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setNewTrack(t);
                    const matching = state.properties.filter(
                      (p) => p.listingKind === (t === 'lettings' ? 'rent' : 'sale'),
                    );
                    setNewPropertyId(matching[0]?.id || '');
                  }}
                  className={`min-h-[44px] rounded-xl border text-sm font-archivo font-semibold ${
                    newTrack === t
                      ? t === 'sales'
                        ? 'bg-orange-50 border-[#DC5F12] text-[#DC5F12]'
                        : 'bg-[#E8F3F8] border-[#136C9E] text-[#136C9E]'
                      : 'bg-white border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  {t === 'lettings' ? 'Lettings (Rental)' : 'Sales (For Sale)'}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Property *
              </label>
              <select
                value={newPropertyId}
                onChange={(e) => setNewPropertyId(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
              >
                {trackProperties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.address} (£{p.canonicalPrice.toLocaleString()}{p.listingKind === 'rent' ? ' / mo' : ''})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  {newTrack === 'lettings' ? 'Applicant / Tenant Name *' : 'Buyer Name *'}
                </label>
                <input
                  type="text"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  required
                  placeholder="e.g. Jordan Taylor"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Client Email
                </label>
                <input
                  type="email"
                  inputMode="email"
                  value={newClientEmail}
                  onChange={(e) => setNewClientEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Blocker or Next Check (Optional)
              </label>
              <input
                type="text"
                value={newBlocker}
                onChange={(e) => setNewBlocker(e.target.value)}
                placeholder="e.g. Waiting for 5-Part Verification Passport"
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold"
              >
                Add to Pipeline
              </button>
            </div>
          </form>
        </div>
      )}
      </div>
    </div>
  );
};

interface DealCardProps {
  deal: PipelineDeal;
  propertyAddress: string;
  ownerName: string;
  occupancy?: 'vacant' | 'occupied';
  ownershipType?: string;
  isFirst: boolean;
  isLast: boolean;
  onSelect: () => void;
  onMovePrev: () => void;
  onMoveNext: () => void;
}

const DealCard: React.FC<DealCardProps> = ({
  deal,
  propertyAddress,
  ownerName,
  occupancy,
  ownershipType,
  isFirst,
  isLast,
  onSelect,
  onMovePrev,
  onMoveNext,
}) => {
  const initials = deal.clientName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
  const statusLabel = occupancy === 'occupied'
    ? 'Lived in'
    : ownershipType === 'Long-Lease Ownership'
      ? 'Long-lease'
      : ownershipType === 'Full Ownership'
        ? 'Full own.'
        : 'Empty';

  return (
    <div
      onClick={onSelect}
      className="bg-white rounded-2xl border border-[#E6EBF2] p-4 cursor-pointer space-y-3 transition-all duration-150 hover:border-[#136C9E] hover:shadow-[0_8px_24px_rgba(19,108,158,0.18)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="font-archivo text-[15px] font-bold text-[#1E293B] leading-snug min-w-0">
          {propertyAddress}
        </div>
        <span className="px-2 py-1 rounded-md bg-[#F1F5F9] text-[10px] font-bold uppercase tracking-[0.04em] text-[#64748B] shrink-0">
          {statusLabel}
        </span>
      </div>

      <div className="text-[12px] text-[#94A3B8] flex items-center gap-1.5">
        <Building2 className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">Owner: {ownerName}</span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#EEF2FF] text-[#6366F1] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
            {initials || 'C'}
          </span>
          <span className="text-sm font-semibold text-[#1E293B] truncate">{deal.clientName}</span>
        </span>
        <span className="font-archivo text-sm font-bold text-[#0F172A] shrink-0">
          £{deal.headlineValue.toLocaleString()}
          {deal.track === 'lettings' ? '/mo' : ''}
        </span>
      </div>

      {deal.blockerNote && (
        <div className="rounded-xl bg-[#FFF1F2] px-3 py-2.5 text-[12px] font-medium text-[#E11D48] leading-snug">
          {deal.blockerNote}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <span className="text-[13px] text-[#64748B]">
          Fee: £{deal.expectedFee.toLocaleString()}
        </span>
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={isFirst}
            onClick={onMovePrev}
            aria-label="Previous stage"
            className="w-9 h-9 rounded-lg border border-[#E2E8F0] bg-white inline-flex items-center justify-center text-[#64748B] hover:bg-slate-50 disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={isLast}
            onClick={onMoveNext}
            aria-label="Advance stage"
            className="h-9 px-3.5 rounded-lg bg-[#136C9E] hover:bg-[#0F567E] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            Advance
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default AgentPipelineView;
