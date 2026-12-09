import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSignature,
  Handshake,
  Plus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import { InfoButton } from '../common/InfoButton';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { SaleOffer } from '../../types/agentPortal';
import type { AgentNavScreen } from './AgentPortalLayout';

interface AgentOffersViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
}

export const AgentOffersView: React.FC<AgentOffersViewProps> = ({ onNavigate }) => {
  const { state, logSaleOffer, sendOfferToSeller, issueSaleAgreedSummary } =
    useAgentPrototypeStore();

  const [isLogOpen, setIsLogOpen] = useState(false);
  const [logPropertyId, setLogPropertyId] = useState(
    () => state.properties.find((p) => p.listingKind === 'sale')?.id || '',
  );
  const [logBuyerId, setLogBuyerId] = useState(() => state.buyers[0]?.id || '');
  const [logAmount, setLogAmount] = useState('480000');
  const [logBuyerLawyer, setLogBuyerLawyer] = useState('');

  const [summaryOffer, setSummaryOffer] = useState<SaleOffer | null>(null);
  const [buyerLawyerFirm, setBuyerLawyerFirm] = useState('');
  const [sellerLawyerFirm, setSellerLawyerFirm] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const propertyMap = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties],
  );
  const buyerMap = useMemo(
    () => new Map(state.buyers.map((b) => [b.id, b])),
    [state.buyers],
  );
  const ownerMap = useMemo(
    () => new Map(state.owners.map((o) => [o.id, o])),
    [state.owners],
  );
  const checkMap = useMemo(
    () => new Map(state.buyerFundsChecks.map((c) => [c.id, c])),
    [state.buyerFundsChecks],
  );

  const saleProperties = state.properties.filter((p) => p.listingKind === 'sale');

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logPropertyId || !logBuyerId) return;
    logSaleOffer({
      propertyId: logPropertyId,
      buyerId: logBuyerId,
      offerAmount: Number(logAmount) || 0,
      buyerLawyerFirm: logBuyerLawyer,
    });
    setToast('Logged new buyer offer and synced with the Sales Pipeline.');
    setIsLogOpen(false);
  };

  const openSummaryModal = (offer: SaleOffer) => {
    const prop = propertyMap.get(offer.propertyId);
    const buyer = buyerMap.get(offer.buyerId);
    const owner = prop ? ownerMap.get(prop.ownerId) : undefined;
    setBuyerLawyerFirm(offer.buyerLawyerFirm || buyer?.lawyerFirm || 'JMW Solicitors Manchester');
    setSellerLawyerFirm(offer.sellerLawyerFirm || owner?.payoutDetailsOrLawyer || 'Slater & Gordon Property Law');
    setSummaryOffer(offer);
  };

  const handleIssueSummary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summaryOffer) return;
    issueSaleAgreedSummary({
      offerId: summaryOffer.id,
      buyerLawyerFirm,
      sellerLawyerFirm,
    });
    setToast('Sale Agreed Summary issued to both property lawyers, marked Sale Agreed, and filed in Contracts & Files.');
    setSummaryOffer(null);
  };

  return (
    <div className="w-full">
      <AgentPageHeader
        title="Offers &"
        accent="Sales Progression"
        subtitle="Track buyer offers across 4 clear stages: Offer Logged → Buyer ID & Proof of Funds → Seller Decision → Sale Agreed Summary."
        tipKey="sale_agreed_summary"
        primaryAction={{
          label: 'Log Buyer Offer',
          icon: <Plus className="w-4 h-4" />,
          onClick: () => setIsLogOpen(true),
        }}
        secondaryAction={{
          label: 'Sales Pipeline',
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

        <div className="space-y-4">
          {state.saleOffers.map((offer) => {
            const prop = propertyMap.get(offer.propertyId);
            const buyer = buyerMap.get(offer.buyerId);
            const check = offer.buyerCheckId ? checkMap.get(offer.buyerCheckId) : undefined;
            const fundsVerified = Boolean(check?.verified || buyer?.fundsVerified);
            const sellerResponded = offer.sellerDecision === 'accepted' || offer.sellerDecision === 'declined';
            const summaryIssued = Boolean(offer.saleAgreedIssuedAt);

            return (
              <div
                key={offer.id}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-archivo text-xl font-bold text-[#14385C]">
                        £{offer.offerAmount.toLocaleString()}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        vs Guide £{(prop?.canonicalPrice || 0).toLocaleString()}
                      </span>
                      {summaryIssued ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                          Sale Agreed Summary Issued
                        </span>
                      ) : offer.sellerDecision === 'accepted' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700">
                          Seller Accepted — Ready for Summary
                        </span>
                      ) : offer.sellerDecision === 'waiting_seller' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800">
                          Waiting for Seller in /landlord
                        </span>
                      ) : offer.sellerDecision === 'declined' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700">
                          Seller Requested Higher Offer
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E8F3F8] text-[#136C9E]">
                          Offer Logged
                        </span>
                      )}
                    </div>
                    <h3 className="font-archivo text-base font-bold text-[#1E293B]">
                      {prop?.address || 'Property'} — Buyer: {buyer?.name || 'Buyer'}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      {buyer?.fundingType === 'cash'
                        ? '100% Cash Buyer'
                        : buyer?.fundingType === 'mortgage_aip'
                          ? 'Mortgage Principle Ready'
                          : 'Mortgage Needed'}{' '}
                      · Chain: {buyer?.chainStatus.replace('_', ' ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!fundsVerified && (
                      <button
                        type="button"
                        onClick={() => onNavigate('referencing')}
                        className="min-h-[44px] px-4 rounded-xl border border-[#136C9E] text-[#136C9E] font-archivo text-xs font-semibold"
                      >
                        Verify ID &amp; Funds →
                      </button>
                    )}
                    {offer.sellerDecision === 'not_sent' && (
                      <button
                        type="button"
                        onClick={() => {
                          sendOfferToSeller(offer.id);
                          setToast(`Forwarded £${offer.offerAmount.toLocaleString()} offer to Seller’s Landlord Portal (/landlord).`);
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-[#136C9E] hover:bg-[#0D4D73] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <Send className="w-4 h-4" />
                        Send Offer to Seller Portal
                      </button>
                    )}
                    {!summaryIssued && (
                      <button
                        type="button"
                        onClick={() => openSummaryModal(offer)}
                        className="min-h-[44px] px-4 rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <FileSignature className="w-4 h-4" />
                        Issue Sale Agreed Summary
                      </button>
                    )}
                  </div>
                </div>

                {/* 4-Step Progression Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-2">
                  {[
                    { step: '1. Offer Logged', done: true },
                    { step: '2. Buyer ID & Proof of Funds', done: fundsVerified },
                    { step: '3. Seller Decision', done: sellerResponded },
                    { step: '4. Sale Agreed Summary', done: summaryIssued },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className={`rounded-xl border px-3 py-2.5 flex items-center gap-2 text-xs font-semibold ${
                        s.done
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {s.done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span>{s.step}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Log Buyer Offer Modal */}
      {isLogOpen && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
          onClick={() => setIsLogOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Log Buyer Offer"
        >
          <form
            onSubmit={handleLogSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-archivo text-lg font-bold text-[#14385C]">Log Buyer Offer</h2>
              <button
                type="button"
                onClick={() => setIsLogOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">For Sale Property *</label>
              <select
                value={logPropertyId}
                onChange={(e) => setLogPropertyId(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm"
              >
                {saleProperties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.address} (Guide £{p.canonicalPrice.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">Registered Buyer *</label>
              <select
                value={logBuyerId}
                onChange={(e) => setLogBuyerId(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm"
              >
                {state.buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (Budget £{b.maxBudget.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">Offer Amount (£) *</label>
              <input
                type="number"
                inputMode="numeric"
                value={logAmount}
                onChange={(e) => setLogAmount(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">Buyer’s Property Lawyer</label>
              <input
                type="text"
                value={logBuyerLawyer}
                onChange={(e) => setLogBuyerLawyer(e.target.value)}
                placeholder="e.g. JMW Solicitors Manchester"
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm"
              />
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsLogOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Handshake className="w-4 h-4" />
                Save Offer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Issue Sale Agreed Summary Modal */}
      {summaryOffer && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
          onClick={() => setSummaryOffer(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Issue Sale Agreed Summary"
        >
          <form
            onSubmit={handleIssueSummary}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1">
                  <h2 className="font-archivo text-lg font-bold text-[#14385C]">
                    Issue Sale Agreed Summary
                  </h2>
                  <InfoButton tipKey="sale_agreed_summary" />
                </div>
                <p className="text-xs text-[#64748B]">
                  Links buyer &amp; seller property lawyers, marks the home as Sale Agreed, and files the summary in Contracts &amp; Files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSummaryOffer(null)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Buyer’s Property Lawyer *
              </label>
              <input
                type="text"
                value={buyerLawyerFirm}
                onChange={(e) => setBuyerLawyerFirm(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Seller’s Property Lawyer *
              </label>
              <input
                type="text"
                value={sellerLawyerFirm}
                onChange={(e) => setSellerLawyerFirm(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm"
              />
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSummaryOffer(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold"
              >
                Confirm &amp; Issue Summary
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AgentOffersView;
