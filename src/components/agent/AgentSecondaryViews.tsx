import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSignature,
  FolderOpen,
  Home,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  ShieldCheck,
  TrendingUp,
  Upload,
  Users,
  X,
} from 'lucide-react';
import '../../landlord_agent/src/styles/analyticsPage.css';
import { AgentPageHeader } from './AgentPageHeader';
import {
  getPropertySafetyHealth,
  LETTINGS_PIPELINE_STAGES,
  SALES_PIPELINE_STAGES,
  useAgentPrototypeStore,
} from '../../services/agentPrototypeStore';
import type { AgentNavScreen } from './AgentPortalLayout';

interface SecondaryViewProps {
  screen: 'files' | 'messages' | 'analytics' | 'settings';
  onNavigate: (screen: AgentNavScreen) => void;
  onOpenOnboarding: () => void;
}

export const AgentSecondaryViews: React.FC<SecondaryViewProps> = ({
  screen,
  onNavigate,
  onOpenOnboarding,
}) => {
  const { state, renewPropertySafetyCertificate, sendAgentMessage, resetDemoData, saveAgencyProfile } =
    useAgentPrototypeStore();

  // Files state
  const [filesTab, setFilesTab] = useState<'properties' | 'agency' | 'signed'>('properties');
  const [renewModal, setRenewModal] = useState<{
    propertyId: string;
    address: string;
    certType: 'gas' | 'electrical';
  } | null>(null);
  const [newExpiry, setNewExpiry] = useState(() => {
    const d = new Date();
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [filesToast, setFilesToast] = useState<string | null>(null);

  // Messages state
  const [msgTab, setMsgTab] = useState<'external' | 'tenants' | 'owners'>('external');
  const [activeThreadId, setActiveThreadId] = useState<string>(
    () => state.messageThreads[0]?.id || '',
  );
  const [draftMsg, setDraftMsg] = useState('');
  const [analyticsTab, setAnalyticsTab] = useState<'Overview' | 'Lettings' | 'Sales' | 'Occupancy'>('Overview');
  const [editingFees, setEditingFees] = useState(false);
  const [rentFee, setRentFee] = useState('');
  const [singleFee, setSingleFee] = useState('');
  const [multiFee, setMultiFee] = useState('');

  const threadsForTab = useMemo(
    () => state.messageThreads.filter((t) => t.category === msgTab),
    [state.messageThreads, msgTab],
  );
  const activeThread = useMemo(
    () =>
      threadsForTab.find((t) => t.id === activeThreadId) ||
      threadsForTab[0] ||
      null,
    [threadsForTab, activeThreadId],
  );

  if (screen === 'files') {
    const signedContracts = state.contracts.filter((c) => c.status === 'signed');

    const handleRenewSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!renewModal || !newExpiry) return;
      renewPropertySafetyCertificate(renewModal.propertyId, renewModal.certType, newExpiry);
      setFilesToast(
        `Renewed ${renewModal.certType === 'gas' ? 'Annual Gas Safety Check' : 'Electrical Safety Report'} for ${renewModal.address}. Any linked Contracts Safety Gate blockers are now cleared.`,
      );
      setRenewModal(null);
    };

    return (
      <div className="w-full">
        <AgentPageHeader
          title="Files"
          handoff="Certificate dates on this page are what block a Standard Rental Agreement under Contracts."
          secondaryAction={{
            label: 'Check Contracts Gate',
            onClick: () => onNavigate('contracts'),
          }}
        />

        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
          {filesToast && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
              <span>{filesToast}</span>
              <button
                type="button"
                onClick={() => setFilesToast(null)}
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg hover:bg-emerald-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="inline-flex flex-wrap bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
            {[
              { id: 'properties' as const, label: `Property Safety Certificates (${state.properties.length})` },
              { id: 'agency' as const, label: 'Agency Legal Certificates' },
              { id: 'signed' as const, label: `Signed Agreements (${signedContracts.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilesTab(t.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold ${
                  filesTab === t.id ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {filesTab === 'properties' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.properties.map((p) => {
                const safety = getPropertySafetyHealth(p);
                return (
                  <div key={p.id} className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-archivo text-base font-bold text-[#1E293B] flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-[#136C9E] shrink-0" />
                        {p.address}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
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
                    </div>

                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          <strong>Annual Gas Safety Check:</strong> {p.gasSafetyExpiry || 'Not set'} ({safety.gasLabel})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRenewModal({ propertyId: p.id, address: p.address, certType: 'gas' })
                          }
                          className="min-h-[34px] px-2.5 rounded-lg border border-[#136C9E] text-[#136C9E] font-semibold inline-flex items-center gap-1 hover:bg-[#E8F3F8]"
                        >
                          <Upload className="w-3 h-3" />
                          Renew
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          <strong>Electrical Safety Report:</strong> {p.electricalReportExpiry || 'Not set'} ({safety.electricalLabel})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRenewModal({ propertyId: p.id, address: p.address, certType: 'electrical' })
                          }
                          className="min-h-[34px] px-2.5 rounded-lg border border-[#136C9E] text-[#136C9E] font-semibold inline-flex items-center gap-1 hover:bg-[#E8F3F8]"
                        >
                          <Upload className="w-3 h-3" />
                          Renew
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filesTab === 'agency' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  title: 'Consumer Redress Scheme',
                  value: `${state.agencyProfile.redressScheme} (${state.agencyProfile.redressNumber})`,
                },
                {
                  title: 'Client Money Protection',
                  value: state.agencyProfile.moneyProtectionProvider || 'Not required for Sales-only',
                },
                {
                  title: 'Anti-Money Laundering Registration',
                  value: state.agencyProfile.amlRegistrationNumber || 'Not required for Rentals-only',
                },
              ].map((cert) => (
                <div key={cert.title} className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-2">
                  <div className="flex items-center justify-between">
                    <ShieldCheck className="w-5 h-5 text-[#136C9E]" />
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                      Up to Date
                    </span>
                  </div>
                  <div className="font-archivo text-sm font-bold text-[#1E293B]">{cert.title}</div>
                  <div className="text-xs text-[#64748B]">{cert.value}</div>
                </div>
              ))}
            </div>
          )}

          {filesTab === 'signed' && (
            <div className="space-y-3">
              {signedContracts.map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <FileSignature className="w-5 h-5 text-emerald-700" />
                    <div>
                      <div className="font-archivo text-sm font-bold text-[#1E293B]">{c.title}</div>
                      <div className="text-xs text-[#64748B]">
                        {c.templateType} · Parties: {c.recipientName}
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                    Immutable Record
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Renew Safety Certificate Modal */}
        {renewModal && (
          <div
            className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
            onClick={() => setRenewModal(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Renew Safety Certificate"
          >
            <form
              onSubmit={handleRenewSubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 space-y-4"
              style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-archivo text-lg font-bold text-[#14385C]">
                  Renew {renewModal.certType === 'gas' ? 'Annual Gas Safety Check' : 'Electrical Safety Report'}
                </h2>
                <button
                  type="button"
                  onClick={() => setRenewModal(null)}
                  className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-[#64748B]">{renewModal.address}</p>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  New Certificate Expiry Date *
                </label>
                <input
                  type="date"
                  value={newExpiry}
                  onChange={(e) => setNewExpiry(e.target.value)}
                  required
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRenewModal(null)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] text-white font-archivo text-sm font-semibold"
                >
                  Save Renewal
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  if (screen === 'messages') {
    const handleExport = () => {
      if (!activeThread) return;
      const lines = [
        `Proptii Estate Agent Thread Export: ${activeThread.contactName} (${activeThread.contactRole})`,
        `Property: ${activeThread.propertyRef}`,
        '------------------------------------------------------------',
        ...activeThread.messages.map(
          (m) => `[${new Date(m.sentAt).toLocaleString('en-GB')}] ${m.sender}: ${m.text}`,
        ),
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeThread.contactName.replace(/\s+/g, '_').toLowerCase()}_thread.txt`;
      a.click();
      URL.revokeObjectURL(url);
    };

    const handleSend = (e: React.FormEvent) => {
      e.preventDefault();
      if (!activeThread || !draftMsg.trim()) return;
      sendAgentMessage(activeThread.id, draftMsg);
      setDraftMsg('');
    };

    return (
      <div className="w-full">
        <AgentPageHeader
          title="Messages"
          handoff="A reply here appears in the other person's Messages."
          secondaryAction={
            activeThread
              ? {
                  label: 'Export Thread',
                  icon: <Download className="w-4 h-4" />,
                  onClick: handleExport,
                }
              : undefined
          }
        />

        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
          <div className="inline-flex flex-wrap bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
            {[
              { id: 'external' as const, label: 'External Contacts (Lawyers & Trades)' },
              { id: 'tenants' as const, label: 'Tenants & Buyers' },
              { id: 'owners' as const, label: 'Landlords & Sellers' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMsgTab(t.id);
                  const first = state.messageThreads.find((th) => th.category === t.id);
                  if (first) setActiveThreadId(first.id);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold ${
                  msgTab === t.id ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
            {/* Thread List */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#E2E8F0] shadow-sm overflow-hidden">
              {threadsForTab.map((t) => {
                const selected = activeThread?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveThreadId(t.id)}
                    className={`w-full p-4 text-left transition-colors ${
                      selected ? 'bg-[#E8F3F8]/70 border-l-4 border-l-[#136C9E]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-archivo text-sm font-bold text-[#1E293B]">
                      {t.contactName}
                    </div>
                    <div className="text-xs text-[#136C9E] font-semibold">{t.contactRole}</div>
                    <div className="text-xs text-[#64748B] truncate mt-0.5">{t.propertyRef}</div>
                  </button>
                );
              })}
            </div>

            {/* Active Thread */}
            {activeThread && (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm flex flex-col min-h-[380px]">
                <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-archivo text-base font-bold text-[#14385C]">
                      {activeThread.contactName}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {activeThread.contactRole} · {activeThread.propertyRef}
                    </div>
                  </div>
                  <MessageSquare className="w-5 h-5 text-[#136C9E]" />
                </div>

                <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[360px]">
                  {activeThread.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                        m.isAgent
                          ? 'ml-auto bg-[#136C9E] text-white'
                          : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B]'
                      }`}
                    >
                      <div className={`text-[11px] font-bold mb-1 ${m.isAgent ? 'text-sky-100' : 'text-[#64748B]'}`}>
                        {m.sender}
                      </div>
                      <p className="m-0 leading-relaxed">{m.text}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSend} className="p-3 border-t border-[#E2E8F0] flex gap-2">
                  <input
                    type="text"
                    value={draftMsg}
                    onChange={(e) => setDraftMsg(e.target.value)}
                    placeholder={`Message ${activeThread.contactName}...`}
                    className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B]"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (screen === 'analytics') {
    const lettingsDeals = state.pipelineDeals.filter((d) => d.track === 'lettings');
    const salesDeals = state.pipelineDeals.filter((d) => d.track === 'sales');
    const rentalFeeTotal = lettingsDeals.reduce((s, d) => s + d.expectedFee, 0);
    const salesFeeTotal = salesDeals.reduce((s, d) => s + d.expectedFee, 0);
    const salesBook = state.properties
      .filter((p) => p.listingKind === 'sale')
      .reduce((s, p) => s + p.canonicalPrice, 0);

    const rentals = state.properties.filter((p) => p.listingKind === 'rent');
    const livedIn = rentals.filter((p) => p.occupancy === 'occupied').length;
    const occupancyPct = rentals.length ? Math.round((livedIn / rentals.length) * 100) : 0;
    const tabs = [
      { id: 'Overview' as const, badge: 'Live' },
      { id: 'Lettings' as const, badge: String(lettingsDeals.length) },
      { id: 'Sales' as const, badge: String(salesDeals.length) },
      { id: 'Occupancy' as const, badge: `${occupancyPct}%` },
    ];
    const kpi = (icon: React.ReactNode, label: string, value: string, note: string, tone: string) => (
      <div className="kpi-card bg-white rounded-2xl p-4 border border-slate-200/80 shadow-card flex items-center gap-4">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${tone}`}>{icon}</div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-500 font-heading">{label}</div>
          <div className="text-2xl font-bold text-slate-900 font-heading mt-0.5">{value}</div>
          <div className="text-[11px] text-slate-400 font-medium">{note}</div>
        </div>
      </div>
    );
    const stageList = (stages: typeof LETTINGS_PIPELINE_STAGES, deals: typeof lettingsDeals, color: string) => (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-5 space-y-3">
        {stages.map((stage) => {
          const count = deals.filter((d) => d.stage === stage.id).length;
          const pct = deals.length ? Math.round((count / deals.length) * 100) : 0;
          return (
            <div key={stage.id} className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-800">{stage.label}</span>
                <span className="text-slate-500">{count}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${Math.max(pct, count > 0 ? 12 : 0)}%`, background: color }} />
              </div>
            </div>
          );
        })}
      </div>
    );

    return (
      <div className="proptii-analytics-root flex-1 flex flex-col min-w-0 bg-[#f8fafc]">
        <header className="bg-white border-b border-slate-200/80 sticky top-0 z-20 shadow-subtle">
          <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
            <div>
              <h1 className="font-heading text-[28px] font-bold text-slate-900 tracking-tight leading-none">Analytics</h1>
              <p className="text-slate-500 text-sm mt-1">Portfolio performance for {state.agencyProfile.name}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#DC5F12] hover:bg-[#ba4e0b] rounded-xl text-white font-semibold text-sm min-h-[44px]"
            >
              <BarChart3 className="w-4 h-4" /> Open pipeline
            </button>
          </div>
        </header>
        <main className="max-w-[1120px] mx-auto w-full px-4 sm:px-6 py-8">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-card mb-6">
            <div className="flex items-center gap-2 overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAnalyticsTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-heading whitespace-nowrap ${
                    analyticsTab === tab.id
                      ? 'bg-[#DC5F12] text-white font-bold'
                      : 'bg-slate-100 text-slate-600 font-semibold'
                  }`}
                >
                  {tab.id}
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${analyticsTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'}`}>
                    {tab.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>
          {(analyticsTab === 'Overview' || analyticsTab === 'Lettings' || analyticsTab === 'Sales') && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {kpi(<span className="font-bold">£</span>, 'Rental fees', `£${rentalFeeTotal.toLocaleString()}`, `${lettingsDeals.length} lettings`, 'bg-blue-50 text-[#136C9E]')}
              {kpi(<Home className="w-5 h-5" />, 'Sales book', `£${salesBook.toLocaleString()}`, `${state.properties.filter((p) => p.listingKind === 'sale').length} for sale`, 'bg-slate-100 text-[#0C3A5E]')}
              {kpi(<TrendingUp className="w-5 h-5" />, 'Sales commission', `£${salesFeeTotal.toLocaleString()}`, `${salesDeals.length} sales`, 'bg-slate-100 text-[#0C3A5E]')}
              {kpi(<Users className="w-5 h-5" />, 'Occupancy', `${occupancyPct}%`, `${livedIn} of ${rentals.length} lived in`, 'bg-emerald-50 text-emerald-600')}
            </div>
          )}
          {analyticsTab === 'Occupancy' && (
            <div className="grid grid-cols-2 gap-4 mb-6">
              {kpi(<Home className="w-5 h-5" />, 'Lived in', String(livedIn), 'Rentals with a resident', 'bg-emerald-50 text-emerald-600')}
              {kpi(<Users className="w-5 h-5" />, 'Empty', String(rentals.length - livedIn), 'Ready for viewings', 'bg-slate-100 text-slate-600')}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {(analyticsTab === 'Overview' || analyticsTab === 'Lettings') && stageList(LETTINGS_PIPELINE_STAGES, lettingsDeals, '#136C9E')}
            {(analyticsTab === 'Overview' || analyticsTab === 'Sales') && stageList(SALES_PIPELINE_STAGES, salesDeals, '#0C3A5E')}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="w-full">
      <AgentPageHeader
        title="Settings"
        primaryAction={{
          label: 'Re-open Onboarding Wizard',
          onClick: onOpenOnboarding,
        }}
      />

      <div className="max-w-[1000px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-3 text-sm">
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-[#64748B]">Trading Name</span>
            <strong className="text-[#1E293B]">{state.agencyProfile.name}</strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-[#64748B]">Operating Track</span>
            <strong className="text-[#1E293B] capitalize">{state.agencyProfile.operatingTrack}</strong>
          </div>
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-[#64748B]">Consumer Redress Scheme</span>
            <strong className="text-[#1E293B]">
              {state.agencyProfile.redressScheme} ({state.agencyProfile.redressNumber})
            </strong>
          </div>
          <div className="py-2 border-b border-slate-100">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[#64748B] pt-2">Standard Fee Rates</span>
              {editingFees ? (
                <button
                  type="button"
                  onClick={() => setEditingFees(false)}
                  className="min-h-[36px] px-3 rounded-lg text-sm font-archivo font-semibold text-[#64748B]"
                >
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRentFee(String(state.agencyProfile.rentalManagementFeePct));
                    setSingleFee(String(state.agencyProfile.singleAgentSaleFeePct));
                    setMultiFee(String(state.agencyProfile.multiAgentSaleFeePct));
                    setEditingFees(true);
                  }}
                  className="min-h-[36px] px-3 rounded-lg border border-[#E2E8F0] text-sm font-archivo font-semibold text-[#136C9E] inline-flex items-center gap-1.5 hover:bg-[#E8F3F8]"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
              )}
            </div>
            {editingFees ? (
              <form
                className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveAgencyProfile({
                    rentalManagementFeePct: Math.min(30, Math.max(0, Number(rentFee) || 0)),
                    singleAgentSaleFeePct: Math.min(10, Math.max(0, Number(singleFee) || 0)),
                    multiAgentSaleFeePct: Math.min(10, Math.max(0, Number(multiFee) || 0)),
                  });
                  setEditingFees(false);
                }}
              >
                <label className="block">
                  <span className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1.5">Rental management (%)</span>
                  <input type="number" step="0.25" min="0" max="30" inputMode="decimal" required value={rentFee} onChange={(event) => setRentFee(event.target.value)} className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm font-nunito-sans" />
                </label>
                <label className="block">
                  <span className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1.5">Single-agent sale (%)</span>
                  <input type="number" step="0.1" min="0" max="10" inputMode="decimal" required value={singleFee} onChange={(event) => setSingleFee(event.target.value)} className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm font-nunito-sans" />
                </label>
                <label className="block">
                  <span className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1.5">Multiple-agent sale (%)</span>
                  <input type="number" step="0.1" min="0" max="10" inputMode="decimal" required value={multiFee} onChange={(event) => setMultiFee(event.target.value)} className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-sm font-nunito-sans" />
                </label>
                <div className="sm:col-span-3 rounded-xl bg-[#E8F3F8]/70 border border-[#136C9E]/20 p-3 text-sm font-nunito-sans text-[#334155]">
                  On a £1,850 let this is £{Math.round(1850 * ((Number(rentFee) || 0) / 100)).toLocaleString()} a month. A £450,000 single-agent sale is £{Math.round(450000 * ((Number(singleFee) || 0) / 100)).toLocaleString()}.
                </div>
                <div className="sm:col-span-3">
                  <button type="submit" className="min-h-[44px] px-4 rounded-xl bg-[#DC5F12] text-white font-archivo text-sm font-semibold">
                    Save fee rates
                  </button>
                </div>
              </form>
            ) : (
              <strong className="block font-archivo text-[#1E293B] mt-1">
                {state.agencyProfile.rentalManagementFeePct}% Rent · {state.agencyProfile.singleAgentSaleFeePct}% Single Sale · {state.agencyProfile.multiAgentSaleFeePct}% Multi Sale
              </strong>
            )}
          </div>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => resetDemoData()}
              className="min-h-[44px] px-4 rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#1E293B] hover:bg-slate-50 inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4 text-[#DC5F12]" />
              Reset Prototype Demo Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentSecondaryViews;
