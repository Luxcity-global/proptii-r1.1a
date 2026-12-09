import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  FileSignature,
  Home,
  Kanban,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import { InfoButton } from '../common/InfoButton';
import {
  getPropertySafetyHealth,
  LETTINGS_PIPELINE_STAGES,
  SALES_PIPELINE_STAGES,
  useAgentPrototypeStore,
} from '../../services/agentPrototypeStore';
import type { AgentNavScreen } from './AgentPortalLayout';

interface AgentDashboardViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
  onOpenOnboarding: () => void;
  onQuickAction: (action: 'add-property' | 'add-tenant' | 'add-landlord' | 'add-buyer' | 'new-deal') => void;
}

export const AgentDashboardView: React.FC<AgentDashboardViewProps> = ({
  onNavigate,
  onOpenOnboarding,
  onQuickAction,
}) => {
  const { state } = useAgentPrototypeStore();
  const { agencyProfile, properties, tenants, owners, buyers, viewings, buyerFundsChecks, pipelineDeals } = state;
  const [hoveredDonutSegment, setHoveredDonutSegment] = useState<'occupied' | 'vacant' | 'sale' | null>(null);
  const [hoveredFeeBar, setHoveredFeeBar] = useState<string | null>(null);

  const rentalProps = properties.filter((p) => p.listingKind === 'rent');
  const saleProps = properties.filter((p) => p.listingKind === 'sale');
  const occupiedRentals = rentalProps.filter((p) => p.occupancy === 'occupied').length;
  const vacantRentals = rentalProps.length - occupiedRentals;
  const saleCount = saleProps.length;

  const monthlyRentBook = rentalProps.reduce((sum, p) => sum + (p.canonicalPrice || 0), 0);
  const monthlyMgmtFees = Math.round(monthlyRentBook * (agencyProfile.rentalManagementFeePct / 100));
  const expectedSalesCommission = pipelineDeals
    .filter((d) => d.track === 'sales')
    .reduce((sum, d) => sum + d.expectedFee, 0);
  const combinedFeeHeadline = monthlyMgmtFees + expectedSalesCommission;

  const lettingsDeals = pipelineDeals.filter((d) => d.track === 'lettings');
  const salesDeals = pipelineDeals.filter((d) => d.track === 'sales');
  const pendingViewings = viewings.filter((v) => v.status === 'pending');
  const pendingFunds = buyerFundsChecks.filter((c) => !c.verified);

  const agencyInitials = agencyProfile.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'AG';

  const feeBars = [
    { label: 'OCT', rentFee: Math.round(monthlyMgmtFees * 0.72), salesComm: Math.round(expectedSalesCommission * 0.44) },
    { label: 'NOV', rentFee: Math.round(monthlyMgmtFees * 0.84), salesComm: Math.round(expectedSalesCommission * 0.62) },
    { label: 'DEC', rentFee: Math.round(monthlyMgmtFees * 0.78), salesComm: Math.round(expectedSalesCommission * 0.51) },
    { label: 'JAN', rentFee: Math.round(monthlyMgmtFees * 0.91), salesComm: Math.round(expectedSalesCommission * 0.76) },
    { label: 'FEB', rentFee: Math.round(monthlyMgmtFees * 0.95), salesComm: Math.round(expectedSalesCommission * 0.84) },
    { label: 'MAR', rentFee: monthlyMgmtFees, salesComm: expectedSalesCommission },
  ].map((row) => ({
    ...row,
    value: row.rentFee + row.salesComm,
  }));
  const maxBar = Math.max(...feeBars.map((b) => b.value), 1);

  const totalProps = properties.length;
  const occPct = totalProps > 0 ? occupiedRentals / totalProps : 0;
  const vacPct = totalProps > 0 ? vacantRentals / totalProps : 0;
  const salePct = totalProps > 0 ? saleCount / totalProps : 0;
  const r = 72;
  const c = 2 * Math.PI * r;
  const occLen = c * occPct;
  const vacLen = c * vacPct;
  const saleLen = c * salePct;

  let donutTooltip = `Occupied Rentals: ${occupiedRentals} (${Math.round(occPct * 100)}%)`;
  if (hoveredDonutSegment === 'vacant') {
    donutTooltip = `Empty Rentals: ${vacantRentals} (${Math.round(vacPct * 100)}%)`;
  } else if (hoveredDonutSegment === 'sale') {
    donutTooltip = `For Sale: ${saleCount} (${Math.round(salePct * 100)}%)`;
  }

  const safetyAssessments = properties.map((p) => ({
    property: p,
    health: getPropertySafetyHealth(p),
  }));
  const attentionSafety = safetyAssessments.filter((item) => item.health.status !== 'valid');

  const trackLabel =
    agencyProfile.operatingTrack === 'both'
      ? 'Rentals & Property Sales'
      : agencyProfile.operatingTrack === 'rent'
        ? 'Rentals Only'
        : 'Property Sales Only';

  return (
    <div className="w-full">
      <AgentPageHeader
        title={agencyProfile.name}
        accent={`· ${agencyProfile.branchCity}`}
        badge={trackLabel}
        subtitle="Track multi-owner rentals and property sales together without losing sight of compliance or client handoffs."
        secondaryAction={{
          label: 'Open Pipeline',
          icon: <Kanban className="w-4 h-4" />,
          onClick: () => onNavigate('pipeline'),
        }}
        primaryAction={{
          label: 'Add Property',
          icon: <Plus className="w-4 h-4" />,
          onClick: () => onQuickAction('add-property'),
        }}
      />

      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">

      {/* High-Level 3 Stat Cards — Matching Landlord & Tenant Dashboard Gradient Cards */}
      <section className="top-stat-grid ll-top-stat-grid" style={{ marginBottom: 0 }}>
        {/* Card 1: Agency Profile Summary */}
        <div className="stat-card-gradient card-profile ll-card-profile">
          <div className="state-normal">
            <div className="profile-info-group">
              <div className="user-avatar-wrap ll-profile-avatar-wrap">
                <div className="user-avatar ll-profile-avatar">
                  <span className="user-avatar-initials ll-profile-avatar-initials">
                    {agencyInitials}
                  </span>
                </div>
                <div className="avatar-status-badge ll-avatar-badge" title={`${agencyProfile.redressScheme} Verified`}>
                  <Check size={10} color="#fff" strokeWidth={3.5} />
                </div>
              </div>
              <h3>{agencyProfile.name}</h3>
              <div className="profile-email ll-profile-email" title={agencyProfile.redressScheme}>
                {agencyProfile.redressScheme} · {agencyProfile.redressNumber}
              </div>
              <div className="profile-phone ll-profile-phone">
                {agencyProfile.branchCity} ·{' '}
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  className="underline font-semibold text-[#136C9E] bg-transparent border-0 p-0 cursor-pointer"
                >
                  Edit Setup
                </button>
              </div>
            </div>
            <div className="profile-pill-stats ll-pill-stats">
              <div
                className="pill-stat ll-pill-stat"
                onClick={() => onNavigate('properties')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onNavigate('properties');
                  }
                }}
                title="View all homes"
              >
                <span className="pill-stat-icon ll-pill-icon">
                  <Home size={18} />
                </span>
                <div className="pill-stat-content">
                  <div className="pill-stat-label ll-pill-label">Homes</div>
                  <div className="pill-stat-val ll-pill-val">{properties.length}</div>
                </div>
              </div>
              <div
                className="pill-stat ll-pill-stat"
                onClick={() => onNavigate('pipeline')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onNavigate('pipeline');
                  }
                }}
                title="Open Lettings & Sales Pipeline"
              >
                <span className="pill-stat-icon alert-icon ll-pill-icon alert">
                  <Kanban size={18} />
                </span>
                <div className="pill-stat-content">
                  <div className="pill-stat-label ll-pill-label">Pipeline</div>
                  <div className="pill-stat-val ll-pill-val">{pipelineDeals.length}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Fees & Sales Commission Pipeline */}
        <div
          className="stat-card-gradient card-revenue ll-card-revenue cursor-pointer"
          onClick={() => onNavigate('analytics')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNavigate('analytics');
            }
          }}
          title="Open Agency Analytics"
        >
          <div className="state-normal h-full flex flex-col justify-between">
            <div>
              <div className="card-rev-header ll-card-rev-header">
                <span className="label">FEES &amp; SALES COMMISSION</span>
                <div className="card-rev-badge ll-card-rev-badge">£</div>
              </div>
              <div className="mt-1">
                <div className="revenue-amount ll-revenue-amount">
                  £ {combinedFeeHeadline.toLocaleString()}
                </div>
                <div className="revenue-sub ll-revenue-sub">
                  £{monthlyMgmtFees.toLocaleString()}/MO RENT · £{expectedSalesCommission.toLocaleString()} SALES
                </div>
              </div>
            </div>
            <div className="revenue-chart-wrapper">
              <div
                className="revenue-bar-chart ll-revenue-chart"
                style={{ height: 90 }}
                aria-hidden="true"
                onMouseLeave={() => setHoveredFeeBar(null)}
              >
                <div className="chart-baseline" />
                {feeBars.map((row) => {
                  const isHovered = hoveredFeeBar === row.label;
                  const barHeightPct = Math.max(18, Math.round((row.value / maxBar) * 58));
                  const hasRent = row.rentFee > 0;
                  const hasSales = row.salesComm > 0;
                  const rawRentShare = row.value > 0 ? Math.round((row.rentFee / row.value) * 100) : 50;
                  const rentSharePct =
                    hasRent && hasSales ? Math.min(70, Math.max(32, rawRentShare)) : hasRent ? 100 : 0;
                  const salesSharePct = 100 - rentSharePct;

                  return (
                    <div
                      key={row.label}
                      className="rev-bar-wrap ll-rev-bar-wrap min-w-0 relative"
                      onMouseEnter={() => setHoveredFeeBar(row.label)}
                      onMouseLeave={() => setHoveredFeeBar((prev) => (prev === row.label ? null : prev))}
                    >
                      <div
                        className={`pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg bg-white/95 shadow-sm border border-slate-200/80 flex flex-col items-center whitespace-nowrap z-10 transition-all duration-150 ${
                          isHovered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
                        }`}
                      >
                        <span className="text-[9px] font-bold tracking-wide text-[#333973] leading-none">
                          {row.label} · £{row.value.toLocaleString()}
                        </span>
                        <span className="text-[9px] font-bold leading-tight mt-0.5">
                          <span className="text-[#136C9E]">£{row.rentFee.toLocaleString()}</span>
                          <span className="text-slate-400"> / </span>
                          <span className="text-[#0284C7]">£{row.salesComm.toLocaleString()}</span>
                        </span>
                      </div>
                      <div
                        className="ll-rev-bar overflow-hidden flex flex-col justify-end"
                        style={{
                          height: `${barHeightPct}%`,
                          backgroundColor: isHovered ? 'transparent' : 'rgba(255, 255, 255, 0.95)',
                        }}
                      >
                        {isHovered ? (
                          <>
                            {salesSharePct > 0 && (
                              <div
                                style={{
                                  height: `${salesSharePct}%`,
                                  backgroundColor: '#38BDF8',
                                  width: '100%',
                                }}
                              />
                            )}
                            {rentSharePct > 0 && (
                              <div
                                style={{
                                  height: `${rentSharePct}%`,
                                  backgroundColor: '#136C9E',
                                  width: '100%',
                                }}
                              />
                            )}
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Portfolio Mix Donut */}
        <div className="stat-card-gradient card-occupancy ll-card-occupancy">
          <div className="state-normal">
            <div className="card-occ-header ll-card-occ-header">
              <span className="label">PORTFOLIO MIX</span>
              <div className="card-occ-badge ll-card-occ-badge">
                <Check size={14} strokeWidth={3} />
              </div>
            </div>
            <div className="occupancy-body ll-occupancy-body">
              <div
                className="donut-gauge ll-donut-wrap"
                aria-label={`Portfolio mix across ${totalProps} homes`}
                onMouseLeave={() => setHoveredDonutSegment(null)}
              >
                <div className={`donut-tooltip-badge${hoveredDonutSegment ? ' visible' : ''}`}>
                  {donutTooltip}
                </div>
                <svg
                  className="donut-svg ll-donut-svg"
                  viewBox="0 0 200 200"
                  aria-hidden="true"
                  style={{ transform: 'rotate(-90deg)' }}
                >
                  <circle
                    cx="100"
                    cy="100"
                    r={r}
                    className={`donut-green-arc${hoveredDonutSegment === 'occupied' ? ' active-highlight' : ''}`}
                    strokeDasharray={`${occLen} ${c}`}
                    onMouseEnter={() => setHoveredDonutSegment('occupied')}
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r={r}
                    className={`donut-white-arc${hoveredDonutSegment === 'vacant' ? ' active-highlight' : ''}`}
                    strokeDasharray={`${vacLen} ${c}`}
                    strokeDashoffset={-occLen}
                    onMouseEnter={() => setHoveredDonutSegment('vacant')}
                  />
                  {saleLen > 0 && (
                    <circle
                      cx="100"
                      cy="100"
                      r={r}
                      fill="none"
                      stroke="#DC5F12"
                      strokeWidth="38"
                      strokeDasharray={`${saleLen} ${c}`}
                      strokeDashoffset={-(occLen + vacLen)}
                      strokeLinecap="butt"
                      onMouseEnter={() => setHoveredDonutSegment('sale')}
                    />
                  )}
                </svg>
              </div>
              <div className="occupancy-meta ll-occ-meta">
                <span className="meta-label ll-meta-label">Total Homes</span>
                <span className="meta-val ll-meta-val">{totalProps}</span>
              </div>
            </div>
            <div className="occupancy-legend ll-occ-legend">
              <div
                className="legend-item ll-legend-item"
                onMouseEnter={() => setHoveredDonutSegment('occupied')}
                onMouseLeave={() => setHoveredDonutSegment(null)}
              >
                <span className="legend-box occupied ll-legend-box occupied" />
                <span>Lived In - {occupiedRentals}</span>
              </div>
              <div
                className="legend-item ll-legend-item"
                onMouseEnter={() => setHoveredDonutSegment('vacant')}
                onMouseLeave={() => setHoveredDonutSegment(null)}
              >
                <span className="legend-box vacant ll-legend-box vacant" />
                <span>Empty - {vacantRentals}</span>
              </div>
              <div
                className="legend-item ll-legend-item"
                onMouseEnter={() => setHoveredDonutSegment('sale')}
                onMouseLeave={() => setHoveredDonutSegment(null)}
              >
                <span className="legend-box ll-legend-box" style={{ backgroundColor: '#DC5F12' }} />
                <span>For Sale - {saleCount}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dual-Track Lettings & Sales Pipeline Pulse */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="font-archivo text-base sm:text-lg font-bold text-[#1E293B]">
                Lettings &amp; Sales Pipeline Pulse
              </h2>
              <InfoButton tipKey="lettings_pipeline_stages" />
            </div>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Live snapshot of every rental tenancy progression and property sale in flight.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pipeline')}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#136C9E] text-[#136C9E] hover:bg-[#E8F3F8] font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2 self-start sm:self-auto transition-colors"
          >
            Open Full Pipeline Board
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Lettings Track */}
          <button
            type="button"
            onClick={() => onNavigate('pipeline')}
            className="w-full text-left rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#136C9E] p-4 transition-colors"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="font-archivo text-sm font-bold text-[#136C9E]">
                  Lettings Pipeline
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F3F8] text-[#136C9E]">
                  {lettingsDeals.length} active
                </span>
              </div>
              <span className="text-xs font-semibold text-[#64748B]">
                £{lettingsDeals.reduce((s, d) => s + d.expectedFee, 0).toLocaleString()} / mo fee
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden flex mb-3">
              {LETTINGS_PIPELINE_STAGES.map((stage, idx) => {
                const count = lettingsDeals.filter((d) => d.stage === stage.id).length;
                if (count === 0 || lettingsDeals.length === 0) return null;
                const shades = ['#93C5FD', '#60A5FA', '#3B82F6', '#2563EB', '#1D4ED8', '#136C9E'];
                return (
                  <div
                    key={stage.id}
                    style={{
                      width: `${(count / lettingsDeals.length) * 100}%`,
                      backgroundColor: shades[idx % shades.length],
                    }}
                    title={`${stage.shortLabel}: ${count}`}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569]">
              {LETTINGS_PIPELINE_STAGES.filter((s) => lettingsDeals.some((d) => d.stage === s.id)).map((stage) => {
                const count = lettingsDeals.filter((d) => d.stage === stage.id).length;
                return (
                  <span key={stage.id} className="inline-flex items-center gap-1 font-medium">
                    <strong className="font-archivo text-[#1E293B]">{count}</strong> {stage.shortLabel}
                  </span>
                );
              })}
              {lettingsDeals.length === 0 && (
                <span className="text-[#94A3B8]">No active lettings deals</span>
              )}
            </div>
          </button>

          {/* Sales Track */}
          <button
            type="button"
            onClick={() => onNavigate('pipeline')}
            className="w-full text-left rounded-xl bg-orange-50/40 border border-orange-200/70 hover:border-[#DC5F12] p-4 transition-colors"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="font-archivo text-sm font-bold text-[#DC5F12]">
                  Sales Pipeline
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-[#DC5F12]">
                  {salesDeals.length} active
                </span>
              </div>
              <span className="text-xs font-semibold text-[#64748B]">
                £{expectedSalesCommission.toLocaleString()} expected commission
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-orange-100 overflow-hidden flex mb-3">
              {SALES_PIPELINE_STAGES.map((stage, idx) => {
                const count = salesDeals.filter((d) => d.stage === stage.id).length;
                if (count === 0 || salesDeals.length === 0) return null;
                const shades = ['#FDBA74', '#FB923C', '#F97316', '#EA580C', '#DC5F12', '#C2410C'];
                return (
                  <div
                    key={stage.id}
                    style={{
                      width: `${(count / salesDeals.length) * 100}%`,
                      backgroundColor: shades[idx % shades.length],
                    }}
                    title={`${stage.shortLabel}: ${count}`}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#475569]">
              {SALES_PIPELINE_STAGES.filter((s) => salesDeals.some((d) => d.stage === s.id)).map((stage) => {
                const count = salesDeals.filter((d) => d.stage === stage.id).length;
                return (
                  <span key={stage.id} className="inline-flex items-center gap-1 font-medium">
                    <strong className="font-archivo text-[#1E293B]">{count}</strong> {stage.shortLabel}
                  </span>
                );
              })}
              {salesDeals.length === 0 && (
                <span className="text-[#94A3B8]">No active sales deals</span>
              )}
            </div>
          </button>
        </div>
      </section>

      {/* Today's Action Queue + Legal & Safety Readiness */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
          <h2 className="font-archivo text-base font-bold text-[#1E293B] mb-1">
            Today’s Action Queue
          </h2>
          <p className="text-xs text-[#64748B] mb-4">
            Items waiting on your branch or another Proptii portal.
          </p>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigate('viewings')}
              className="w-full min-h-[56px] rounded-xl border border-[#E2E8F0] hover:border-[#136C9E] bg-[#F8FAFC] p-3 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CalendarDays className="w-5 h-5 text-[#136C9E] shrink-0" />
                <div className="min-w-0">
                  <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                    {pendingViewings.length} viewing request{pendingViewings.length === 1 ? '' : 's'} to review
                  </div>
                  <div className="text-xs text-[#64748B] truncate">
                    Currently Lived In homes send a 24-Hour Written Notice automatically
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('referencing')}
              className="w-full min-h-[56px] rounded-xl border border-[#E2E8F0] hover:border-[#136C9E] bg-[#F8FAFC] p-3 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Users className="w-5 h-5 text-[#DC5F12] shrink-0" />
                <div className="min-w-0">
                  <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                    {pendingFunds.length} Buyer ID &amp; Proof of Funds check{pendingFunds.length === 1 ? '' : 's'} open
                  </div>
                  <div className="text-xs text-[#64748B] truncate">
                    Verify funds before submitting offers to the Seller Portal
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('contracts')}
              className="w-full min-h-[56px] rounded-xl border border-[#E2E8F0] hover:border-[#136C9E] bg-[#F8FAFC] p-3 flex items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileSignature className="w-5 h-5 text-[#136C9E] shrink-0" />
                <div className="min-w-0">
                  <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                    {state.contracts.filter((c) => c.status === 'waiting').length} agreement(s) awaiting signature
                  </div>
                  <div className="text-xs text-[#64748B] truncate">
                    Standard Rental Agreements check Gas &amp; Electrical safety first
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
            </button>
          </div>
        </div>

        {/* Legal & Safety Readiness */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="font-archivo text-base font-bold text-[#1E293B]">
              Legal &amp; Safety Readiness
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('files')}
              className="min-h-[44px] -my-2 text-xs font-semibold text-[#136C9E] hover:underline"
            >
              Open Files →
            </button>
          </div>
          <p className="text-xs text-[#64748B] mb-4">
            UTC-verified expiry checks across Annual Gas Safety Checks and Electrical Safety Reports.
          </p>

          <div className="space-y-2.5">
            {safetyAssessments.slice(0, 4).map(({ property, health }) => {
              const badgeClass =
                health.status === 'expired'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : health.status === 'expiring-soon'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200';
              return (
                <div
                  key={property.id}
                  className="rounded-xl border border-[#E2E8F0] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                      {property.address}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      Gas: {health.gasLabel} · Electrical: {health.electricalLabel}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 self-start sm:self-center ${badgeClass}`}
                  >
                    {health.status === 'valid' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {health.plainLabel}
                  </span>
                </div>
              );
            })}
          </div>
          {attentionSafety.length > 0 && (
            <p className="mt-3 text-xs font-medium text-rose-700">
              {attentionSafety.length} home(s) need certificate renewal before dispatching a Standard Rental Agreement.
            </p>
          )}
        </div>
      </section>
      </div>
    </div>
  );
};

export default AgentDashboardView;
