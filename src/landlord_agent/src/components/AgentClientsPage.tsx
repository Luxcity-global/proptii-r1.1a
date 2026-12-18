import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Building2, Home, Plus, Search, User, X } from 'lucide-react';
import type { Property, Tenant } from '../App';
import { useLandlords, type Landlord } from '../hooks/useLandlords';
import { loadSessionBuyers, type SessionBuyer } from '../utils/agentSessionBuyers';
import '../styles/agentPageShell.css';

type Tab = 'tenant' | 'landlord' | 'buyer';
type DrawerKind = 'tenant' | 'landlord' | 'buyer';

type BuyerRow = SessionBuyer;

interface AgentClientsPageProps {
  tenants?: Tenant[];
  properties?: Property[];
  onAddLandlord?: () => void;
  onAddBuyer?: () => void;
  onAddTenant?: () => void;
  onSelectLandlord?: (landlord: Landlord) => void;
  onSelectTenant?: (tenant: Tenant) => void;
  onEditLandlord?: (landlord: Landlord) => void;
  onEditTenant?: (tenant: Tenant) => void;
  /** When true, open the Add Tenant flow once on mount (e.g. from a dashboard CTA). */
  openAddOnMount?: boolean;
  onAddOpenedOnMount?: () => void;
}

function money(n: number): string {
  return `£${Number(n || 0).toLocaleString('en-GB')}`;
}

function entityLabel(v?: string): string {
  return v === 'individual' ? 'Individual' : v === 'joint' ? 'Joint owners' : v === 'company' ? 'Limited company' : v || '';
}

function taxLabel(v?: string): string {
  return v === 'uk_resident' ? 'UK Resident' : v === 'overseas' ? 'Overseas / Non-resident' : v || '';
}

function purposeLabel(v?: string): string {
  return v === 'rent' ? 'Renting out' : v === 'sale' ? 'Selling' : v === 'both' ? 'Rentals & sales' : v || '';
}

/**
 * Agent Clients — list UI + AddAgentClientModal (Add owner design).
 * Landlords: GET/POST /agents/landlords. Tenants: live portfolio. Buyers: session until API exists.
 */
export function AgentClientsPage({
  tenants = [],
  properties = [],
  onAddLandlord,
  onAddBuyer,
  onAddTenant,
  onSelectLandlord,
  onSelectTenant,
  onEditLandlord,
  onEditTenant,
  openAddOnMount = false,
  onAddOpenedOnMount,
}: AgentClientsPageProps) {
  const { landlords, isLoading: landlordsLoading } = useLandlords({
    enabled: true,
    preferAgentApi: true,
  });

  const [tab, setTab] = useState<Tab>('tenant');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [buyers, setBuyers] = useState<BuyerRow[]>(() => loadSessionBuyers());
  const [drawer, setDrawer] = useState<{ kind: DrawerKind; id: string } | null>(null);

  useEffect(() => {
    setBuyers(loadSessionBuyers());
  }, []);

  const activeTenants = useMemo(
    () => tenants.filter((t) => t.status !== 'ended'),
    [tenants],
  );

  const ctaLabel =
    tab === 'tenant' ? 'Add Tenant' : tab === 'landlord' ? 'Add Landlord / Owner' : 'Add Property Buyer';

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeTenants;
    return activeTenants.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.email.toLowerCase().includes(q) ||
        (t.propertyAddress || '').toLowerCase().includes(q),
    );
  }, [activeTenants, search]);

  const filteredLandlords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return landlords;
    return landlords.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        (l.company || '').toLowerCase().includes(q),
    );
  }, [landlords, search]);

  const filteredBuyers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return buyers;
    return buyers.filter(
      (b) => b.name.toLowerCase().includes(q) || b.email.toLowerCase().includes(q),
    );
  }, [buyers, search]);

  /**
   * CTA — all three open full pages (like Add Tenant), not overlays.
   */
  const handleAddCta = () => {
    setDrawer(null);
    if (tab === 'tenant') {
      onAddTenant?.();
      return;
    }
    if (tab === 'landlord') {
      onAddLandlord?.();
      return;
    }
    onAddBuyer?.();
  };

  const openAddOnMountHandled = useRef(false);
  useEffect(() => {
    if (!openAddOnMount) {
      openAddOnMountHandled.current = false;
      return;
    }
    if (openAddOnMountHandled.current) return;
    openAddOnMountHandled.current = true;
    onAddTenant?.();
    onAddOpenedOnMount?.();
  }, [openAddOnMount, onAddTenant, onAddOpenedOnMount]);

  const passportLabel = (t: Tenant) => {
    if (t.referencingStatus === 'complete') return { text: 'Shared & Verified', ok: true };
    if (t.referencingStatus === 'in-progress') return { text: 'Invite Sent', ok: false };
    return { text: 'Not Invited', ok: false };
  };

  const drawerRecord = useMemo(() => {
    if (!drawer) return null;
    if (drawer.kind === 'tenant') {
      const t = activeTenants.find((x) => x.id === drawer.id);
      return t
        ? {
            title: t.name,
            rows: [
              ['Email', t.email],
              ['Phone', t.phone || '—'],
              ['Property', t.propertyAddress || 'Unassigned'],
              ['Stage', t.status === 'active' ? 'Active Tenant' : 'Applicant'],
              ['Passport', passportLabel(t).text],
              ['Rent', `${money(t.rentAmount)} / month`],
            ],
          }
        : null;
    }
    if (drawer.kind === 'landlord') {
      const o = landlords.find((x) => x.id === drawer.id);
      return o
        ? {
            title: o.name,
            rows: [
              ['Email', o.email],
              ['Phone', o.phone || '—'],
              ['Company', o.company || '—'],
              ['Structure', entityLabel(o.entityType) || '—'],
              ['Reg. number', o.companyRegNumber || '—'],
              ['Tax residency', taxLabel(o.taxResidency) || '—'],
              ['Instruction', purposeLabel(o.purpose) || '—'],
              ['Service tier', o.serviceTier || '—'],
              ['Properties', `${o.propertyCount} home${o.propertyCount === 1 ? '' : 's'}`],
              ['Status', o.status],
              ['Notes', o.notes || '—'],
            ],
          }
        : null;
    }
    const b = buyers.find((x) => x.id === drawer.id);
    if (!b) return null;
    const prop = b.interestedPropertyId
      ? properties.find((p) => p.id === b.interestedPropertyId)
      : null;
    return {
      title: b.name,
      rows: [
        ['Email', b.email],
        ['Phone', b.phone || '—'],
        ['Max Budget', money(b.maxBudget)],
        ['Interested Home', prop?.address || 'General register'],
        ['Lawyer', b.lawyerFirm || 'Not appointed'],
        ['Funds', b.fundsVerified ? 'Verified' : 'Awaiting upload'],
      ],
    };
  }, [drawer, activeTenants, landlords, buyers, properties]);

  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        <div className="agent-page-inset agent-page-inset--header max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0">
              Clients
            </h1>
            <p className="font-nunito-sans text-xs text-[#136C9E] mt-1.5 mb-0 line-clamp-2 max-w-xl">
              Tenant and landlord records here are the people who sign in to their own portals.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddCta}
            className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{ctaLabel}</span>
          </button>
        </div>
      </header>

      <div className="agent-page-inset max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
        {toast ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#136C9E] flex items-start justify-between gap-3">
            <span>{toast}</span>
            <button type="button" className="text-[#64748B]" onClick={() => setToast(null)} aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : null}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-[#E2E8F0] shadow-sm"
            role="tablist"
          >
            {(
              [
                { id: 'tenant' as const, label: `Tenants (${activeTenants.length})`, icon: User, active: 'bg-[#136C9E] text-white' },
                {
                  id: 'landlord' as const,
                  label: `Landlords & Owners (${landlords.length})`,
                  icon: Building2,
                  active: 'bg-[#136C9E] text-white',
                },
                {
                  id: 'buyer' as const,
                  label: `Property Buyers (${buyers.length})`,
                  icon: Home,
                  active: 'bg-[#DC5F12] text-white',
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const on = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(t.id)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold inline-flex items-center gap-2 transition-colors ${
                    on ? t.active : 'text-[#475569] hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
              );
            })}
          </div>
          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B] pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or property..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-base md:text-sm text-[#1E293B]"
            />
          </div>
        </div>

        {tab === 'tenant' && (
          <ClientTable
            headers={[
              'Tenant / Applicant',
              'Rental Home',
              'Canonical Rent',
              'Stage',
              '5-Part Passport',
              'Deposit Scheme',
              'Actions',
            ]}
            empty="No tenants match."
            rows={filteredTenants.map((t) => {
              const pass = passportLabel(t);
              return {
                key: t.id,
                onOpen: () => setDrawer({ kind: 'tenant', id: t.id }),
                cells: [
                  <div key="n">
                    <div className="font-semibold text-[#1E293B]">{t.name}</div>
                    <div className="text-xs text-[#64748B]">{t.email}</div>
                  </div>,
                  <span key="p" className="text-[#334155] font-medium">
                    {t.propertyAddress || 'Unassigned'}
                  </span>,
                  <span key="r" className="font-archivo font-bold text-[#14385C]">
                    {money(t.rentAmount)} / month
                  </span>,
                  <span
                    key="s"
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      t.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-[#136C9E]'
                    }`}
                  >
                    {t.status === 'active' ? 'Confirmed Active Tenant' : 'Rental Applicant'}
                  </span>,
                  <span
                    key="pass"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                      pass.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {pass.text}
                  </span>,
                  <span key="d" className="text-xs text-[#475569]">
                    —
                  </span>,
                ],
              };
            })}
          />
        )}

        {tab === 'landlord' &&
          (landlordsLoading ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#64748B]">
              Loading landlords…
            </div>
          ) : (
            <ClientTable
              headers={[
                'Landlord / Owner',
                'Structure & Tax',
                'Instruction Scope',
                'Linked Properties',
                'Service Tier',
                'ID & Ownership Check',
                'Actions',
              ]}
              empty="No landlords match."
              rows={filteredLandlords.map((o) => ({
                key: o.id,
                onOpen: () => setDrawer({ kind: 'landlord', id: o.id }),
                cells: [
                  <div key="n">
                    <div className="font-semibold text-[#1E293B]">{o.name}</div>
                    <div className="text-xs text-[#64748B]">{o.email}</div>
                  </div>,
                  <span key="c" className="text-xs text-[#475569]">
                    <span className="font-semibold text-[#1E293B] block">
                      {entityLabel(o.entityType) || (o.company ? 'Company' : 'Individual')}
                    </span>
                    <span>{taxLabel(o.taxResidency) || o.company || '—'}</span>
                  </span>,
                  <span key="pu" className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#E8F3F8] text-[#136C9E]">
                    {purposeLabel(o.purpose) || 'Managed client'}
                  </span>,
                  <span key="pc" className="font-semibold text-[#1E293B]">
                    {o.propertyCount} home{o.propertyCount === 1 ? '' : 's'}
                  </span>,
                  <span key="st" className="text-xs text-[#334155]">{o.serviceTier || 'Agency managed'}</span>,
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      o.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {o.status === 'Active' ? 'Verified' : o.status === 'Pending' ? 'Link Sent' : o.status}
                  </span>,
                ],
              }))}
            />
          ))}

        {tab === 'buyer' && (
          <ClientTable
            headers={[
              'Property Buyer',
              'Max Budget',
              'Funding & Chain',
              'Interested Home',
              'ID & Proof of Funds',
              "Buyer's Property Lawyer",
              'Actions',
            ]}
            empty="No buyers match."
            rows={filteredBuyers.map((b) => {
              const prop = b.interestedPropertyId
                ? properties.find((p) => p.id === b.interestedPropertyId)
                : null;
              const funding =
                b.fundingType === 'cash'
                  ? '100% Cash Buyer'
                  : b.fundingType === 'mortgage_aip'
                    ? 'Mortgage Principle Ready'
                    : 'Mortgage Needed';
              const chain =
                b.chainStatus === 'first_time'
                  ? 'First-Time Buyer'
                  : b.chainStatus === 'chain_free'
                    ? 'Chain-Free'
                    : b.chainStatus === 'selling_current_home'
                      ? 'Selling Current Home'
                      : 'Investor';
              return {
                key: b.id,
                onOpen: () => setDrawer({ kind: 'buyer', id: b.id }),
                cells: [
                  <div key="n">
                    <div className="font-semibold text-[#1E293B]">{b.name}</div>
                    <div className="text-xs text-[#64748B]">{b.email}</div>
                  </div>,
                  <span className="font-archivo font-bold text-[#14385C]">{money(b.maxBudget)}</span>,
                  <span className="text-xs text-[#475569]">
                    <span className="font-semibold text-[#1E293B] block">{funding}</span>
                    <span>{chain}</span>
                  </span>,
                  <span className="text-xs font-medium text-[#334155]">
                    {prop?.address || 'General Buyer Register'}
                  </span>,
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      b.fundsVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {b.fundsVerified ? 'Verified' : 'Awaiting Upload'}
                  </span>,
                  <span className="text-xs text-[#475569]">{b.lawyerFirm || 'Not appointed yet'}</span>,
                ],
              };
            })}
          />
        )}
      </div>

      {drawer && drawerRecord ? (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-stretch md:justify-end"
          role="dialog"
          aria-modal="true"
          onClick={() => setDrawer(null)}
        >
          <div
            className="w-full md:max-w-md bg-white rounded-t-2xl md:rounded-none md:rounded-l-2xl h-[85dvh] md:h-[100dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#136C9E]">Client record</span>
                <h2 className="font-archivo text-lg font-bold text-[#14385C] m-0">{drawerRecord.title}</h2>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                onClick={() => setDrawer(null)}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <dl className="space-y-3 text-sm">
                {drawerRecord.rows.map(([dt, dd]) => (
                  <div key={dt}>
                    <dt className="text-xs text-[#64748B]">{dt}</dt>
                    <dd className="font-semibold text-[#1E293B] m-0">{dd}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="p-4 border-t border-[#E2E8F0] flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setDrawer(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
              >
                Close
              </button>
              {drawer.kind === 'tenant' && onEditTenant ? (
                <button
                  type="button"
                  onClick={() => {
                    const t = activeTenants.find((x) => x.id === drawer.id);
                    setDrawer(null);
                    if (t) onEditTenant(t);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#136C9E] text-[#136C9E] font-archivo text-sm font-semibold"
                >
                  Edit
                </button>
              ) : null}
              {drawer.kind === 'landlord' && onEditLandlord ? (
                <button
                  type="button"
                  onClick={() => {
                    const o = landlords.find((x) => x.id === drawer.id);
                    setDrawer(null);
                    if (o) onEditLandlord(o);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#136C9E] text-[#136C9E] font-archivo text-sm font-semibold"
                >
                  Edit
                </button>
              ) : null}
              {drawer.kind === 'tenant' && onSelectTenant ? (
                <button
                  type="button"
                  onClick={() => {
                    const t = activeTenants.find((x) => x.id === drawer.id);
                    setDrawer(null);
                    if (t) onSelectTenant(t);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#136C9E] text-white font-archivo text-sm font-semibold"
                >
                  Full profile
                </button>
              ) : null}
              {drawer.kind === 'landlord' && onSelectLandlord ? (
                <button
                  type="button"
                  onClick={() => {
                    const o = landlords.find((x) => x.id === drawer.id);
                    setDrawer(null);
                    if (o) onSelectLandlord(o);
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#136C9E] text-white font-archivo text-sm font-semibold"
                >
                  Full profile
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

    </div>
  );
}

function ClientTable({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  empty: string;
  rows: { key: string; cells: ReactNode[]; onOpen: () => void }[];
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#64748B] font-archivo">
              {headers.map((h, i) => (
                <th key={h} className={`py-3.5 px-4${i === headers.length - 1 ? ' text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-sm">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="py-8 text-center text-[#64748B]">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.key} className="hover:bg-[#F8FAFC]">
                  {row.cells.map((cell, i) => (
                    <td
                      key={i}
                      className={`py-3.5 px-4${i < 2 ? ' cursor-pointer' : ''}`}
                      onClick={i < 2 ? row.onOpen : undefined}
                    >
                      {cell}
                    </td>
                  ))}
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={row.onOpen}
                      className="min-h-[36px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#136C9E] hover:bg-[#E8F3F8]"
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AgentClientsPage;
