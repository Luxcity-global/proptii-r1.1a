export type AgentInfoTipKey =
  | 'consumer_redress'
  | 'client_money_protection'
  | 'aml_registration'
  | 'single_vs_multi_agency_fee'
  | 'full_vs_long_lease_ownership'
  | 'key_facts_for_buyers'
  | 'occupied_24h_notice'
  | 'five_part_passport'
  | 'deposit_protection_scheme'
  | 'owner_id_title_check'
  | 'non_resident_landlord_tax'
  | 'buyer_chain_position'
  | 'buyer_deposit_source'
  | 'buyer_id_proof_of_funds'
  | 'safety_certificate_gate'
  | 'sale_agreed_summary'
  | 'lettings_pipeline_stages'
  | 'sales_pipeline_stages';

export interface AgentInfoTip {
  title: string;
  body: string;
  connectedInProptii?: string;
}

export const INFO_TIPS: Record<AgentInfoTipKey, AgentInfoTip> = {
  consumer_redress: {
    title: 'Consumer Redress Scheme',
    body: 'Every estate and letting agency in the UK must belong to an approved independent scheme (such as The Property Ombudsman or the Property Redress Scheme) so landlords, tenants, buyers, and sellers have a free dispute route.',
    connectedInProptii: 'Displayed on your Agency Profile and verified before issuing client agreements.',
  },
  client_money_protection: {
    title: 'Client Money Protection',
    body: 'If your agency holds rent or tenant deposits on behalf of landlords, you are legally required to protect those funds with an approved Client Money Protection provider.',
    connectedInProptii: 'Required whenever your agency track includes Rentals.',
  },
  aml_registration: {
    title: 'Anti-Money Laundering Registration',
    body: 'Agencies handling property sales must register for Anti-Money Laundering supervision and verify both buyer and seller identities and source of funds before a sale progresses.',
    connectedInProptii: 'Unlocks Buyer ID & Proof of Funds Checks and the Sales Progression Pipeline.',
  },
  single_vs_multi_agency_fee: {
    title: 'Single-Agent Fee vs. Multiple-Agent Fee',
    body: 'A Single-Agent Fee (Exclusive) gives your branch sole marketing rights at a lower commission rate (commonly 1%–1.75%). A Multiple-Agent Fee lets the seller instruct several agencies at once at a higher fee for whichever branch completes the sale.',
    connectedInProptii: 'Auto-calculates Expected Sales Commission across your Sales Pipeline and Analytics.',
  },
  full_vs_long_lease_ownership: {
    title: 'Full Ownership vs. Long-Lease Ownership',
    body: 'Full Ownership means the buyer owns both the building and the land outright. Long-Lease Ownership means the buyer owns the home for a fixed number of years (common for flats) and usually pays an annual service charge or ground rent.',
    connectedInProptii: 'Shown clearly on public For Sale listings and in the Key Property Facts for Buyers.',
  },
  key_facts_for_buyers: {
    title: 'Key Property Facts for Buyers',
    body: 'Upfront material details buyers need before viewing or making an offer — including ownership type, council tax band, Energy Efficiency Rating, lease years remaining, and annual service charge.',
    connectedInProptii: 'Surfaced on For Sale property cards and carried into your Sale Agreed Summary.',
  },
  occupied_24h_notice: {
    title: '24-Hour Written Notice for Lived-In Homes',
    body: 'When a home is Currently Lived In, UK housing rules require at least 24 hours written notice and resident confirmation before an agent or viewer enters.',
    connectedInProptii: 'Empty homes approve in 1 click; Currently Lived In homes send a 24-Hour Written Home Access Notice to the resident’s Tenant Portal.',
  },
  five_part_passport: {
    title: '5-Part Tenant Verification Passport',
    body: 'A reusable verification pack completed once by the renter — covering Identity, Employment & Income, Financial History, Residential History, and Guarantor Details — that they can share securely with multiple agents.',
    connectedInProptii: 'Linked directly from the Tenant Portal’s Shared Passports into your Referencing tab and Lettings Pipeline.',
  },
  deposit_protection_scheme: {
    title: 'Deposit Protection Scheme',
    body: 'Tenancy deposits for Standard Rental Agreements in England and Wales must be registered with a government-approved scheme (Deposit Protection Service, MyDeposits, or Tenancy Deposit Scheme) within 30 days of receipt.',
    connectedInProptii: 'Pre-fills deposit terms in Standard Rental Agreements and tenant records.',
  },
  owner_id_title_check: {
    title: 'Owner Identity & Ownership Check',
    body: 'Confirms who legally owns the property (individual, joint owners, or limited company) before your agency markets the home or collects rent.',
    connectedInProptii: 'Sends a secure verification link to the owner’s Landlord Portal and tracks completion.',
  },
  non_resident_landlord_tax: {
    title: 'Tax Residency & Overseas Landlords',
    body: 'If a property owner lives abroad for more than 6 months a year, letting agents may need to deduct basic-rate tax from rent unless HM Revenue & Customs approves gross rent payment.',
    connectedInProptii: 'Flags overseas owners in your Landlords & Owners directory and payout summaries.',
  },
  buyer_chain_position: {
    title: 'Property Chain Position',
    body: 'Shows how quickly a buyer can complete — First-Time Buyers and Chain-Free buyers have no home to sell first, while buyers selling a current home depend on their own buyer’s timeline.',
    connectedInProptii: 'Displayed alongside offers in your Sales Pipeline so sellers can compare certainty as well as price.',
  },
  buyer_deposit_source: {
    title: 'Source of Deposit Funds',
    body: 'Records where the buyer’s deposit comes from (personal savings, proceeds from selling a home, or a family gift) so anti-money laundering checks can be verified early.',
    connectedInProptii: 'Shared with your Buyer ID & Proof of Funds check list before sending an offer to the seller.',
  },
  buyer_id_proof_of_funds: {
    title: 'Buyer ID & Proof of Funds Check',
    body: 'Verifies photo identity plus bank statements or a mortgage Agreement in Principle before an offer is marked as Sale Agreed.',
    connectedInProptii: 'Lives in your Referencing & Checks hub and gates Stage 4 of your Sales Pipeline.',
  },
  safety_certificate_gate: {
    title: 'Safety Certificate Gate',
    body: 'Prevents sending a Standard Rental Agreement if the home’s Annual Gas Safety Check or Electrical Safety Report is expired or missing.',
    connectedInProptii: 'Reads UTC-verified expiry dates from your Property Files and highlights blockers in the Lettings Pipeline.',
  },
  sale_agreed_summary: {
    title: 'Sale Agreed Summary',
    body: 'The official confirmation document sent to both the buyer’s and seller’s property lawyers (conveyancers) once an offer is accepted and Buyer ID & Proof of Funds are verified.',
    connectedInProptii: 'Marks the home as Sale Agreed, files a record in Contracts & Files, and completes Stage 6 of the Sales Pipeline.',
  },
  lettings_pipeline_stages: {
    title: 'Lettings Progression Stages',
    body: 'Tracks every rental home from Listed & Marketing -> Viewing Booked -> Application & Offer -> 5-Part Passport Check -> Agreement & Safety Gate -> Move-In Ready / Let.',
    connectedInProptii: 'Automatically updates when you onboard tenants, book viewings, verify passports, or issue agreements.',
  },
  sales_pipeline_stages: {
    title: 'Sales Progression Stages',
    body: 'Tracks every For Sale instruction from Instruction & Key Facts -> Viewings Active -> Offer Logged -> Buyer ID & Proof of Funds -> Seller Decision -> Sale Agreed & Lawyers.',
    connectedInProptii: 'Connects buyer checks, seller decisions in the Landlord/Seller Portal, and your Sale Agreed Summary.',
  },
};
