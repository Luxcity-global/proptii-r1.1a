import React, { useMemo, useState } from 'react';
import { LETTING_OFFER_STAGES, SALE_OFFER_STAGES, OfferBoard, type OfferBoardItem } from '../../../components/offers/OfferBoard';
import { OfferThreadDialog, offerHasUnread } from '../../../components/offers/OfferThreadDialog';
import { useAuth } from '../../../contexts/AuthContext';
import { useAgentPrototypeStore } from '../../../services/agentPrototypeStore';

export function LandlordOffersPage() {
  const { user } = useAuth();
  const { state, respondToSaleOfferAsSeller, respondToRentalOffer } = useAgentPrototypeStore();
  const [filter, setFilter] = useState<'all' | 'progress' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [note, setNote] = useState<string | null>(null);
  const [counter, setCounter] = useState<{ id: string; kind: 'sale' | 'rent'; amount: string } | null>(null);
  const [messageTarget, setMessageTarget] = useState<{ offerId: string; offerKind: 'sale' | 'rent'; propertyAddress: string } | null>(null);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cards: OfferBoardItem[] = state.saleOffers.map((offer) => {
      const property = state.properties.find((item) => item.id === offer.propertyId);
      const buyer = state.buyers.find((item) => item.id === offer.buyerId);
      const check = state.buyerFundsChecks.find((item) => item.id === offer.buyerCheckId);
      const fundsVerified = Boolean(check?.verified || buyer?.fundsVerified);
      const summaryIssued = Boolean(offer.saleAgreedIssuedAt);
      const stageIndex = summaryIssued || offer.sellerDecision === 'accepted' ? 3 : offer.sellerDecision === 'waiting_seller' || offer.sellerDecision === 'declined' ? 2 : fundsVerified ? 1 : 0;
      const actions = [];
      if (offer.sellerDecision === 'waiting_seller') {
        actions.push({
          label: 'Accept offer',
          onClick: () => {
            respondToSaleOfferAsSeller(offer.id, 'accepted');
            setNote('Offer accepted. Your agent can now issue the Sale Agreed Summary.');
          },
        });
        actions.push({
          label: 'Ask for more',
          tone: 'quiet' as const,
          onClick: () => setCounter({ id: offer.id, kind: 'sale', amount: String(offer.offerAmount) }),
        });
      }
      const detail = offer.sellerDecision === 'not_sent'
        ? 'Still with your agent'
        : offer.counterAmount
          ? `You asked for £${offer.counterAmount.toLocaleString()}`
          : fundsVerified ? 'ID and funds checked' : 'Funds check still with your agent';
      return {
        id: offer.id,
        track: 'sales' as const,
        address: property?.address || 'Property',
        image: property?.coverImage,
        priceLabel: 'Offer price',
        price: `£${offer.offerAmount.toLocaleString()}`,
        personName: buyer?.name || 'Buyer',
        personDetail: detail,
        stages: SALE_OFFER_STAGES,
        stageIndex,
        completed: summaryIssued,
        open: offer.sellerDecision !== 'declined' || Boolean(offer.counterAmount),
        statusLabel: summaryIssued ? 'Sale agreed' : offer.sellerDecision === 'accepted' ? 'Accepted' : offer.sellerDecision === 'declined' && offer.counterAmount ? 'Counter' : offer.sellerDecision === 'declined' ? 'Declined' : offer.sellerDecision === 'waiting_seller' ? 'Your decision' : 'With your agent',
        statusTone: summaryIssued ? 'done' : offer.sellerDecision === 'accepted' ? 'waiting' : offer.sellerDecision === 'declined' && offer.counterAmount ? 'counter' : offer.sellerDecision === 'declined' ? 'declined' : offer.sellerDecision === 'waiting_seller' ? 'progress' : 'waiting',
        actions,
        onMessage: () => setMessageTarget({ offerId: offer.id, offerKind: 'sale', propertyAddress: property?.address || 'Property' }),
        messageUnread: offerHasUnread(state.offerThreads, offer.id, 'landlord'),
      };
    });
    const lettings: OfferBoardItem[] = state.rentalOffers.map((offer) => {
      const property = state.properties.find((item) => item.id === offer.propertyId);
      const deal = state.pipelineDeals.find((item) => item.id === offer.pipelineDealId);
      const ids = ['application_received', 'passport_verification', 'agreement_safety_gate', 'move_in_ready'];
      const stageIndex = offer.landlordDecision === 'accepted' ? 2 : offer.landlordDecision === 'waiting_landlord' || offer.landlordDecision === 'countered' ? 1 : 0;
      const actions = [];
      if (offer.landlordDecision === 'waiting_landlord') {
        actions.push({
          label: 'Accept rent',
          onClick: () => {
            respondToRentalOffer(offer.id, 'accepted');
            setNote('Rent accepted. Your agent can send the agreement.');
          },
        });
        actions.push({
          label: 'Ask for more',
          tone: 'quiet' as const,
          onClick: () => setCounter({ id: offer.id, kind: 'rent', amount: String(offer.offerAmount) }),
        });
      }
      return {
        id: offer.id,
        track: 'lettings' as const,
        address: property?.address || 'Property',
        image: property?.coverImage,
        priceLabel: 'Offered rent',
        price: `£${offer.offerAmount.toLocaleString()}/mo`,
        personName: offer.applicantName,
        personDetail: offer.landlordDecision === 'not_sent'
          ? 'Still with your agent'
          : offer.landlordDecision === 'countered' && offer.counterAmount
            ? `You asked for £${offer.counterAmount.toLocaleString()} a month`
            : offer.landlordDecision === 'accepted'
              ? 'You accepted this rent'
              : 'Waiting for your decision',
        stages: LETTING_OFFER_STAGES,
        stageIndex: deal ? Math.max(stageIndex, ids.indexOf(deal.stage)) : stageIndex,
        completed: deal?.stage === 'move_in_ready' || offer.landlordDecision === 'accepted',
        actions,
        onMessage: () => setMessageTarget({ offerId: offer.id, offerKind: 'rent', propertyAddress: property?.address || 'Property' }),
        messageUnread: offerHasUnread(state.offerThreads, offer.id, 'landlord'),
      };
    });
    const covered = new Set(state.rentalOffers.map((offer) => offer.pipelineDealId));
    const otherLets: OfferBoardItem[] = state.pipelineDeals
      .filter((deal) => deal.track === 'lettings' && !covered.has(deal.id) && ['application_received', 'passport_verification', 'agreement_safety_gate', 'move_in_ready'].includes(deal.stage))
      .map((deal) => {
        const property = state.properties.find((item) => item.id === deal.propertyId);
        const ids = ['application_received', 'passport_verification', 'agreement_safety_gate', 'move_in_ready'];
        return {
          id: deal.id,
          track: 'lettings' as const,
          address: property?.address || 'Property',
          image: property?.coverImage,
          priceLabel: 'Agreed rent',
          price: `£${deal.headlineValue.toLocaleString()}/mo`,
          personName: deal.clientName,
          personDetail: 'Your agent is progressing this let',
          stages: LETTING_OFFER_STAGES,
          stageIndex: Math.max(0, ids.indexOf(deal.stage)),
          completed: deal.stage === 'move_in_ready',
          onMessage: () => setMessageTarget({ offerId: deal.id, offerKind: 'rent', propertyAddress: property?.address || 'Property' }),
          messageUnread: offerHasUnread(state.offerThreads, deal.id, 'landlord'),
        };
      });
    return [...cards, ...lettings, ...otherLets].filter((item) => {
      if (filter === 'progress' && (item.completed || item.open === false)) return false;
      if (filter === 'completed' && !item.completed) return false;
      if (!q) return true;
      return item.address.toLowerCase().includes(q) || item.personName.toLowerCase().includes(q);
    });
  }, [state, filter, search, respondToSaleOfferAsSeller, respondToRentalOffer]);

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 space-y-4 font-nunito-sans">
      <div>
        <h1 className="font-archivo text-[28px] font-bold text-slate-900 tracking-tight">Offers & Sales</h1>
        <p className="font-nunito-sans text-sm text-slate-500 mt-1">Accept an offer your agent has sent, or ask for a higher figure. Offers still with the agent wait here without a decision.</p>
      </div>
      {note && <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">{note}</p>}
      <OfferBoard items={items} filter={filter} onFilter={setFilter} search={search} onSearch={setSearch} layout={layout} onLayout={setLayout} />
      {messageTarget && (
        <OfferThreadDialog
          viewer="landlord"
          senderName={user?.name || 'Landlord'}
          offerId={messageTarget.offerId}
          offerKind={messageTarget.offerKind}
          propertyAddress={messageTarget.propertyAddress}
          onClose={() => setMessageTarget(null)}
        />
      )}
      {counter && (
        <div className="fixed inset-0 z-[80] bg-slate-900/40 flex items-end sm:items-center justify-center p-4" onClick={() => setCounter(null)}>
          <form
            className="w-full max-w-md bg-white rounded-2xl p-5 space-y-3"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              const amount = Number(counter.amount);
              if (counter.kind === 'sale') {
                respondToSaleOfferAsSeller(counter.id, 'declined', amount);
                setNote(`You asked for £${amount.toLocaleString()}. Your agent will take that back to the buyer.`);
              } else {
                respondToRentalOffer(counter.id, 'countered', amount);
                setNote(`You asked for £${amount.toLocaleString()} a month. Your agent will take that back to the applicant.`);
              }
              setCounter(null);
            }}
          >
            <h2 className="font-archivo text-lg font-bold text-[#1E293B] m-0">Ask for more</h2>
            <label className="block text-sm font-archivo font-semibold">
              {counter.kind === 'sale' ? 'Counter price (£)' : 'Counter rent per month (£)'}
              <input
                type="number"
                min="1"
                required
                value={counter.amount}
                onChange={(event) => setCounter({ ...counter, amount: event.target.value })}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 font-nunito-sans font-normal"
              />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setCounter(null)} className="flex-1 min-h-[44px] rounded-full border border-[#E2E8F0] font-archivo font-semibold">Cancel</button>
              <button type="submit" className="flex-1 min-h-[44px] rounded-full bg-[#DC5F12] text-white font-archivo font-semibold">Send counter</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
