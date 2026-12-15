import React, { useMemo, useState } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { LETTING_OFFER_STAGES, SALE_OFFER_STAGES, OfferBoard, type OfferBoardItem } from '../../offers/OfferBoard';
import { ApplicantOfferModal, ApplicantOfferUpdates } from '../../offers/roleHandoffs';
import { OfferThreadDialog, offerHasUnread } from '../../offers/OfferThreadDialog';
import { useAgentPrototypeStore } from '../../../services/agentPrototypeStore';

const TenantOffersPage: React.FC = () => {
  const { user } = useAuth();
  const { state, movePipelineDealStage, shareTenantPassport } = useAgentPrototypeStore();
  const [filter, setFilter] = useState<'all' | 'progress' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [note, setNote] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [messageTarget, setMessageTarget] = useState<{ offerId: string; offerKind: 'sale' | 'rent'; propertyAddress: string } | null>(null);
  const email = user?.email?.toLowerCase() || '';

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sales: OfferBoardItem[] = state.saleOffers
      .filter((offer) => {
        const buyer = state.buyers.find((item) => item.id === offer.buyerId);
        return buyer?.email?.toLowerCase() === email;
      })
      .map((offer) => {
        const property = state.properties.find((item) => item.id === offer.propertyId);
        const summaryIssued = Boolean(offer.saleAgreedIssuedAt);
        const stageIndex = summaryIssued || offer.sellerDecision === 'accepted' ? 3 : offer.sellerDecision === 'waiting_seller' || offer.sellerDecision === 'declined' ? 2 : 0;
        const personDetail = summaryIssued
          ? 'Sale agreed'
          : offer.sellerDecision === 'accepted'
            ? 'Landlord accepted. Your agent is issuing the summary.'
            : offer.sellerDecision === 'declined'
              ? offer.counterAmount
                ? `Landlord asked for £${offer.counterAmount.toLocaleString()}`
                : 'Landlord asked for more'
              : offer.sellerDecision === 'waiting_seller'
                ? 'With the landlord'
                : 'Waiting on your agent';
        return {
          id: offer.id,
          track: 'sales' as const,
          address: property?.address || 'Property',
          image: property?.coverImage,
          priceLabel: 'Your offer',
          price: `£${offer.offerAmount.toLocaleString()}`,
          personName: state.agencyProfile.name,
          personDetail,
          stages: SALE_OFFER_STAGES,
          stageIndex,
          completed: summaryIssued,
          open: offer.sellerDecision !== 'declined',
          statusLabel: summaryIssued ? 'Sale agreed' : offer.sellerDecision === 'accepted' ? 'Accepted' : offer.sellerDecision === 'declined' ? (offer.counterAmount ? 'Counter' : 'Declined') : offer.sellerDecision === 'waiting_seller' ? 'With the landlord' : 'With your agent',
          statusTone: summaryIssued || offer.sellerDecision === 'accepted' ? 'done' : offer.sellerDecision === 'declined' && offer.counterAmount ? 'counter' : offer.sellerDecision === 'declined' ? 'declined' : offer.sellerDecision === 'waiting_seller' ? 'waiting' : 'progress',
          onMessage: () => setMessageTarget({ offerId: offer.id, offerKind: 'sale', propertyAddress: property?.address || 'Property' }),
          messageUnread: offerHasUnread(state.offerThreads, offer.id, 'applicant'),
        };
      });

    const rentals: OfferBoardItem[] = state.rentalOffers
      .filter((offer) => offer.applicantEmail.toLowerCase() === email)
      .map((offer) => {
        const property = state.properties.find((item) => item.id === offer.propertyId);
        const invite = state.passportInvites.find(
          (item) => item.propertyId === offer.propertyId && item.tenantEmail.toLowerCase() === email,
        );
        const actions = [];
        if (invite && invite.status !== 'shared' && offer.landlordDecision === 'not_sent') {
          actions.push({
            label: 'Share passport',
            onClick: () => {
              shareTenantPassport({
                applicantName: user?.name || offer.applicantName,
                applicantEmail: email,
                propertyId: offer.propertyId,
              });
              setNote('Passport shared. Your agent can send the rent to the landlord.');
            },
          });
        }
        const stageIndex = offer.landlordDecision === 'accepted' ? 3 : offer.landlordDecision === 'waiting_landlord' || offer.landlordDecision === 'countered' ? 2 : invite?.status === 'shared' ? 1 : 0;
        const personDetail = offer.landlordDecision === 'accepted'
          ? 'Landlord accepted this rent'
          : offer.landlordDecision === 'countered'
            ? `Landlord asked for £${(offer.counterAmount || offer.offerAmount).toLocaleString()} a month`
            : offer.landlordDecision === 'waiting_landlord'
              ? 'With the landlord'
              : invite?.status === 'shared'
                ? 'Passport shared. Waiting on your agent.'
                : 'Waiting on your agent';
        return {
          id: offer.id,
          track: 'lettings' as const,
          address: property?.address || 'Property',
          image: property?.coverImage,
          priceLabel: 'Your rent offer',
          price: `£${offer.offerAmount.toLocaleString()}/mo`,
          personName: state.agencyProfile.name,
          personDetail,
          stages: LETTING_OFFER_STAGES,
          stageIndex,
          completed: offer.landlordDecision === 'accepted',
          actions,
          onMessage: () => setMessageTarget({ offerId: offer.id, offerKind: 'rent', propertyAddress: property?.address || 'Property' }),
          messageUnread: offerHasUnread(state.offerThreads, offer.id, 'applicant'),
        };
      });

    const covered = new Set(state.rentalOffers.filter((offer) => offer.applicantEmail.toLowerCase() === email).map((offer) => offer.pipelineDealId));
    const ids = ['application_received', 'passport_verification', 'agreement_safety_gate', 'move_in_ready'];
    const other: OfferBoardItem[] = state.pipelineDeals
      .filter((deal) => deal.track === 'lettings' && ids.includes(deal.stage) && deal.clientEmail?.toLowerCase() === email && !covered.has(deal.id))
      .map((deal) => {
        const property = state.properties.find((item) => item.id === deal.propertyId);
        const actions = [];
        if (deal.stage === 'passport_verification') {
          actions.push({
            label: 'Share passport',
            onClick: () => {
              shareTenantPassport({
                applicantName: user?.name || deal.clientName,
                applicantEmail: email,
                propertyId: deal.propertyId,
              });
              movePipelineDealStage(deal.id, 'next');
              setNote('Passport shared. Your agent can continue the agreement.');
            },
          });
        }
        if (deal.stage === 'agreement_safety_gate') {
          actions.push({
            label: 'Confirm agreement',
            onClick: () => {
              movePipelineDealStage(deal.id, 'next');
              setNote('Agreement confirmed. Move-in is ready.');
            },
          });
        }
        return {
          id: deal.id,
          track: 'lettings' as const,
          address: property?.address || 'Property',
          image: property?.coverImage,
          priceLabel: 'Agreed rent',
          price: `£${deal.headlineValue.toLocaleString()}/mo`,
          personName: deal.clientName,
          personDetail: deal.stage === 'move_in_ready' ? 'Move-in ready' : 'Your application',
          stages: LETTING_OFFER_STAGES,
          stageIndex: Math.max(0, ids.indexOf(deal.stage)),
          completed: deal.stage === 'move_in_ready',
          actions,
          onMessage: () => setMessageTarget({ offerId: deal.id, offerKind: 'rent', propertyAddress: property?.address || 'Property' }),
          messageUnread: offerHasUnread(state.offerThreads, deal.id, 'applicant'),
        };
      });

    return [...sales, ...rentals, ...other].filter((item) => {
      if (filter === 'progress' && (item.completed || item.open === false)) return false;
      if (filter === 'completed' && !item.completed) return false;
      if (!q) return true;
      return item.address.toLowerCase().includes(q) || item.personName.toLowerCase().includes(q);
    });
  }, [state, filter, search, email, user?.name, shareTenantPassport, movePipelineDealStage]);

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-6 space-y-4 font-nunito-sans">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-archivo text-[28px] font-bold text-slate-900 tracking-tight">Offers & applications</h1>
          <p className="font-nunito-sans text-sm text-slate-500 mt-1">An offer starts here, goes to your agent, then to the landlord. You will see each decision on this page.</p>
        </div>
        <button type="button" onClick={() => setComposing(true)} className="min-h-[44px] px-5 rounded-full bg-[#DC5F12] text-white font-archivo text-sm font-semibold">
          Make an offer
        </button>
      </div>
      <ApplicantOfferUpdates />
      {note && <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">{note}</p>}
      <OfferBoard items={items} filter={filter} onFilter={setFilter} search={search} onSearch={setSearch} layout={layout} onLayout={setLayout} />
      {messageTarget && (
        <OfferThreadDialog
          viewer="applicant"
          senderName={user?.name || 'Applicant'}
          offerId={messageTarget.offerId}
          offerKind={messageTarget.offerKind}
          propertyAddress={messageTarget.propertyAddress}
          onClose={() => setMessageTarget(null)}
        />
      )}
      <ApplicantOfferModal open={composing} onClose={() => setComposing(false)} />
    </div>
  );
};

export default TenantOffersPage;
