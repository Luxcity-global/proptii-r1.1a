import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Home,
  Mail,
  Phone,
  Plus,
  Search,
  User,
  X,
} from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import { InfoButton } from '../common/InfoButton';
import {
  getCanonicalPropertyPrice,
  useAgentPrototypeStore,
} from '../../services/agentPrototypeStore';
import { AddAgentClientModal, type AddClientRoleType } from './AddAgentClientModal';

interface AgentClientsViewProps {
  onOpenPipeline?: () => void;
  openAddInitially?: boolean;
}

export const AgentClientsView: React.FC<AgentClientsViewProps> = ({
  onOpenPipeline,
  openAddInitially = false,
}) => {
  const { state } = useAgentPrototypeStore();
  const [activeTab, setActiveTab] = useState<AddClientRoleType>('tenant');
  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(openAddInitially);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [drawerClient, setDrawerClient] = useState<{
    kind: AddClientRoleType;
    id: string;
  } | null>(null);
  const [expandedMobileIds, setExpandedMobileIds] = useState<Set<string>>(new Set());

  const propertyMap = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties],
  );

  const q = search.trim().toLowerCase();

  const filteredTenants = useMemo(
    () =>
      state.tenants.filter((t) => {
        if (!q) return true;
        const prop = propertyMap.get(t.propertyId);
        return (
          t.name.toLowerCase().includes(q) ||
          t.email.toLowerCase().includes(q) ||
          (prop?.address || '').toLowerCase().includes(q)
        );
      }),
    [state.tenants, q, propertyMap],
  );

  const filteredOwners = useMemo(
    () =>
      state.owners.filter((o) => {
        if (!q) return true;
        return o.name.toLowerCase().includes(q) || o.email.toLowerCase().includes(q);
      }),
    [state.owners, q],
  );

  const filteredBuyers = useMemo(
    () =>
      state.buyers.filter((b) => {
        if (!q) return true;
        const prop =
          b.interestedPropertyId && b.interestedPropertyId !== 'general'
            ? propertyMap.get(b.interestedPropertyId)
            : null;
        return (
          b.name.toLowerCase().includes(q) ||
          b.email.toLowerCase().includes(q) ||
          (prop?.address || '').toLowerCase().includes(q)
        );
      }),
    [state.buyers, q, propertyMap],
  );

  const primaryCtaLabel =
    activeTab === 'tenant'
      ? 'Add Tenant'
      : activeTab === 'landlord'
        ? 'Add Landlord / Owner'
        : 'Add Property Buyer';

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
        accent="Clients"
        subtitle="Segmented directories for Tenants & Applicants, Landlords & Owners, and Prospective Property Buyers."
        primaryAction={{
          label: primaryCtaLabel,
          icon: <Plus className="w-4 h-4" />,
          onClick: () => setIsAddOpen(true),
        }}
      />
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">

      {toastMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg hover:bg-emerald-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E2E8F0] shadow-sm">
          {[
            { id: 'tenant' as const, label: `Tenants (${state.tenants.length})`, icon: User },
            { id: 'landlord' as const, label: `Landlords & Owners (${state.owners.length})`, icon: Building2 },
            { id: 'buyer' as const, label: `Property Buyers (${state.buyers.length})`, icon: Home },
          ].map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold inline-flex items-center gap-2 transition-colors ${
                  active
                    ? id === 'buyer'
                      ? 'bg-[#DC5F12] text-white'
                      : 'bg-[#136C9E] text-white'
                    : 'text-[#475569] hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or property..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-base md:text-sm text-[#1E293B]"
          />
        </div>
      </div>

      {/* TENANTS DIRECTORY */}
      {activeTab === 'tenant' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#64748B] font-archivo">
                  <th className="py-3.5 px-4">Tenant / Applicant</th>
                  <th className="py-3.5 px-4">Rental Home</th>
                  <th className="py-3.5 px-4">Canonical Rent</th>
                  <th className="py-3.5 px-4">Stage</th>
                  <th className="py-3.5 px-4">
                    <span className="inline-flex items-center gap-1">
                      5-Part Passport
                      <InfoButton tipKey="five_part_passport" />
                    </span>
                  </th>
                  <th className="py-3.5 px-4">Deposit Scheme</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredTenants.map((t) => {
                  const prop = propertyMap.get(t.propertyId);
                  const rent = getCanonicalPropertyPrice(state, t.propertyId, 0);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => setDrawerClient({ kind: 'tenant', id: t.id })}
                      className="hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#1E293B]">{t.name}</div>
                        <div className="text-xs text-[#64748B]">{t.email}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#334155] font-medium">
                        {prop?.address || 'Unassigned'}
                      </td>
                      <td className="py-3.5 px-4 font-archivo font-bold text-[#14385C]">
                        £{rent.toLocaleString()} / month
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            t.stage === 'active_tenant'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-sky-50 text-[#136C9E]'
                          }`}
                        >
                          {t.stage === 'active_tenant' ? 'Confirmed Active Tenant' : 'Rental Applicant'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                            t.passportStatus === 'verified'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {t.passportStatus === 'verified' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {t.passportStatus === 'verified'
                            ? 'Shared & Verified'
                            : t.passportStatus === 'invite_sent'
                              ? 'Invite Sent'
                              : 'Not Invited'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569]">{t.depositScheme}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {filteredTenants.map((t) => {
              const prop = propertyMap.get(t.propertyId);
              const rent = getCanonicalPropertyPrice(state, t.propertyId, 0);
              const expanded = expandedMobileIds.has(t.id);
              return (
                <div key={t.id} className="p-4">
                  <button
                    type="button"
                    onClick={() => toggleMobile(t.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="font-archivo text-sm font-bold text-[#1E293B] truncate">
                        {t.name}
                      </div>
                      <div className="text-xs text-[#64748B] truncate">
                        {prop?.address || 'Unassigned'} · £{rent.toLocaleString()}/mo
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-[#E8F3F8] text-[#136C9E] inline-flex items-center justify-center shrink-0">
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>
                  {expanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Stage</span>
                        <strong>{t.stage === 'active_tenant' ? 'Active Tenant' : 'Applicant'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Deposit Scheme</span>
                        <strong>{t.depositScheme}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerClient({ kind: 'tenant', id: t.id })}
                        className="w-full min-h-[44px] rounded-xl bg-[#136C9E] text-white font-semibold"
                      >
                        Open Client Drawer
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LANDLORDS & OWNERS DIRECTORY */}
      {activeTab === 'landlord' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#64748B] font-archivo">
                  <th className="py-3.5 px-4">Landlord / Owner</th>
                  <th className="py-3.5 px-4">Structure &amp; Tax</th>
                  <th className="py-3.5 px-4">Instruction Scope</th>
                  <th className="py-3.5 px-4">Linked Properties</th>
                  <th className="py-3.5 px-4">Service Tier</th>
                  <th className="py-3.5 px-4">ID &amp; Ownership Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredOwners.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => setDrawerClient({ kind: 'landlord', id: o.id })}
                    className="hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#1E293B]">{o.name}</div>
                      <div className="text-xs text-[#64748B]">{o.email}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569]">
                      <span className="capitalize font-semibold text-[#1E293B]">{o.entityType}</span>
                      {o.companyRegNumber && <span className="block">Co. #{o.companyRegNumber}</span>}
                      <span className="block">
                        {o.taxResidency === 'overseas' ? 'Overseas Owner' : 'UK Resident'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#E8F3F8] text-[#136C9E]">
                        {o.purpose === 'both'
                          ? 'Rentals & Sales'
                          : o.purpose === 'sale'
                            ? 'Selling Home'
                            : 'Renting Out'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#1E293B]">
                      {o.propertyIds.length} home{o.propertyIds.length === 1 ? '' : 's'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#334155]">{o.serviceTier}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          o.ownershipCheckStatus === 'verified'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {o.ownershipCheckStatus === 'verified' ? 'Verified' : 'Link Sent'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {filteredOwners.map((o) => {
              const expanded = expandedMobileIds.has(o.id);
              return (
                <div key={o.id} className="p-4">
                  <button
                    type="button"
                    onClick={() => toggleMobile(o.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="font-archivo text-sm font-bold text-[#1E293B] truncate">
                        {o.name}
                      </div>
                      <div className="text-xs text-[#64748B] truncate">
                        {o.propertyIds.length} homes · {o.serviceTier}
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-[#E8F3F8] text-[#136C9E] inline-flex items-center justify-center shrink-0">
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>
                  {expanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Ownership Check</span>
                        <strong>{o.ownershipCheckStatus === 'verified' ? 'Verified' : 'Link Sent'}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerClient({ kind: 'landlord', id: o.id })}
                        className="w-full min-h-[44px] rounded-xl bg-[#136C9E] text-white font-semibold"
                      >
                        Open Owner Drawer
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PROPERTY BUYERS DIRECTORY */}
      {activeTab === 'buyer' && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#64748B] font-archivo">
                  <th className="py-3.5 px-4">Property Buyer</th>
                  <th className="py-3.5 px-4">Max Budget</th>
                  <th className="py-3.5 px-4">Funding &amp; Chain</th>
                  <th className="py-3.5 px-4">Interested Home</th>
                  <th className="py-3.5 px-4">ID &amp; Proof of Funds</th>
                  <th className="py-3.5 px-4">Buyer’s Property Lawyer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filteredBuyers.map((b) => {
                  const prop =
                    b.interestedPropertyId && b.interestedPropertyId !== 'general'
                      ? propertyMap.get(b.interestedPropertyId)
                      : null;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setDrawerClient({ kind: 'buyer', id: b.id })}
                      className="hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#1E293B]">{b.name}</div>
                        <div className="text-xs text-[#64748B]">{b.email}</div>
                      </td>
                      <td className="py-3.5 px-4 font-archivo font-bold text-[#14385C]">
                        £{b.maxBudget.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569]">
                        <span className="font-semibold text-[#1E293B] block">
                          {b.fundingType === 'cash'
                            ? '100% Cash Buyer'
                            : b.fundingType === 'mortgage_aip'
                              ? 'Mortgage Principle Ready'
                              : 'Mortgage Needed'}
                        </span>
                        <span>
                          {b.chainStatus === 'first_time'
                            ? 'First-Time Buyer'
                            : b.chainStatus === 'chain_free'
                              ? 'Chain-Free'
                              : b.chainStatus === 'selling_current_home'
                                ? 'Selling Current Home'
                                : 'Investor'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-[#334155]">
                        {prop?.address || 'General Buyer Register'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            b.fundsVerified
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {b.fundsVerified ? 'Verified' : 'Awaiting Upload'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569]">
                        {b.lawyerFirm || 'Not appointed yet'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {filteredBuyers.map((b) => {
              const expanded = expandedMobileIds.has(b.id);
              return (
                <div key={b.id} className="p-4">
                  <button
                    type="button"
                    onClick={() => toggleMobile(b.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="font-archivo text-sm font-bold text-[#1E293B] truncate">
                        {b.name}
                      </div>
                      <div className="text-xs text-[#64748B] truncate">
                        Budget £{b.maxBudget.toLocaleString()} · {b.fundsVerified ? 'Funds Verified' : 'Check Pending'}
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full bg-orange-50 text-[#DC5F12] inline-flex items-center justify-center shrink-0">
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </button>
                  {expanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Buyer Lawyer</span>
                        <strong>{b.lawyerFirm || 'Not appointed'}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerClient({ kind: 'buyer', id: b.id })}
                        className="w-full min-h-[44px] rounded-xl bg-[#DC5F12] text-white font-semibold"
                      >
                        Open Buyer Drawer
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Client Profile Drawer */}
      {drawerClient && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-stretch md:justify-end"
          onClick={() => setDrawerClient(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Client Profile Drawer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md bg-white rounded-t-2xl md:rounded-none md:rounded-l-2xl h-[85dvh] md:h-[100dvh] flex flex-col shadow-2xl overflow-hidden"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {(() => {
              const record =
                drawerClient.kind === 'tenant'
                  ? state.tenants.find((t) => t.id === drawerClient.id)
                  : drawerClient.kind === 'landlord'
                    ? state.owners.find((o) => o.id === drawerClient.id)
                    : state.buyers.find((b) => b.id === drawerClient.id);
              if (!record) return null;

              const linkedDeals = state.pipelineDeals.filter(
                (d) => d.clientId === record.id || d.ownerId === record.id,
              );

              return (
                <>
                  <div className="p-5 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E8F3F8] text-[#136C9E] mb-1">
                        {drawerClient.kind === 'tenant'
                          ? 'Tenant / Applicant'
                          : drawerClient.kind === 'landlord'
                            ? 'Landlord / Owner'
                            : 'Property Buyer'}
                      </span>
                      <h2 className="font-archivo text-lg font-bold text-[#14385C]">
                        {record.name}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawerClient(null)}
                      aria-label="Close drawer"
                      className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2 text-xs">
                      <div className="flex items-center gap-2 text-[#1E293B]">
                        <Mail className="w-4 h-4 text-[#136C9E]" />
                        {record.email}
                      </div>
                      <div className="flex items-center gap-2 text-[#1E293B]">
                        <Phone className="w-4 h-4 text-[#136C9E]" />
                        {record.phone || 'No phone saved'}
                      </div>
                    </div>

                    {drawerClient.kind === 'tenant' && (
                      <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Rental Home</span>
                          <strong>
                            {propertyMap.get((record as any).propertyId)?.address || '—'}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Canonical Monthly Rent</span>
                          <strong>
                            £{getCanonicalPropertyPrice(state, (record as any).propertyId).toLocaleString()} / mo
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Deposit Protection</span>
                          <strong>{(record as any).depositScheme}</strong>
                        </div>
                      </div>
                    )}

                    {drawerClient.kind === 'landlord' && (
                      <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Service Tier</span>
                          <strong>{(record as any).serviceTier}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Payout / Lawyer</span>
                          <strong>{(record as any).payoutDetailsOrLawyer || 'Pending'}</strong>
                        </div>
                        <div className="pt-1">
                          <span className="text-[#64748B] block mb-1">Instructed Homes</span>
                          <ul className="space-y-1">
                            {((record as any).propertyIds as string[]).map((pid) => (
                              <li key={pid} className="font-semibold text-[#14385C]">
                                • {propertyMap.get(pid)?.address || pid}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}

                    {drawerClient.kind === 'buyer' && (
                      <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Max Budget</span>
                          <strong>£{((record as any).maxBudget || 0).toLocaleString()}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Deposit Source</span>
                          <strong className="capitalize">
                            {String((record as any).depositSource).replace('_', ' ')}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#64748B]">Property Lawyer</span>
                          <strong>{(record as any).lawyerFirm || 'Not appointed'}</strong>
                        </div>
                      </div>
                    )}

                    {linkedDeals.length > 0 && (
                      <div className="rounded-xl bg-[#E8F3F8]/70 border border-[#136C9E]/20 p-4 text-xs space-y-2">
                        <strong className="font-archivo block text-[#136C9E]">
                          Linked Pipeline Progressions ({linkedDeals.length})
                        </strong>
                        {linkedDeals.map((d) => (
                          <div key={d.id} className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#14385C] truncate">
                              {propertyMap.get(d.propertyId)?.address}
                            </span>
                            <span className="text-[#64748B] shrink-0">
                              £{d.expectedFee.toLocaleString()} fee
                            </span>
                          </div>
                        ))}
                        {onOpenPipeline && (
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerClient(null);
                              onOpenPipeline();
                            }}
                            className="w-full min-h-[40px] rounded-lg bg-[#136C9E] text-white font-semibold mt-1"
                          >
                            Open in Pipeline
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

      <AddAgentClientModal
        open={isAddOpen}
        initialRole={activeTab}
        onClose={() => setIsAddOpen(false)}
        onSuccess={(msg) => setToastMsg(msg)}
      />
      </div>
    </div>
  );
};

export default AgentClientsView;
