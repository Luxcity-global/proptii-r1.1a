import { beforeEach, describe, expect, it } from 'vitest';
import {
  addBuyerClient,
  addOwnerClient,
  addTenantClient,
  approveAgentViewing,
  confirmResidentNotice,
  createPipelineDeal,
  dispatchAgentContract,
  getAgentPrototypeState,
  getCanonicalPropertyPrice,
  issueSaleAgreedSummary,
  movePipelineDealStage,
  renewPropertySafetyCertificate,
  resetAgentPrototypeStore,
  respondToSaleOfferAsSeller,
  submitApplicantOffer,
  postOfferThreadMessage,
} from '../agentPrototypeStore';

describe('agentPrototypeStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAgentPrototypeStore();
  });

  it('resolves canonical rent from the linked property', () => {
    const state = getAgentPrototypeState();
    expect(getCanonicalPropertyPrice(state, 'prop-park-lane-45')).toBe(3500);
    expect(getCanonicalPropertyPrice(state, 'prop-victoria-8')).toBe(485000);
  });

  it('Variant A (addTenantClient) creates passport invite, marks occupied for active tenants, and adds a Lettings deal', () => {
    const { state } = addTenantClient({
      name: 'Nadia Patel',
      email: 'nadia@example.com',
      phone: '+44 7700 900777',
      propertyId: 'prop-deansgate-14',
      stage: 'active_tenant',
      moveInDate: '2026-12-20',
      tenancyMonths: 12,
      depositAmount: 2134,
      depositScheme: 'Deposit Protection Service',
      sendPassportInvite: true,
    });

    const prop = state.properties.find((p) => p.id === 'prop-deansgate-14');
    expect(prop?.occupancy).toBe('occupied');
    expect(state.passportInvites.some((i) => i.tenantEmail === 'nadia@example.com')).toBe(true);
    expect(state.pipelineDeals.some((d) => d.track === 'lettings' && d.clientName === 'Nadia Patel')).toBe(true);
  });

  it('Variant B (addOwnerClient) registers new property first and queues waiting agreement in Contracts', () => {
    const { state, createdProperty } = addOwnerClient({
      entityType: 'company',
      companyRegNumber: '13579246',
      name: 'Northgate Estates Ltd',
      email: 'ops@northgate.co.uk',
      phone: '+44 7700 900888',
      taxResidency: 'uk_resident',
      purpose: 'sale',
      registerNewProperty: true,
      newPropertyAddress: '19 Oakwood Avenue, Altrincham',
      newPropertyCity: 'Altrincham',
      newPropertyPrice: 540000,
      serviceTier: 'Single-Agent Exclusive 1.5%',
      payoutDetailsOrLawyer: 'Hill Dickinson LLP',
      ownershipCheckStatus: 'link_sent',
      sendAgreementNow: true,
    });

    expect(createdProperty).toBeDefined();
    expect(state.properties.some((p) => p.address === '19 Oakwood Avenue, Altrincham')).toBe(true);
    expect(
      state.contracts.some(
        (c) => c.templateType === 'Seller Agency Agreement' && c.status === 'waiting' && c.recipientName === 'Northgate Estates Ltd',
      ),
    ).toBe(true);
    expect(
      state.pipelineDeals.some(
        (d) => d.track === 'sales' && d.propertyId === createdProperty?.id,
      ),
    ).toBe(true);
  });

  it('Variant C (addBuyerClient) creates BuyerFundsCheck, pending viewing, and Sales pipeline deal', () => {
    const { state } = addBuyerClient({
      name: 'Elena Rostova',
      email: 'elena@example.com',
      phone: '+44 7700 900999',
      maxBudget: 640000,
      fundingType: 'cash',
      chainStatus: 'chain_free',
      depositSource: 'savings',
      interestedPropertyId: 'prop-king-street-22',
      lawyerFirm: 'Brabners LLP',
      sendFundsLink: true,
      alsoBookViewing: true,
      preferredViewingSlot: '2026-12-14 at 11:30',
    });

    expect(state.buyerFundsChecks.some((c) => c.buyerEmail === 'elena@example.com' && !c.verified)).toBe(true);
    expect(state.viewings.some((v) => v.applicantEmail === 'elena@example.com' && v.status === 'pending')).toBe(true);
    expect(state.pipelineDeals.some((d) => d.track === 'sales' && d.clientName === 'Elena Rostova')).toBe(true);
  });

  it('advances pipeline deals and updates property Sale Agreed status at final Sales stage', () => {
    const created = createPipelineDeal({
      track: 'sales',
      propertyId: 'prop-king-street-22',
      stage: 'seller_decision',
      clientName: 'Test Buyer',
      headlineValue: 625000,
    });
    const deal = created.pipelineDeals[0];
    const next = movePipelineDealStage(deal.id, 'sale_agreed_lawyers');
    const prop = next.properties.find((p) => p.id === 'prop-king-street-22');
    expect(prop?.saleStatus).toBe('Sale Agreed');
    expect(next.pipelineDeals[0].stage).toBe('sale_agreed_lawyers');
  });

  it('sends 24-hour resident notice for occupied viewings and confirms from Tenant Portal', () => {
    const afterApprove = approveAgentViewing('vw-park-lane-1');
    expect(afterApprove.residentNotices).toHaveLength(1);
    const notice = afterApprove.residentNotices[0];
    expect(notice.propertyAddress).toBe('45 Park Lane, Manchester');

    const afterConfirm = confirmResidentNotice(notice.id);
    expect(afterConfirm.residentNotices[0].confirmedAt).toBeDefined();
    expect(afterConfirm.viewings.find((v) => v.id === 'vw-park-lane-1')?.residentConfirmedAt).toBeDefined();
  });

  it('blocks Standard Rental Agreement when Gas Safety is expired, then unblocks after renewal', () => {
    const blocked = dispatchAgentContract({
      templateType: 'Standard Rental Agreement',
      propertyId: 'prop-elmwood-29',
      recipientName: 'Chloe Bennett-Patel',
      recipientEmail: 'chloe.bp@example.com',
      recipientRole: 'tenant',
    });
    expect(blocked.blocked).toBe(true);
    expect(blocked.reason).toContain('Safety Certificate Gate');

    renewPropertySafetyCertificate('prop-elmwood-29', 'gas', '2027-12-01');
    const unblocked = dispatchAgentContract({
      templateType: 'Standard Rental Agreement',
      propertyId: 'prop-elmwood-29',
      recipientName: 'Chloe Bennett-Patel',
      recipientEmail: 'chloe.bp@example.com',
      recipientRole: 'tenant',
    });
    expect(unblocked.blocked).toBe(false);
    expect(unblocked.state.contracts.some((c) => c.propertyId === 'prop-elmwood-29' && c.status === 'waiting')).toBe(true);
  });

  it('completes Seller Offer Approval and Issue Sale Agreed Summary across portals', () => {
    const afterSeller = respondToSaleOfferAsSeller('offer-victoria-1', 'accepted');
    expect(afterSeller.saleOffers.find((o) => o.id === 'offer-victoria-1')?.sellerDecision).toBe('accepted');

    const afterSummary = issueSaleAgreedSummary({
      offerId: 'offer-victoria-1',
      buyerLawyerFirm: 'JMW Solicitors Manchester',
      sellerLawyerFirm: 'Slater & Gordon Property Law',
    });
    expect(afterSummary.properties.find((p) => p.id === 'prop-victoria-8')?.saleStatus).toBe('Sale Agreed');
    expect(afterSummary.contracts.some((c) => c.templateType === 'Sale Agreed Summary' && c.propertyId === 'prop-victoria-8')).toBe(true);
  });

  it('files an applicant sale offer and keeps a landlord counter', () => {
    const filed = submitApplicantOffer({
      propertyId: 'prop-king-street-22',
      amount: 410000,
      applicantName: 'Sarah Jones',
      applicantEmail: 'sarah@test.proptii.co',
    });
    expect(filed.filed).toBe(true);
    const offer = filed.state.saleOffers.find((item) => item.offerAmount === 410000);
    expect(offer?.origin).toBe('applicant');
    expect(offer?.sellerDecision).toBe('not_sent');
    const countered = respondToSaleOfferAsSeller(offer!.id, 'declined', 425000);
    expect(countered.saleOffers.find((item) => item.id === offer!.id)?.counterAmount).toBe(425000);
    expect(countered.offerUpdates[0].text).toContain('425,000');
  });

  it('keeps applicant and landlord messages on separate offer threads', () => {
    const state = getAgentPrototypeState();
    const offer = state.saleOffers[0];
    const address = '8 Victoria Square, Chorlton';
    postOfferThreadMessage({
      offerId: offer.id,
      offerKind: 'sale',
      channel: 'applicant',
      senderRole: 'applicant',
      senderName: 'Sarah Jones',
      text: 'Can you check this with the seller?',
      propertyAddress: address,
    });
    const blocked = postOfferThreadMessage({
      offerId: offer.id,
      offerKind: 'sale',
      channel: 'landlord',
      senderRole: 'applicant',
      senderName: 'Sarah Jones',
      text: 'Hello landlord',
      propertyAddress: address,
    });
    expect(blocked.offerThreads.find((thread) => thread.channel === 'landlord')).toBeUndefined();
    const fromLandlord = postOfferThreadMessage({
      offerId: offer.id,
      offerKind: 'sale',
      channel: 'landlord',
      senderRole: 'landlord',
      senderName: 'John Smith',
      text: 'Please ask for a little more.',
      propertyAddress: address,
    });
    const applicantThread = fromLandlord.offerThreads.find((thread) => thread.channel === 'applicant');
    const landlordThread = fromLandlord.offerThreads.find((thread) => thread.channel === 'landlord');
    expect(applicantThread?.messages).toHaveLength(1);
    expect(landlordThread?.messages.map((message) => message.text)).toEqual(['Please ask for a little more.']);
    expect(applicantThread?.messages.some((message) => message.text.includes('landlord'))).toBe(false);
  });
});
