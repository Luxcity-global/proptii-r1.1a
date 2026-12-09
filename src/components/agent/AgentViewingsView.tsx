import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  KeyRound,
  Send,
  X,
} from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import { InfoButton } from '../common/InfoButton';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { AgentViewingRequest } from '../../types/agentPortal';
import type { AgentNavScreen } from './AgentPortalLayout';

interface AgentViewingsViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
}

export const AgentViewingsView: React.FC<AgentViewingsViewProps> = ({ onNavigate }) => {
  const { state, approveAgentViewing, declineAgentViewing } = useAgentPrototypeStore();
  const [tab, setTab] = useState<'requests' | 'upcoming' | 'completed'>('requests');
  const [reviewViewing, setReviewViewing] = useState<AgentViewingRequest | null>(null);
  const [noticeMessage, setNoticeMessage] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const propertyMap = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties],
  );

  const pending = state.viewings.filter((v) => v.status === 'pending');
  const upcoming = state.viewings.filter((v) => v.status === 'upcoming');
  const completed = state.viewings.filter(
    (v) => v.status === 'completed' || v.status === 'declined',
  );

  const activeList = tab === 'requests' ? pending : tab === 'upcoming' ? upcoming : completed;

  const openReviewModal = (viewing: AgentViewingRequest) => {
    const prop = propertyMap.get(viewing.propertyId);
    setNoticeMessage(
      `24-Hour Written Notice: ${state.agencyProfile.name} has received a viewing request for ${prop?.address || 'your home'} on ${viewing.requestedSlot}. Please confirm if this time works for you.`,
    );
    setReviewViewing(viewing);
  };

  const handleConfirmApproval = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewViewing) return;
    const prop = propertyMap.get(reviewViewing.propertyId);
    const isOccupied = prop?.occupancy === 'occupied' || reviewViewing.requiresResidentNotice;
    approveAgentViewing(reviewViewing.id, isOccupied ? noticeMessage : undefined);
    setToast(
      isOccupied
        ? `Sent 24-Hour Written Notice to the current resident at ${prop?.address} and moved viewing to Upcoming.`
        : `Confirmed viewing slot at ${prop?.address} (${reviewViewing.applicantName}).`,
    );
    setReviewViewing(null);
  };

  return (
    <div className="w-full">
      <AgentPageHeader
        title="Viewings"
        accent="Queue"
        subtitle="Occupancy-aware approvals: Empty homes confirm in 1 click; Currently Lived In homes dispatch a 24-Hour Written Notice."
        tipKey="occupied_24h_notice"
        secondaryAction={{
          label: 'Open Pipeline',
          onClick: () => onNavigate('pipeline'),
        }}
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {toast && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg hover:bg-emerald-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Strip matching Landlord/Tenant .tn-vw-kpis */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { label: 'Pending Review', val: pending.length, sub: 'Awaiting your approval', tone: 'bg-amber-50 text-amber-700', icon: Clock },
            { label: 'Upcoming Confirmed', val: upcoming.length, sub: 'Scheduled visits', tone: 'bg-[#E8F3F8] text-[#136C9E]', icon: CalendarDays },
            { label: '24h Notices Sent', val: state.residentNotices.length, sub: 'Currently Lived In homes', tone: 'bg-orange-50 text-[#DC5F12]', icon: Send },
            { label: 'Resident Confirmed', val: state.residentNotices.filter((n) => n.confirmedAt).length, sub: 'Time confirmed by tenant', tone: 'bg-emerald-50 text-emerald-700', icon: CheckCircle2 },
          ].map((kpi) => (
            <div key={kpi.label} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-[#64748B]">{kpi.label}</span>
                <span className={`w-8 h-8 rounded-xl inline-flex items-center justify-center ${kpi.tone}`}>
                  <kpi.icon className="w-4 h-4" />
                </span>
              </div>
              <div className="font-archivo text-2xl font-bold text-[#1E293B]">{kpi.val}</div>
              <div className="text-[11px] text-[#64748B] mt-0.5">{kpi.sub}</div>
            </div>
          ))}
        </div>

        {/* Pill Tabs */}
        <div className="inline-flex flex-wrap bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
          {[
            { id: 'requests' as const, label: `Requests (${pending.length})` },
            { id: 'upcoming' as const, label: `Upcoming (${upcoming.length})` },
            { id: 'completed' as const, label: `Completed / Declined (${completed.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold transition-colors ${
                tab === t.id ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Viewing Cards */}
        <div className="space-y-3">
          {activeList.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
              No viewings in this tab.
            </div>
          ) : (
            activeList.map((v) => {
              const prop = propertyMap.get(v.propertyId);
              const isOccupied = prop?.occupancy === 'occupied' || v.requiresResidentNotice;
              return (
                <div
                  key={v.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          v.kind === 'sale'
                            ? 'bg-orange-50 text-[#DC5F12]'
                            : 'bg-[#E8F3F8] text-[#136C9E]'
                        }`}
                      >
                        {v.kind === 'sale' ? 'Property Sale Viewing' : 'Rental Viewing'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          isOccupied
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        <KeyRound className="w-3 h-3" />
                        {isOccupied ? 'Currently Lived In (24h Notice)' : 'Empty'}
                      </span>
                      {v.residentConfirmedAt && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          Resident Confirmed
                        </span>
                      )}
                    </div>
                    <h3 className="font-archivo text-base font-bold text-[#1E293B]">
                      {prop?.address || 'Property'} — {v.applicantName}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Requested slot: <strong className="text-[#1E293B]">{v.requestedSlot}</strong> · {v.applicantEmail}
                    </p>
                    {v.residentNoticeSentAt && !v.residentConfirmedAt && (
                      <p className="text-xs font-medium text-amber-800">
                        24-Hour Written Notice dispatched to resident’s Tenant Portal (/dashboard/viewings).
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {v.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => declineAgentViewing(v.id)}
                          className="min-h-[44px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#64748B] hover:bg-slate-50"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          onClick={() => openReviewModal(v)}
                          className="min-h-[44px] px-4 rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold"
                        >
                          {isOccupied ? 'Review & Send 24h Notice' : 'Confirm Viewing Slot'}
                        </button>
                      </>
                    ) : (
                      <span className="px-3 py-1.5 rounded-full bg-slate-100 text-xs font-bold capitalize text-[#334155]">
                        {v.status}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Occupancy-Aware Review Viewing Modal */}
      {reviewViewing && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
          onClick={() => setReviewViewing(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Review Viewing Request"
        >
          {(() => {
            const prop = propertyMap.get(reviewViewing.propertyId);
            const isOccupied = prop?.occupancy === 'occupied' || reviewViewing.requiresResidentNotice;
            return (
              <form
                onSubmit={handleConfirmApproval}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4"
                style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-archivo text-lg font-bold text-[#14385C]">
                      Review Viewing Request
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      {prop?.address} · {reviewViewing.applicantName} ({reviewViewing.requestedSlot})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewViewing(null)}
                    aria-label="Close modal"
                    className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {isOccupied ? (
                  <div className="space-y-3">
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                      <div>
                        <strong className="font-archivo block text-sm mb-0.5">
                          Currently Lived In — 24-Hour Written Notice Required
                        </strong>
                        Submitting sends this written notice to the resident’s Tenant Portal (`/dashboard/viewings` &amp; `/dashboard/messages`) so they can click <strong>Confirm Time Works</strong>.
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center gap-1 mb-1">
                        <label className="text-sm font-semibold text-[#1E293B]">
                          24-Hour Written Notice Message *
                        </label>
                        <InfoButton tipKey="occupied_24h_notice" />
                      </div>
                      <textarea
                        rows={3}
                        required
                        value={noticeMessage}
                        onChange={(e) => setNoticeMessage(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E8F0] p-3 text-base md:text-sm text-[#1E293B]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900">
                    <KeyRound className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                    <div>
                      <strong className="font-archivo block text-sm mb-0.5">
                        Empty Property — Ready for 1-Click Approval
                      </strong>
                      No current resident lives here. Approving immediately moves this viewing to Upcoming and notifies {reviewViewing.applicantName}.
                    </div>
                  </div>
                )}

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setReviewViewing(null)}
                    className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    {isOccupied ? <Send className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                    {isOccupied ? 'Send 24h Notice & Approve' : 'Confirm Viewing Slot'}
                  </button>
                </div>
              </form>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export default AgentViewingsView;
