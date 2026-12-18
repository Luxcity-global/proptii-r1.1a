import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Building2, CheckCircle, Home, Upload, User } from 'lucide-react';
import type { Property } from '../App';
import type { Landlord } from '../hooks/useLandlords';
import { agentPortalService } from '../services/agentPortalService';
import { isPropertyArchived } from '../utils/portfolioStats';

export type AddClientRoleType = 'tenant' | 'landlord' | 'buyer';

/** Prefill shape for edit-owner (subset of Landlord + free-form notes). */
export type EditingLandlord = Pick<
  Landlord,
  'id' | 'name' | 'email' | 'phone' | 'company' | 'entityType' | 'companyRegNumber' | 'purpose' | 'taxResidency' | 'serviceTier' | 'notes'
>;

interface AddAgentClientModalProps {
  open: boolean;
  initialRole: AddClientRoleType;
  properties: Property[];
  onClose: () => void;
  onSuccess?: (message: string) => void;
  /** When true, render as a routed page (not a fixed overlay modal). */
  asPage?: boolean;
  /** When set, landlord form updates via PUT instead of create. */
  editingLandlord?: EditingLandlord | null;
  /** Live tenant create uses the existing Add Tenant page. */
  onAddTenantPage?: () => void;
  onBuyerSaved?: (buyer: {
    id: string;
    name: string;
    email: string;
    phone: string;
    interestedPropertyId: string | null;
    maxBudget: number;
    fundingType: string;
    chainStatus: string;
    lawyerFirm: string;
    fundsVerified: boolean;
  }) => void;
  /** Called after create/update; edit passes the saved field snapshot. */
  onLandlordSaved?: (updated?: EditingLandlord) => void;
}

function noteField(notes: string | undefined, key: string): string {
  if (!notes) return '';
  const part = notes.split(' | ').find((p) => p.startsWith(`${key}:`));
  return part ? part.slice(key.length + 1) : '';
}

function Tip({ text }: { text: string }) {
  return (
    <span
      title={text}
      className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-[#94A3B8] text-[10px] font-bold text-[#64748B] cursor-help"
      aria-label={text}
    >
      i
    </span>
  );
}

/**
 * Full-screen add/edit client flow matching the agent portal design
 * (two-column stepper + form card on pti_home_background).
 * Landlords: POST /api/agents/landlords (create) or PUT (edit).
 */
export function AddAgentClientModal({
  open,
  initialRole,
  properties,
  onClose,
  onSuccess,
  asPage = false,
  editingLandlord = null,
  onAddTenantPage,
  onBuyerSaved,
  onLandlordSaved,
}: AddAgentClientModalProps) {
  const isEditingLandlord = Boolean(editingLandlord?.id);
  const activeProperties = useMemo(
    () => properties.filter((p) => !isPropertyArchived(p)),
    [properties],
  );
  const rentalProperties = useMemo(
    () =>
      activeProperties.filter((p) => {
        const kind = String((p as any).listingKind || (p as any).propertyUse || 'rent').toLowerCase();
        return !kind.includes('sale') && !kind.includes('sell');
      }),
    [activeProperties],
  );
  const saleProperties = useMemo(
    () =>
      activeProperties.filter((p) => {
        const kind = String((p as any).listingKind || '').toLowerCase();
        return kind.includes('sale') || kind.includes('sell');
      }),
    [activeProperties],
  );

  const [roleType, setRoleType] = useState<AddClientRoleType>(initialRole);
  const [view, setView] = useState<'role' | 'mode' | 'form' | 'csv'>('form');
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tenantSubMode, setTenantSubMode] = useState<'single' | 'csv'>('single');
  const [tenantName, setTenantName] = useState('');
  const [tenantEmail, setTenantEmail] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [tenantStage, setTenantStage] = useState<'applicant' | 'active_tenant'>('applicant');
  const [tenantPropertyId, setTenantPropertyId] = useState('');
  const [agreedMonthlyRent, setAgreedMonthlyRent] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [tenancyMonths, setTenancyMonths] = useState('12');
  const [depositAmount, setDepositAmount] = useState('2100');
  const [depositScheme, setDepositScheme] = useState('Deposit Protection Service');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [sendPassportInvite, setSendPassportInvite] = useState(true);
  const [csvText, setCsvText] = useState(
    'Maya Lin,maya.lin@example.com,+44 7700 900123\nSamira Khan,samira.k@example.com,+44 7700 900124',
  );

  const [entityType, setEntityType] = useState<'individual' | 'company' | 'joint'>('individual');
  const [companyRegNumber, setCompanyRegNumber] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [taxResidency, setTaxResidency] = useState<'uk_resident' | 'overseas'>('uk_resident');
  const [ownerPurpose, setOwnerPurpose] = useState<'rent' | 'sale' | 'both'>('rent');
  const [ownerPropertyChoice, setOwnerPropertyChoice] = useState('new');
  const [newPropAddress, setNewPropAddress] = useState('');
  const [newPropPrice, setNewPropPrice] = useState('1800');
  const [serviceTier, setServiceTier] = useState('Full Management 10%');
  const [payoutOrLawyer, setPayoutOrLawyer] = useState('');
  const [ownershipCheckStatus, setOwnershipCheckStatus] = useState<'link_sent' | 'verified'>('link_sent');
  const [sendAgreementNow, setSendAgreementNow] = useState(true);

  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [maxBudget, setMaxBudget] = useState('485000');
  const [fundingType, setFundingType] = useState('mortgage_aip');
  const [chainStatus, setChainStatus] = useState('first_time');
  const [depositSource, setDepositSource] = useState('savings');
  const [interestedPropertyId, setInterestedPropertyId] = useState('general');
  const [buyerLawyer, setBuyerLawyer] = useState('');
  const [sendFundsLink, setSendFundsLink] = useState(true);
  const [alsoBookViewing, setAlsoBookViewing] = useState(false);
  const [preferredViewingSlot, setPreferredViewingSlot] = useState('Saturday at 11:00');

  useEffect(() => {
    if (!open) return;
    setRoleType(initialRole);
    setStep(0);
    setError(null);
    setView(initialRole === 'tenant' ? 'mode' : 'form');
    const firstRent = rentalProperties[0];
    setTenantPropertyId(firstRent?.id || '');
    const price = Number((firstRent as any)?.canonicalPrice ?? firstRent?.rent ?? 1650) || 1650;
    setAgreedMonthlyRent(String(price));
    setDepositAmount(String(Math.round((price * 12) / 52 * 5)));
    setInterestedPropertyId(saleProperties[0]?.id || 'general');

    if (editingLandlord?.id) {
      const et = String(editingLandlord.entityType || 'individual').toLowerCase();
      setEntityType(et === 'company' || et === 'joint' ? et : 'individual');
      setCompanyRegNumber(editingLandlord.companyRegNumber || '');
      setOwnerName(editingLandlord.name || '');
      setOwnerEmail(editingLandlord.email || '');
      setOwnerPhone(editingLandlord.phone || '');
      const tax = String(editingLandlord.taxResidency || 'uk_resident').toLowerCase();
      setTaxResidency(tax === 'overseas' ? 'overseas' : 'uk_resident');
      const purpose = String(editingLandlord.purpose || 'rent').toLowerCase();
      setOwnerPurpose(purpose === 'sale' || purpose === 'both' ? purpose : 'rent');
      setServiceTier(editingLandlord.serviceTier || 'Full Management 10%');
      const linked = noteField(editingLandlord.notes, 'linkedProperty');
      const newProp = noteField(editingLandlord.notes, 'newProperty');
      setOwnerPropertyChoice(linked || (activeProperties[0]?.id || 'new'));
      if (newProp) {
        const [addr, priceStr] = newProp.split('|');
        setNewPropAddress(addr || '');
        if (priceStr) setNewPropPrice(priceStr);
        if (!linked) setOwnerPropertyChoice('new');
      }
      setPayoutOrLawyer(noteField(editingLandlord.notes, 'payout'));
      const ownCheck = noteField(editingLandlord.notes, 'ownershipCheck');
      setOwnershipCheckStatus(ownCheck === 'verified' ? 'verified' : 'link_sent');
      setSendAgreementNow(false);
    } else {
      setEntityType('individual');
      setCompanyRegNumber('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPhone('');
      setTaxResidency('uk_resident');
      setOwnerPurpose('rent');
      setServiceTier('Full Management 10%');
      setOwnerPropertyChoice(activeProperties[0]?.id || 'new');
      setNewPropAddress('');
      setNewPropPrice('1800');
      setPayoutOrLawyer('');
      setOwnershipCheckStatus('link_sent');
      setSendAgreementNow(true);
    }
  }, [open, initialRole, editingLandlord?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const priceOf = (p: Property) =>
    Number((p as any).canonicalPrice ?? p.rent ?? (p as any).price ?? 0) || 0;

  const handleRentalPropertyChange = (propId: string) => {
    setTenantPropertyId(propId);
    const prop = activeProperties.find((p) => p.id === propId);
    if (prop) {
      const price = priceOf(prop);
      setAgreedMonthlyRent(String(price));
      setDepositAmount(String(Math.round((price * 12) / 52 * 5)));
    }
  };

  /** Advance one wizard step; returns false when validation blocks. */
  const continueStep = (): boolean => {
    if (step === 0) {
      if (roleType === 'tenant' && (!tenantName.trim() || !tenantEmail.trim())) {
        setError('Please enter a name and email to continue.');
        return false;
      }
      if (roleType === 'landlord' && (!ownerName.trim() || !ownerEmail.trim())) {
        setError('Please enter a name and email to continue.');
        return false;
      }
      if (roleType === 'buyer' && (!buyerName.trim() || !buyerEmail.trim())) {
        setError('Please enter a name and email to continue.');
        return false;
      }
    }
    if (step === 1 && roleType === 'tenant' && !tenantPropertyId) {
      setError('Select a rental home to continue.');
      return false;
    }
    setError(null);
    setStep((n) => Math.min(2, n + 1));
    return true;
  };

  /**
   * Form submit must never create/update.
   * Enter on mid-steps only advances. Persist is explicit via the primary button
   * (avoids ghost-click when Continue is swapped for a type=submit control).
   */
  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (view === 'form' && step < 2) {
      continueStep();
    }
  };

  const persistClient = async () => {
    setError(null);

    // Hard gate: wizard create/update only from the final step.
    if (view === 'form' && step < 2) {
      continueStep();
      return;
    }

    if (roleType === 'tenant') {
      onClose();
      onAddTenantPage?.();
      onSuccess?.(
        tenantSubMode === 'csv'
          ? 'Continue in Add Tenant for live creates (CSV preview only).'
          : 'Continue in Add Tenant to create the applicant on your portfolio.',
      );
      return;
    }

    if (roleType === 'landlord') {
      if (!ownerName.trim() || !ownerEmail.trim()) {
        setError('Owner name and email are required.');
        return;
      }
      setSaving(true);
      const notes =
        [
          payoutOrLawyer ? `payout:${payoutOrLawyer}` : '',
          ownershipCheckStatus ? `ownershipCheck:${ownershipCheckStatus}` : '',
          ownerPropertyChoice !== 'new' ? `linkedProperty:${ownerPropertyChoice}` : '',
          ownerPropertyChoice === 'new' && newPropAddress
            ? `newProperty:${newPropAddress}|${newPropPrice}`
            : '',
        ]
          .filter(Boolean)
          .join(' | ') || undefined;
      const company =
        entityType === 'company'
          ? ownerName.trim()
          : editingLandlord?.company || undefined;
      // PUT UpdateManagedLandlordDto forbids email (identity key) — omit on update.
      const updatePayload = {
        name: ownerName.trim(),
        phone: ownerPhone.trim() || undefined,
        company,
        entityType,
        companyRegNumber: entityType === 'company' ? companyRegNumber || undefined : undefined,
        purpose: ownerPurpose,
        taxResidency,
        serviceTier,
        notes,
      };
      try {
        const snapshot: EditingLandlord = {
          id: editingLandlord?.id || '',
          name: ownerName.trim(),
          email: isEditingLandlord ? editingLandlord!.email : ownerEmail.trim(),
          phone: ownerPhone.trim(),
          company,
          entityType,
          companyRegNumber: entityType === 'company' ? companyRegNumber || undefined : undefined,
          purpose: ownerPurpose,
          taxResidency,
          serviceTier,
          notes,
        };
        if (isEditingLandlord && editingLandlord?.id) {
          await agentPortalService.updateLandlord(editingLandlord.id, updatePayload);
          onLandlordSaved?.({ ...snapshot, id: editingLandlord.id });
          onSuccess?.(`Updated owner ${ownerName.trim()}.`);
        } else {
          await agentPortalService.addLandlord({
            ...updatePayload,
            email: ownerEmail.trim(),
            sendInvite: true,
          });
          onLandlordSaved?.(snapshot);
          onSuccess?.(
            `Added owner ${ownerName.trim()}${sendAgreementNow ? ' and queued agency agreement in Contracts' : ''}.`,
          );
        }
        onClose();
      } catch (err: any) {
        setError(err?.message || (isEditingLandlord ? 'Could not update landlord.' : 'Could not add landlord.'));
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!buyerName.trim() || !buyerEmail.trim()) {
      setError('Buyer name and email are required.');
      return;
    }
    onBuyerSaved?.({
      id: `buyer-${Date.now()}`,
      name: buyerName.trim(),
      email: buyerEmail.trim(),
      phone: buyerPhone.trim(),
      interestedPropertyId: interestedPropertyId === 'general' ? null : interestedPropertyId,
      maxBudget: Number(maxBudget) || 0,
      fundingType,
      chainStatus,
      lawyerFirm: buyerLawyer,
      fundsVerified: false,
    });
    onSuccess?.(
      `Registered buyer ${buyerName.trim()}${sendFundsLink ? ' with Buyer ID & Proof of Funds check' : ''}. Buyer directory API is not live yet — saved for this session.`,
    );
    onClose();
  };

  const inp =
    'w-full h-12 bg-white border border-[#e2e8f0] rounded-2xl px-4 text-[14px] text-[#1e293b] outline-none focus:border-[#136C9E] focus:ring-[3.5px] focus:ring-[rgba(19,108,158,0.12)]';
  const sel = `${inp} appearance-none`;
  const lbl = 'block text-[13px] font-semibold text-[#334155] mb-2';

  const steps =
    roleType === 'tenant'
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

  const titles =
    roleType === 'tenant'
      ? ['Who is the tenant?', 'Tenancy terms', 'Additional details']
      : roleType === 'landlord'
        ? ['Who is the owner?', 'Instruction and property', 'Checks and agreement']
        : ['Who is the buyer?', 'Budget and funds', 'Lawyer and viewing'];

  const subs =
    roleType === 'tenant'
      ? ['Personal details', 'Property, rent, and deposit', 'Optional. Skip anything you do not have yet.']
      : roleType === 'landlord'
        ? ['How this owner is set up', 'What they have instructed you to do', 'Payout, ownership check, and agreement']
        : ['Contact details', 'How they will pay', 'Optional lawyer and viewing'];

  const goBack = () => {
    if (view === 'form' && step > 0) {
      setStep((n) => n - 1);
      return;
    }
    if (view === 'form' && roleType === 'tenant') {
      setView('mode');
      return;
    }
    if (view === 'csv') {
      setView('mode');
      return;
    }
    if (view === 'mode' || view === 'form') {
      if (initialRole !== 'tenant' && view === 'form') {
        onClose();
        return;
      }
      setView('role');
      return;
    }
    onClose();
  };

  const bar = (label: string) => (
    <header
      className="h-[68px] px-6 flex items-center justify-between sticky top-0 z-50"
      style={{
        backdropFilter: 'blur(12px)',
        background: 'rgba(255,255,255,0.72)',
        borderBottom: '1px solid rgba(226,232,240,0.65)',
      }}
    >
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={goBack}
          className="w-9 h-9 rounded-full border border-[#e2e8f0] bg-white flex items-center justify-center text-[#64748b]"
          aria-label="Back"
        >
          <ArrowLeft size={16} />
        </button>
        <span className="font-bold text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif', fontSize: 15 }}>
          {label}
        </span>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="w-9 h-9 rounded-full border border-[#e2e8f0] bg-white text-[#64748b]"
        aria-label="Close"
      >
        ✕
      </button>
    </header>
  );

  const choice = (
    title: string,
    text: string,
    icon: ReactNode,
    tone: 'blue' | 'orange',
    onPick: () => void,
  ) => (
    <button
      type="button"
      onClick={onPick}
      className="w-full text-left flex items-center gap-4 p-5 rounded-[20px] border-2 bg-white hover:-translate-y-0.5 transition-all"
      style={{ borderColor: tone === 'blue' ? '#136C9E' : '#DC5F12' }}
    >
      <div
        className="w-14 h-14 rounded-[16px] flex items-center justify-center shrink-0"
        style={{ background: tone === 'blue' ? '#dcf1fc' : '#fff3ed' }}
      >
        {icon}
      </div>
      <div className="flex-1">
        <p className="text-[16px] font-bold text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>
          {title}
        </p>
        <p className="text-[13px] text-[#64748b] mt-0.5">{text}</p>
      </div>
      <ArrowRight size={18} style={{ color: tone === 'blue' ? '#136C9E' : '#DC5F12' }} />
    </button>
  );

  return (
    <div
      className={
        asPage
          ? 'min-h-screen w-full overflow-y-auto'
          : 'fixed inset-0 z-[1200] overflow-y-auto min-h-screen'
      }
      style={{
        background: 'url(/images/pti_home_background.png) center/cover no-repeat',
        fontFamily: 'Nunito Sans,sans-serif',
      }}
      role={asPage ? undefined : 'dialog'}
      aria-modal={asPage ? undefined : true}
      aria-label="Add client"
    >
      {view === 'role' && (
        <>
          {bar('Add client')}
          <main className="flex items-center justify-center px-4 py-16">
            <div
              className="w-full max-w-[520px] bg-white rounded-[28px] px-11 py-12"
              style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}
            >
              <h1
                className="text-[24px] font-bold text-center mb-2 text-[#1e293b]"
                style={{ fontFamily: 'Archivo,sans-serif' }}
              >
                Who are you adding?
              </h1>
              <p className="text-[13.5px] text-[#64748b] text-center mb-9">
                Each client type opens the matching step-by-step form.
              </p>
              <div className="flex flex-col gap-4">
                {choice('Tenant or applicant', 'A renter for one of your homes.', <User size={24} color="#136C9E" />, 'blue', () => {
                  setRoleType('tenant');
                  setView('mode');
                })}
                {choice(
                  'Landlord or owner',
                  'Someone instructing you to let or sell.',
                  <Building2 size={24} color="#136C9E" />,
                  'blue',
                  () => {
                    setRoleType('landlord');
                    setStep(0);
                    setView('form');
                  },
                )}
                {choice(
                  'Property buyer',
                  'A buyer for a home on your sales book.',
                  <Home size={24} color="#DC5F12" />,
                  'orange',
                  () => {
                    setRoleType('buyer');
                    setStep(0);
                    setView('form');
                  },
                )}
              </div>
            </div>
          </main>
        </>
      )}

      {view === 'mode' && (
        <>
          {bar('Add tenant')}
          <main className="flex items-center justify-center px-4 py-16">
            <div
              className="w-full max-w-[520px] bg-white rounded-[28px] px-11 py-12"
              style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}
            >
              <h1
                className="text-[24px] font-bold text-center mb-2 text-[#1e293b]"
                style={{ fontFamily: 'Archivo,sans-serif' }}
              >
                How would you like to add tenants?
              </h1>
              <p className="text-[13.5px] text-[#64748b] text-center mb-9">
                Add one tenant step by step, or import several from a spreadsheet.
              </p>
              <div className="flex flex-col gap-4">
                {choice(
                  'Single tenant',
                  'Opens the live Add Tenant page for one applicant.',
                  <User size={24} color="#136C9E" />,
                  'blue',
                  () => {
                    onClose();
                    onAddTenantPage?.();
                  },
                )}
                {choice(
                  'Multiple tenants (CSV)',
                  'Paste a spreadsheet — then continue in Add Tenant for live creates.',
                  <Upload size={24} color="#DC5F12" />,
                  'orange',
                  () => {
                    setTenantSubMode('csv');
                    setView('csv');
                  },
                )}
              </div>
            </div>
          </main>
        </>
      )}

      {(view === 'form' || view === 'csv') && (
        <>
          {bar(
            roleType === 'tenant'
              ? 'Add tenant'
              : roleType === 'landlord'
                ? isEditingLandlord
                  ? 'Edit owner'
                  : 'Add owner'
                : 'Add buyer',
          )}
          <main className="flex items-start justify-center px-4 pt-10 pb-16">
            <form
              noValidate
              onSubmit={onFormSubmit}
              className="flex items-start justify-center gap-9 w-full max-w-[1060px]"
            >
              {view === 'form' && (
                <aside
                  className="hidden md:block w-[280px] shrink-0 sticky top-[88px] bg-white rounded-[28px] px-4 py-6"
                  style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}
                >
                  <div className="px-3 pb-4 mb-3 border-b border-[#f1f5f9]">
                    <p className="text-[15px] font-bold text-[#1e293b]" style={{ fontFamily: 'Archivo,sans-serif' }}>
                      {roleType === 'tenant'
                        ? 'Add tenant'
                        : roleType === 'landlord'
                          ? isEditingLandlord
                            ? 'Edit owner'
                            : 'Add owner'
                          : 'Add buyer'}
                    </p>
                    <p className="text-[12px] text-[#64748b] mt-0.5">3 simple steps</p>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {steps.map((item, index) => (
                      <button
                        key={item.sub}
                        type="button"
                        onClick={() => {
                          if (index <= step) setStep(index);
                        }}
                        className={`flex items-center gap-3.5 px-3.5 py-3 rounded-[18px] w-full text-left border ${
                          step === index ? 'bg-[#edf6fb] border-[rgba(19,108,158,0.15)]' : 'border-transparent'
                        }`}
                      >
                        <span
                          className="w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0"
                          style={{
                            background: index === 0 ? '#dcf1fc' : index === 1 ? '#e0f2fe' : '#f3e8ff',
                          }}
                        >
                          {index < step ? (
                            <CheckCircle size={18} color="#0284c7" />
                          ) : (
                            <span className="text-sm font-bold text-[#0284c7]">{index + 1}</span>
                          )}
                        </span>
                        <span>
                          <span
                            className="block text-[13px] font-bold text-[#1e293b]"
                            style={{ fontFamily: 'Archivo,sans-serif' }}
                          >
                            {item.label}
                          </span>
                          <span className="block text-[12.5px] text-[#64748b]">{item.sub}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </aside>
              )}

              <section
                className="w-full max-w-[530px] bg-white rounded-[28px] px-8 sm:px-10 py-10"
                style={{ boxShadow: '0 20px 45px -12px rgba(19,108,158,0.08)' }}
              >
                <h1
                  className="text-[24px] font-bold text-center mb-1 text-[#1e293b]"
                  style={{ fontFamily: 'Archivo,sans-serif' }}
                >
                  {view === 'csv' ? 'Multiple tenants' : titles[step]}
                </h1>
                <p className="text-[13.5px] text-[#64748b] text-center mb-7">
                  {view === 'csv' ? 'One row per tenant: name, email, phone.' : subs[step]}
                </p>

                {error ? (
                  <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {error}
                  </div>
                ) : null}

                {view === 'csv' && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Assign imported tenants to a rental home</label>
                      <select
                        value={tenantPropertyId}
                        onChange={(e) => handleRentalPropertyChange(e.target.value)}
                        className={sel}
                      >
                        {rentalProperties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.address}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Spreadsheet rows</label>
                      <textarea
                        rows={6}
                        value={csvText}
                        onChange={(e) => setCsvText(e.target.value)}
                        className="w-full rounded-2xl border border-[#e2e8f0] p-4 text-sm text-[#1e293b]"
                      />
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'landlord' && step === 0 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Ownership structure</label>
                      <select
                        className={sel}
                        value={entityType}
                        onChange={(e) => setEntityType(e.target.value as typeof entityType)}
                      >
                        <option value="individual">Individual owner</option>
                        <option value="company">Limited company</option>
                        <option value="joint">Joint owners</option>
                      </select>
                    </div>
                    {entityType === 'company' ? (
                      <div>
                        <label className={lbl}>Companies House number</label>
                        <input
                          className={inp}
                          value={companyRegNumber}
                          onChange={(e) => setCompanyRegNumber(e.target.value)}
                          placeholder="e.g. 12904418"
                        />
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center gap-1 mb-2">
                          <label className="text-[13px] font-semibold text-[#334155]">Tax residency</label>
                          <Tip text="Non-resident landlord tax may apply for overseas owners." />
                        </div>
                        <select
                          className={sel}
                          value={taxResidency}
                          onChange={(e) => setTaxResidency(e.target.value as typeof taxResidency)}
                        >
                          <option value="uk_resident">UK resident owner</option>
                          <option value="overseas">Overseas owner: non-resident tax</option>
                        </select>
                      </div>
                    )}
                    <div>
                      <label className={lbl}>Owner name</label>
                      <input
                        className={inp}
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="e.g. Hannah Whitaker"
                        required
                      />
                    </div>
                    <div>
                      <label className={lbl}>
                        Email
                        {isEditingLandlord ? (
                          <span className="ml-2 text-[11px] font-normal text-[#94a3b8]">
                            (cannot be changed)
                          </span>
                        ) : null}
                      </label>
                      <input
                        type="email"
                        className={inp}
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        required
                        readOnly={isEditingLandlord}
                        disabled={isEditingLandlord}
                        aria-readonly={isEditingLandlord || undefined}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Phone</label>
                      <input
                        type="tel"
                        className={inp}
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'landlord' && step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>What is this owner instructing you to do?</label>
                      <select
                        className={sel}
                        value={ownerPurpose}
                        onChange={(e) => {
                          const next = e.target.value as typeof ownerPurpose;
                          setOwnerPurpose(next);
                          setServiceTier(next === 'sale' ? 'Single-Agent Exclusive 1.5%' : 'Full Management 10%');
                        }}
                      >
                        <option value="rent">Renting out a home</option>
                        <option value="sale">Selling a home</option>
                        <option value="both">Both rentals and sales</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 mb-2">
                        <label className="text-[13px] font-semibold text-[#334155]">Service and fee tier</label>
                        <Tip text="Single-agent vs multi-agency fee tiers for sales instructions." />
                      </div>
                      <select className={sel} value={serviceTier} onChange={(e) => setServiceTier(e.target.value)}>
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
                    <div>
                      <label className={lbl}>Property linking</label>
                      <select
                        className={sel}
                        value={ownerPropertyChoice}
                        onChange={(e) => setOwnerPropertyChoice(e.target.value)}
                      >
                        <option value="new">Register a new property address</option>
                        {activeProperties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.address}
                          </option>
                        ))}
                      </select>
                    </div>
                    {ownerPropertyChoice === 'new' && (
                      <>
                        <div>
                          <label className={lbl}>New property address</label>
                          <input
                            className={inp}
                            value={newPropAddress}
                            onChange={(e) => setNewPropAddress(e.target.value)}
                            placeholder="72 Wilmslow Road, M14 5AL"
                          />
                        </div>
                        <div>
                          <label className={lbl}>
                            {ownerPurpose === 'sale' ? 'Guide price (£)' : 'Target rent (£/month)'}
                          </label>
                          <input
                            type="number"
                            className={inp}
                            value={newPropPrice}
                            onChange={(e) => setNewPropPrice(e.target.value)}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                {view === 'form' && roleType === 'landlord' && step === 2 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>
                        {ownerPurpose === 'sale' ? "Seller's property lawyer" : 'Rent payout bank account'}
                      </label>
                      <input
                        className={inp}
                        value={payoutOrLawyer}
                        onChange={(e) => setPayoutOrLawyer(e.target.value)}
                        placeholder={ownerPurpose === 'sale' ? 'e.g. JMW Solicitors' : 'e.g. HSBC'}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-1 mb-2">
                        <label className="text-[13px] font-semibold text-[#334155]">Owner ID and title check</label>
                        <Tip text="Send a Proptii link for ID and ownership verification." />
                      </div>
                      <select
                        className={sel}
                        value={ownershipCheckStatus}
                        onChange={(e) => setOwnershipCheckStatus(e.target.value as typeof ownershipCheckStatus)}
                      >
                        <option value="link_sent">Send Proptii ID and ownership link</option>
                        <option value="verified">Already checked in branch</option>
                      </select>
                    </div>
                    <label className="flex items-start gap-3 rounded-2xl bg-[#E8F3F8] border border-[#136C9E]/20 p-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendAgreementNow}
                        onChange={(e) => setSendAgreementNow(e.target.checked)}
                        className="mt-0.5 w-5 h-5 accent-[#136C9E]"
                      />
                      <span className="text-sm text-[#14385C] font-medium">
                        Send the{' '}
                        {ownerPurpose === 'sale' ? 'seller agency agreement' : 'landlord management agreement'} for
                        signature now
                      </span>
                    </label>
                  </div>
                )}

                {view === 'form' && roleType === 'buyer' && step === 0 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Buyer full name</label>
                      <input
                        className={inp}
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="e.g. Marcus Reid"
                        required
                      />
                    </div>
                    <div>
                      <label className={lbl}>Email</label>
                      <input
                        type="email"
                        className={inp}
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className={lbl}>Mobile number</label>
                      <input
                        type="tel"
                        className={inp}
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'buyer' && step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Maximum budget (£)</label>
                      <input
                        type="number"
                        className={inp}
                        value={maxBudget}
                        onChange={(e) => setMaxBudget(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={lbl}>How are they paying?</label>
                      <select className={sel} value={fundingType} onChange={(e) => setFundingType(e.target.value)}>
                        <option value="mortgage_aip">Mortgage plus cash deposit</option>
                        <option value="cash">Cash buyer</option>
                        <option value="mortgage_needed">Mortgage still being arranged</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 mb-2">
                        <label className="text-[13px] font-semibold text-[#334155]">Property chain position</label>
                        <Tip text="Whether the buyer must sell another home first." />
                      </div>
                      <select className={sel} value={chainStatus} onChange={(e) => setChainStatus(e.target.value)}>
                        <option value="first_time">First-time buyer</option>
                        <option value="chain_free">Chain-free</option>
                        <option value="selling_current_home">Needs to sell current home first</option>
                        <option value="investor">Investment or second-home buyer</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 mb-2">
                        <label className="text-[13px] font-semibold text-[#334155]">Source of deposit funds</label>
                        <Tip text="Used for anti-money-laundering checks." />
                      </div>
                      <select className={sel} value={depositSource} onChange={(e) => setDepositSource(e.target.value)}>
                        <option value="savings">Personal savings</option>
                        <option value="sale_proceeds">Proceeds from a sale</option>
                        <option value="gifted">Family gifted deposit</option>
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Home interested in</label>
                      <select
                        className={sel}
                        value={interestedPropertyId}
                        onChange={(e) => setInterestedPropertyId(e.target.value)}
                      >
                        <option value="general">General buyer register</option>
                        {(saleProperties.length ? saleProperties : activeProperties).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.address}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'buyer' && step === 2 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Buyer&apos;s property lawyer</label>
                      <input
                        className={inp}
                        value={buyerLawyer}
                        onChange={(e) => setBuyerLawyer(e.target.value)}
                        placeholder="Optional"
                      />
                    </div>
                    <label className="flex items-start gap-3 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] p-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendFundsLink}
                        onChange={(e) => setSendFundsLink(e.target.checked)}
                        className="mt-0.5 w-5 h-5 accent-[#136C9E]"
                      />
                      <span className="text-sm text-[#14385C] font-medium flex-1">
                        Send a link to upload photo ID and proof of funds
                      </span>
                      <Tip text="Buyer ID and proof of funds check." />
                    </label>
                    {interestedPropertyId !== 'general' && (
                      <div className="rounded-2xl border border-[#e2e8f0] p-4 space-y-3">
                        <label className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={alsoBookViewing}
                            onChange={(e) => setAlsoBookViewing(e.target.checked)}
                            className="w-5 h-5 accent-[#136C9E]"
                          />
                          <span className="text-sm font-semibold text-[#1e293b]">Also book a viewing</span>
                        </label>
                        {alsoBookViewing && (
                          <input
                            className={inp}
                            value={preferredViewingSlot}
                            onChange={(e) => setPreferredViewingSlot(e.target.value)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Tenant form steps are rarely used (CTA opens live page); keep CSV + continue paths. */}
                {view === 'form' && roleType === 'tenant' && step === 0 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Full name</label>
                      <input className={inp} value={tenantName} onChange={(e) => setTenantName(e.target.value)} />
                    </div>
                    <div>
                      <label className={lbl}>Email address</label>
                      <input
                        type="email"
                        className={inp}
                        value={tenantEmail}
                        onChange={(e) => setTenantEmail(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Phone number</label>
                      <input className={inp} value={tenantPhone} onChange={(e) => setTenantPhone(e.target.value)} />
                    </div>
                    <div>
                      <label className={lbl}>Tenant stage</label>
                      <select
                        className={sel}
                        value={tenantStage}
                        onChange={(e) => setTenantStage(e.target.value as typeof tenantStage)}
                      >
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
                      <select
                        className={sel}
                        value={tenantPropertyId}
                        onChange={(e) => handleRentalPropertyChange(e.target.value)}
                      >
                        {rentalProperties.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.address} (£{priceOf(p).toLocaleString()} / month)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Agreed monthly rent (£)</label>
                      <input
                        type="number"
                        className={inp}
                        value={agreedMonthlyRent}
                        onChange={(e) => setAgreedMonthlyRent(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Target move-in date</label>
                      <input
                        type="date"
                        className={inp}
                        value={moveInDate}
                        onChange={(e) => setMoveInDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Tenancy length</label>
                      <select
                        className={sel}
                        value={tenancyMonths}
                        onChange={(e) => setTenancyMonths(e.target.value)}
                      >
                        <option value="6">6 months</option>
                        <option value="12">12 months</option>
                        <option value="24">24 months</option>
                      </select>
                    </div>
                    <div>
                      <label className={lbl}>Security deposit (£)</label>
                      <input
                        type="number"
                        className={inp}
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className={lbl}>Deposit protection scheme</label>
                      <select
                        className={sel}
                        value={depositScheme}
                        onChange={(e) => setDepositScheme(e.target.value)}
                      >
                        <option value="Deposit Protection Service">Deposit Protection Service</option>
                        <option value="MyDeposits">MyDeposits</option>
                        <option value="Tenancy Deposit Scheme">Tenancy Deposit Scheme</option>
                      </select>
                    </div>
                  </div>
                )}

                {view === 'form' && roleType === 'tenant' && step === 2 && (
                  <div className="space-y-5">
                    <div>
                      <label className={lbl}>Emergency contact name and phone</label>
                      <input
                        className={inp}
                        value={emergencyContact}
                        onChange={(e) => setEmergencyContact(e.target.value)}
                        placeholder="Optional"
                      />
                    </div>
                    <label className="flex items-start gap-3 rounded-2xl bg-[#E8F3F8] border border-[#136C9E]/20 p-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sendPassportInvite}
                        onChange={(e) => setSendPassportInvite(e.target.checked)}
                        className="mt-0.5 w-5 h-5 accent-[#136C9E]"
                      />
                      <span className="text-sm text-[#14385C] font-medium">
                        Send invite to share their 5-Part Verification Passport
                      </span>
                    </label>
                  </div>
                )}

                <div className="flex gap-3 mt-8">
                  <button
                    type="button"
                    onClick={goBack}
                    className="flex-1 h-[50px] rounded-[14px] border font-semibold"
                    style={{ borderColor: '#136C9E', color: '#136C9E', fontFamily: 'Archivo,sans-serif' }}
                  >
                    Back
                  </button>
                  {/*
                    Always type="button". Swapping Continue → type=submit under the
                    same click caused an immediate create/update (ghost activation).
                  */}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      if (view === 'form' && step < 2) {
                        continueStep();
                        return;
                      }
                      void persistClient();
                    }}
                    className="flex-1 h-[50px] rounded-[14px] font-semibold text-white disabled:opacity-60"
                    style={{
                      background: view === 'form' && step < 2 ? '#136C9E' : '#DC5F12',
                      fontFamily: 'Archivo,sans-serif',
                    }}
                  >
                    {saving
                      ? 'Saving…'
                      : view === 'form' && step < 2
                        ? 'Continue'
                        : view === 'csv'
                          ? 'Import tenants'
                          : roleType === 'tenant'
                            ? 'Add tenant'
                            : roleType === 'landlord'
                              ? isEditingLandlord
                                ? 'Save changes'
                                : 'Add owner'
                              : 'Register buyer'}
                  </button>
                </div>
              </section>
            </form>
          </main>
        </>
      )}
    </div>
  );
}

export default AddAgentClientModal;
