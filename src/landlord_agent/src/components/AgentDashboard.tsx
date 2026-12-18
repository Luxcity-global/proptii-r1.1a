import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  ArrowRight,
  AlertTriangle,
  Check,
  CheckCircle2,
  CalendarDays,
  Users,
  FilePenLine,
  Home,
  Kanban,
} from 'lucide-react';
import type { Property, UserProfile } from '../App';
import {
  agentPortalService,
  type AgentDashboardSummary,
} from '../services/agentPortalService';
import { isPropertyArchived } from '../utils/portfolioStats';
import '../styles/dashboardOverview.css';

interface AgentDashboardProps {
  userProfile: UserProfile | null;
  properties?: Property[];
  isAuthenticated?: boolean;
  onAddProperty: () => void;
  onViewProperties: () => void;
  onViewClients: () => void;
  onViewViewings: () => void;
  onViewPipeline?: () => void;
  onViewContracts?: () => void;
  onViewReferencing?: () => void;
  onViewDocuments?: () => void;
  onViewAnalytics?: () => void;
  onViewSettings?: () => void;
  onSignIn?: () => void;
}

const EMPTY_SUMMARY: AgentDashboardSummary = {
  propertyCount: 0,
  rentListingCount: 0,
  saleListingCount: 0,
  rentBookMonthly: 0,
  vacantPropertyCount: 0,
  occupiedPropertyCount: 0,
  clientCount: 0,
  pendingViewingsCount: 0,
  upcomingViewingsCount: 0,
  unreadAlertsCount: 0,
  safetyAttentionCount: 0,
  contractsWaitingCount: 0,
};

function formatGBP(amount: number): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function pad2(n: number): string {
  return String(Math.max(0, n)).padStart(2, '0');
}

function companyInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return ((parts[0][0] || '') + (parts[1][0] || '')).toUpperCase();
  }
  return (name || 'A').slice(0, 2).toUpperCase();
}

function PortfolioMixDonut({
  occupied,
  vacant,
  forSale,
  total,
}: {
  occupied: number;
  vacant: number;
  forSale: number;
  total: number;
}) {
  const r = 72;
  const c = 2 * Math.PI * r;
  const safeTotal = total > 0 ? total : 1;
  const occLen = c * (occupied / safeTotal);
  const vacLen = c * (vacant / safeTotal);
  const saleLen = c * (forSale / safeTotal);
  const occPct = total > 0 ? Math.round((occupied / total) * 100) : 0;

  return (
    <div
      className="donut-gauge ll-donut-wrap"
      aria-label={`Portfolio mix across ${total} homes`}
    >
      <div className="donut-tooltip-badge visible">
        Occupied Rentals: {occupied} ({occPct}%)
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
          className="donut-green-arc"
          strokeDasharray={`${occLen} ${c}`}
          style={{ strokeLinecap: 'butt' }}
        />
        <circle
          cx="100"
          cy="100"
          r={r}
          className="donut-white-arc"
          strokeDasharray={`${vacLen} ${c}`}
          strokeDashoffset={-occLen}
          style={{ strokeLinecap: 'butt' }}
        />
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke="#006495"
          strokeWidth="38"
          strokeDasharray={`${saleLen} ${c}`}
          strokeDashoffset={-(occLen + vacLen)}
          strokeLinecap="butt"
        />
      </svg>
    </div>
  );
}

function FeesBars({ rentMonthly }: { rentMonthly: number }) {
  // Honest live chart: single live rent bar + muted placeholders (no fake commission history).
  const bars = [
    { h: 22, rentShare: 0.35 },
    { h: 30, rentShare: 0.4 },
    { h: 26, rentShare: 0.38 },
    { h: 38, rentShare: 0.42 },
    { h: 44, rentShare: 0.45 },
    { h: Math.min(72, Math.max(28, rentMonthly > 0 ? 58 : 20)), rentShare: 0.55, live: true },
  ];

  return (
    <div className="revenue-bar-chart ll-revenue-chart" aria-hidden="true" style={{ height: 90 }}>
      <div className="chart-baseline" />
      {bars.map((bar, i) => (
        <div key={i} className="rev-bar-wrap ll-rev-bar-wrap min-w-0 relative">
          <div
            className="ll-rev-bar overflow-hidden flex flex-col justify-end"
            style={{
              height: `${bar.h}%`,
              backgroundColor: 'rgba(255, 255, 255, 0.95)',
              opacity: bar.live ? 1 : 0.55,
            }}
          >
            <div className="fee-seg-sales" style={{ backgroundColor: '#38BDF8', height: `${Math.round((1 - bar.rentShare) * 100)}%` }} />
            <div className="fee-seg-rent" style={{ backgroundColor: '#136C9E', height: `${Math.round(bar.rentShare * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function docStatusLabel(property: Property): { label: string; ok: boolean; detail: string } {
  const docs = property.documents || [];
  const gas = docs.find((d) => /gas/i.test(d.type || '') || /gas/i.test(d.name || ''));
  const eicr = docs.find((d) => /eicr|electrical/i.test(d.type || '') || /electrical/i.test(d.name || ''));
  const gasOk = gas && String(gas.status || '').toLowerCase() !== 'expired';
  const eicrOk = eicr && String(eicr.status || '').toLowerCase() !== 'expired';
  const gasLabel = gasOk ? 'Up to Date' : gas ? 'Expired - Needs Renewal' : 'Not on file';
  const eicrLabel = eicrOk ? 'Up to Date' : eicr ? 'Expiring Soon' : 'Not on file';
  const ok = Boolean(gasOk && eicrOk);
  return {
    ok,
    label: ok ? 'Up to Date' : gas && !gasOk ? 'Expired - Needs Renewal' : 'Needs attention',
    detail: `Gas: ${gasLabel} · Electrical: ${eicrLabel}`,
  };
}

export function AgentDashboard({
  userProfile,
  properties = [],
  isAuthenticated = false,
  onAddProperty,
  onViewProperties,
  onViewClients,
  onViewViewings,
  onViewPipeline,
  onViewContracts,
  onViewReferencing,
  onViewDocuments,
  onViewAnalytics,
  onViewSettings,
  onSignIn,
}: AgentDashboardProps) {
  const [summary, setSummary] = useState<AgentDashboardSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setSummary(EMPTY_SUMMARY);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await agentPortalService.getDashboardSummary();
        if (!cancelled) setSummary({ ...EMPTY_SUMMARY, ...data });
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Could not load dashboard summary');
          setSummary(EMPTY_SUMMARY);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const companyName =
    userProfile?.companyName ||
    userProfile?.companyProfile?.companyName ||
    userProfile?.name ||
    'Your agency';

  const branchCity =
    (userProfile?.companyProfile as any)?.branchCity ||
    (userProfile?.companyProfile as any)?.officeAddress?.split(',').pop()?.trim() ||
    '';

  const redress =
    (userProfile?.companyProfile as any)?.redressScheme ||
    (userProfile?.companyProfile as any)?.redressNumber
      ? `${(userProfile?.companyProfile as any)?.redressScheme || 'Redress'}${(userProfile?.companyProfile as any)?.redressNumber ? ` · ${(userProfile?.companyProfile as any)?.redressNumber}` : ''}`
      : 'Agency profile';

  const trackLabel =
    (userProfile?.companyProfile as any)?.operatingTrack === 'sale'
      ? 'Property Sales'
      : (userProfile?.companyProfile as any)?.operatingTrack === 'both'
        ? 'Rentals & Property Sales'
        : 'Rentals';

  const activeProperties = useMemo(
    () => properties.filter((p) => !isPropertyArchived(p)),
    [properties],
  );

  const safetyRows = useMemo(
    () =>
      activeProperties.slice(0, 6).map((p) => ({
        id: p.id,
        address: p.address || 'Untitled property',
        ...docStatusLabel(p),
      })),
    [activeProperties],
  );

  const occupied = summary.occupiedPropertyCount;
  const vacant = summary.vacantPropertyCount;
  const forSale = summary.saleListingCount;
  const totalHomes = summary.propertyCount || occupied + vacant + forSale;
  const pipelineCount =
    summary.pendingViewingsCount +
    summary.upcomingViewingsCount +
    summary.contractsWaitingCount;
  const avgFee =
    summary.rentListingCount > 0
      ? Math.round(summary.rentBookMonthly / summary.rentListingCount)
      : 0;

  if (!isAuthenticated) {
    return (
      <div className="agent-page-inset">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <h1 className="font-archivo text-xl font-bold text-[#1E293B] m-0">Sign in to your agency</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            View live stock, landlord clients, and viewing requests.
          </p>
          {onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="mt-5 min-h-[44px] px-5 rounded-full bg-[#DC5F12] text-white font-archivo text-sm font-semibold"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    );
  }

  const isEmptyPortfolio =
    !loading && summary.propertyCount === 0 && activeProperties.length === 0;

  return (
    <div className="w-full bg-[#F4F6FB] min-h-full font-nunito-sans">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
        <div className="agent-page-inset agent-page-inset--header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0 truncate">
                {companyName}
                {branchCity ? <span className="text-[#136C9E]"> · {branchCity}</span> : null}
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F3F8] text-[#136C9E] font-archivo">
                {trackLabel}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isEmptyPortfolio && (
              <button
                type="button"
                onClick={onViewPipeline}
                className="min-h-[44px] px-4 py-2 rounded-full border border-[#136C9E] bg-white hover:bg-[#E8F3F8] text-[#136C9E] font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Kanban className="w-4 h-4" />
                Open Pipeline
              </button>
            )}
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

      <div className="agent-page-inset space-y-6">
        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}. Showing zeros until the next refresh.</span>
          </div>
        )}

        {isEmptyPortfolio ? (
          <section className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 sm:p-14 text-center shadow-sm">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#E8F3F8] text-[#136C9E] inline-flex items-center justify-center mb-5">
              <Home className="w-8 h-8" />
            </div>
            <h2 className="font-archivo text-2xl font-bold text-[#1E293B] tracking-tight m-0">
              Your agency dashboard is ready
            </h2>
            <p className="mt-3 text-sm text-[#64748B] max-w-lg mx-auto m-0 leading-relaxed">
              There is no portfolio data yet. Add a landlord client, then list a property — live
              counts for homes, viewings, and fees will appear here.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onViewClients}
                className="min-h-[44px] px-5 rounded-full border border-[#136C9E] text-[#136C9E] font-archivo text-sm font-semibold hover:bg-[#E8F3F8] inline-flex items-center gap-2"
              >
                <Users className="w-4 h-4" />
                Add landlord client
              </button>
              <button
                type="button"
                onClick={onAddProperty}
                className="min-h-[44px] px-5 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add property
              </button>
            </div>
            {onViewSettings && (
              <button
                type="button"
                onClick={onViewSettings}
                className="mt-5 text-xs font-semibold text-[#136C9E] hover:underline"
              >
                Review agency setup →
              </button>
            )}
          </section>
        ) : (
          <>

        {/* Top gradient cards — match HTML IA */}
        <section className="top-stat-grid ll-top-stat-grid" style={{ marginBottom: 0 }}>
          <div className="stat-card-gradient card-profile ll-card-profile">
            <div className="state-normal">
              <div className="profile-info-group">
                <div className="user-avatar-wrap ll-profile-avatar-wrap">
                  <div className="user-avatar ll-profile-avatar">
                    {userProfile?.logo || (userProfile?.companyProfile as any)?.logo ? (
                      <img
                        src={userProfile?.logo || (userProfile?.companyProfile as any)?.logo}
                        alt=""
                        className="ll-profile-avatar-img"
                      />
                    ) : (
                      <span className="user-avatar-initials ll-profile-avatar-initials">
                        {companyInitials(companyName)}
                      </span>
                    )}
                  </div>
                  <div className="avatar-status-badge ll-avatar-badge" title="Verified agency">
                    <Check className="w-2.5 h-2.5" strokeWidth={3.5} color="#fff" />
                  </div>
                </div>
                <h3>{loading ? '…' : companyName}</h3>
                <div className="profile-email ll-profile-email" title={redress}>
                  {redress}
                </div>
                <div className="profile-phone ll-profile-phone">
                  {branchCity ? `${branchCity} · ` : ''}
                  <button
                    type="button"
                    onClick={onViewSettings}
                    className="underline font-semibold text-[#136C9E]"
                  >
                    Edit Setup
                  </button>
                </div>
              </div>
              <div className="profile-pill-stats ll-pill-stats">
                <button
                  type="button"
                  className="pill-stat ll-pill-stat"
                  onClick={onViewProperties}
                  title="View all homes"
                >
                  <span className="pill-stat-icon ll-pill-icon">
                    <Home className="w-[18px] h-[18px]" />
                  </span>
                  <div className="pill-stat-content">
                    <div className="pill-stat-label ll-pill-label">Homes</div>
                    <div className="pill-stat-val ll-pill-val">{loading ? '…' : totalHomes}</div>
                  </div>
                </button>
                <button
                  type="button"
                  className="pill-stat ll-pill-stat"
                  onClick={onViewPipeline}
                  title="Open Lettings & Sales Pipeline"
                >
                  <span className="pill-stat-icon alert-icon ll-pill-icon alert">
                    <Kanban className="w-[18px] h-[18px]" />
                  </span>
                  <div className="pill-stat-content">
                    <div className="pill-stat-label ll-pill-label">Pipeline</div>
                    <div className="pill-stat-val ll-pill-val">{loading ? '…' : pipelineCount}</div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="stat-card-gradient card-revenue ll-card-revenue cursor-pointer text-left"
            onClick={onViewAnalytics}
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
                    {loading ? '…' : formatGBP(summary.rentBookMonthly)}
                  </div>
                  <div className="revenue-sub ll-revenue-sub">
                    {formatGBP(summary.rentBookMonthly)}/MO RENT
                    {summary.saleListingCount > 0 ? ` · ${summary.saleListingCount} SALE LISTINGS` : ''}
                  </div>
                </div>
              </div>
              <div className="revenue-chart-wrapper">
                <FeesBars rentMonthly={summary.rentBookMonthly} />
              </div>
            </div>
          </button>

          <div className="stat-card-gradient card-occupancy ll-card-occupancy">
            <div className="state-normal">
              <div className="card-occ-header ll-card-occ-header">
                <span className="label">PORTFOLIO MIX</span>
                <div className="card-occ-badge ll-card-occ-badge">
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                </div>
              </div>
              <div className="occupancy-body ll-occupancy-body">
                <PortfolioMixDonut
                  occupied={occupied}
                  vacant={vacant}
                  forSale={forSale}
                  total={totalHomes}
                />
                <div className="occupancy-meta ll-occ-meta">
                  <span className="meta-label ll-meta-label">Total Homes</span>
                  <span className="meta-val ll-meta-val">{loading ? '…' : totalHomes}</span>
                </div>
              </div>
              <div className="occupancy-legend ll-occ-legend">
                <div className="legend-item ll-legend-item">
                  <span className="legend-box occupied ll-legend-box occupied" />
                  <span>Lived In - {occupied}</span>
                </div>
                <div className="legend-item ll-legend-item">
                  <span className="legend-box vacant ll-legend-box vacant" />
                  <span>Empty - {vacant}</span>
                </div>
                <div className="legend-item ll-legend-item">
                  <span className="legend-box ll-legend-box" style={{ backgroundColor: 'rgb(0, 100, 149)' }} />
                  <span>For Sale - {forSale}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Lettings + Sales books */}
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="font-archivo text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                  Rental book
                </span>
                <span className="font-archivo text-[11px] font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-[#E8F3F8] text-[#136C9E]">
                  {pad2(summary.rentListingCount)} active
                </span>
              </div>
              <h3 className="font-archivo text-[22px] font-bold text-[#1E293B] tracking-tight mt-2 mb-0">
                Lettings
              </h3>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-archivo text-[22px] font-bold text-[#0F172A] leading-none">
                  {formatGBP(avgFee)}
                </span>
                <span className="font-nunito-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
                  avg rent / mo
                </span>
              </div>
              <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#EEF2F6]">
                <button type="button" onClick={onViewViewings} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="font-archivo text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">Viewings</span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: 'rgb(234, 88, 12)' }}>
                    {pad2(summary.pendingViewingsCount)}
                  </span>
                </button>
                <button type="button" onClick={onViewReferencing} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="font-archivo text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">Passport</span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: 'rgb(8, 145, 178)' }}>
                    {pad2(summary.clientCount > 0 ? Math.min(summary.clientCount, 9) : 0)}
                  </span>
                </button>
                <button type="button" onClick={onViewContracts} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="font-archivo text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">Agreement</span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: 'rgb(220, 38, 38)' }}>
                    {pad2(summary.contractsWaitingCount)}
                  </span>
                </button>
                <button type="button" onClick={onViewProperties} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="font-archivo text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">Let</span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: 'rgb(22, 163, 74)' }}>
                    {pad2(occupied)}
                  </span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
              <div className="flex items-start justify-between gap-3">
                <span className="font-archivo text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748B]">
                  Sales book
                </span>
                <span className="font-archivo text-[11px] font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-[#E8F3F8] text-[#136C9E]">
                  {pad2(forSale)} active
                </span>
              </div>
              <h3 className="font-archivo text-[22px] font-bold text-[#1E293B] tracking-tight mt-2 mb-0">
                Sales
              </h3>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-archivo text-[22px] font-bold text-[#0F172A] leading-none">
                  {pad2(forSale)}
                </span>
                <span className="font-nunito-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94A3B8]">
                  listings for sale
                </span>
              </div>
              <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-white divide-y divide-[#EEF2F6]">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="font-archivo text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">ID &amp; Funds</span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: 'rgb(219, 39, 119)' }}>00</span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="font-archivo text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">Seller Review</span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: 'rgb(202, 138, 4)' }}>00</span>
                </div>
                <button type="button" onClick={onViewPipeline} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="font-archivo text-xs font-semibold uppercase tracking-[0.08em] text-[#475569]">Sale Agreed</span>
                  <span className="font-archivo text-sm font-bold tabular-nums" style={{ color: 'rgb(109, 40, 217)' }}>
                    {pad2(forSale)}
                  </span>
                </button>
              </div>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-center gap-1">
            <button
              type="button"
              onClick={onViewPipeline}
              className="min-h-[44px] px-4 font-archivo text-xs font-semibold uppercase tracking-[0.16em] text-[#136C9E] hover:text-[#0F567E]"
            >
              Open full pipeline board
            </button>
          </div>
        </section>

        {/* Action queue + safety */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
            <h2 className="font-archivo text-base font-bold text-[#1E293B] mb-4">Today&apos;s Action Queue</h2>
            {summary.pendingViewingsCount === 0 &&
            summary.clientCount === 0 &&
            summary.contractsWaitingCount === 0 &&
            summary.propertyCount === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-5 text-center">
                <p className="font-archivo text-sm font-semibold text-[#1E293B] m-0">Nothing in your queue yet</p>
                <p className="mt-1.5 text-xs text-[#64748B] m-0">
                  Add a landlord client and a property to start receiving viewings and agreements here.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onViewClients}
                    className="min-h-[40px] px-4 rounded-full border border-[#136C9E] text-[#136C9E] font-archivo text-xs font-semibold hover:bg-[#E8F3F8]"
                  >
                    Add clients
                  </button>
                  <button
                    type="button"
                    onClick={onAddProperty}
                    className="min-h-[40px] px-4 rounded-full bg-[#DC5F12] text-white font-archivo text-xs font-semibold hover:bg-[#BA4E0B]"
                  >
                    Add property
                  </button>
                </div>
              </div>
            ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onViewViewings}
                className="w-full min-h-[56px] rounded-xl border border-[#E2E8F0] hover:border-[#136C9E] bg-[#F8FAFC] p-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CalendarDays className="w-5 h-5 text-[#136C9E] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                      {summary.pendingViewingsCount} viewing request{summary.pendingViewingsCount === 1 ? '' : 's'} to review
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
                onClick={onViewClients}
                className="w-full min-h-[56px] rounded-xl border border-[#E2E8F0] hover:border-[#136C9E] bg-[#F8FAFC] p-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Users className="w-5 h-5 text-[#DC5F12] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                      {summary.clientCount} landlord client{summary.clientCount === 1 ? '' : 's'} linked
                    </div>
                    <div className="text-xs text-[#64748B] truncate">
                      Manage owners, then link stock and viewings
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onViewContracts}
                className="w-full min-h-[56px] rounded-xl border border-[#E2E8F0] hover:border-[#136C9E] bg-[#F8FAFC] p-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FilePenLine className="w-5 h-5 text-[#136C9E] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">
                      {summary.contractsWaitingCount} agreement(s) awaiting signature
                    </div>
                    <div className="text-xs text-[#64748B] truncate">
                      Standard Rental Agreements check Gas &amp; Electrical safety first
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
              </button>
            </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-archivo text-base font-bold text-[#1E293B] m-0">Legal &amp; Safety Readiness</h2>
              <button
                type="button"
                onClick={onViewDocuments}
                className="min-h-[44px] -my-2 text-xs font-semibold text-[#136C9E] hover:underline"
              >
                Open Files →
              </button>
            </div>
            <div className="space-y-2.5">
              {safetyRows.length === 0 ? (
                <div className="rounded-xl border border-[#E2E8F0] p-4 text-sm text-[#64748B]">
                  No properties yet — add stock to track gas and electrical readiness.
                </div>
              ) : (
                safetyRows.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-[#E2E8F0] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-archivo text-sm font-semibold text-[#1E293B] truncate">{row.address}</div>
                      <div className="text-xs text-[#64748B]">{row.detail}</div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border shrink-0 self-start sm:self-center ${
                        row.ok
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {row.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      )}
                      {row.label}
                    </span>
                  </div>
                ))
              )}
            </div>
            {summary.safetyAttentionCount > 0 && (
              <p className="mt-3 text-xs font-medium text-rose-700">
                {summary.safetyAttentionCount} home(s) need certificate renewal before dispatching a Standard Rental Agreement.
              </p>
            )}
          </div>
        </section>
          </>
        )}
      </div>
    </div>
  );
}

export default AgentDashboard;
