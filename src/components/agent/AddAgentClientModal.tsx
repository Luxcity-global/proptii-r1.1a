import React, { useEffect, useState } from 'react';
import { Building2, Home, Upload, User, Users, X } from 'lucide-react';
import { InfoButton } from '../common/InfoButton';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { BuyerClient, OwnerClient, TenantClient } from '../../types/agentPortal';

export type AddClientRoleType = 'tenant' | 'landlord' | 'buyer';

interface AddAgentClientModalProps {
  open: boolean;
  initialRole: AddClientRoleType;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export const AddAgentClientModal: React.FC<AddAgentClientModalProps> = ({
  open,
  initialRole,
  onClose,
  onSuccess,
}) => {
  const {
    state,
    addTenantClient,
    bulkImportTenantClients,
    addOwnerClient,
    addBuyerClient,
  } = useAgentPrototypeStore();

  const [roleType, setRoleType] = useState<AddClientRoleType>(initialRole);

  // Variant A: Tenant / Rental Applicant
  const [tenantSubMode, setTenantSubMode] = useState<'single' | 'csv'>('single');
  const [tenantName, setTenantName] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantStage, setTenantStage] = useState<TenantClient['stage']>('applicant');
  const [tenantPropertyId, setTenantPropertyId] = useState('');
  const [agreedMonthlyRent, setAgreedMonthlyRent] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [tenancyMonths, setTenancyMonths] = useState('12');
  const [depositAmount, setDepositAmount] = useState('2100');
  const [depositScheme, setDepositScheme] = useState<TenantClient['depositScheme']>(
    'Deposit Protection Service',
  );
  const [emergencyContact, setEmergencyContact] = useState('');
  const [sendPassportInvite, setSendPassportInvite] = useState(true);
  const [csvText, setCsvText] = useState(
    'Maya Lin,maya.lin@example.com,+44 7700 900123\nSamira Khan,samira.k@example.com,+44 7700 900124',
  );

  // Variant B: Landlord / Property Owner
  const [entityType, setEntityType] = useState<OwnerClient['entityType']>('individual');
  const [companyRegNumber, setCompanyRegNumber] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [taxResidency, setTaxResidency] = useState<OwnerClient['taxResidency']>('uk_resident');
  const [ownerPurpose, setOwnerPurpose] = useState<OwnerClient['purpose']>('rent');
  const [ownerPropertyChoice, setOwnerPropertyChoice] = useState<string>('new');
  const [newPropAddress, setNewPropAddress] = useState('');
  const [newPropCity, setNewPropCity] = useState('Manchester');
  const [newPropPrice, setNewPropPrice] = useState('1800');
  const [serviceTier, setServiceTier] = useState('Full Management 10%');
  const [payoutOrLawyer, setPayoutOrLawyer] = useState('');
  const [ownershipCheckStatus, setOwnershipCheckStatus] =
    useState<OwnerClient['ownershipCheckStatus']>('link_sent');
  const [sendAgreementNow, setSendAgreementNow] = useState(true);

  // Variant C: Prospective Property Buyer
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [maxBudget, setMaxBudget] = useState('485000');
  const [fundingType, setFundingType] = useState<BuyerClient['fundingType']>('mortgage_aip');
  const [chainStatus, setChainStatus] = useState<BuyerClient['chainStatus']>('first_time');
  const [depositSource, setDepositSource] = useState<BuyerClient['depositSource']>('savings');
  const [interestedPropertyId, setInterestedPropertyId] = useState<string>('general');
  const [buyerLawyer, setBuyerLawyer] = useState('');
  const [sendFundsLink, setSendFundsLink] = useState(true);
  const [alsoBookViewing, setAlsoBookViewing] = useState(false);
  const [preferredViewingSlot, setPreferredViewingSlot] = useState('Saturday at 11:00');

  const rentalProperties = state.properties.filter((p) => p.listingKind === 'rent');
  const saleProperties = state.properties.filter((p) => p.listingKind === 'sale');

  useEffect(() => {
    if (!open) return;
    setRoleType(initialRole);
    const firstRent = rentalProperties[0];
    setTenantPropertyId(firstRent?.id || '');
    setAgreedMonthlyRent(firstRent ? String(firstRent.canonicalPrice) : '1650');
    setDepositAmount(
      firstRent ? String(Math.round((firstRent.canonicalPrice * 12) / 52 * 5)) : '1900',
    );
    setInterestedPropertyId(saleProperties[0]?.id || 'general');
    setOwnerPropertyChoice(state.properties[0]?.id || 'new');
  }, [open, initialRole]);

  if (!open) return null;

  const handleRentalPropertyChange = (propId: string) => {
    setTenantPropertyId(propId);
    const prop = state.properties.find((p) => p.id === propId);
    if (prop) {
      setAgreedMonthlyRent(String(prop.canonicalPrice));
      setDepositAmount(String(Math.round((prop.canonicalPrice * 12) / 52 * 5)));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (roleType === 'tenant') {
      if (tenantSubMode === 'csv') {
        const lines = csvText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const rows = lines
          .map((line) => {
            const [name, email, phone] = line.split(',').map((c) => c.trim());
            if (!name || !email) return null;
            return {
              name,
              email,
              phone: phone || '',
              propertyId: tenantPropertyId || rentalProperties[0]?.id || '',
              stage: tenantStage,
            };
          })
          .filter((r): r is NonNullable<typeof r> => Boolean(r));
        if (rows.length > 0) {
          bulkImportTenantClients(rows);
          onSuccess?.(`Imported ${rows.length} tenant(s) and sent 5-Part Verification Passport invites.`);
          onClose();
        }
        return;
      }

      if (!tenantName.trim() || !tenantEmail.trim() || !tenantPropertyId) return;
      addTenantClient({
        name: tenantName,
        email: tenantEmail,
        phone: tenantPhone,
        propertyId: tenantPropertyId,
        stage: tenantStage,
        agreedMonthlyRent: Number(agreedMonthlyRent) || 0,
        moveInDate: moveInDate || undefined,
        tenancyMonths: Number(tenancyMonths) || 12,
        depositAmount: Number(depositAmount) || 0,
        depositScheme,
        emergencyContact: emergencyContact || undefined,
        sendPassportInvite,
      });
      onSuccess?.(
        `Added ${tenantName.trim()}${sendPassportInvite ? ' and queued a 5-Part Verification Passport invite' : ''}.`,
      );
      onClose();
      return;
    }

    if (roleType === 'landlord') {
      if (!ownerName.trim() || !ownerEmail.trim()) return;
      const isNewProp = ownerPropertyChoice === 'new';
      addOwnerClient({
        entityType,
        companyRegNumber: entityType === 'company' ? companyRegNumber : undefined,
        name: ownerName,
        email: ownerEmail,
        phone: ownerPhone,
        taxResidency,
        purpose: ownerPurpose,
        existingPropertyId: isNewProp ? undefined : ownerPropertyChoice,
        registerNewProperty: isNewProp,
        newPropertyAddress: isNewProp ? newPropAddress : undefined,
        newPropertyCity: isNewProp ? newPropCity : undefined,
        newPropertyPrice: isNewProp ? Number(newPropPrice) : undefined,
        serviceTier,
        payoutDetailsOrLawyer: payoutOrLawyer,
        ownershipCheckStatus,
        sendAgreementNow,
      });
      onSuccess?.(
        `Added owner ${ownerName.trim()}${sendAgreementNow ? ' and queued agency agreement in Contracts' : ''}.`,
      );
      onClose();
      return;
    }

    if (!buyerName.trim() || !buyerEmail.trim()) return;
    addBuyerClient({
      name: buyerName,
      email: buyerEmail,
      phone: buyerPhone,
      maxBudget: Number(maxBudget) || 0,
      fundingType,
      chainStatus,
      depositSource,
      interestedPropertyId,
      lawyerFirm: buyerLawyer,
      sendFundsLink,
      alsoBookViewing,
      preferredViewingSlot,
    });
    onSuccess?.(
      `Registered buyer ${buyerName.trim()}${sendFundsLink ? ' with Buyer ID & Proof of Funds check' : ''}.`,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add Client"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-archivo text-lg font-bold text-[#14385C]">
              Who are you adding?
            </h2>
            <p className="text-xs text-[#64748B]">
              Each client type uses tailored fields and triggers the right Proptii workflow automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 3-Card Role Switcher */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'tenant' as const, label: 'Tenant / Applicant', icon: User },
              { id: 'landlord' as const, label: 'Landlord / Owner', icon: Building2 },
              { id: 'buyer' as const, label: 'Property Buyer', icon: Home },
            ].map(({ id, label, icon: Icon }) => {
              const active = roleType === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRoleType(id)}
                  className={`min-h-[56px] p-2.5 rounded-xl border text-left flex flex-col justify-between gap-1 transition-all ${
                    active
                      ? id === 'buyer'
                        ? 'bg-orange-50 border-[#DC5F12] text-[#DC5F12]'
                        : 'bg-[#E8F3F8] border-[#136C9E] text-[#14385C]'
                      : 'bg-white border-[#E2E8F0] text-[#475569] hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="font-archivo text-xs font-bold leading-tight">{label}</span>
                </button>
              );
            })}
          </div>

          {/* VARIANT A — TENANT / RENTAL APPLICANT */}
          {roleType === 'tenant' && (
            <div className="space-y-4">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setTenantSubMode('single')}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-archivo font-semibold ${
                    tenantSubMode === 'single' ? 'bg-white text-[#14385C] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  Individual Tenant
                </button>
                <button
                  type="button"
                  onClick={() => setTenantSubMode('csv')}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-archivo font-semibold inline-flex items-center gap-1.5 ${
                    tenantSubMode === 'csv' ? 'bg-white text-[#14385C] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Bulk Spreadsheet Import (CSV)
                </button>
              </div>

              {tenantSubMode === 'csv' ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Assign Imported Tenants to Rental Home *
                    </label>
                    <select
                      value={tenantPropertyId}
                      onChange={(e) => handleRentalPropertyChange(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                    >
                      {rentalProperties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.address} (£{p.canonicalPrice.toLocaleString()} / month)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      CSV Rows (`Full Name, Email, Phone`)
                    </label>
                    <textarea
                      rows={4}
                      value={csvText}
                      onChange={(e) => setCsvText(e.target.value)}
                      className="w-full rounded-xl border border-[#E2E8F0] p-3 text-base md:text-sm font-mono text-[#1E293B]"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={tenantName}
                      onChange={(e) => setTenantName(e.target.value)}
                      required
                      placeholder="e.g. Amelia Patel"
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      inputMode="email"
                      value={tenantEmail}
                      onChange={(e) => setTenantEmail(e.target.value)}
                      required
                      placeholder="amelia@example.com"
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={tenantPhone}
                      onChange={(e) => setTenantPhone(e.target.value)}
                      required
                      placeholder="+44 7700 900123"
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Tenant Stage
                    </label>
                    <select
                      value={tenantStage}
                      onChange={(e) => setTenantStage(e.target.value as TenantClient['stage'])}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                    >
                      <option value="applicant">Rental Applicant — Needs Checks</option>
                      <option value="active_tenant">Confirmed Active Tenant</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Rental Home *
                    </label>
                    <select
                      value={tenantPropertyId}
                      onChange={(e) => handleRentalPropertyChange(e.target.value)}
                      required
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                    >
                      {rentalProperties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.address} (£{p.canonicalPrice.toLocaleString()} / mo)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Agreed Monthly Rent (£)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={agreedMonthlyRent}
                      onChange={(e) => setAgreedMonthlyRent(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Target Move-In Date
                    </label>
                    <input
                      type="date"
                      value={moveInDate}
                      onChange={(e) => setMoveInDate(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Tenancy Length
                    </label>
                    <select
                      value={tenancyMonths}
                      onChange={(e) => setTenancyMonths(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                    >
                      <option value="6">6 Months</option>
                      <option value="12">12 Months</option>
                      <option value="24">24 Months</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Security Deposit (£)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1 mb-1">
                      <label className="text-sm font-semibold text-[#1E293B]">
                        Deposit Protection Scheme
                      </label>
                      <InfoButton tipKey="deposit_protection_scheme" />
                    </div>
                    <select
                      value={depositScheme}
                      onChange={(e) =>
                        setDepositScheme(e.target.value as TenantClient['depositScheme'])
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                    >
                      <option value="Deposit Protection Service">Deposit Protection Service</option>
                      <option value="MyDeposits">MyDeposits</option>
                      <option value="Tenancy Deposit Scheme">Tenancy Deposit Scheme</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                      Emergency Contact Name &amp; Phone
                    </label>
                    <input
                      type="text"
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <label className="sm:col-span-2 flex items-start gap-3 rounded-xl bg-[#E8F3F8]/70 border border-[#136C9E]/20 p-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendPassportInvite}
                      onChange={(e) => setSendPassportInvite(e.target.checked)}
                      className="mt-0.5 w-5 h-5 accent-[#136C9E]"
                    />
                    <span className="text-xs sm:text-sm text-[#14385C] font-medium flex-1">
                      Send invite to share their 5-Part Verification Passport
                    </span>
                    <InfoButton tipKey="five_part_passport" />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* VARIANT B — LANDLORD / PROPERTY OWNER */}
          {roleType === 'landlord' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Ownership Structure
                </label>
                <select
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value as OwnerClient['entityType'])}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="individual">Individual Owner</option>
                  <option value="company">Limited Company</option>
                  <option value="joint">Joint Owners</option>
                </select>
              </div>
              {entityType === 'company' ? (
                <div>
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                    Companies House Number *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={companyRegNumber}
                    onChange={(e) => setCompanyRegNumber(e.target.value)}
                    required
                    placeholder="e.g. 12904418"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                  />
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <label className="text-sm font-semibold text-[#1E293B]">Tax Residency</label>
                    <InfoButton tipKey="non_resident_landlord_tax" />
                  </div>
                  <select
                    value={taxResidency}
                    onChange={(e) => setTaxResidency(e.target.value as OwnerClient['taxResidency'])}
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                  >
                    <option value="uk_resident">UK Resident Owner</option>
                    <option value="overseas">Overseas Owner — Non-Resident Tax</option>
                  </select>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Owner / Primary Contact Name *
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  required
                  placeholder="e.g. Hannah Whitaker"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">Email *</label>
                <input
                  type="email"
                  inputMode="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  required
                  placeholder="owner@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">Phone *</label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={ownerPhone}
                  onChange={(e) => setOwnerPhone(e.target.value)}
                  required
                  placeholder="+44 7700 900222"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  What is this owner instructing you to do?
                </label>
                <select
                  value={ownerPurpose}
                  onChange={(e) => {
                    const nextPurpose = e.target.value as OwnerClient['purpose'];
                    setOwnerPurpose(nextPurpose);
                    setServiceTier(
                      nextPurpose === 'sale'
                        ? 'Single-Agent Exclusive 1.5%'
                        : 'Full Management 10%',
                    );
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="rent">Renting Out a Home</option>
                  <option value="sale">Selling a Home</option>
                  <option value="both">Both Rentals &amp; Sales</option>
                </select>
              </div>
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="text-sm font-semibold text-[#1E293B]">Service &amp; Fee Tier</label>
                  <InfoButton tipKey="single_vs_multi_agency_fee" />
                </div>
                <select
                  value={serviceTier}
                  onChange={(e) => setServiceTier(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  {ownerPurpose !== 'sale' && (
                    <>
                      <option value="Full Management 10%">Full Management 10%</option>
                      <option value="Rent Collection Only 7%">Rent Collection Only 7%</option>
                      <option value="Tenant-Find Only">Tenant-Find Only</option>
                    </>
                  )}
                  {ownerPurpose !== 'rent' && (
                    <>
                      <option value="Single-Agent Exclusive 1.5%">Single-Agent Exclusive 1.5%</option>
                      <option value="Multiple-Agent 2.5%">Multiple-Agent 2.5%</option>
                    </>
                  )}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Property Linking
                </label>
                <select
                  value={ownerPropertyChoice}
                  onChange={(e) => setOwnerPropertyChoice(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="new">+ Register a New Property Address</option>
                  {state.properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.address} ({p.listingKind === 'sale' ? 'For Sale' : 'To Rent'})
                    </option>
                  ))}
                </select>
              </div>

              {ownerPropertyChoice === 'new' && (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                      New Property Address &amp; Postcode *
                    </label>
                    <input
                      type="text"
                      value={newPropAddress}
                      onChange={(e) => setNewPropAddress(e.target.value)}
                      required
                      placeholder="e.g. 72 Wilmslow Road, M14 5AL"
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1E293B] mb-1">
                      {ownerPurpose === 'sale' ? 'Guide Price (£)' : 'Target Rent (£/mo)'}
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={newPropPrice}
                      onChange={(e) => setNewPropPrice(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  {ownerPurpose === 'sale' ? 'Seller’s Property Lawyer' : 'Rent Payout Bank Account'}
                </label>
                <input
                  type="text"
                  value={payoutOrLawyer}
                  onChange={(e) => setPayoutOrLawyer(e.target.value)}
                  placeholder={ownerPurpose === 'sale' ? 'e.g. JMW Solicitors' : 'e.g. HSBC •••• 1920'}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="text-sm font-semibold text-[#1E293B]">
                    Owner ID &amp; Title Check
                  </label>
                  <InfoButton tipKey="owner_id_title_check" />
                </div>
                <select
                  value={ownershipCheckStatus}
                  onChange={(e) =>
                    setOwnershipCheckStatus(e.target.value as OwnerClient['ownershipCheckStatus'])
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="link_sent">Send Proptii ID &amp; Ownership Link</option>
                  <option value="verified">Already Checked in Branch</option>
                </select>
              </div>

              <label className="sm:col-span-2 flex items-start gap-3 rounded-xl bg-[#E8F3F8]/70 border border-[#136C9E]/20 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendAgreementNow}
                  onChange={(e) => setSendAgreementNow(e.target.checked)}
                  className="mt-0.5 w-5 h-5 accent-[#136C9E]"
                />
                <span className="text-xs sm:text-sm text-[#14385C] font-medium">
                  Send {ownerPurpose === 'sale' ? 'Seller Agency Agreement' : 'Landlord Management Agreement'} for online signature now
                </span>
              </label>
            </div>
          )}

          {/* VARIANT C — PROSPECTIVE PROPERTY BUYER */}
          {roleType === 'buyer' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Buyer Full Name(s) *
                </label>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  required
                  placeholder="e.g. Marcus & Hannah Reid"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">Email *</label>
                <input
                  type="email"
                  inputMode="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  required
                  placeholder="buyer@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  required
                  placeholder="+44 7700 900611"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Maximum Budget (£) *
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(e.target.value)}
                  required
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  How Are They Paying?
                </label>
                <select
                  value={fundingType}
                  onChange={(e) => setFundingType(e.target.value as BuyerClient['fundingType'])}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="mortgage_aip">Mortgage + Cash Deposit (Principle Ready)</option>
                  <option value="cash">100% Cash Buyer</option>
                  <option value="mortgage_needed">Mortgage Needed — Still Arranging</option>
                </select>
              </div>
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="text-sm font-semibold text-[#1E293B]">
                    Property Chain Position
                  </label>
                  <InfoButton tipKey="buyer_chain_position" />
                </div>
                <select
                  value={chainStatus}
                  onChange={(e) => setChainStatus(e.target.value as BuyerClient['chainStatus'])}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="first_time">First-Time Buyer</option>
                  <option value="chain_free">Chain-Free</option>
                  <option value="selling_current_home">Needs to Sell Current Home First</option>
                  <option value="investor">Investment / Second-Home Buyer</option>
                </select>
              </div>
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="text-sm font-semibold text-[#1E293B]">
                    Source of Deposit Funds
                  </label>
                  <InfoButton tipKey="buyer_deposit_source" />
                </div>
                <select
                  value={depositSource}
                  onChange={(e) => setDepositSource(e.target.value as BuyerClient['depositSource'])}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="savings">Personal Bank Savings</option>
                  <option value="sale_proceeds">Proceeds from Sale of Home</option>
                  <option value="gifted">Family Gifted Deposit</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Home Interested In
                </label>
                <select
                  value={interestedPropertyId}
                  onChange={(e) => setInterestedPropertyId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                >
                  <option value="general">General Buyer Register</option>
                  {saleProperties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.address} (£{p.canonicalPrice.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                  Buyer’s Property Lawyer (Optional)
                </label>
                <input
                  type="text"
                  value={buyerLawyer}
                  onChange={(e) => setBuyerLawyer(e.target.value)}
                  placeholder="e.g. JMW Solicitors"
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>

              <label className="sm:col-span-2 flex items-start gap-3 rounded-xl bg-orange-50/70 border border-orange-200 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendFundsLink}
                  onChange={(e) => setSendFundsLink(e.target.checked)}
                  className="mt-0.5 w-5 h-5 accent-[#DC5F12]"
                />
                <span className="text-xs sm:text-sm text-[#14385C] font-medium flex-1">
                  Send secure Proptii link to upload Photo ID &amp; Proof of Funds
                </span>
                <InfoButton tipKey="buyer_id_proof_of_funds" />
              </label>

              {interestedPropertyId !== 'general' && (
                <div className="sm:col-span-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2.5">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoBookViewing}
                      onChange={(e) => setAlsoBookViewing(e.target.checked)}
                      className="w-5 h-5 accent-[#136C9E]"
                    />
                    <span className="text-xs sm:text-sm font-semibold text-[#1E293B]">
                      Also book a viewing on the selected home
                    </span>
                  </label>
                  {alsoBookViewing && (
                    <div>
                      <label className="block text-xs font-semibold text-[#64748B] mb-1">
                        Preferred Day &amp; Time
                      </label>
                      <input
                        type="text"
                        value={preferredViewingSlot}
                        onChange={(e) => setPreferredViewingSlot(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#E2E8F0] flex gap-3 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Users className="w-4 h-4" />
            {roleType === 'tenant'
              ? tenantSubMode === 'csv'
                ? 'Import Tenants'
                : 'Add Tenant'
              : roleType === 'landlord'
                ? 'Add Landlord / Owner'
                : 'Register Buyer'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AddAgentClientModal;
