import React, { useMemo, useState } from 'react';
import { Handshake, Plus, X } from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import { InfoButton } from '../common/InfoButton';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { OfferThread, SaleOffer } from '../../types/agentPortal';
import type { AgentNavScreen } from './AgentPortalLayout';
import { LETTING_OFFER_STAGES, SALE_OFFER_STAGES, OfferBoard, type OfferBoardItem } from '../offers/OfferBoard';
import { OfferThreadDialog, offerHasUnread } from '../offers/OfferThreadDialog';

function offeredOn(iso?: string) {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function priceGap(offer: number, asking?: number, monthly = false) {
  if (!asking) return {};
  const suffix = monthly ? '/mo' : '';
  const gap = offer - asking;
  const amount = `£${Math.abs(gap).toLocaleString()}${suffix}`;
  return {
    askingLabel: `Asking £${asking.toLocaleString()}${suffix}`,
    priceNote: gap === 0 ? 'Matches asking' : gap > 0 ? `${amount} over asking` : `${amount} under asking`,
  };
}

function latestMessage(threads: OfferThread[], offerId: string) {
  const latest = threads
    .filter((thread) => thread.offerId === offerId)
    .flatMap((thread) => thread.messages)
    .sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1))[0];
  if (!latest) return undefined;
  const who = latest.senderRole === 'agent' ? 'You' : latest.senderRole === 'landlord' ? 'Landlord' : 'Applicant';
  return `${who}: ${latest.text}`;
}

interface AgentOffersViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
}

export const AgentOffersView: React.FC<AgentOffersViewProps> = ({ onNavigate }) => {
  const { state, logSaleOffer, sendOfferToSeller, issueSaleAgreedSummary, sendRentalOfferToLandlord, requestApplicantPassport } =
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
  const [filter, setFilter] = useState<'all' | 'progress' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [messageTarget, setMessageTarget] = useState<{ offerId: string; offerKind: 'sale' | 'rent'; propertyAddress: string } | null>(null);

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

  const fundingLabel = (value?: string) =>
    value === 'cash' ? 'Cash buyer' : value === 'mortgage_aip' ? 'Mortgage agreed' : 'Mortgage still being arranged';

  const boardItems = useMemo(() => {
    const sales: OfferBoardItem[] = state.saleOffers.map((offer) => {
      const prop = propertyMap.get(offer.propertyId);
      const buyer = buyerMap.get(offer.buyerId);
      const check = offer.buyerCheckId ? checkMap.get(offer.buyerCheckId) : undefined;
      const fundsVerified = Boolean(check?.verified || buyer?.fundsVerified);
      const summaryIssued = Boolean(offer.saleAgreedIssuedAt);
      const stageIndex = summaryIssued || offer.sellerDecision === 'accepted'
        ? 3
        : offer.sellerDecision === 'waiting_seller' || offer.sellerDecision === 'declined'
          ? 2
          : fundsVerified
            ? 1
            : 0;
      const actions = [];
      if (!fundsVerified) actions.push({ label: 'Check ID and funds', onClick: () => onNavigate('referencing'), tone: 'quiet' as const });
      if (offer.sellerDecision === 'not_sent' && fundsVerified) {
        actions.push({
          label: 'Send to landlord',
          onClick: () => {
            sendOfferToSeller(offer.id);
            setToast(`Sent the £${offer.offerAmount.toLocaleString()} offer to the landlord portal.`);
          },
        });
      }
      if (offer.sellerDecision === 'accepted' && !summaryIssued) {
        actions.push({
          label: 'Issue Sale Agreed Summary',
          onClick: () => {
            const owner = prop ? ownerMap.get(prop.ownerId) : undefined;
            setBuyerLawyerFirm(offer.buyerLawyerFirm || buyer?.lawyerFirm || 'JMW Solicitors Manchester');
            setSellerLawyerFirm(offer.sellerLawyerFirm || owner?.payoutDetailsOrLawyer || 'Slater & Gordon Property Law');
            setSummaryOffer(offer);
          },
        });
      }
      const counter = offer.sellerDecision === 'declined' && offer.counterAmount
        ? `Landlord asked for £${offer.counterAmount.toLocaleString()}. Take that figure back to ${buyer?.name || 'the buyer'}.`
        : undefined;
      const handoff = summaryIssued
        ? 'Sale agreed. The summary is with both lawyers.'
        : offer.sellerDecision === 'accepted'
          ? 'Landlord accepted. Issue the Sale Agreed Summary.'
          : counter
            ? counter
            : offer.sellerDecision === 'declined'
              ? 'Landlord declined this offer.'
              : offer.sellerDecision === 'waiting_seller'
                ? 'Waiting on the landlord. You can message them about this offer.'
                : fundsVerified
                  ? 'Funds are checked. Send this offer to the landlord.'
                  : 'Check ID and funds, then send this offer to the landlord.';
      const status = summaryIssued
        ? { statusLabel: 'Sale agreed', statusTone: 'done' as const, open: false }
        : offer.sellerDecision === 'declined' && !offer.counterAmount
          ? { statusLabel: 'Declined', statusTone: 'declined' as const, open: false }
          : offer.sellerDecision === 'declined'
            ? { statusLabel: 'Counter', statusTone: 'counter' as const, open: true }
            : offer.sellerDecision === 'waiting_seller'
              ? { statusLabel: 'With the landlord', statusTone: 'waiting' as const, open: true }
              : { statusLabel: 'Your move', statusTone: 'progress' as const, open: true };
      return {
        id: offer.id,
        track: 'sales' as const,
        address: prop?.address || 'Property',
        image: prop?.coverImage,
        priceLabel: 'Offer price',
        price: `£${offer.offerAmount.toLocaleString()}`,
        ...priceGap(offer.offerAmount, prop?.canonicalPrice),
        offeredOn: offeredOn(offer.createdAt),
        personName: buyer?.name || 'Buyer',
        personDetail: `${offer.origin === 'applicant' ? 'Offer from the applicant · ' : ''}${fundingLabel(buyer?.fundingType)} · ${(buyer?.chainStatus || 'buyer').replace(/_/g, ' ')}`,
        handoff,
        messagePreview: latestMessage(state.offerThreads, offer.id),
        stages: SALE_OFFER_STAGES,
        stageIndex,
        completed: summaryIssued,
        ...status,
        actions,
        onMessage: () => setMessageTarget({ offerId: offer.id, offerKind: 'sale', propertyAddress: prop?.address || 'Property' }),
        messageUnread: offerHasUnread(state.offerThreads, offer.id, 'agent'),
      };
    });

    const lettings: OfferBoardItem[] = state.pipelineDeals
      .filter((deal) => deal.track === 'lettings' && ['application_received', 'passport_verification', 'agreement_safety_gate', 'move_in_ready'].includes(deal.stage))
      .map((deal) => {
        const prop = propertyMap.get(deal.propertyId);
        const stageIndex = Math.max(0, LETTING_OFFER_STAGES.findIndex((_, index) => {
          const ids = ['application_received', 'passport_verification', 'agreement_safety_gate', 'move_in_ready'];
          return ids[index] === deal.stage;
        }));
        const rental = state.rentalOffers.find((item) => item.pipelineDealId === deal.id);
        const passportShared = state.passportInvites.some(
          (item) => item.propertyId === deal.propertyId && item.tenantEmail.toLowerCase() === (deal.clientEmail || '').toLowerCase() && item.status === 'shared',
        );
        const actions = [];
        if (rental?.landlordDecision === 'not_sent') {
          if (passportShared) {
            actions.push({
              label: 'Send to landlord',
              onClick: () => {
                sendRentalOfferToLandlord(rental.id);
                setToast(`Sent the £${rental.offerAmount.toLocaleString()} a month offer to the landlord.`);
              },
            });
          } else {
            actions.push({
              label: 'Ask for passport',
              onClick: () => {
                requestApplicantPassport(deal.id);
                setToast(`Asked ${deal.clientName} to share their passport.`);
              },
            });
          }
        }
        const messageId = rental?.id || deal.id;
        const rentAmount = rental?.offerAmount || deal.headlineValue;
        const agreed = rental?.landlordDecision === 'accepted' || deal.stage === 'move_in_ready';
        const counter = rental?.landlordDecision === 'countered' && rental.counterAmount
          ? `Landlord asked for £${rental.counterAmount.toLocaleString()} a month. Take that figure back to ${deal.clientName}.`
          : undefined;
        const handoff = deal.stage === 'move_in_ready'
          ? 'Let agreed. Move-in is ready.'
          : counter
            ? counter
            : rental?.landlordDecision === 'accepted'
              ? 'Landlord accepted this rent. Continue the agreement.'
              : rental?.landlordDecision === 'waiting_landlord'
                ? 'Waiting on the landlord. You can message them about this offer.'
                : rental?.landlordDecision === 'not_sent' && passportShared
                  ? 'Passport is in. Send this offer to the landlord.'
                  : rental?.landlordDecision === 'not_sent'
                    ? 'Ask for the passport before this offer goes to the landlord.'
                    : deal.stage === 'passport_verification'
                      ? 'Waiting on the passport before this can go to the landlord.'
                      : deal.stage === 'agreement_safety_gate'
                        ? 'The agreement and safety checks are still with you.'
                        : 'This let is still with you.';
        const status = deal.stage === 'move_in_ready'
          ? { statusLabel: 'Let agreed', statusTone: 'done' as const, open: false }
          : rental?.landlordDecision === 'countered'
            ? { statusLabel: 'Counter', statusTone: 'counter' as const, open: true }
            : rental?.landlordDecision === 'waiting_landlord'
              ? { statusLabel: 'With the landlord', statusTone: 'waiting' as const, open: true }
              : { statusLabel: 'Your move', statusTone: 'progress' as const, open: true };
        return {
          id: deal.id,
          track: 'lettings' as const,
          address: prop?.address || 'Property',
          image: prop?.coverImage,
          priceLabel: agreed ? 'Agreed rent' : rental ? 'Offered rent' : 'Listing rent',
          price: `£${rentAmount.toLocaleString()}/mo`,
          ...(rental ? priceGap(rentAmount, prop?.listingKind === 'rent' ? prop.canonicalPrice : undefined, true) : {}),
          offeredOn: offeredOn(rental?.createdAt),
          personName: deal.clientName,
          personDetail: rental?.origin === 'applicant'
            ? 'Offer from the applicant'
            : `In this stage ${deal.daysInStage} day${deal.daysInStage === 1 ? '' : 's'}`,
          handoff,
          messagePreview: latestMessage(state.offerThreads, messageId),
          stages: LETTING_OFFER_STAGES,
          stageIndex: stageIndex < 0 ? 0 : stageIndex,
          completed: deal.stage === 'move_in_ready',
          ...status,
          actions,
          onMessage: () => setMessageTarget({ offerId: messageId, offerKind: 'rent', propertyAddress: prop?.address || 'Property' }),
          messageUnread: offerHasUnread(state.offerThreads, messageId, 'agent'),
        };
      });

    const q = search.trim().toLowerCase();
    return [...sales, ...lettings].filter((item) => {
      if (filter === 'progress' && (item.completed || item.open === false)) return false;
      if (filter === 'completed' && !item.completed) return false;
      if (!q) return true;
      return item.address.toLowerCase().includes(q) || item.personName.toLowerCase().includes(q);
    });
  }, [state.saleOffers, state.rentalOffers, state.passportInvites, state.pipelineDeals, state.offerThreads, propertyMap, buyerMap, ownerMap, checkMap, filter, search, onNavigate, sendRentalOfferToLandlord, requestApplicantPassport]);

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
    <div className="w-full font-nunito-sans">
      <AgentPageHeader
        title="Offers & Sales"
        handoff="Seller decisions happen in the landlord portal. Your branch keeps the offer pack and issues the Sale Agreed Summary."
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

        {(() => {
          const inbound =
            state.saleOffers.filter((offer) => offer.origin === 'applicant' && offer.sellerDecision === 'not_sent').length +
            state.rentalOffers.filter((offer) => offer.origin === 'applicant' && offer.landlordDecision === 'not_sent').length;
          if (!inbound) return null;
          return (
            <p className="rounded-xl bg-[#E8F3F8] border border-[#BFDBFE] px-4 py-3 text-sm text-[#0F3A5C]">
              {inbound} offer{inbound === 1 ? '' : 's'} arrived from an applicant. Check funds or the passport, then send the offer to the landlord.
            </p>
          );
        })()}

        <OfferBoard
          items={boardItems}
          filter={filter}
          onFilter={setFilter}
          search={search}
          onSearch={setSearch}
          layout={layout}
          onLayout={setLayout}
        />
        {messageTarget && (
          <OfferThreadDialog
            viewer="agent"
            senderName={state.agencyProfile.name}
            offerId={messageTarget.offerId}
            offerKind={messageTarget.offerKind}
            propertyAddress={messageTarget.propertyAddress}
            onClose={() => setMessageTarget(null)}
          />
        )}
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
            className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4 font-nunito-sans"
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
              <label className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">For Sale Property *</label>
              <select
                value={logPropertyId}
                onChange={(e) => setLogPropertyId(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm font-nunito-sans"
              >
                {saleProperties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.address} (Guide £{p.canonicalPrice.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">Registered Buyer *</label>
              <select
                value={logBuyerId}
                onChange={(e) => setLogBuyerId(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm font-nunito-sans"
              >
                {state.buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (Budget £{b.maxBudget.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">Offer Amount (£) *</label>
              <input
                type="number"
                inputMode="numeric"
                value={logAmount}
                onChange={(e) => setLogAmount(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm font-nunito-sans"
              />
            </div>
            <div>
              <label className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">Buyer’s Property Lawyer</label>
              <input
                type="text"
                value={logBuyerLawyer}
                onChange={(e) => setLogBuyerLawyer(e.target.value)}
                placeholder="e.g. JMW Solicitors Manchester"
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm font-nunito-sans"
              />
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsLogOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-archivo font-semibold text-[#475569]"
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
            className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4 font-nunito-sans"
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
              <label className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">
                Buyer’s Property Lawyer *
              </label>
              <input
                type="text"
                value={buyerLawyerFirm}
                onChange={(e) => setBuyerLawyerFirm(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm font-nunito-sans"
              />
            </div>
            <div>
              <label className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">
                Seller’s Property Lawyer *
              </label>
              <input
                type="text"
                value={sellerLawyerFirm}
                onChange={(e) => setSellerLawyerFirm(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm font-nunito-sans"
              />
            </div>
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSummaryOffer(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-archivo font-semibold text-[#475569]"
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
