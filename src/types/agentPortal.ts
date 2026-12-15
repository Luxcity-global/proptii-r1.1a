export type AccountRole = 'tenant' | 'buyer' | 'landlord' | 'seller' | 'agent' | 'agency_admin';

export type OperatingTrack = 'rent' | 'sale' | 'both';

export interface AgencyProfile {
  id: string;
  name: string;
  companyNumber: string;
  branchCity: string;
  operatingTrack: OperatingTrack;
  redressScheme: 'The Property Ombudsman' | 'Property Redress Scheme';
  redressNumber: string;
  moneyProtectionProvider?: string;
  amlRegistrationNumber?: string;
  rentalManagementFeePct: number;
  singleAgentSaleFeePct: number;
  multiAgentSaleFeePct: number;
  onboarded: boolean;
}

export interface AgentProperty {
  id: string;
  agencyId?: string | null;
  ownerId: string;
  address: string;
  city: string;
  postcode?: string;
  propertyType: string;
  bedrooms: number;
  bathrooms: number;
  listingKind: 'rent' | 'sale';
  canonicalPrice: number; // Monthly rent (£) if 'rent'; Guide price (£) if 'sale'
  occupancy: 'vacant' | 'occupied';
  currentTenantId?: string | null;
  ownershipType?: 'Full Ownership' | 'Long-Lease Ownership';
  saleStatus?: 'Available' | 'Offer Received' | 'Sale Agreed' | 'Completed';
  leaseYearsRemaining?: number;
  annualServiceCharge?: number;
  councilTaxBand?: string;
  gasSafetyExpiry?: string; // ISO UTC date
  electricalReportExpiry?: string; // ISO UTC date
  energyRating?: string;
  keyFactsSummary?: string;
  coverImage?: string;
}

export interface TenantClient {
  id: string;
  name: string;
  email: string;
  phone: string;
  propertyId: string;
  stage: 'applicant' | 'active_tenant';
  moveInDate?: string;
  tenancyMonths: number;
  depositAmount: number;
  depositScheme: 'Deposit Protection Service' | 'MyDeposits' | 'Tenancy Deposit Scheme';
  emergencyContact?: string;
  passportShareId?: string;
  passportStatus?: 'not_invited' | 'invite_sent' | 'verified';
}

export interface OwnerClient {
  id: string;
  name: string;
  entityType: 'individual' | 'company' | 'joint';
  companyRegNumber?: string;
  email: string;
  phone: string;
  purpose: 'rent' | 'sale' | 'both';
  propertyIds: string[];
  serviceTier: string;
  taxResidency: 'uk_resident' | 'overseas';
  ownershipCheckStatus: 'link_sent' | 'verified';
  payoutDetailsOrLawyer?: string;
}

export interface BuyerClient {
  id: string;
  name: string;
  email: string;
  phone: string;
  interestedPropertyId?: string | 'general';
  maxBudget: number;
  fundingType: 'mortgage_aip' | 'cash' | 'mortgage_needed';
  chainStatus: 'first_time' | 'chain_free' | 'selling_current_home' | 'investor';
  depositSource: 'savings' | 'sale_proceeds' | 'gifted';
  lawyerFirm?: string;
  fundsCheckId?: string;
  fundsVerified?: boolean;
}

export interface AgentViewingRequest {
  id: string;
  propertyId: string;
  applicantName: string;
  applicantEmail: string;
  kind: 'rental' | 'sale';
  requestedSlot: string;
  status: 'pending' | 'upcoming' | 'completed' | 'declined';
  requiresResidentNotice: boolean;
  residentNoticeMessage?: string;
  residentNoticeSentAt?: string;
  residentConfirmedAt?: string;
}

export interface ResidentAccessNotice {
  id: string;
  viewingId: string;
  propertyId: string;
  propertyAddress: string;
  tenantEmail: string;
  requestedSlot: string;
  message: string;
  sentAt: string;
  confirmedAt?: string;
}

export interface BuyerFundsCheck {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  propertyId?: string;
  fundingType: BuyerClient['fundingType'];
  depositSource: BuyerClient['depositSource'];
  verified: boolean;
  requestedAt: string;
  verifiedAt?: string;
}

export interface PassportShareInvite {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantEmail: string;
  propertyId: string;
  status: 'invite_sent' | 'shared';
  sentAt: string;
}

export interface SaleOffer {
  id: string;
  propertyId: string;
  buyerId: string;
  buyerCheckId: string;
  offerAmount: number;
  sellerDecision: 'not_sent' | 'waiting_seller' | 'accepted' | 'declined';
  /** Who first wrote the offer. Missing values are offers the agent logged. */
  origin?: 'agent' | 'applicant';
  counterAmount?: number;
  saleAgreedIssuedAt?: string;
  buyerLawyerFirm?: string;
  sellerLawyerFirm?: string;
  createdAt: string;
}

export interface RentalOffer {
  id: string;
  propertyId: string;
  applicantName: string;
  applicantEmail: string;
  offerAmount: number;
  origin: 'agent' | 'applicant';
  landlordDecision: 'not_sent' | 'waiting_landlord' | 'accepted' | 'countered';
  counterAmount?: number;
  pipelineDealId?: string;
  createdAt: string;
}

export interface OfferUpdate {
  id: string;
  text: string;
  applicantEmail?: string;
  createdAt: string;
}

export interface OfferThreadMessage {
  id: string;
  senderRole: 'applicant' | 'agent' | 'landlord';
  senderName: string;
  text: string;
  sentAt: string;
}

/** A conversation on one offer. Applicant and landlord never share a thread. */
export interface OfferThread {
  id: string;
  offerId: string;
  offerKind: 'sale' | 'rent';
  channel: 'applicant' | 'landlord';
  propertyAddress: string;
  messages: OfferThreadMessage[];
}

export interface AgentContractRecord {
  id: string;
  title: string;
  templateType:
    | 'Standard Rental Agreement'
    | 'Landlord Management Agreement'
    | 'Seller Agency Agreement'
    | 'Sale Agreed Summary';
  propertyId: string;
  recipientName: string;
  recipientEmail: string;
  recipientRole: 'tenant' | 'landlord' | 'seller' | 'lawyers';
  status: 'waiting' | 'signed' | 'blocked';
  createdAt: string;
}

export type LettingsPipelineStage =
  | 'listed'
  | 'viewing_booked'
  | 'application_received'
  | 'passport_verification'
  | 'agreement_safety_gate'
  | 'move_in_ready';

export type SalesPipelineStage =
  | 'instruction_facts'
  | 'viewings_active'
  | 'offer_logged'
  | 'buyer_id_funds'
  | 'seller_decision'
  | 'sale_agreed_lawyers';

export type PipelineStageId = LettingsPipelineStage | SalesPipelineStage;

export interface PipelineDealNote {
  id: string;
  text: string;
  createdAt: string;
}

export interface PipelineDeal {
  id: string;
  track: 'lettings' | 'sales';
  stage: PipelineStageId;
  propertyId: string;
  ownerId: string;
  clientId?: string;
  clientName: string;
  clientEmail?: string;
  headlineValue: number; // Monthly rent or offer/guide price
  expectedFee: number; // Monthly management fee or sales commission (£)
  daysInStage: number;
  blockerNote?: string;
  nextActionLabel: string;
  notes: PipelineDealNote[];
  updatedAt: string;
}

export interface AgentMessageItem {
  id: string;
  sender: string;
  text: string;
  sentAt: string;
  isAgent: boolean;
}

export interface AgentMessageThread {
  id: string;
  category: 'external' | 'tenants' | 'owners';
  contactName: string;
  contactRole: string;
  propertyRef: string;
  messages: AgentMessageItem[];
}

export interface AgentPrototypeState {
  version: number;
  agencyProfile: AgencyProfile;
  properties: AgentProperty[];
  tenants: TenantClient[];
  owners: OwnerClient[];
  buyers: BuyerClient[];
  viewings: AgentViewingRequest[];
  residentNotices: ResidentAccessNotice[];
  buyerFundsChecks: BuyerFundsCheck[];
  passportInvites: PassportShareInvite[];
  saleOffers: SaleOffer[];
  rentalOffers: RentalOffer[];
  offerUpdates: OfferUpdate[];
  offerThreads: OfferThread[];
  contracts: AgentContractRecord[];
  pipelineDeals: PipelineDeal[];
  messageThreads: AgentMessageThread[];
}
