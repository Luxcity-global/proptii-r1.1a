import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, CheckCircle, Home, Upload, User } from 'lucide-react';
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
  const [view, setView] = useState<'role' | 'mode' | 'form' | 'csv'>('role');
  const [step, setStep] = useState(0);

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
    setStep(0);
    setView(initialRole === 'tenant' ? 'mode' : 'form');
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

  const inp = 'w-full h-12 bg-white border border-[#e2e8f0] rounded-2xl px-4 text-[14px] text-[#1e293b] outline-none focus:border-[#136C9E] focus:ring-[3.5px] focus:ring-[rgba(19,108,158,0.12)]';
  const sel = `${inp} appearance-none`;
  const lbl = 'block text-[13px] font-semibold text-[#334155] mb-2';
  const steps = roleType === 'tenant'
    ? [
        { label: 'Step 1:', sub: 'Personal details' },
        { label: 'Step 2:', sub: 'Tenancy terms' },
        { label: 'Step 3:', sub: 'Additional details' },
      ]
    : roleType === 'landlord'
      ? [
          { label: 'Step 1:', sub: 'Owner details' },
          { label: 'Step 2:', sub: 'Instruction and property' },
          { label: 'Step 3:', sub: 'Checks and agreement' },
        ]
      : [
          { label: 'Step 1:', sub: 'Buyer details' },
          { label: 'Step 2:', sub: 'Budget and funds' },
          { label: 'Step 3:', sub: 'Lawyer and viewing' },
        ];
  const titles = roleType === 'tenant'
    ? ['Who is the tenant?', 'Tenancy terms', 'Additional details']
    : roleType === 'landlord'
      ? ['Who is the owner?', 'Instruction and property', 'Checks and agreement']
      : ['Who is the buyer?', 'Budget and funds', 'Lawyer and viewing'];
  const subs = roleType === 'tenant'
    ? ['Personal details', 'Property, rent, and deposit', 'Optional. Skip anything you do not have yet.']
    : roleType === 'landlord'
      ? ['How this owner is set up', 'What they have instructed you to do', 'Payout, ownership check, and agreement']
      : ['Contact details', 'How they will pay', 'Optional lawyer and viewing'];

  const goBack = () => {
    if (view === 'form' && step > 0) { setStep((n) => n - 1); return; }
    if (view === 'form' && roleType === 'tenant') { setView('mode'); return; }
    if (view === 'csv') { setView('mode'); return; }
    if (view === 'mode' || view === 'form') { setView('role'); return; }
    onClose();
  };

  const continueStep = () => {
    if (step === 0) {
      if (roleType === 'tenant' && (!tenantName.trim() || !tenantEmail.trim())) return;
      if (roleType === 'landlord' && (!ownerName.trim() || !ownerEmail.trim())) return;
      if (roleType === 'buyer' && (!buyerName.trim() || !buyerEmail.trim())) return;
    }
    if (step === 1 && roleType === 'tenant' && !tenantPropertyId) return;
    setStep((n) => Math.min(2, n + 1));
  };

  const bar = (label: string) => (
    <header className="h-[68px] px-6 flex items-center justify-between sticky top-0 z-50" style={{ backdropFilter: 'blur(12px)', background: 'rgba(255,255,255,0.72)', borderBottom: '1px solid rgba(226,232,240,0.65)' }}>
      <div className="flex items-center gap-4">
        <button type="button" onClick={goBack} className="w-9 h-9 rounded-full border border-[#e2e8f0] bg-white flex items-center justify-center text-[#64748b]" aria-label="Back">
          <ArrowLeft size={16} />
        </button>
        <span className="font-bold text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif', fontSize: 15 }}>{label}</span>
      </div>
      <button type="button" onClick={onClose} className="w-9 h-9 rounded-full border border-[#e2e8f0] bg-white text-[#64748b]" aria-label="Close">✕</button>
    </header>
  );

  const choice = (title: string, text: string, icon: React.ReactNode, tone: 'blue' | 'orange', onPick: () => void) => (
    <button type="button" onClick={onPick} className="w-full text-left flex items-center gap-4 p-5 rounded-[20px] border-2 bg-white hover:-translate-y-0.5 transition-all" style={{ borderColor: tone === 'blue' ? '#136C9E' : '#DC5F12' }}>
      <div className="w-14 h-14 rounded-[16px] flex items-center justify-center shrink-0" style={{ background: tone === 'blue' ? '#dcf1fc' : '#fff3ed' }}>{icon}</div>
      <div className="flex-1">
        <p className="text-[16px] font-bold text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>{title}</p>
        <p className="text-[13px] text-[#64748b] mt-0.5">{text}</p>
      </div>
      <ArrowRight size={18} style={{ color: tone === 'blue' ? '#136C9E' : '#DC5F12' }} />
    </button>
  );

  return (
    <div className="fixed inset-0 z-[1200] overflow-y-auto min-h-screen" style={{ background: 'url(/images/pti_home_background.png) center/cover no-repeat', fontFamily: 'Nunito Sans,sans-serif' }} role="dialog" aria-modal="true" aria-label="Add client">
      {view === 'role' && (
        <>
          {bar('Add client')}
          <main className="flex items-center justify-center px-4 py-16">
            <div className="w-full max-w-[520px] bg-white rounded-[28px] px-11 py-12" style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}>
              <h1 className="text-[24px] font-bold text-center mb-2 text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>Who are you adding?</h1>
              <p className="text-[13.5px] text-[#64748b] text-center mb-9">Each client type opens the matching step-by-step form.</p>
              <div className="flex flex-col gap-4">
                {choice('Tenant or applicant', 'A renter for one of your homes.', <User size={24} color="#136C9E" />, 'blue', () => { setRoleType('tenant'); setView('mode'); })}
                {choice('Landlord or owner', 'Someone instructing you to let or sell.', <Building2 size={24} color="#136C9E" />, 'blue', () => { setRoleType('landlord'); setStep(0); setView('form'); })}
                {choice('Property buyer', 'A buyer for a home on your sales book.', <Home size={24} color="#DC5F12" />, 'orange', () => { setRoleType('buyer'); setStep(0); setView('form'); })}
              </div>
            </div>
          </main>
        </>
      )}

      {view === 'mode' && (
        <>
          {bar('Add tenant')}
          <main className="flex items-center justify-center px-4 py-16">
            <div className="w-full max-w-[520px] bg-white rounded-[28px] px-11 py-12" style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}>
              <h1 className="text-[24px] font-bold text-center mb-2 text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>How would you like to add tenants?</h1>
              <p className="text-[13.5px] text-[#64748b] text-center mb-9">Add one tenant step by step, or import several from a spreadsheet.</p>
              <div className="flex flex-col gap-4">
                {choice('Single tenant', 'Fill in details step by step for one tenant.', <User size={24} color="#136C9E" />, 'blue', () => { setTenantSubMode('single'); setStep(0); setView('form'); })}
                {choice('Multiple tenants (CSV)', 'Paste a spreadsheet to add several tenants at once.', <Upload size={24} color="#DC5F12" />, 'orange', () => { setTenantSubMode('csv'); setView('csv'); })}
              </div>
            </div>
          </main>
        </>
      )}

      {(view === 'form' || view === 'csv') && (
        <>
          {bar(roleType === 'tenant' ? 'Add tenant' : roleType === 'landlord' ? 'Add owner' : 'Add buyer')}
          <main className="flex items-start justify-center px-4 pt-10 pb-16">
            <form onSubmit={handleSubmit} className="flex items-start justify-center gap-9 w-full max-w-[1060px]">
              {view === 'form' && (
                <aside className="hidden md:block w-[280px] shrink-0 sticky top-[88px] bg-white rounded-[28px] px-4 py-6" style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}>
                  <div className="px-3 pb-4 mb-3 border-b border-[#f1f5f9]">
                    <p className="text-[15px] font-bold text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>{roleType === 'tenant' ? 'Add tenant' : roleType === 'landlord' ? 'Add owner' : 'Add buyer'}</p>
                    <p className="text-[12px] text-[#64748b] mt-0.5">3 simple steps</p>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {steps.map((item, index) => (
                      <button key={item.sub} type="button" onClick={() => { if (index <= step) setStep(index); }} className={`flex items-center gap-3.5 px-3.5 py-3 rounded-[18px] w-full text-left border ${step === index ? 'bg-[#edf6fb] border-[rgba(19,108,158,0.15)]' : 'border-transparent'}`}>
                        <span className="w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0" style={{ background: index === 0 ? '#dcf1fc' : index === 1 ? '#e0f2fe' : '#f3e8ff' }}>
                          {index < step ? <CheckCircle size={18} color="#0284c7" /> : <span className="text-sm font-bold text-[#0284c7]">{index + 1}</span>}
                        </span>
                        <span>
                          <span className="block text-[13px] font-bold text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>{item.label}</span>
                          <span className="block text-[12.5px] text-[#64748b]">{item.sub}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>
              )}

              <section className="w-full max-w-[530px] bg-white rounded-[28px] px-8 sm:px-10 py-10" style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}>
                <h1 className="text-[24px] font-bold text-center mb-1 text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>
                  {view === 'csv' ? 'Multiple tenants' : titles[step]}
                </h1>
                <p className="text-[13.5px] text-[#64748b] text-center mb-7">{view === 'csv' ? 'One row per tenant: name, email, phone.' : subs[step]}</p>

                {view === 'csv' && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Assign imported tenants to a rental home</label>
                      <select value={tenantPropertyId} onChange={(e) => handleRentalPropertyChange(e.target.value)} className={sel}>
                        {rentalProperties.map((p) => <option key={p.id} value={p.id}>{p.address}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Spreadsheet rows</label>
                      <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full rounded-2xl border border-[#e2e8f0] p-4 text-sm font-nunito-sans text-[#1e293b]" />
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'tenant' && step === 0 && (
                  <div className="space-y-5">
                    <div><label className={lbl}>Full name</label><input className={inp} value={tenantName} onChange={(e) => setTenantName(e.target.value)} placeholder="e.g. Amelia Patel" required /></div>
                    <div><label className={lbl}>Email address</label><input type="email" className={inp} value={tenantEmail} onChange={(e) => setTenantEmail(e.target.value)} placeholder="tenant@email.com" required /></div>
                    <div><label className={lbl}>Phone number</label><input type="tel" className={inp} value={tenantPhone} onChange={(e) => setTenantPhone(e.target.value)} placeholder="+44 7700 900123" /></div>
                    <div>
                      <label className={lbl}>Tenant stage</label>
                      <select className={sel} value={tenantStage} onChange={(e) => setTenantStage(e.target.value as TenantClient['stage'])}>
                        <option value="applicant">Rental applicant: needs checks</option>
                        <option value="active_tenant">Confirmed active tenant</option>
                      </select>
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'tenant' && step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Rental home</label>
                      <select className={sel} value={tenantPropertyId} onChange={(e) => handleRentalPropertyChange(e.target.value)} required>
                        {rentalProperties.map((p) => <option key={p.id} value={p.id}>{p.address} (£{p.canonicalPrice.toLocaleString()} / month)</option>)}
                      </select>
                    </div>
                    <div><label className={lbl}>Agreed monthly rent (£)</label><input type="number" className={inp} value={agreedMonthlyRent} onChange={(e) => setAgreedMonthlyRent(e.target.value)} /></div>
                    <div><label className={lbl}>Target move-in date</label><input type="date" className={inp} value={moveInDate} onChange={(e) => setMoveInDate(e.target.value)} /></div>
                    <div>
                      <label className={lbl}>Tenancy length</label>
                      <select className={sel} value={tenancyMonths} onChange={(e) => setTenancyMonths(e.target.value)}>
                        <option value="6">6 months</option>
                        <option value="12">12 months</option>
                        <option value="24">24 months</option>
                      </select>
                    </div>
                    <div><label className={lbl}>Security deposit (£)</label><input type="number" className={inp} value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} /></div>
                    <div>
                      <div className="flex items-center gap-1 mb-2"><label className="text-[13px] font-semibold text-[#334155]">Deposit protection scheme</label><InfoButton tipKey="deposit_protection_scheme" /></div>
                      <select className={sel} value={depositScheme} onChange={(e) => setDepositScheme(e.target.value as TenantClient['depositScheme'])}>
                        <option value="Deposit Protection Service">Deposit Protection Service</option>
                        <option value="MyDeposits">MyDeposits</option>
                        <option value="Tenancy Deposit Scheme">Tenancy Deposit Scheme</option>
                      </select>
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'tenant' && step === 2 && (
                  <div className="space-y-5">
                    <div><label className={lbl}>Emergency contact name and phone</label><input className={inp} value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="Optional" /></div>
                    <label className="flex items-start gap-3 rounded-2xl bg-[#E8F3F8] border border-[#136C9E]/20 p-4 cursor-pointer">
                      <input type="checkbox" checked={sendPassportInvite} onChange={(e) => setSendPassportInvite(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[#136C9E]" />
                      <span className="text-sm text-[#14385C] font-medium flex-1">Send invite to share their 5-Part Verification Passport</span>
                      <InfoButton tipKey="five_part_passport" />
                    </label>
                  </div>
                )}

                {view === 'form' && roleType === 'landlord' && step === 0 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Ownership structure</label>
                      <select className={sel} value={entityType} onChange={(e) => setEntityType(e.target.value as OwnerClient['entityType'])}>
                        <option value="individual">Individual owner</option>
                        <option value="company">Limited company</option>
                        <option value="joint">Joint owners</option>
                      </select>
                    </div>
                    {entityType === 'company' ? (
                      <div><label className={lbl}>Companies House number</label><input className={inp} value={companyRegNumber} onChange={(e) => setCompanyRegNumber(e.target.value)} placeholder="e.g. 12904418" /></div>
                    ) : (
                      <div>
                        <div className="flex items-center gap-1 mb-2"><label className="text-[13px] font-semibold text-[#334155]">Tax residency</label><InfoButton tipKey="non_resident_landlord_tax" /></div>
                        <select className={sel} value={taxResidency} onChange={(e) => setTaxResidency(e.target.value as OwnerClient['taxResidency'])}>
                          <option value="uk_resident">UK resident owner</option>
                          <option value="overseas">Overseas owner: non-resident tax</option>
                        </select>
                      </div>
                    )}
                    <div><label className={lbl}>Owner name</label><input className={inp} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="e.g. Hannah Whitaker" required /></div>
                    <div><label className={lbl}>Email</label><input type="email" className={inp} value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} required /></div>
                    <div><label className={lbl}>Phone</label><input type="tel" className={inp} value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} /></div>
                  </div>
                )}

                {view === 'form' && roleType === 'landlord' && step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>What is this owner instructing you to do?</label>
                      <select className={sel} value={ownerPurpose} onChange={(e) => { const next = e.target.value as OwnerClient['purpose']; setOwnerPurpose(next); setServiceTier(next === 'sale' ? 'Single-Agent Exclusive 1.5%' : 'Full Management 10%'); }}>
                        <option value="rent">Renting out a home</option>
                        <option value="sale">Selling a home</option>
                        <option value="both">Both rentals and sales</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 mb-2"><label className="text-[13px] font-semibold text-[#334155]">Service and fee tier</label><InfoButton tipKey="single_vs_multi_agency_fee" /></div>
                      <select className={sel} value={serviceTier} onChange={(e) => setServiceTier(e.target.value)}>
                        {ownerPurpose !== 'sale' && (<><option value="Full Management 10%">Full Management 10%</option><option value="Rent Collection Only 7%">Rent Collection Only 7%</option><option value="Tenant-Find Only">Tenant-Find Only</option></>)}
                        {ownerPurpose !== 'rent' && (<><option value="Single-Agent Exclusive 1.5%">Single-Agent Exclusive 1.5%</option><option value="Multiple-Agent 2.5%">Multiple-Agent 2.5%</option></>)}
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Property linking</label>
                      <select className={sel} value={ownerPropertyChoice} onChange={(e) => setOwnerPropertyChoice(e.target.value)}>
                        <option value="new">Register a new property address</option>
                        {state.properties.map((p) => <option key={p.id} value={p.id}>{p.address}</option>)}
                      </select>
                    </div>
                    {ownerPropertyChoice === 'new' && (
                      <>
                        <div><label className={lbl}>New property address</label><input className={inp} value={newPropAddress} onChange={(e) => setNewPropAddress(e.target.value)} placeholder="72 Wilmslow Road, M14 5AL" /></div>
                        <div><label className={lbl}>{ownerPurpose === 'sale' ? 'Guide price (£)' : 'Target rent (£/month)'}</label><input type="number" className={inp} value={newPropPrice} onChange={(e) => setNewPropPrice(e.target.value)} /></div>
                      </>
                    )}
                  </div>
                )}

                {view === 'form' && roleType === 'landlord' && step === 2 && (
                  <div className="space-y-5">
                    <div><label className={lbl}>{ownerPurpose === 'sale' ? "Seller's property lawyer" : 'Rent payout bank account'}</label><input className={inp} value={payoutOrLawyer} onChange={(e) => setPayoutOrLawyer(e.target.value)} placeholder={ownerPurpose === 'sale' ? 'e.g. JMW Solicitors' : 'e.g. HSBC'} /></div>
                    <div>
                      <div className="flex items-center gap-1 mb-2"><label className="text-[13px] font-semibold text-[#334155]">Owner ID and title check</label><InfoButton tipKey="owner_id_title_check" /></div>
                      <select className={sel} value={ownershipCheckStatus} onChange={(e) => setOwnershipCheckStatus(e.target.value as OwnerClient['ownershipCheckStatus'])}>
                        <option value="link_sent">Send Proptii ID and ownership link</option>
                        <option value="verified">Already checked in branch</option>
                      </select>
                    </div>
                    <label className="flex items-start gap-3 rounded-2xl bg-[#E8F3F8] border border-[#136C9E]/20 p-4 cursor-pointer">
                      <input type="checkbox" checked={sendAgreementNow} onChange={(e) => setSendAgreementNow(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[#136C9E]" />
                      <span className="text-sm text-[#14385C] font-medium">Send the {ownerPurpose === 'sale' ? 'seller agency agreement' : 'landlord management agreement'} for signature now</span>
                    </label>
                  </div>
                )}

                {view === 'form' && roleType === 'buyer' && step === 0 && (
                  <div className="space-y-5">
                    <div><label className={lbl}>Buyer full name</label><input className={inp} value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="e.g. Marcus Reid" required /></div>
                    <div><label className={lbl}>Email</label><input type="email" className={inp} value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} required /></div>
                    <div><label className={lbl}>Mobile number</label><input type="tel" className={inp} value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} /></div>
                  </div>
                )}

                {view === 'form' && roleType === 'buyer' && step === 1 && (
                  <div className="space-y-5">
                    <div><label className={lbl}>Maximum budget (£)</label><input type="number" className={inp} value={maxBudget} onChange={(e) => setMaxBudget(e.target.value)} /></div>
                    <div>
                      <label className={lbl}>How are they paying?</label>
                      <select className={sel} value={fundingType} onChange={(e) => setFundingType(e.target.value as BuyerClient['fundingType'])}>
                        <option value="mortgage_aip">Mortgage plus cash deposit</option>
                        <option value="cash">Cash buyer</option>
                        <option value="mortgage_needed">Mortgage still being arranged</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 mb-2"><label className="text-[13px] font-semibold text-[#334155]">Property chain position</label><InfoButton tipKey="buyer_chain_position" /></div>
                      <select className={sel} value={chainStatus} onChange={(e) => setChainStatus(e.target.value as BuyerClient['chainStatus'])}>
                        <option value="first_time">First-time buyer</option>
                        <option value="chain_free">Chain-free</option>
                        <option value="selling_current_home">Needs to sell current home first</option>
                        <option value="investor">Investment or second-home buyer</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 mb-2"><label className="text-[13px] font-semibold text-[#334155]">Source of deposit funds</label><InfoButton tipKey="buyer_deposit_source" /></div>
                      <select className={sel} value={depositSource} onChange={(e) => setDepositSource(e.target.value as BuyerClient['depositSource'])}>
                        <option value="savings">Personal savings</option>
                        <option value="sale_proceeds">Proceeds from a sale</option>
                        <option value="gifted">Family gifted deposit</option>
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Home interested in</label>
                      <select className={sel} value={interestedPropertyId} onChange={(e) => setInterestedPropertyId(e.target.value)}>
                        <option value="general">General buyer register</option>
                        {saleProperties.map((p) => <option key={p.id} value={p.id}>{p.address}</option>)}
                      </select>
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'buyer' && step === 2 && (
                  <div className="space-y-5">
                    <div><label className={lbl}>Buyer's property lawyer</label><input className={inp} value={buyerLawyer} onChange={(e) => setBuyerLawyer(e.target.value)} placeholder="Optional" /></div>
                    <label className="flex items-start gap-3 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] p-4 cursor-pointer">
                      <input type="checkbox" checked={sendFundsLink} onChange={(e) => setSendFundsLink(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[#136C9E]" />
                      <span className="text-sm text-[#14385C] font-medium flex-1">Send a link to upload photo ID and proof of funds</span>
                      <InfoButton tipKey="buyer_id_proof_of_funds" />
                    </label>
                    {interestedPropertyId !== 'general' && (
                      <div className="rounded-2xl border border-[#e2e8f0] p-4 space-y-3">
                        <label className="flex items-center gap-3 cursor-pointer">
                          <input type="checkbox" checked={alsoBookViewing} onChange={(e) => setAlsoBookViewing(e.target.checked)} className="w-5 h-5 accent-[#136C9E]" />
                          <span className="text-sm font-semibold text-[#1e293b]">Also book a viewing</span>
                        </label>
                        {alsoBookViewing && <input className={inp} value={preferredViewingSlot} onChange={(e) => setPreferredViewingSlot(e.target.value)} />}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-3 mt-8">
                  <button type="button" onClick={goBack} className="flex-1 h-[50px] rounded-[14px] border font-semibold" style={{ borderColor: '#136C9E', color: '#136C9E', fontFamily: 'Archivo,sans-serif' }}>Back</button>
                  {view === 'form' && step < 2 ? (
                    <button type="button" onClick={continueStep} className="flex-1 h-[50px] rounded-[14px] font-semibold text-white" style={{ background: '#136C9E', fontFamily: 'Archivo,sans-serif' }}>Continue</button>
                  ) : (
                    <button type="submit" className="flex-1 h-[50px] rounded-[14px] font-semibold text-white" style={{ background: '#DC5F12', fontFamily: 'Archivo,sans-serif' }}>
                      {view === 'csv' ? 'Import tenants' : roleType === 'tenant' ? 'Add tenant' : roleType === 'landlord' ? 'Add owner' : 'Register buyer'}
                    </button>
                  )}
                </div>
              </section>
            </form>
          </main>
        </>
      )}
    </div>
  );
};

export default AddAgentClientModal;
