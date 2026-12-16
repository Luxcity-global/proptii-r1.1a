import { useEffect, useState } from 'react';
import type {
  AgencyProfile,
  AgentContractRecord,
  AgentMessageThread,
  AgentProperty,
  AgentPrototypeState,
  AgentViewingRequest,
  BuyerClient,
  BuyerFundsCheck,
  LettingsPipelineStage,
  OwnerClient,
  PassportShareInvite,
  PipelineDeal,
  PipelineStageId,
  OfferThread,
  OfferUpdate,
  RentalOffer,
  ResidentAccessNotice,
  SaleOffer,
  SalesPipelineStage,
  TenantClient,
} from '../types/agentPortal';
import { compareExpiryUtc } from '../landlord_agent/src/utils/complianceExpiry';

export const AGENT_PROTOTYPE_STORAGE_KEY = 'proptii_agent_prototype_v1';
const STORE_EVENT = 'proptii:agent-store-updated';

export const LETTINGS_PIPELINE_STAGES: { id: LettingsPipelineStage; label: string; shortLabel: string; nextAction: string; color: string }[] = [
  { id: 'listed', label: 'Listed & Marketing', shortLabel: 'Listed', nextAction: 'Book first viewing', color: '#2563EB' },
  { id: 'viewing_booked', label: 'Viewing Booked', shortLabel: 'Viewings', nextAction: 'Collect rental application', color: '#EA580C' },
  { id: 'application_received', label: 'Application & Offer', shortLabel: 'Applied', nextAction: 'Request 5-Part Passport', color: '#7C3AED' },
  { id: 'passport_verification', label: '5-Part Passport Check', shortLabel: 'Passport', nextAction: 'Run Safety Gate & issue agreement', color: '#0891B2' },
  { id: 'agreement_safety_gate', label: 'Agreement & Safety Gate', shortLabel: 'Agreement', nextAction: 'Confirm move-in & deposit', color: '#DC2626' },
  { id: 'move_in_ready', label: 'Move-In Ready / Let', shortLabel: 'Let', nextAction: 'Active tenancy live', color: '#16A34A' },
];

export const SALES_PIPELINE_STAGES: { id: SalesPipelineStage; label: string; shortLabel: string; nextAction: string; color: string }[] = [
  { id: 'instruction_facts', label: 'Instruction & Key Facts', shortLabel: 'Instructed', nextAction: 'Publish & book viewings', color: '#92400E' },
  { id: 'viewings_active', label: 'Viewings Active', shortLabel: 'Viewings', nextAction: 'Log buyer offer', color: '#4F46E5' },
  { id: 'offer_logged', label: 'Offer Logged', shortLabel: 'Offer', nextAction: 'Verify Buyer ID & Funds', color: '#4D7C0F' },
  { id: 'buyer_id_funds', label: 'Buyer ID & Proof of Funds', shortLabel: 'ID & Funds', nextAction: 'Send offer to Seller', color: '#DB2777' },
  { id: 'seller_decision', label: 'Seller Decision', shortLabel: 'Seller Review', nextAction: 'Issue Sale Agreed Summary', color: '#CA8A04' },
  { id: 'sale_agreed_lawyers', label: 'Sale Agreed & Lawyers', shortLabel: 'Sale Agreed', nextAction: 'With property lawyers', color: '#6D28D9' },
];

export function pipelineStageColor(label: string): string {
  const stage = [...LETTINGS_PIPELINE_STAGES, ...SALES_PIPELINE_STAGES].find(
    (item) => item.label === label || item.shortLabel === label,
  );
  return stage?.color || '#64748B';
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function isoDaysFromNow(days: number): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function createSeededAgentPrototypeState(): AgentPrototypeState {
  const now = new Date().toISOString();

  const agencyProfile: AgencyProfile = {
    id: 'agency-bennett-001',
    name: 'Bennett & Co Property',
    companyNumber: '11849203',
    branchCity: 'Manchester',
    operatingTrack: 'both',
    redressScheme: 'The Property Ombudsman',
    redressNumber: 'TPO-D48219',
    moneyProtectionProvider: 'Client Money Protect (CMP-009412)',
    amlRegistrationNumber: 'XAML00000184920',
    rentalManagementFeePct: 10,
    singleAgentSaleFeePct: 1.5,
    multiAgentSaleFeePct: 2.5,
    onboarded: true,
  };

  const properties: AgentProperty[] = [
    {
      id: 'prop-park-lane-45',
      agencyId: agencyProfile.id,
      ownerId: 'owner-whitaker',
      address: '45 Park Lane, Manchester',
      city: 'Manchester',
      postcode: 'M2 4PL',
      propertyType: '3-Bed Terraced House',
      bedrooms: 3,
      bathrooms: 2,
      listingKind: 'rent',
      canonicalPrice: 3500,
      occupancy: 'occupied',
      currentTenantId: 'tenant-amina',
      gasSafetyExpiry: isoDaysFromNow(210),
      electricalReportExpiry: isoDaysFromNow(540),
      energyRating: 'B',
      coverImage: '/assets/add_prp_slide/pexels-heyho-6077368.png',
    },
    {
      id: 'prop-deansgate-14',
      agencyId: agencyProfile.id,
      ownerId: 'owner-whitaker',
      address: '14 Deansgate Mews, Manchester',
      city: 'Manchester',
      postcode: 'M3 4EN',
      propertyType: '2-Bed City Apartment',
      bedrooms: 2,
      bathrooms: 2,
      listingKind: 'rent',
      canonicalPrice: 1850,
      occupancy: 'vacant',
      currentTenantId: null,
      gasSafetyExpiry: isoDaysFromNow(160),
      electricalReportExpiry: isoDaysFromNow(400),
      energyRating: 'B',
      coverImage: '/assets/add_prp_slide/pexels-naimbic-2030037.png',
    },
    {
      id: 'prop-elmwood-29',
      agencyId: agencyProfile.id,
      ownerId: 'owner-priya-ltd',
      address: '29 Elmwood Close, Didsbury',
      city: 'Manchester',
      postcode: 'M20 2RW',
      propertyType: '3-Bed Semi-Detached',
      bedrooms: 3,
      bathrooms: 1,
      listingKind: 'rent',
      canonicalPrice: 1650,
      occupancy: 'vacant',
      currentTenantId: null,
      gasSafetyExpiry: isoDaysFromNow(-14),
      electricalReportExpiry: isoDaysFromNow(18),
      energyRating: 'C',
      coverImage: '/assets/add_prp_slide/pexels-lebele-11935244.png',
    },
    {
      id: 'prop-victoria-8',
      agencyId: agencyProfile.id,
      ownerId: 'owner-john-smith',
      address: '8 Victoria Square, Chorlton',
      city: 'Manchester',
      postcode: 'M21 9AS',
      propertyType: '4-Bed Period Detached',
      bedrooms: 4,
      bathrooms: 2,
      listingKind: 'sale',
      canonicalPrice: 485000,
      occupancy: 'vacant',
      ownershipType: 'Full Ownership',
      saleStatus: 'Offer Received',
      councilTaxBand: 'E',
      gasSafetyExpiry: isoDaysFromNow(290),
      electricalReportExpiry: isoDaysFromNow(620),
      energyRating: 'C',
      keyFactsSummary: 'Full Ownership · Council Tax Band E · South-facing garden & driveway parking.',
      coverImage: '/assets/add_prp_slide/chalcot-square-london-uk-march-people-enjoy-sun-gardens-surrounded-colorful-italianate-terraced-houses-greater-area-214905146.png',
    },
    {
      id: 'prop-quay-west-12',
      agencyId: agencyProfile.id,
      ownerId: 'owner-priya-ltd',
      address: 'Penthouse 12, Quay West, Salford',
      city: 'Salford',
      postcode: 'M50 3AG',
      propertyType: '2-Bed Waterfront Penthouse',
      bedrooms: 2,
      bathrooms: 2,
      listingKind: 'sale',
      canonicalPrice: 340000,
      occupancy: 'occupied',
      ownershipType: 'Long-Lease Ownership',
      saleStatus: 'Sale Agreed',
      leaseYearsRemaining: 118,
      annualServiceCharge: 2400,
      councilTaxBand: 'D',
      gasSafetyExpiry: isoDaysFromNow(180),
      electricalReportExpiry: isoDaysFromNow(365),
      energyRating: 'B',
      keyFactsSummary: 'Long-Lease Ownership (118 yrs remaining) · £2,400/yr service charge · Concierge & bay.',
      coverImage: '/assets/add_prp_slide/viewSourceImage-39-1-scaled.png',
    },
    {
      id: 'prop-king-street-22',
      agencyId: agencyProfile.id,
      ownerId: 'owner-ellis-joint',
      address: '22 King Street Townhouse, Manchester',
      city: 'Manchester',
      postcode: 'M2 6AY',
      propertyType: '4-Bed Georgian Townhouse',
      bedrooms: 4,
      bathrooms: 3,
      listingKind: 'sale',
      canonicalPrice: 625000,
      occupancy: 'vacant',
      ownershipType: 'Full Ownership',
      saleStatus: 'Available',
      councilTaxBand: 'F',
      gasSafetyExpiry: isoDaysFromNow(250),
      electricalReportExpiry: isoDaysFromNow(480),
      energyRating: 'C',
      keyFactsSummary: 'Full Ownership · Council Tax Band F · Restored period frontage with courtyard.',
      coverImage: '/assets/add_prp_slide/iStock-1974859701-1-scaled.png',
    },
  ];

  const owners: OwnerClient[] = [
    {
      id: 'owner-whitaker',
      name: 'James Whitaker',
      entityType: 'individual',
      email: 'james.whitaker@example.com',
      phone: '+44 7700 900111',
      purpose: 'rent',
      propertyIds: ['prop-park-lane-45', 'prop-deansgate-14'],
      serviceTier: 'Full Management 10%',
      taxResidency: 'uk_resident',
      ownershipCheckStatus: 'verified',
      payoutDetailsOrLawyer: 'Barclays Business •••• 4821',
    },
    {
      id: 'owner-priya-ltd',
      name: 'Priya Nair Properties Ltd',
      entityType: 'company',
      companyRegNumber: '12904418',
      email: 'priya@nairproperties.co.uk',
      phone: '+44 7700 900222',
      purpose: 'both',
      propertyIds: ['prop-elmwood-29', 'prop-quay-west-12'],
      serviceTier: 'Full Management 10% + Single-Agent 1.5%',
      taxResidency: 'uk_resident',
      ownershipCheckStatus: 'verified',
      payoutDetailsOrLawyer: 'DWF Conveyancing Manchester',
    },
    {
      id: 'owner-john-smith',
      name: 'John Smith (seller)',
      entityType: 'individual',
      email: 'landlord@test.proptii.co',
      phone: '+44 7700 900333',
      purpose: 'sale',
      propertyIds: ['prop-victoria-8'],
      serviceTier: 'Single-Agent Exclusive 1.5%',
      taxResidency: 'uk_resident',
      ownershipCheckStatus: 'verified',
      payoutDetailsOrLawyer: 'Slater & Gordon Property Law',
    },
    {
      id: 'owner-ellis-joint',
      name: 'Claire & David Ellis',
      entityType: 'joint',
      email: 'ellis.family@example.com',
      phone: '+44 7700 900444',
      purpose: 'sale',
      propertyIds: ['prop-king-street-22'],
      serviceTier: 'Multiple-Agent 2.5%',
      taxResidency: 'overseas',
      ownershipCheckStatus: 'link_sent',
      payoutDetailsOrLawyer: 'Addleshaw Goddard LLP',
    },
  ];

  const tenants: TenantClient[] = [
    {
      id: 'tenant-amina',
      name: 'Amina Hassan',
      email: 'tenant@test.proptii.co',
      phone: '+44 7700 900511',
      propertyId: 'prop-park-lane-45',
      stage: 'active_tenant',
      moveInDate: '2026-03-01',
      tenancyMonths: 12,
      depositAmount: 4038,
      depositScheme: 'Deposit Protection Service',
      emergencyContact: 'Yusuf Hassan · +44 7700 900599',
      passportShareId: 'pass-amina-01',
      passportStatus: 'verified',
    },
    {
      id: 'tenant-daniel',
      name: 'Daniel Carter',
      email: 'daniel.carter@example.com',
      phone: '+44 7700 900522',
      propertyId: 'prop-deansgate-14',
      stage: 'applicant',
      moveInDate: isoDaysFromNow(21),
      tenancyMonths: 12,
      depositAmount: 2134,
      depositScheme: 'MyDeposits',
      emergencyContact: 'Laura Carter · +44 7700 900588',
      passportShareId: 'pass-daniel-02',
      passportStatus: 'invite_sent',
    },
    {
      id: 'tenant-chloe',
      name: 'Chloe Bennett-Patel',
      email: 'chloe.bp@example.com',
      phone: '+44 7700 900533',
      propertyId: 'prop-elmwood-29',
      stage: 'applicant',
      moveInDate: isoDaysFromNow(14),
      tenancyMonths: 12,
      depositAmount: 1903,
      depositScheme: 'Tenancy Deposit Scheme',
      passportShareId: 'pass-chloe-03',
      passportStatus: 'verified',
    },
  ];

  const buyers: BuyerClient[] = [
    {
      id: 'buyer-marcus',
      name: 'Marcus & Hannah Reid',
      email: 'marcus.reid@example.com',
      phone: '+44 7700 900611',
      interestedPropertyId: 'prop-victoria-8',
      maxBudget: 500000,
      fundingType: 'mortgage_aip',
      chainStatus: 'chain_free',
      depositSource: 'sale_proceeds',
      lawyerFirm: 'JMW Solicitors Manchester',
      fundsCheckId: 'chk-marcus-01',
      fundsVerified: true,
    },
    {
      id: 'buyer-sophia',
      name: 'Sophia Chen',
      email: 'sophia.chen@example.com',
      phone: '+44 7700 900622',
      interestedPropertyId: 'prop-quay-west-12',
      maxBudget: 350000,
      fundingType: 'cash',
      chainStatus: 'first_time',
      depositSource: 'savings',
      lawyerFirm: 'Pannone Corporate Conveyancing',
      fundsCheckId: 'chk-sophia-02',
      fundsVerified: true,
    },
    {
      id: 'buyer-omar',
      name: 'Omar Al-Mansoor',
      email: 'omar.m@example.com',
      phone: '+44 7700 900633',
      interestedPropertyId: 'prop-king-street-22',
      maxBudget: 650000,
      fundingType: 'mortgage_needed',
      chainStatus: 'selling_current_home',
      depositSource: 'gifted',
      lawyerFirm: '',
      fundsCheckId: 'chk-omar-03',
      fundsVerified: false,
    },
  ];

  const buyerFundsChecks: BuyerFundsCheck[] = [
    {
      id: 'chk-marcus-01',
      buyerId: 'buyer-marcus',
      buyerName: 'Marcus & Hannah Reid',
      buyerEmail: 'marcus.reid@example.com',
      propertyId: 'prop-victoria-8',
      fundingType: 'mortgage_aip',
      depositSource: 'sale_proceeds',
      verified: true,
      requestedAt: isoDaysFromNow(-4),
      verifiedAt: isoDaysFromNow(-2),
    },
    {
      id: 'chk-sophia-02',
      buyerId: 'buyer-sophia',
      buyerName: 'Sophia Chen',
      buyerEmail: 'sophia.chen@example.com',
      propertyId: 'prop-quay-west-12',
      fundingType: 'cash',
      depositSource: 'savings',
      verified: true,
      requestedAt: isoDaysFromNow(-10),
      verifiedAt: isoDaysFromNow(-8),
    },
    {
      id: 'chk-omar-03',
      buyerId: 'buyer-omar',
      buyerName: 'Omar Al-Mansoor',
      buyerEmail: 'omar.m@example.com',
      propertyId: 'prop-king-street-22',
      fundingType: 'mortgage_needed',
      depositSource: 'gifted',
      verified: false,
      requestedAt: isoDaysFromNow(-1),
    },
  ];

  const passportInvites: PassportShareInvite[] = [
    {
      id: 'pass-daniel-02',
      tenantId: 'tenant-daniel',
      tenantName: 'Daniel Carter',
      tenantEmail: 'daniel.carter@example.com',
      propertyId: 'prop-deansgate-14',
      status: 'invite_sent',
      sentAt: isoDaysFromNow(-2),
    },
    {
      id: 'pass-chloe-03',
      tenantId: 'tenant-chloe',
      tenantName: 'Chloe Bennett-Patel',
      tenantEmail: 'chloe.bp@example.com',
      propertyId: 'prop-elmwood-29',
      status: 'shared',
      sentAt: isoDaysFromNow(-5),
    },
  ];

  const viewings: AgentViewingRequest[] = [
    {
      id: 'vw-park-lane-1',
      propertyId: 'prop-park-lane-45',
      applicantName: 'Liam Gallagher',
      applicantEmail: 'liam.g@example.com',
      kind: 'rental',
      requestedSlot: `${isoDaysFromNow(2)} at 14:30`,
      status: 'pending',
      requiresResidentNotice: true,
    },
    {
      id: 'vw-deansgate-1',
      propertyId: 'prop-deansgate-14',
      applicantName: 'Daniel Carter',
      applicantEmail: 'daniel.carter@example.com',
      kind: 'rental',
      requestedSlot: `${isoDaysFromNow(1)} at 11:00`,
      status: 'pending',
      requiresResidentNotice: false,
    },
    {
      id: 'vw-king-st-1',
      propertyId: 'prop-king-street-22',
      applicantName: 'Omar Al-Mansoor',
      applicantEmail: 'omar.m@example.com',
      kind: 'sale',
      requestedSlot: `${isoDaysFromNow(3)} at 16:00`,
      status: 'upcoming',
      requiresResidentNotice: false,
    },
  ];

  const saleOffers: SaleOffer[] = [
    {
      id: 'offer-victoria-1',
      propertyId: 'prop-victoria-8',
      buyerId: 'buyer-marcus',
      buyerCheckId: 'chk-marcus-01',
      offerAmount: 478000,
      sellerDecision: 'waiting_seller',
      buyerLawyerFirm: 'JMW Solicitors Manchester',
      sellerLawyerFirm: 'Slater & Gordon Property Law',
      createdAt: isoDaysFromNow(-2),
    },
    {
      id: 'offer-quay-1',
      propertyId: 'prop-quay-west-12',
      buyerId: 'buyer-sophia',
      buyerCheckId: 'chk-sophia-02',
      offerAmount: 338000,
      sellerDecision: 'accepted',
      saleAgreedIssuedAt: isoDaysFromNow(-3),
      buyerLawyerFirm: 'Pannone Corporate Conveyancing',
      sellerLawyerFirm: 'DWF Conveyancing Manchester',
      createdAt: isoDaysFromNow(-7),
    },
  ];

  const contracts: AgentContractRecord[] = [
    {
      id: 'ctr-quay-summary',
      title: 'Sale Agreed Summary: Penthouse 12, Quay West',
      templateType: 'Sale Agreed Summary',
      propertyId: 'prop-quay-west-12',
      recipientName: 'Pannone Corporate & DWF Conveyancing',
      recipientEmail: 'conveyancing@example.com',
      recipientRole: 'lawyers',
      status: 'signed',
      createdAt: isoDaysFromNow(-3),
    },
    {
      id: 'ctr-victoria-agency',
      title: 'Seller Agency Agreement: 8 Victoria Square',
      templateType: 'Seller Agency Agreement',
      propertyId: 'prop-victoria-8',
      recipientName: 'John Smith (seller)',
      recipientEmail: 'landlord@test.proptii.co',
      recipientRole: 'seller',
      status: 'signed',
      createdAt: isoDaysFromNow(-14),
    },
  ];

  const pipelineDeals: PipelineDeal[] = [
    {
      id: 'deal-let-elmwood',
      track: 'lettings',
      stage: 'agreement_safety_gate',
      propertyId: 'prop-elmwood-29',
      ownerId: 'owner-priya-ltd',
      clientId: 'tenant-chloe',
      clientName: 'Chloe Bennett-Patel',
      clientEmail: 'chloe.bp@example.com',
      headlineValue: 1650,
      expectedFee: 165,
      daysInStage: 2,
      blockerNote: 'Annual Gas Safety Check expired. Renew before sending agreement',
      nextActionLabel: 'Upload renewed certificate in Files',
      notes: [
        {
          id: 'note-1',
          text: 'Chloe shared her 5-Part Verification Passport. Awaiting Gas Safety renewal.',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    {
      id: 'deal-let-deansgate',
      track: 'lettings',
      stage: 'passport_verification',
      propertyId: 'prop-deansgate-14',
      ownerId: 'owner-whitaker',
      clientId: 'tenant-daniel',
      clientName: 'Daniel Carter',
      clientEmail: 'daniel.carter@example.com',
      headlineValue: 1850,
      expectedFee: 185,
      daysInStage: 3,
      blockerNote: 'Waiting for 5-Part Verification Passport share',
      nextActionLabel: 'Follow up on passport invite',
      notes: [
        {
          id: 'note-2',
          text: 'Passport invite sent after Deansgate Mews enquiry.',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    {
      id: 'deal-let-park-lane-renewal',
      track: 'lettings',
      stage: 'move_in_ready',
      propertyId: 'prop-park-lane-45',
      ownerId: 'owner-whitaker',
      clientId: 'tenant-amina',
      clientName: 'Amina Hassan',
      clientEmail: 'tenant@test.proptii.co',
      headlineValue: 3500,
      expectedFee: 350,
      daysInStage: 12,
      nextActionLabel: 'Active managed tenancy',
      notes: [
        {
          id: 'note-3',
          text: 'Deposit protected with Deposit Protection Service. Currently Lived In.',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    {
      id: 'deal-let-park-lane-viewing',
      track: 'lettings',
      stage: 'viewing_booked',
      propertyId: 'prop-park-lane-45',
      ownerId: 'owner-whitaker',
      clientName: 'Liam Gallagher',
      clientEmail: 'liam.g@example.com',
      headlineValue: 3500,
      expectedFee: 350,
      daysInStage: 1,
      blockerNote: '24-Hour Written Notice required for current resident',
      nextActionLabel: 'Send 24h access notice in Viewings',
      notes: [],
      updatedAt: now,
    },
    {
      id: 'deal-sale-victoria',
      track: 'sales',
      stage: 'seller_decision',
      propertyId: 'prop-victoria-8',
      ownerId: 'owner-john-smith',
      clientId: 'buyer-marcus',
      clientName: 'Marcus & Hannah Reid',
      clientEmail: 'marcus.reid@example.com',
      headlineValue: 478000,
      expectedFee: Math.round(478000 * 0.015),
      daysInStage: 2,
      blockerNote: 'Waiting for the seller decision in the landlord portal',
      nextActionLabel: 'Await John Smith offer response',
      notes: [
        {
          id: 'note-4',
          text: 'Buyer ID & Proof of Funds verified. Offer of £478,000 forwarded to Seller.',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    {
      id: 'deal-sale-quay',
      track: 'sales',
      stage: 'sale_agreed_lawyers',
      propertyId: 'prop-quay-west-12',
      ownerId: 'owner-priya-ltd',
      clientId: 'buyer-sophia',
      clientName: 'Sophia Chen',
      clientEmail: 'sophia.chen@example.com',
      headlineValue: 338000,
      expectedFee: Math.round(338000 * 0.015),
      daysInStage: 3,
      nextActionLabel: 'Sale Agreed Summary with lawyers',
      notes: [
        {
          id: 'note-5',
          text: 'Sale Agreed Summary issued to Pannone Corporate & DWF Conveyancing.',
          createdAt: now,
        },
      ],
      updatedAt: now,
    },
    {
      id: 'deal-sale-king-st',
      track: 'sales',
      stage: 'buyer_id_funds',
      propertyId: 'prop-king-street-22',
      ownerId: 'owner-ellis-joint',
      clientId: 'buyer-omar',
      clientName: 'Omar Al-Mansoor',
      clientEmail: 'omar.m@example.com',
      headlineValue: 625000,
      expectedFee: Math.round(625000 * 0.025),
      daysInStage: 1,
      blockerNote: 'Buyer ID & Proof of Funds check pending',
      nextActionLabel: 'Verify buyer documents before offer',
      notes: [],
      updatedAt: now,
    },
  ];

  const messageThreads: AgentMessageThread[] = [
    {
      id: 'msg-ext-jmw',
      category: 'external',
      contactName: 'JMW Solicitors Manchester',
      contactRole: 'Buyer Property Lawyer',
      propertyRef: '8 Victoria Square, Chorlton',
      messages: [
        {
          id: 'm-1',
          sender: 'JMW Solicitors Manchester',
          text: 'Confirmed we are instructed for Marcus & Hannah Reid and ready for the Sale Agreed Summary once the seller accepts.',
          sentAt: now,
          isAgent: false,
        },
      ],
    },
    {
      id: 'msg-ext-slater',
      category: 'external',
      contactName: 'Slater & Gordon Property Law',
      contactRole: 'Seller Property Lawyer',
      propertyRef: '8 Victoria Square, Chorlton',
      messages: [
        {
          id: 'm-2',
          sender: 'Olivia Bennett',
          text: 'Title pack received and linked to 8 Victoria Square.',
          sentAt: now,
          isAgent: true,
        },
      ],
    },
    {
      id: 'msg-ext-gas',
      category: 'external',
      contactName: 'NorthWest Gas Safe Engineers',
      contactRole: 'Safety Certificate Contractor',
      propertyRef: '29 Elmwood Close, Didsbury',
      messages: [
        {
          id: 'm-3',
          sender: 'NorthWest Gas Safe Engineers',
          text: 'Annual Gas Safety Check slot available tomorrow at 10:00 AM for 29 Elmwood Close.',
          sentAt: now,
          isAgent: false,
        },
      ],
    },
    {
      id: 'msg-ten-amina',
      category: 'tenants',
      contactName: 'Amina Hassan (Resident)',
      contactRole: 'Active Tenant · 45 Park Lane',
      propertyRef: '45 Park Lane, Manchester',
      messages: [
        {
          id: 'm-4',
          sender: 'Amina Hassan',
          text: 'Please send at least 24 hours written notice ahead of any property viewings.',
          sentAt: now,
          isAgent: false,
        },
      ],
    },
    {
      id: 'msg-own-john',
      category: 'owners',
      contactName: 'John Smith',
      contactRole: 'Seller · 8 Victoria Square',
      propertyRef: '8 Victoria Square, Chorlton',
      messages: [
        {
          id: 'm-5',
          sender: 'Olivia Bennett',
          text: 'We have verified Marcus & Hannah Reid’s ID and Proof of Funds for their £478,000 offer.',
          sentAt: now,
          isAgent: true,
        },
      ],
    },
  ];

  return {
    version: 1,
    agencyProfile,
    properties,
    tenants,
    owners,
    buyers,
    viewings,
    residentNotices: [],
    buyerFundsChecks,
    passportInvites,
    saleOffers,
    rentalOffers: [],
    offerUpdates: [],
    offerThreads: [],
    contracts,
    pipelineDeals,
    messageThreads,
  };
}

let memoryState: AgentPrototypeState | null = null;

function readState(): AgentPrototypeState {
  if (typeof window === 'undefined') {
    if (!memoryState) memoryState = createSeededAgentPrototypeState();
    return memoryState;
  }
  try {
    const raw = window.localStorage.getItem(AGENT_PROTOTYPE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AgentPrototypeState;
      if (parsed && Array.isArray(parsed.properties) && parsed.agencyProfile) {
        if (!Array.isArray(parsed.messageThreads)) {
          parsed.messageThreads = createSeededAgentPrototypeState().messageThreads;
        }
        if (!Array.isArray(parsed.rentalOffers)) parsed.rentalOffers = [];
        if (!Array.isArray(parsed.offerUpdates)) parsed.offerUpdates = [];
        if (!Array.isArray(parsed.offerThreads)) parsed.offerThreads = [];
        memoryState = parsed;
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh seeded state
  }
  const seeded = createSeededAgentPrototypeState();
  writeState(seeded);
  return seeded;
}

function writeState(next: AgentPrototypeState): AgentPrototypeState {
  memoryState = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AGENT_PROTOTYPE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    window.dispatchEvent(new CustomEvent(STORE_EVENT));
  }
  return next;
}

export function getAgentPrototypeState(): AgentPrototypeState {
  return readState();
}

export function resetAgentPrototypeStore(): AgentPrototypeState {
  const seeded = createSeededAgentPrototypeState();
  return writeState(seeded);
}

export function getCanonicalPropertyPrice(
  state: AgentPrototypeState,
  propertyId?: string,
  fallbackPrice = 0,
): number {
  if (!propertyId) return fallbackPrice;
  const prop = state.properties.find((p) => p.id === propertyId);
  return prop && prop.canonicalPrice > 0 ? prop.canonicalPrice : fallbackPrice;
}

export function getPropertySafetyHealth(property: AgentProperty): {
  status: 'valid' | 'expiring-soon' | 'expired';
  plainLabel: string;
  gasLabel: string;
  electricalLabel: string;
} {
  const gas = compareExpiryUtc(property.gasSafetyExpiry);
  const elec = compareExpiryUtc(property.electricalReportExpiry);
  const rank = { valid: 0, 'expiring-soon': 1, expired: 2 } as const;
  const worst = rank[gas.status] >= rank[elec.status] ? gas : elec;
  return {
    status: worst.status,
    plainLabel: worst.plainLabel,
    gasLabel: gas.plainLabel,
    electricalLabel: elec.plainLabel,
  };
}

export function saveAgencyProfile(patch: Partial<AgencyProfile>): AgentPrototypeState {
  const state = readState();
  return writeState({
    ...state,
    agencyProfile: { ...state.agencyProfile, ...patch },
  });
}

export function completeAgencyOnboarding(profile: Omit<AgencyProfile, 'id' | 'onboarded'>): AgentPrototypeState {
  const state = readState();
  return writeState({
    ...state,
    agencyProfile: {
      ...state.agencyProfile,
      ...profile,
      onboarded: true,
    },
  });
}

export function upsertAgentProperty(
  input: Omit<AgentProperty, 'id'> & { id?: string },
): { state: AgentPrototypeState; property: AgentProperty } {
  const state = readState();
  const isNew = !input.id || !state.properties.some((p) => p.id === input.id);
  const property: AgentProperty = {
    ...input,
    id: input.id || uid('prop'),
    agencyId: input.agencyId ?? state.agencyProfile.id,
  };

  const properties = isNew
    ? [property, ...state.properties]
    : state.properties.map((p) => (p.id === property.id ? property : p));

  const owners = state.owners.map((owner) =>
    owner.id === property.ownerId && !owner.propertyIds.includes(property.id)
      ? { ...owner, propertyIds: [...owner.propertyIds, property.id] }
      : owner,
  );

  let pipelineDeals = state.pipelineDeals;
  if (isNew) {
    const owner = owners.find((o) => o.id === property.ownerId);
    const fee =
      property.listingKind === 'rent'
        ? Math.round(property.canonicalPrice * (state.agencyProfile.rentalManagementFeePct / 100))
        : Math.round(property.canonicalPrice * (state.agencyProfile.singleAgentSaleFeePct / 100));
    const safety = getPropertySafetyHealth(property);

    const newDeal: PipelineDeal = {
      id: uid('deal'),
      track: property.listingKind === 'rent' ? 'lettings' : 'sales',
      stage: property.listingKind === 'rent' ? 'listed' : 'instruction_facts',
      propertyId: property.id,
      ownerId: property.ownerId,
      clientName: owner?.name || 'New Instruction',
      clientEmail: owner?.email,
      headlineValue: property.canonicalPrice,
      expectedFee: fee,
      daysInStage: 0,
      blockerNote:
        property.listingKind === 'rent' && safety.status === 'expired'
          ? 'Expired safety certificate. Renew before agreement'
          : undefined,
      nextActionLabel:
        property.listingKind === 'rent' ? 'Book first viewing' : 'Publish & book viewings',
      notes: [
        {
          id: uid('note'),
          text: `Added ${property.address} (${property.listingKind === 'rent' ? 'To Rent' : 'For Sale'}).`,
          createdAt: new Date().toISOString(),
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    pipelineDeals = [newDeal, ...pipelineDeals];
  }

  const next = writeState({ ...state, properties, owners, pipelineDeals });
  return { state: next, property };
}

export interface AddTenantInput {
  name: string;
  email: string;
  phone: string;
  propertyId: string;
  stage: TenantClient['stage'];
  agreedMonthlyRent?: number;
  moveInDate?: string;
  tenancyMonths: number;
  depositAmount: number;
  depositScheme: TenantClient['depositScheme'];
  emergencyContact?: string;
  sendPassportInvite: boolean;
}

export function addTenantClient(input: AddTenantInput): {
  state: AgentPrototypeState;
  tenant: TenantClient;
} {
  const state = readState();
  const property = state.properties.find((p) => p.id === input.propertyId);
  const tenantId = uid('tenant');
  const inviteId = input.sendPassportInvite ? uid('pass') : undefined;

  const tenant: TenantClient = {
    id: tenantId,
    name: input.name.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    propertyId: input.propertyId,
    stage: input.stage,
    moveInDate: input.moveInDate,
    tenancyMonths: input.tenancyMonths || 12,
    depositAmount: input.depositAmount || 0,
    depositScheme: input.depositScheme,
    emergencyContact: input.emergencyContact?.trim() || undefined,
    passportShareId: inviteId,
    passportStatus: input.sendPassportInvite ? 'invite_sent' : 'not_invited',
  };

  const passportInvites = input.sendPassportInvite && inviteId
    ? [
        {
          id: inviteId,
          tenantId,
          tenantName: tenant.name,
          tenantEmail: tenant.email,
          propertyId: input.propertyId,
          status: 'invite_sent' as const,
          sentAt: new Date().toISOString(),
        },
        ...state.passportInvites,
      ]
    : state.passportInvites;

  // Canonical rent updates only if property has none; active tenants mark property occupied
  const properties = state.properties.map((p) => {
    if (p.id !== input.propertyId) return p;
    return {
      ...p,
      canonicalPrice:
        p.canonicalPrice > 0
          ? p.canonicalPrice
          : input.agreedMonthlyRent || p.canonicalPrice,
      occupancy: input.stage === 'active_tenant' ? ('occupied' as const) : p.occupancy,
      currentTenantId: input.stage === 'active_tenant' ? tenantId : p.currentTenantId,
    };
  });

  const rent = property?.canonicalPrice || input.agreedMonthlyRent || 0;
  const dealStage: LettingsPipelineStage =
    input.stage === 'active_tenant'
      ? 'move_in_ready'
      : input.sendPassportInvite
        ? 'passport_verification'
        : 'application_received';

  const deal: PipelineDeal = {
    id: uid('deal'),
    track: 'lettings',
    stage: dealStage,
    propertyId: input.propertyId,
    ownerId: property?.ownerId || state.owners[0]?.id || '',
    clientId: tenantId,
    clientName: tenant.name,
    clientEmail: tenant.email,
    headlineValue: rent,
    expectedFee: Math.round(rent * (state.agencyProfile.rentalManagementFeePct / 100)),
    daysInStage: 0,
    blockerNote: input.sendPassportInvite
      ? 'Waiting for tenant to share 5-Part Verification Passport'
      : undefined,
    nextActionLabel:
      input.stage === 'active_tenant'
        ? 'Active tenancy live'
        : 'Review 5-Part Passport & run Safety Gate',
    notes: [
      {
        id: uid('note'),
        text: `Tenant ${tenant.name} added (${input.stage === 'active_tenant' ? 'Confirmed Active Tenant' : 'Rental Applicant'}).`,
        createdAt: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };

  const next = writeState({
    ...state,
    tenants: [tenant, ...state.tenants],
    passportInvites,
    properties,
    pipelineDeals: [deal, ...state.pipelineDeals],
  });
  return { state: next, tenant };
}

export function bulkImportTenantClients(
  rows: Array<{ name: string; email: string; phone: string; propertyId: string; stage?: TenantClient['stage'] }>,
): AgentPrototypeState {
  let latest = readState();
  rows.forEach((row) => {
    const prop = latest.properties.find((p) => p.id === row.propertyId);
    const res = addTenantClient({
      name: row.name,
      email: row.email,
      phone: row.phone,
      propertyId: row.propertyId,
      stage: row.stage || 'applicant',
      agreedMonthlyRent: prop?.canonicalPrice || 1500,
      tenancyMonths: 12,
      depositAmount: Math.round(((prop?.canonicalPrice || 1500) * 12) / 52 * 5),
      depositScheme: 'Deposit Protection Service',
      sendPassportInvite: true,
    });
    latest = res.state;
  });
  return latest;
}

export interface AddOwnerInput {
  entityType: OwnerClient['entityType'];
  companyRegNumber?: string;
  name: string;
  email: string;
  phone: string;
  taxResidency: OwnerClient['taxResidency'];
  purpose: OwnerClient['purpose'];
  existingPropertyId?: string;
  registerNewProperty?: boolean;
  newPropertyAddress?: string;
  newPropertyCity?: string;
  newPropertyPrice?: number;
  serviceTier: string;
  payoutDetailsOrLawyer?: string;
  ownershipCheckStatus: OwnerClient['ownershipCheckStatus'];
  sendAgreementNow: boolean;
}

export function addOwnerClient(input: AddOwnerInput): {
  state: AgentPrototypeState;
  owner: OwnerClient;
  createdProperty?: AgentProperty;
} {
  let state = readState();
  const ownerId = uid('owner');
  let targetPropertyId = input.existingPropertyId || '';
  let createdProperty: AgentProperty | undefined;

  if (input.registerNewProperty && input.newPropertyAddress?.trim()) {
    const listingKind = input.purpose === 'sale' ? 'sale' : 'rent';
    const prop: AgentProperty = {
      id: uid('prop'),
      agencyId: state.agencyProfile.id,
      ownerId,
      address: input.newPropertyAddress.trim(),
      city: input.newPropertyCity?.trim() || state.agencyProfile.branchCity || 'Manchester',
      propertyType: listingKind === 'sale' ? '3-Bed Family Home' : '2-Bed Apartment',
      bedrooms: 2,
      bathrooms: 1,
      listingKind,
      canonicalPrice: Number(input.newPropertyPrice) || (listingKind === 'sale' ? 350000 : 1600),
      occupancy: 'vacant',
      ownershipType: listingKind === 'sale' ? 'Full Ownership' : undefined,
      saleStatus: listingKind === 'sale' ? 'Available' : undefined,
      gasSafetyExpiry: isoDaysFromNow(240),
      electricalReportExpiry: isoDaysFromNow(500),
      energyRating: 'C',
    };
    createdProperty = prop;
    targetPropertyId = prop.id;
    state = {
      ...state,
      properties: [prop, ...state.properties],
    };
  } else if (targetPropertyId) {
    state = {
      ...state,
      properties: state.properties.map((p) =>
        p.id === targetPropertyId ? { ...p, ownerId } : p,
      ),
    };
  }

  const owner: OwnerClient = {
    id: ownerId,
    name: input.name.trim(),
    entityType: input.entityType,
    companyRegNumber: input.entityType === 'company' ? input.companyRegNumber?.trim() : undefined,
    email: input.email.trim(),
    phone: input.phone.trim(),
    purpose: input.purpose,
    propertyIds: targetPropertyId ? [targetPropertyId] : [],
    serviceTier: input.serviceTier,
    taxResidency: input.taxResidency,
    ownershipCheckStatus: input.ownershipCheckStatus,
    payoutDetailsOrLawyer: input.payoutDetailsOrLawyer?.trim() || undefined,
  };

  let contracts = state.contracts;
  if (input.sendAgreementNow && targetPropertyId) {
    const templateType: AgentContractRecord['templateType'] =
      input.purpose === 'sale' ? 'Seller Agency Agreement' : 'Landlord Management Agreement';
    const targetProp = state.properties.find((p) => p.id === targetPropertyId);
    const contract: AgentContractRecord = {
      id: uid('ctr'),
      title: `${templateType}: ${targetProp?.address || owner.name}`,
      templateType,
      propertyId: targetPropertyId,
      recipientName: owner.name,
      recipientEmail: owner.email,
      recipientRole: input.purpose === 'sale' ? 'seller' : 'landlord',
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };
    contracts = [contract, ...contracts];
  }

  let pipelineDeals = state.pipelineDeals;
  if (createdProperty) {
    const fee =
      createdProperty.listingKind === 'rent'
        ? Math.round(createdProperty.canonicalPrice * (state.agencyProfile.rentalManagementFeePct / 100))
        : Math.round(createdProperty.canonicalPrice * (state.agencyProfile.singleAgentSaleFeePct / 100));
    const deal: PipelineDeal = {
      id: uid('deal'),
      track: createdProperty.listingKind === 'rent' ? 'lettings' : 'sales',
      stage: createdProperty.listingKind === 'rent' ? 'listed' : 'instruction_facts',
      propertyId: createdProperty.id,
      ownerId,
      clientName: owner.name,
      clientEmail: owner.email,
      headlineValue: createdProperty.canonicalPrice,
      expectedFee: fee,
      daysInStage: 0,
      blockerNote: input.sendAgreementNow ? 'Waiting for owner signature on agency agreement' : undefined,
      nextActionLabel:
        createdProperty.listingKind === 'rent'
          ? 'Book first viewing'
          : 'Complete Key Property Facts & book viewings',
      notes: [
        {
          id: uid('note'),
          text: `Onboarded owner ${owner.name} with ${createdProperty.address}.`,
          createdAt: new Date().toISOString(),
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    pipelineDeals = [deal, ...pipelineDeals];
  }

  const next = writeState({
    ...state,
    owners: [owner, ...state.owners],
    contracts,
    pipelineDeals,
  });
  return { state: next, owner, createdProperty };
}

export interface AddBuyerInput {
  name: string;
  email: string;
  phone: string;
  maxBudget: number;
  fundingType: BuyerClient['fundingType'];
  chainStatus: BuyerClient['chainStatus'];
  depositSource: BuyerClient['depositSource'];
  interestedPropertyId: string | 'general';
  lawyerFirm?: string;
  sendFundsLink: boolean;
  alsoBookViewing: boolean;
  preferredViewingSlot?: string;
}

export function addBuyerClient(input: AddBuyerInput): {
  state: AgentPrototypeState;
  buyer: BuyerClient;
} {
  const state = readState();
  const buyerId = uid('buyer');
  const fundsCheckId = input.sendFundsLink ? uid('chk') : undefined;
  const property =
    input.interestedPropertyId !== 'general'
      ? state.properties.find((p) => p.id === input.interestedPropertyId)
      : undefined;

  const buyer: BuyerClient = {
    id: buyerId,
    name: input.name.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    interestedPropertyId: input.interestedPropertyId || 'general',
    maxBudget: Number(input.maxBudget) || 0,
    fundingType: input.fundingType,
    chainStatus: input.chainStatus,
    depositSource: input.depositSource,
    lawyerFirm: input.lawyerFirm?.trim() || undefined,
    fundsCheckId,
    fundsVerified: false,
  };

  const buyerFundsChecks =
    input.sendFundsLink && fundsCheckId
      ? [
          {
            id: fundsCheckId,
            buyerId,
            buyerName: buyer.name,
            buyerEmail: buyer.email,
            propertyId: property?.id,
            fundingType: buyer.fundingType,
            depositSource: buyer.depositSource,
            verified: false,
            requestedAt: new Date().toISOString(),
          },
          ...state.buyerFundsChecks,
        ]
      : state.buyerFundsChecks;

  const viewings: AgentViewingRequest[] =
    input.alsoBookViewing && property
      ? [
          {
            id: uid('vw'),
            propertyId: property.id,
            applicantName: buyer.name,
            applicantEmail: buyer.email,
            kind: 'sale',
            requestedSlot: input.preferredViewingSlot?.trim() || `${isoDaysFromNow(2)} at 15:00`,
            status: 'pending',
            requiresResidentNotice: property.occupancy === 'occupied',
          },
          ...state.viewings,
        ]
      : state.viewings;

  let pipelineDeals = state.pipelineDeals;
  if (property) {
    const deal: PipelineDeal = {
      id: uid('deal'),
      track: 'sales',
      stage: input.alsoBookViewing ? 'viewings_active' : 'buyer_id_funds',
      propertyId: property.id,
      ownerId: property.ownerId,
      clientId: buyerId,
      clientName: buyer.name,
      clientEmail: buyer.email,
      headlineValue: property.canonicalPrice,
      expectedFee: Math.round(property.canonicalPrice * (state.agencyProfile.singleAgentSaleFeePct / 100)),
      daysInStage: 0,
      blockerNote: input.sendFundsLink ? 'Buyer ID & Proof of Funds check sent' : undefined,
      nextActionLabel: input.alsoBookViewing
        ? 'Confirm viewing slot'
        : 'Review Buyer ID & Proof of Funds',
      notes: [
        {
          id: uid('note'),
          text: `Registered buyer ${buyer.name} (budget £${buyer.maxBudget.toLocaleString()}).`,
          createdAt: new Date().toISOString(),
        },
      ],
      updatedAt: new Date().toISOString(),
    };
    pipelineDeals = [deal, ...pipelineDeals];
  }

  const next = writeState({
    ...state,
    buyers: [buyer, ...state.buyers],
    buyerFundsChecks,
    viewings,
    pipelineDeals,
  });
  return { state: next, buyer };
}

export function createPipelineDeal(input: {
  track: 'lettings' | 'sales';
  propertyId: string;
  stage?: PipelineStageId;
  clientName: string;
  clientEmail?: string;
  headlineValue?: number;
  blockerNote?: string;
}): AgentPrototypeState {
  const state = readState();
  const prop = state.properties.find((p) => p.id === input.propertyId);
  if (!prop) return state;

  const stages = input.track === 'lettings' ? LETTINGS_PIPELINE_STAGES : SALES_PIPELINE_STAGES;
  const stage = input.stage || stages[0].id;
  const stageMeta = stages.find((s) => s.id === stage) || stages[0];
  const value = input.headlineValue && input.headlineValue > 0 ? input.headlineValue : prop.canonicalPrice;
  const fee =
    input.track === 'lettings'
      ? Math.round(value * (state.agencyProfile.rentalManagementFeePct / 100))
      : Math.round(value * (state.agencyProfile.singleAgentSaleFeePct / 100));

  const deal: PipelineDeal = {
    id: uid('deal'),
    track: input.track,
    stage,
    propertyId: prop.id,
    ownerId: prop.ownerId,
    clientName: input.clientName.trim(),
    clientEmail: input.clientEmail?.trim() || undefined,
    headlineValue: value,
    expectedFee: fee,
    daysInStage: 0,
    blockerNote: input.blockerNote?.trim() || undefined,
    nextActionLabel: stageMeta.nextAction,
    notes: [
      {
        id: uid('note'),
        text: `Started ${input.track === 'lettings' ? 'Lettings' : 'Sales'} progression at ${stageMeta.label}.`,
        createdAt: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };

  return writeState({
    ...state,
    pipelineDeals: [deal, ...state.pipelineDeals],
  });
}

export function movePipelineDealStage(
  dealId: string,
  target: 'next' | 'prev' | PipelineStageId,
): AgentPrototypeState {
  const state = readState();
  const deal = state.pipelineDeals.find((d) => d.id === dealId);
  if (!deal) return state;

  const stages = deal.track === 'lettings' ? LETTINGS_PIPELINE_STAGES : SALES_PIPELINE_STAGES;
  const currentIdx = stages.findIndex((s) => s.id === deal.stage);
  let nextStage: PipelineStageId = deal.stage;

  if (target === 'next') {
    nextStage = stages[Math.min(stages.length - 1, currentIdx + 1)].id;
  } else if (target === 'prev') {
    nextStage = stages[Math.max(0, currentIdx - 1)].id;
  } else if (stages.some((s) => s.id === target)) {
    nextStage = target;
  }

  const stageMeta = stages.find((s) => s.id === nextStage) || stages[0];
  const now = new Date().toISOString();

  const properties = state.properties.map((p) => {
    if (p.id !== deal.propertyId) return p;
    if (deal.track === 'sales' && nextStage === 'sale_agreed_lawyers') {
      return { ...p, saleStatus: 'Sale Agreed' as const };
    }
    if (deal.track === 'lettings' && nextStage === 'move_in_ready') {
      return { ...p, occupancy: 'occupied' as const };
    }
    return p;
  });

  const pipelineDeals = state.pipelineDeals.map((d) => {
    if (d.id !== dealId) return d;
    return {
      ...d,
      stage: nextStage,
      daysInStage: 0,
      nextActionLabel: stageMeta.nextAction,
      blockerNote:
        nextStage === 'move_in_ready' || nextStage === 'sale_agreed_lawyers'
          ? undefined
          : d.blockerNote,
      notes: [
        {
          id: uid('note'),
          text: `Moved stage to ${stageMeta.label}.`,
          createdAt: now,
        },
        ...d.notes,
      ],
      updatedAt: now,
    };
  });

  return writeState({ ...state, properties, pipelineDeals });
}

export function addPipelineDealNote(dealId: string, text: string): AgentPrototypeState {
  const trimmed = text.trim();
  if (!trimmed) return readState();
  const state = readState();
  const now = new Date().toISOString();
  const pipelineDeals = state.pipelineDeals.map((d) =>
    d.id === dealId
      ? {
          ...d,
          notes: [{ id: uid('note'), text: trimmed, createdAt: now }, ...d.notes],
          updatedAt: now,
        }
      : d,
  );
  return writeState({ ...state, pipelineDeals });
}

export function approveAgentViewing(
  viewingId: string,
  customNoticeMessage?: string,
): AgentPrototypeState {
  const state = readState();
  const viewing = state.viewings.find((v) => v.id === viewingId);
  if (!viewing) return state;

  const property = state.properties.find((p) => p.id === viewing.propertyId);
  const isOccupied = property?.occupancy === 'occupied' || viewing.requiresResidentNotice;
  const now = new Date().toISOString();

  const linkedTenant = property?.currentTenantId
    ? state.tenants.find((t) => t.id === property.currentTenantId)
    : state.tenants.find((t) => t.propertyId === property?.id);
  const tenantEmail = linkedTenant?.email || 'tenant@test.proptii.co';

  const defaultMsg =
    customNoticeMessage?.trim() ||
    `24-Hour Written Notice: ${state.agencyProfile.name} has scheduled a viewing at ${property?.address || 'your home'} for ${viewing.requestedSlot}. Please confirm if this time works for you.`;

  const viewings = state.viewings.map((v) =>
    v.id === viewingId
      ? {
          ...v,
          status: 'upcoming' as const,
          residentNoticeSentAt: isOccupied ? now : v.residentNoticeSentAt,
          residentNoticeMessage: isOccupied ? defaultMsg : v.residentNoticeMessage,
        }
      : v,
  );

  let residentNotices = state.residentNotices;
  if (isOccupied) {
    const notice: ResidentAccessNotice = {
      id: uid('notice'),
      viewingId,
      propertyId: viewing.propertyId,
      propertyAddress: property?.address || 'Managed Property',
      tenantEmail,
      requestedSlot: viewing.requestedSlot,
      message: defaultMsg,
      sentAt: now,
    };
    residentNotices = [notice, ...residentNotices];
  }

  const pipelineDeals = state.pipelineDeals.map((d) => {
    if (d.propertyId !== viewing.propertyId) return d;
    if (d.clientName.toLowerCase() === viewing.applicantName.toLowerCase()) {
      return {
        ...d,
        blockerNote: isOccupied ? '24h notice sent. Awaiting resident confirmation' : undefined,
        nextActionLabel: isOccupied ? 'Await resident confirmation' : 'Collect post-viewing feedback',
        updatedAt: now,
      };
    }
    return d;
  });

  return writeState({ ...state, viewings, residentNotices, pipelineDeals });
}

export function declineAgentViewing(viewingId: string): AgentPrototypeState {
  const state = readState();
  const viewings = state.viewings.map((v) =>
    v.id === viewingId ? { ...v, status: 'declined' as const } : v,
  );
  return writeState({ ...state, viewings });
}

export function confirmResidentNotice(noticeId: string): AgentPrototypeState {
  const state = readState();
  const notice = state.residentNotices.find((n) => n.id === noticeId);
  if (!notice) return state;
  const now = new Date().toISOString();

  const residentNotices = state.residentNotices.map((n) =>
    n.id === noticeId ? { ...n, confirmedAt: now } : n,
  );
  const viewings = state.viewings.map((v) =>
    v.id === notice.viewingId ? { ...v, residentConfirmedAt: now } : v,
  );
  const pipelineDeals = state.pipelineDeals.map((d) =>
    d.propertyId === notice.propertyId && d.blockerNote?.includes('24h notice')
      ? {
          ...d,
          blockerNote: undefined,
          nextActionLabel: 'Resident confirmed viewing slot',
          updatedAt: now,
        }
      : d,
  );

  return writeState({ ...state, residentNotices, viewings, pipelineDeals });
}

export function verifyBuyerFundsCheck(checkId: string, verified = true): AgentPrototypeState {
  const state = readState();
  const check = state.buyerFundsChecks.find((c) => c.id === checkId);
  if (!check) return state;
  const now = new Date().toISOString();

  const buyerFundsChecks = state.buyerFundsChecks.map((c) =>
    c.id === checkId ? { ...c, verified, verifiedAt: verified ? now : undefined } : c,
  );
  const buyers = state.buyers.map((b) =>
    b.id === check.buyerId ? { ...b, fundsVerified: verified } : b,
  );
  const pipelineDeals = state.pipelineDeals.map((d) => {
    if (d.track === 'sales' && d.clientId === check.buyerId && verified) {
      const nextStage: PipelineStageId =
        d.stage === 'buyer_id_funds' || d.stage === 'offer_logged' ? 'seller_decision' : d.stage;
      return {
        ...d,
        stage: nextStage,
        blockerNote: undefined,
        nextActionLabel: 'Send offer to landlord portal',
        notes: [
          {
            id: uid('note'),
            text: `Verified Photo ID & Proof of Funds for ${check.buyerName}.`,
            createdAt: now,
          },
          ...d.notes,
        ],
        updatedAt: now,
      };
    }
    return d;
  });

  return writeState({ ...state, buyerFundsChecks, buyers, pipelineDeals });
}

function recordOfferUpdate(state: AgentPrototypeState, text: string, applicantEmail?: string): OfferUpdate[] {
  const update: OfferUpdate = {
    id: uid('upd'),
    text,
    applicantEmail: applicantEmail?.trim().toLowerCase() || undefined,
    createdAt: new Date().toISOString(),
  };
  return [update, ...(state.offerUpdates || [])].slice(0, 40);
}

export function logSaleOffer(input: {
  propertyId: string;
  buyerId: string;
  offerAmount: number;
  buyerLawyerFirm?: string;
  origin?: 'agent' | 'applicant';
}): { state: AgentPrototypeState; offer: SaleOffer } {
  const state = readState();
  const prop = state.properties.find((p) => p.id === input.propertyId);
  const buyer = state.buyers.find((b) => b.id === input.buyerId);
  const owner = prop ? state.owners.find((o) => o.id === prop.ownerId) : undefined;
  const now = new Date().toISOString();

  const offer: SaleOffer = {
    id: uid('offer'),
    propertyId: input.propertyId,
    buyerId: input.buyerId,
    buyerCheckId: buyer?.fundsCheckId || '',
    offerAmount: Number(input.offerAmount) || prop?.canonicalPrice || 0,
    sellerDecision: 'not_sent',
    origin: input.origin || 'agent',
    buyerLawyerFirm: input.buyerLawyerFirm?.trim() || buyer?.lawyerFirm || undefined,
    sellerLawyerFirm: owner?.payoutDetailsOrLawyer || undefined,
    createdAt: now,
  };

  const properties = state.properties.map((p) =>
    p.id === input.propertyId && p.saleStatus === 'Available'
      ? { ...p, saleStatus: 'Offer Received' as const }
      : p,
  );

  const existingDeal = state.pipelineDeals.find(
    (d) => d.track === 'sales' && d.propertyId === input.propertyId && d.clientId === input.buyerId,
  );
  const feePct = state.agencyProfile.singleAgentSaleFeePct / 100;
  const targetStage: SalesPipelineStage = buyer?.fundsVerified ? 'seller_decision' : 'buyer_id_funds';

  const pipelineDeals = existingDeal
    ? state.pipelineDeals.map((d) =>
        d.id === existingDeal.id
          ? {
              ...d,
              stage: targetStage,
              headlineValue: offer.offerAmount,
              expectedFee: Math.round(offer.offerAmount * feePct),
              nextActionLabel: buyer?.fundsVerified
                ? 'Send offer to landlord portal'
                : 'Verify Buyer ID & Proof of Funds',
              updatedAt: now,
            }
          : d,
      )
    : [
        {
          id: uid('deal'),
          track: 'sales' as const,
          stage: targetStage,
          propertyId: input.propertyId,
          ownerId: prop?.ownerId || '',
          clientId: input.buyerId,
          clientName: buyer?.name || 'Buyer',
          clientEmail: buyer?.email,
          headlineValue: offer.offerAmount,
          expectedFee: Math.round(offer.offerAmount * feePct),
          daysInStage: 0,
          blockerNote: buyer?.fundsVerified ? undefined : 'Buyer ID & Proof of Funds pending',
          nextActionLabel: buyer?.fundsVerified
            ? 'Send offer to landlord portal'
            : 'Verify Buyer ID & Proof of Funds',
          notes: [
            {
              id: uid('note'),
              text:
                input.origin === 'applicant'
                  ? `${buyer?.name || 'The applicant'} sent an offer of £${offer.offerAmount.toLocaleString()}.`
                  : `Logged offer of £${offer.offerAmount.toLocaleString()} from ${buyer?.name || 'Buyer'}.`,
              createdAt: now,
            },
          ],
          updatedAt: now,
        },
        ...state.pipelineDeals,
      ];

  const next = writeState({
    ...state,
    saleOffers: [offer, ...state.saleOffers],
    properties,
    pipelineDeals,
    offerUpdates: recordOfferUpdate(
      state,
      input.origin === 'applicant'
        ? `${buyer?.name || 'An applicant'} offered £${offer.offerAmount.toLocaleString()} on ${prop?.address || 'a home'}. It is waiting for the agent.`
        : `The agent logged a £${offer.offerAmount.toLocaleString()} offer on ${prop?.address || 'a home'}.`,
      buyer?.email,
    ),
  });
  return { state: next, offer };
}

export function sendOfferToSeller(offerId: string): AgentPrototypeState {
  const state = readState();
  const now = new Date().toISOString();
  const offer = state.saleOffers.find((o) => o.id === offerId);
  if (!offer) return state;

  const saleOffers = state.saleOffers.map((o) =>
    o.id === offerId ? { ...o, sellerDecision: 'waiting_seller' as const } : o,
  );
  const pipelineDeals = state.pipelineDeals.map((d) =>
    d.track === 'sales' && d.propertyId === offer.propertyId
      ? {
          ...d,
          stage: 'seller_decision' as const,
          blockerNote: 'Waiting for the seller decision in the landlord portal',
          nextActionLabel: 'Await Seller response',
          updatedAt: now,
        }
      : d,
  );

  const buyer = state.buyers.find((item) => item.id === offer.buyerId);
  return writeState({
    ...state,
    saleOffers,
    pipelineDeals,
    offerUpdates: recordOfferUpdate(
      state,
      `The agent sent a £${offer.offerAmount.toLocaleString()} offer to the landlord.`,
      buyer?.email,
    ),
  });
}

export function respondToSaleOfferAsSeller(
  offerId: string,
  decision: 'accepted' | 'declined',
  counterAmount?: number,
): AgentPrototypeState {
  const state = readState();
  const now = new Date().toISOString();
  const offer = state.saleOffers.find((o) => o.id === offerId);
  if (!offer) return state;

  const figure = Number(counterAmount) > 0 ? Number(counterAmount) : undefined;
  const saleOffers = state.saleOffers.map((o) =>
    o.id === offerId
      ? { ...o, sellerDecision: decision, counterAmount: decision === 'declined' ? figure : o.counterAmount }
      : o,
  );

  const pipelineDeals = state.pipelineDeals.map((d) => {
    if (d.track !== 'sales' || d.propertyId !== offer.propertyId) return d;
    return {
      ...d,
      stage: 'seller_decision' as const,
      blockerNote: decision === 'declined' ? 'Seller requested a higher offer' : undefined,
      nextActionLabel:
        decision === 'accepted'
          ? 'Seller accepted. Issue Sale Agreed Summary'
          : 'Negotiate higher offer with buyer',
      notes: [
        {
          id: uid('note'),
          text:
            decision === 'accepted'
              ? 'Seller accepted the offer in the landlord portal.'
              : figure
                ? `Seller asked for £${figure.toLocaleString()} in the landlord portal.`
                : 'Seller asked for a higher offer in the landlord portal.',
          createdAt: now,
        },
        ...d.notes,
      ],
      updatedAt: now,
    };
  });

  const buyer = state.buyers.find((item) => item.id === offer.buyerId);
  const prop = state.properties.find((item) => item.id === offer.propertyId);
  return writeState({
    ...state,
    saleOffers,
    pipelineDeals,
    offerUpdates: recordOfferUpdate(
      state,
      decision === 'accepted'
        ? `The landlord accepted the £${offer.offerAmount.toLocaleString()} offer on ${prop?.address || 'the home'}.`
        : figure
          ? `The landlord asked for £${figure.toLocaleString()} on ${prop?.address || 'the home'}.`
          : `The landlord asked for more than £${offer.offerAmount.toLocaleString()} on ${prop?.address || 'the home'}.`,
      buyer?.email,
    ),
  });
}

export function issueSaleAgreedSummary(input: {
  offerId: string;
  buyerLawyerFirm: string;
  sellerLawyerFirm: string;
}): AgentPrototypeState {
  const state = readState();
  const offer = state.saleOffers.find((o) => o.id === input.offerId);
  if (!offer) return state;
  const prop = state.properties.find((p) => p.id === offer.propertyId);
  const now = new Date().toISOString();

  const saleOffers = state.saleOffers.map((o) =>
    o.id === input.offerId
      ? {
          ...o,
          sellerDecision: 'accepted' as const,
          saleAgreedIssuedAt: now,
          buyerLawyerFirm: input.buyerLawyerFirm.trim(),
          sellerLawyerFirm: input.sellerLawyerFirm.trim(),
        }
      : o,
  );

  const properties = state.properties.map((p) =>
    p.id === offer.propertyId ? { ...p, saleStatus: 'Sale Agreed' as const } : p,
  );

  const summaryContract: AgentContractRecord = {
    id: uid('ctr'),
    title: `Sale Agreed Summary: ${prop?.address || 'Property Sale'}`,
    templateType: 'Sale Agreed Summary',
    propertyId: offer.propertyId,
    recipientName: `${input.buyerLawyerFirm.trim()} & ${input.sellerLawyerFirm.trim()}`,
    recipientEmail: 'conveyancing@proptii.co',
    recipientRole: 'lawyers',
    status: 'signed',
    createdAt: now,
  };

  const pipelineDeals = state.pipelineDeals.map((d) =>
    d.track === 'sales' && d.propertyId === offer.propertyId
      ? {
          ...d,
          stage: 'sale_agreed_lawyers' as const,
          blockerNote: undefined,
          nextActionLabel: 'Sale Agreed Summary with property lawyers',
          notes: [
            {
              id: uid('note'),
              text: `Sale Agreed Summary issued to ${input.buyerLawyerFirm.trim()} & ${input.sellerLawyerFirm.trim()}.`,
              createdAt: now,
            },
            ...d.notes,
          ],
          updatedAt: now,
        }
      : d,
  );

  const buyer = state.buyers.find((item) => item.id === offer.buyerId);
  return writeState({
    ...state,
    saleOffers,
    properties,
    contracts: [summaryContract, ...state.contracts],
    pipelineDeals,
    offerUpdates: recordOfferUpdate(
      state,
      `Sale agreed on ${prop?.address || 'the home'}. The summary is with the lawyers.`,
      buyer?.email,
    ),
  });
}

export function renewPropertySafetyCertificate(
  propertyId: string,
  certType: 'gas' | 'electrical',
  newExpiryIso: string,
): AgentPrototypeState {
  const state = readState();
  const now = new Date().toISOString();
  const properties = state.properties.map((p) => {
    if (p.id !== propertyId) return p;
    return certType === 'gas'
      ? { ...p, gasSafetyExpiry: newExpiryIso }
      : { ...p, electricalReportExpiry: newExpiryIso };
  });

  const updatedProp = properties.find((p) => p.id === propertyId);
  const safety = updatedProp ? getPropertySafetyHealth(updatedProp) : null;

  const pipelineDeals = state.pipelineDeals.map((d) => {
    if (d.propertyId !== propertyId || !safety || safety.status === 'expired') return d;
    if (d.blockerNote?.toLowerCase().includes('expired') || d.blockerNote?.toLowerCase().includes('safety')) {
      return {
        ...d,
        blockerNote: undefined,
        nextActionLabel: 'Safety checks valid. Send Standard Rental Agreement',
        notes: [
          {
            id: uid('note'),
            text: `Renewed ${certType === 'gas' ? 'Annual Gas Safety Check' : 'Electrical Safety Report'} (valid until ${newExpiryIso}).`,
            createdAt: now,
          },
          ...d.notes,
        ],
        updatedAt: now,
      };
    }
    return d;
  });

  return writeState({ ...state, properties, pipelineDeals });
}

export function dispatchAgentContract(input: {
  templateType: AgentContractRecord['templateType'];
  propertyId: string;
  recipientName: string;
  recipientEmail: string;
  recipientRole: AgentContractRecord['recipientRole'];
}): { blocked: boolean; reason?: string; state: AgentPrototypeState } {
  const state = readState();
  const prop = state.properties.find((p) => p.id === input.propertyId);
  if (!prop) {
    return { blocked: true, reason: 'Please select a property first.', state };
  }

  if (input.templateType === 'Standard Rental Agreement') {
    const safety = getPropertySafetyHealth(prop);
    if (safety.status === 'expired') {
      return {
        blocked: true,
        reason: `Safety Certificate Gate: ${prop.address} has an expired safety certificate (Gas: ${safety.gasLabel}, Electrical: ${safety.electricalLabel}). Upload a valid renewal in Property Files before dispatching a Standard Rental Agreement.`,
        state,
      };
    }
  }

  const now = new Date().toISOString();
  const contract: AgentContractRecord = {
    id: uid('ctr'),
    title: `${input.templateType}: ${prop.address}`,
    templateType: input.templateType,
    propertyId: prop.id,
    recipientName: input.recipientName.trim(),
    recipientEmail: input.recipientEmail.trim(),
    recipientRole: input.recipientRole,
    status: 'waiting',
    createdAt: now,
  };

  const pipelineDeals = state.pipelineDeals.map((d) =>
    d.track === 'lettings' && d.propertyId === prop.id
      ? {
          ...d,
          stage: 'agreement_safety_gate' as const,
          blockerNote: 'Waiting for recipient signature',
          nextActionLabel: 'Follow up on agreement signature',
          updatedAt: now,
        }
      : d,
  );

  const next = writeState({
    ...state,
    contracts: [contract, ...state.contracts],
    pipelineDeals,
  });
  return { blocked: false, state: next };
}

export function signAgentContract(contractId: string): AgentPrototypeState {
  const state = readState();
  const contract = state.contracts.find((c) => c.id === contractId);
  if (!contract) return state;
  const now = new Date().toISOString();

  const contracts = state.contracts.map((c) =>
    c.id === contractId ? { ...c, status: 'signed' as const } : c,
  );

  const properties = state.properties.map((p) =>
    p.id === contract.propertyId && contract.templateType === 'Standard Rental Agreement'
      ? { ...p, occupancy: 'occupied' as const }
      : p,
  );

  const pipelineDeals = state.pipelineDeals.map((d) =>
    d.track === 'lettings' &&
    d.propertyId === contract.propertyId &&
    contract.templateType === 'Standard Rental Agreement'
      ? {
          ...d,
          stage: 'move_in_ready' as const,
          blockerNote: undefined,
          nextActionLabel: 'Signed & filed in Property Files',
          notes: [
            {
              id: uid('note'),
              text: `${contract.title} signed and auto-filed into Property Files.`,
              createdAt: now,
            },
            ...d.notes,
          ],
          updatedAt: now,
        }
      : d,
  );

  return writeState({ ...state, contracts, properties, pipelineDeals });
}

export function sendAgentMessage(threadId: string, text: string): AgentPrototypeState {
  const trimmed = text.trim();
  if (!trimmed) return readState();
  const state = readState();
  const now = new Date().toISOString();
  const messageThreads = state.messageThreads.map((t) =>
    t.id === threadId
      ? {
          ...t,
          messages: [
            ...t.messages,
            {
              id: uid('m'),
              sender: state.agencyProfile.name,
              text: trimmed,
              sentAt: now,
              isAgent: true,
            },
          ],
        }
      : t,
  );
  return writeState({ ...state, messageThreads });
}

export function submitApplicantOffer(input: {
  propertyId: string;
  amount: number;
  applicantName: string;
  applicantEmail: string;
}): { state: AgentPrototypeState; filed: boolean; summary: string } {
  const state = readState();
  const prop = state.properties.find((item) => item.id === input.propertyId);
  if (!prop) {
    return { state, filed: false, summary: 'This home is not on the agent book, so the offer could not be filed.' };
  }
  const amount = Math.max(1, Number(input.amount) || prop.canonicalPrice);
  const name = input.applicantName.trim() || 'Applicant';
  const email = input.applicantEmail.trim().toLowerCase();
  const agency = state.agencyProfile.name;

  if (prop.listingKind === 'sale') {
    let buyer = state.buyers.find((item) => item.email.toLowerCase() === email);
    if (!buyer) {
      const buyerId = uid('buyer');
      const checkId = uid('chk');
      buyer = {
        id: buyerId,
        name,
        email,
        phone: '',
        interestedPropertyId: prop.id,
        maxBudget: amount,
        fundingType: 'mortgage_needed',
        chainStatus: 'first_time',
        depositSource: 'savings',
        fundsCheckId: checkId,
        fundsVerified: false,
      };
      const check: BuyerFundsCheck = {
        id: checkId,
        buyerId,
        buyerName: name,
        buyerEmail: email,
        propertyId: prop.id,
        fundingType: 'mortgage_needed',
        depositSource: 'savings',
        verified: false,
        requestedAt: new Date().toISOString(),
      };
      writeState({
        ...state,
        buyers: [buyer, ...state.buyers],
        buyerFundsChecks: [check, ...state.buyerFundsChecks],
      });
    }
    logSaleOffer({
      propertyId: prop.id,
      buyerId: buyer.id,
      offerAmount: amount,
      origin: 'applicant',
    });
    return {
      state: readState(),
      filed: true,
      summary: `£${amount.toLocaleString()} offer sent to ${agency}. Your agent checks funds before it goes to the landlord.`,
    };
  }

  const now = new Date().toISOString();
  const current = readState();
  let deal = current.pipelineDeals.find(
    (item) => item.track === 'lettings' && item.propertyId === prop.id && item.clientEmail?.toLowerCase() === email,
  );
  let next = current;
  if (!deal) {
    next = createPipelineDeal({
      track: 'lettings',
      propertyId: prop.id,
      stage: 'application_received',
      clientName: name,
      clientEmail: email,
      headlineValue: amount,
      blockerNote: 'The applicant sent this rent. Ask for the passport, then send it to the landlord.',
    });
    deal = next.pipelineDeals[0];
  } else {
    next = writeState({
      ...current,
      pipelineDeals: current.pipelineDeals.map((item) =>
        item.id === deal!.id ? { ...item, headlineValue: amount, updatedAt: now } : item,
      ),
    });
  }
  const open = next.rentalOffers.find(
    (item) => item.propertyId === prop.id && item.applicantEmail === email && item.landlordDecision === 'not_sent',
  );
  const rentalOffers = open
    ? next.rentalOffers.map((item) => (item.id === open.id ? { ...item, offerAmount: amount } : item))
    : [
        {
          id: uid('roffer'),
          propertyId: prop.id,
          applicantName: name,
          applicantEmail: email,
          offerAmount: amount,
          origin: 'applicant' as const,
          landlordDecision: 'not_sent' as const,
          pipelineDealId: deal?.id,
          createdAt: now,
        },
        ...next.rentalOffers,
      ];
  const saved = writeState({
    ...readState(),
    rentalOffers,
    offerUpdates: recordOfferUpdate(
      readState(),
      `${name} offered £${amount.toLocaleString()} a month on ${prop.address}. It is waiting for the agent.`,
      email,
    ),
  });
  return {
    state: saved,
    filed: true,
    summary: `£${amount.toLocaleString()} a month sent to ${agency}. Your agent will ask for your passport, then send the rent to the landlord.`,
  };
}

export function sendRentalOfferToLandlord(offerId: string): AgentPrototypeState {
  const state = readState();
  const offer = state.rentalOffers.find((item) => item.id === offerId);
  if (!offer) return state;
  const now = new Date().toISOString();
  return writeState({
    ...state,
    rentalOffers: state.rentalOffers.map((item) =>
      item.id === offerId ? { ...item, landlordDecision: 'waiting_landlord' as const } : item,
    ),
    pipelineDeals: state.pipelineDeals.map((deal) =>
      deal.id === offer.pipelineDealId
        ? {
            ...deal,
            blockerNote: 'Waiting for the landlord to accept the rent',
            nextActionLabel: 'Await landlord decision',
            notes: [{ id: uid('note'), text: `Sent £${offer.offerAmount.toLocaleString()} a month to the landlord.`, createdAt: now }, ...deal.notes],
            updatedAt: now,
          }
        : deal,
    ),
    offerUpdates: recordOfferUpdate(
      state,
      `The agent sent your £${offer.offerAmount.toLocaleString()} a month offer to the landlord.`,
      offer.applicantEmail,
    ),
  });
}

export function respondToRentalOffer(
  offerId: string,
  decision: 'accepted' | 'countered',
  counterAmount?: number,
): AgentPrototypeState {
  const state = readState();
  const offer = state.rentalOffers.find((item) => item.id === offerId);
  if (!offer) return state;
  const now = new Date().toISOString();
  const figure = Number(counterAmount) > 0 ? Number(counterAmount) : undefined;
  const prop = state.properties.find((item) => item.id === offer.propertyId);
  return writeState({
    ...state,
    rentalOffers: state.rentalOffers.map((item) =>
      item.id === offerId
        ? {
            ...item,
            landlordDecision: decision,
            counterAmount: decision === 'countered' ? figure : item.counterAmount,
          }
        : item,
    ),
    pipelineDeals: state.pipelineDeals.map((deal) => {
      if (deal.id !== offer.pipelineDealId) return deal;
      return {
        ...deal,
        stage: decision === 'accepted' ? 'agreement_safety_gate' : deal.stage,
        headlineValue: decision === 'countered' && figure ? figure : deal.headlineValue,
        blockerNote: decision === 'countered' ? 'Landlord asked for a higher rent' : undefined,
        nextActionLabel: decision === 'accepted' ? 'Send the rental agreement' : 'Take the counter back to the applicant',
        notes: [
          {
            id: uid('note'),
            text:
              decision === 'accepted'
                ? 'Landlord accepted the rent.'
                : figure
                  ? `Landlord asked for £${figure.toLocaleString()} a month.`
                  : 'Landlord asked for a higher rent.',
            createdAt: now,
          },
          ...deal.notes,
        ],
        updatedAt: now,
      };
    }),
    offerUpdates: recordOfferUpdate(
      state,
      decision === 'accepted'
        ? `The landlord accepted £${offer.offerAmount.toLocaleString()} a month on ${prop?.address || 'the home'}.`
        : `The landlord asked for £${(figure || offer.offerAmount).toLocaleString()} a month on ${prop?.address || 'the home'}.`,
      offer.applicantEmail,
    ),
  });
}

export function shareTenantPassport(input: {
  applicantName: string;
  applicantEmail: string;
  propertyId: string;
}): AgentPrototypeState {
  const state = readState();
  const email = input.applicantEmail.trim().toLowerCase();
  const now = new Date().toISOString();
  const existing = state.passportInvites.find(
    (item) => item.tenantEmail.toLowerCase() === email && item.propertyId === input.propertyId,
  );
  const passportInvites: PassportShareInvite[] = existing
    ? state.passportInvites.map((item) => (item.id === existing.id ? { ...item, status: 'shared' as const } : item))
    : [
        {
          id: uid('pass'),
          tenantId: uid('tenant'),
          tenantName: input.applicantName.trim() || 'Applicant',
          tenantEmail: email,
          propertyId: input.propertyId,
          status: 'shared',
          sentAt: now,
        },
        ...state.passportInvites,
      ];
  const tenants = state.tenants.map((tenant) =>
    tenant.email.toLowerCase() === email ? { ...tenant, passportStatus: 'verified' as const } : tenant,
  );
  const pipelineDeals = state.pipelineDeals.map((deal) => {
    if (deal.track !== 'lettings' || deal.clientEmail?.toLowerCase() !== email || deal.propertyId !== input.propertyId) return deal;
    const nextStage = deal.stage === 'application_received' || deal.stage === 'passport_verification' ? 'passport_verification' : deal.stage;
    return {
      ...deal,
      stage: nextStage,
      notes: [{ id: uid('note'), text: 'Applicant shared their 5-Part Verification Passport.', createdAt: now }, ...deal.notes],
      updatedAt: now,
    };
  });
  return writeState({ ...state, passportInvites, tenants, pipelineDeals });
}

export function requestApplicantPassport(dealId: string): AgentPrototypeState {
  const state = readState();
  const deal = state.pipelineDeals.find((item) => item.id === dealId);
  if (!deal || !deal.clientEmail) return state;
  const now = new Date().toISOString();
  const email = deal.clientEmail.toLowerCase();
  const already = state.passportInvites.some(
    (item) => item.tenantEmail.toLowerCase() === email && item.propertyId === deal.propertyId,
  );
  const passportInvites = already
    ? state.passportInvites
    : [
        {
          id: uid('pass'),
          tenantId: deal.clientId || uid('tenant'),
          tenantName: deal.clientName,
          tenantEmail: email,
          propertyId: deal.propertyId,
          status: 'invite_sent' as const,
          sentAt: now,
        },
        ...state.passportInvites,
      ];
  return writeState({
    ...state,
    passportInvites,
    pipelineDeals: state.pipelineDeals.map((item) =>
      item.id === dealId
        ? {
            ...item,
            stage: 'passport_verification' as const,
            nextActionLabel: 'Wait for the shared passport',
            notes: [{ id: uid('note'), text: 'Asked the applicant to share their passport.', createdAt: now }, ...item.notes],
            updatedAt: now,
          }
        : item,
    ),
    offerUpdates: recordOfferUpdate(state, `Your agent needs your passport before the rent on this home can go to the landlord.`, email),
  });
}

export function postOfferThreadMessage(input: {
  offerId: string;
  offerKind: 'sale' | 'rent';
  channel: 'applicant' | 'landlord';
  senderRole: 'applicant' | 'agent' | 'landlord';
  senderName: string;
  text: string;
  propertyAddress: string;
}): AgentPrototypeState {
  const trimmed = input.text.trim();
  const state = readState();
  if (!trimmed) return state;
  if (input.senderRole === 'applicant' && input.channel !== 'applicant') return state;
  if (input.senderRole === 'landlord' && input.channel !== 'landlord') return state;
  const threadId = `${input.offerKind}:${input.offerId}:${input.channel}`;
  const message = {
    id: uid('om'),
    senderRole: input.senderRole,
    senderName: input.senderName.trim() || 'Message',
    text: trimmed,
    sentAt: new Date().toISOString(),
  };
  const existing = (state.offerThreads || []).find((thread) => thread.id === threadId);
  const offerThreads: OfferThread[] = existing
    ? state.offerThreads.map((thread) =>
        thread.id === threadId ? { ...thread, messages: [...thread.messages, message] } : thread,
      )
    : [
        {
          id: threadId,
          offerId: input.offerId,
          offerKind: input.offerKind,
          channel: input.channel,
          propertyAddress: input.propertyAddress,
          messages: [message],
        },
        ...(state.offerThreads || []),
      ];
  return writeState({ ...state, offerThreads });
}

export function useAgentPrototypeStore() {
  const [state, setState] = useState<AgentPrototypeState>(() => readState());

  useEffect(() => {
    const sync = () => setState(readState());
    window.addEventListener(STORE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(STORE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    state,
    resetDemoData: resetAgentPrototypeStore,
    saveAgencyProfile,
    completeAgencyOnboarding,
    upsertAgentProperty,
    addTenantClient,
    bulkImportTenantClients,
    addOwnerClient,
    addBuyerClient,
    createPipelineDeal,
    movePipelineDealStage,
    addPipelineDealNote,
    approveAgentViewing,
    declineAgentViewing,
    confirmResidentNotice,
    verifyBuyerFundsCheck,
    logSaleOffer,
    sendOfferToSeller,
    respondToSaleOfferAsSeller,
    submitApplicantOffer,
    sendRentalOfferToLandlord,
    respondToRentalOffer,
    shareTenantPassport,
    requestApplicantPassport,
    issueSaleAgreedSummary,
    renewPropertySafetyCertificate,
    dispatchAgentContract,
    signAgentContract,
    sendAgentMessage,
    postOfferThreadMessage,
  };
}
