import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Handshake, ShieldCheck, X } from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { AgentNavScreen } from './AgentPortalLayout';

interface AgentReferencingViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
}

export const AgentReferencingView: React.FC<AgentReferencingViewProps> = ({ onNavigate }) => {
  const { state, verifyBuyerFundsCheck } = useAgentPrototypeStore();
  const [tab, setTab] = useState<'passports' | 'buyer_funds'>('passports');
  const [toast, setToast] = useState<string | null>(null);

  const propertyMap = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties],
  );

  return (
    <div className="w-full">
      <AgentPageHeader
        title="Referencing"
        accent="Passports & Funds"
        handoff="Tenant passports come from the tenant Referencing page. Buyer checks stay with your branch until the offer goes to the landlord or seller."
        tipKey="buyer_id_proof_of_funds"
        secondaryAction={{
          label: 'View Pipeline',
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

        <div className="inline-flex flex-wrap bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setTab('passports')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold inline-flex items-center gap-2 ${
              tab === 'passports' ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Shared Tenant Passports ({state.passportInvites.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('buyer_funds')}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold inline-flex items-center gap-2 ${
              tab === 'buyer_funds' ? 'bg-[#0C3A5E] text-white' : 'text-[#475569] hover:bg-slate-100'
            }`}
          >
            <Handshake className="w-4 h-4" />
            Buyer ID &amp; Funds Checks ({state.buyerFundsChecks.length})
          </button>
        </div>

        {tab === 'buyer_funds' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.buyerFundsChecks.map((chk) => {
              const prop = chk.propertyId ? propertyMap.get(chk.propertyId) : null;
              return (
                <div
                  key={chk.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-archivo text-base font-bold text-[#1E293B]">
                        {chk.buyerName}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                          chk.verified
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {chk.verified ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {chk.verified ? 'ID & Funds Verified' : 'Awaiting Upload'}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mb-2">{chk.buyerEmail}</p>
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Property</span>
                        <strong className="text-[#1E293B]">{prop?.address || 'General Register'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Payment Method</span>
                        <strong className="text-[#1E293B]">
                          {chk.fundingType === 'cash'
                            ? '100% Cash Buyer'
                            : chk.fundingType === 'mortgage_aip'
                              ? 'Mortgage Principle Ready'
                              : 'Mortgage Needed'}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">Deposit Source</span>
                        <strong className="capitalize text-[#1E293B]">
                          {chk.depositSource.replace('_', ' ')}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {!chk.verified && (
                    <button
                      type="button"
                      onClick={() => {
                        verifyBuyerFundsCheck(chk.id, true);
                        setToast(
                          `Verified Photo ID & Proof of Funds for ${chk.buyerName}. Sales Pipeline advanced to Seller Decision.`,
                        );
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-[#136C9E] hover:bg-[#0D4D73] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Mark Buyer ID &amp; Funds Verified
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.passportInvites.map((inv) => {
              const prop = propertyMap.get(inv.propertyId);
              return (
                <div
                  key={inv.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-archivo text-base font-bold text-[#1E293B]">
                      {inv.tenantName}
                    </div>
                    <div className="text-xs text-[#64748B]">{inv.tenantEmail}</div>
                    <div className="text-xs font-medium text-[#136C9E] mt-1">
                      {prop?.address || 'Rental Property'}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      inv.status === 'shared'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#E8F3F8] text-[#136C9E]'
                    }`}
                  >
                    {inv.status === 'shared' ? '5-Part Passport Shared' : 'Invite Sent'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AgentReferencingView;
