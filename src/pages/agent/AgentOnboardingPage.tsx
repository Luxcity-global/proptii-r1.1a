import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Home,
  PoundSterling,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { InfoButton } from '../../components/common/InfoButton';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { OperatingTrack } from '../../types/agentPortal';

const TRACK_OPTIONS: {
  id: OperatingTrack;
  title: string;
  subtitle: string;
  badges: string[];
}[] = [
  {
    id: 'rent',
    title: 'Rentals Only',
    subtitle: 'Manage lettings, 5-Part Tenant Verification Passports, safety checks, and Standard Rental Agreements.',
    badges: ['Lettings Pipeline', 'Client Money Protection'],
  },
  {
    id: 'sale',
    title: 'Property Sales Only',
    subtitle: 'Manage For Sale instructions, Buyer ID & Proof of Funds Checks, Seller Offer Approvals, and Sale Agreed Summaries.',
    badges: ['Sales Pipeline', 'Anti-Money Laundering'],
  },
  {
    id: 'both',
    title: 'Both Rentals & Property Sales',
    subtitle: 'Full dual-track Estate & Letting Agency workspace with separate pipelines, client directories, and analytics.',
    badges: ['Dual-Track Pipeline', 'Full Compliance'],
  },
];

export const AgentOnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user, loginAsMockUser } = useAuth();
  const { state, completeAgencyOnboarding } = useAgentPrototypeStore();
  const existing = state.agencyProfile;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState(existing.name || 'Bennett & Co Property');
  const [companyNumber, setCompanyNumber] = useState(existing.companyNumber || '11849203');
  const [branchCity, setBranchCity] = useState(existing.branchCity || 'Manchester');
  const [operatingTrack, setOperatingTrack] = useState<OperatingTrack>(existing.operatingTrack || 'both');

  const [redressScheme, setRedressScheme] = useState<'The Property Ombudsman' | 'Property Redress Scheme'>(
    existing.redressScheme || 'The Property Ombudsman',
  );
  const [redressNumber, setRedressNumber] = useState(existing.redressNumber || 'TPO-D48219');
  const [moneyProtectionProvider, setMoneyProtectionProvider] = useState(
    existing.moneyProtectionProvider || 'Client Money Protect (CMP-009412)',
  );
  const [amlRegistrationNumber, setAmlRegistrationNumber] = useState(
    existing.amlRegistrationNumber || 'XAML00000184920',
  );

  const [rentalManagementFeePct, setRentalManagementFeePct] = useState(
    String(existing.rentalManagementFeePct ?? 10),
  );
  const [singleAgentSaleFeePct, setSingleAgentSaleFeePct] = useState(
    String(existing.singleAgentSaleFeePct ?? 1.5),
  );
  const [multiAgentSaleFeePct, setMultiAgentSaleFeePct] = useState(
    String(existing.multiAgentSaleFeePct ?? 2.5),
  );
  const [error, setError] = useState<string | null>(null);

  const includesRent = operatingTrack === 'rent' || operatingTrack === 'both';
  const includesSale = operatingTrack === 'sale' || operatingTrack === 'both';

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!name.trim() || !branchCity.trim()) {
        setError('Please enter your agency trading name and primary branch city.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!redressNumber.trim()) {
        setError('Please enter your Consumer Redress Scheme membership number.');
        return;
      }
      if (includesRent && !moneyProtectionProvider.trim()) {
        setError('Client Money Protection details are required when managing Rentals.');
        return;
      }
      if (includesSale && !amlRegistrationNumber.trim()) {
        setError('Anti-Money Laundering Registration number is required when handling Property Sales.');
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    completeAgencyOnboarding({
      name: name.trim(),
      companyNumber: companyNumber.trim(),
      branchCity: branchCity.trim(),
      operatingTrack,
      redressScheme,
      redressNumber: redressNumber.trim(),
      moneyProtectionProvider: includesRent ? moneyProtectionProvider.trim() : undefined,
      amlRegistrationNumber: includesSale ? amlRegistrationNumber.trim() : undefined,
      rentalManagementFeePct: Number(rentalManagementFeePct) || 10,
      singleAgentSaleFeePct: Number(singleAgentSaleFeePct) || 1.5,
      multiAgentSaleFeePct: Number(multiAgentSaleFeePct) || 2.5,
    });

    const isAgent = user?.roles?.includes('agent');
    if (import.meta.env.DEV && (!isAuthenticated || !isAgent)) {
      loginAsMockUser('agent-test-001', 'agent');
    }
    navigate('/agent', { replace: true });
  };

  const sampleRentMonthlyFee = Math.round(1850 * ((Number(rentalManagementFeePct) || 0) / 100));
  const sampleSingleSaleFee = Math.round(450000 * ((Number(singleAgentSaleFeePct) || 0) / 100));
  const sampleMultiSaleFee = Math.round(450000 * ((Number(multiAgentSaleFeePct) || 0) / 100));

  return (
    <div
      className="min-h-[100dvh] bg-[#F4F6FB] text-[#1E293B] flex flex-col overflow-x-clip font-nunito-sans"
      style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
    >
      {/* Top Bar */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-2.5 min-h-[44px] text-[#14385C] no-underline">
            <img src="/images/Proptii ico.png" alt="Proptii" className="w-8 h-8 object-contain" />
            <span className="font-archivo text-lg font-bold tracking-tight">proptii</span>
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E8F3F8] text-[#136C9E]">
              Estate Agent Setup
            </span>
          </Link>
          <Link
            to="/agent"
            onClick={(e) => {
              if (import.meta.env.DEV && !isAuthenticated) {
                e.preventDefault();
                loginAsMockUser('agent-test-001', 'agent');
                navigate('/agent');
              }
            }}
            className="min-h-[44px] inline-flex items-center px-3 text-sm font-semibold text-[#136C9E] hover:underline"
          >
            Skip to Demo Workspace →
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {/* Progress Header */}
        <div className="mb-6 sm:mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-[#136C9E] mb-1.5 font-archivo">
            Step {step} of 3 · Agency Onboarding
          </p>
          <h1
            className="font-archivo font-bold text-[#14385C] leading-tight mb-2"
            style={{ fontSize: 'clamp(1.35rem, 2.5vw + 0.75rem, 2rem)' }}
          >
            Set up your Estate &amp; Letting Agency Portal
          </h1>
          <p className="text-sm sm:text-base text-[#64748B] max-w-2xl">
            Configure your operating tracks, UK consumer protection credentials, and standard fee rates. Everything uses plain English with quick help popovers.
          </p>

          {/* 3-Step Indicator */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-5">
            {[
              { n: 1 as const, label: 'Agency & Services', icon: Building2 },
              { n: 2 as const, label: 'Legal Protection', icon: ShieldCheck },
              { n: 3 as const, label: 'Standard Fee Rates', icon: PoundSterling },
            ].map(({ n, label, icon: Icon }) => {
              const active = step === n;
              const done = step > n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => n < step && setStep(n)}
                  disabled={n > step}
                  className={`min-h-[48px] flex items-center gap-2 sm:gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-white border-[#136C9E] ring-2 ring-[#136C9E]/15 text-[#14385C]'
                      : done
                        ? 'bg-[#E8F3F8] border-[#136C9E]/30 text-[#136C9E] cursor-pointer'
                        : 'bg-white/60 border-[#E2E8F0] text-[#64748B] cursor-default'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full shrink-0 inline-flex items-center justify-center text-xs font-bold font-archivo ${
                      done
                        ? 'bg-[#136C9E] text-white'
                        : active
                          ? 'bg-[#DC5F12] text-white'
                          : 'bg-slate-100 text-[#64748B]'
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold font-archivo leading-tight truncate">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-5 sm:p-8"
        >
          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800 font-medium"
            >
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-archivo text-lg font-bold text-[#1E293B] mb-1">
                  1. Your Agency &amp; Operating Track
                </h2>
                <p className="text-sm text-[#64748B]">
                  Separating agencies from private landlords keeps multi-owner properties, seller approvals, and agency fees in one dedicated workspace.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1.5">
                    Agency Trading Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Bennett & Co Property"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1.5">
                    Companies House Number
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={companyNumber}
                    onChange={(e) => setCompanyNumber(e.target.value)}
                    placeholder="e.g. 11849203"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1.5">
                    Primary Branch City *
                  </label>
                  <input
                    type="text"
                    value={branchCity}
                    onChange={(e) => setBranchCity(e.target.value)}
                    placeholder="e.g. Manchester"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-2">
                  Which services does this branch offer? *
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {TRACK_OPTIONS.map((option) => {
                    const selected = operatingTrack === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setOperatingTrack(option.id)}
                        className={`p-4 rounded-xl border text-left transition-all min-h-[128px] flex flex-col justify-between ${
                          selected
                            ? 'bg-[#E8F3F8]/60 border-[#136C9E] ring-2 ring-[#136C9E]/20'
                            : 'bg-white border-[#E2E8F0] hover:border-slate-300'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-archivo font-bold text-sm text-[#14385C]">
                              {option.title}
                            </span>
                            {selected && (
                              <CheckCircle2 className="w-4 h-4 text-[#136C9E] shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-[#64748B] leading-relaxed mb-3">
                            {option.subtitle}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {option.badges.map((badge) => (
                            <span
                              key={badge}
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-[#E2E8F0] text-[#334155]"
                            >
                              {badge}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-archivo text-lg font-bold text-[#1E293B] mb-1">
                  2. Consumer &amp; Legal Protection
                </h2>
                <p className="text-sm text-[#64748B]">
                  Fields adapt automatically based on whether you selected Rentals, Property Sales, or Both.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <label className="text-sm font-semibold text-[#1E293B]">
                      Consumer Redress Scheme *
                    </label>
                    <InfoButton tipKey="consumer_redress" />
                  </div>
                  <select
                    value={redressScheme}
                    onChange={(e) =>
                      setRedressScheme(
                        e.target.value as 'The Property Ombudsman' | 'Property Redress Scheme',
                      )
                    }
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                  >
                    <option value="The Property Ombudsman">The Property Ombudsman</option>
                    <option value="Property Redress Scheme">Property Redress Scheme</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1.5">
                    Redress Membership Number *
                  </label>
                  <input
                    type="text"
                    value={redressNumber}
                    onChange={(e) => setRedressNumber(e.target.value)}
                    placeholder="e.g. TPO-D48219"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                    required
                  />
                </div>

                {includesRent && (
                  <div className="sm:col-span-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <label className="text-sm font-semibold text-[#1E293B]">
                        Client Money Protection Provider &amp; Reference *
                      </label>
                      <InfoButton tipKey="client_money_protection" />
                    </div>
                    <input
                      type="text"
                      value={moneyProtectionProvider}
                      onChange={(e) => setMoneyProtectionProvider(e.target.value)}
                      placeholder="e.g. Client Money Protect (CMP-009412)"
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                    />
                  </div>
                )}

                {includesSale && (
                  <div className="sm:col-span-2 rounded-xl bg-amber-50/70 border border-amber-200 p-4">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <label className="text-sm font-semibold text-[#1E293B]">
                        Anti-Money Laundering Registration Number *
                      </label>
                      <InfoButton tipKey="aml_registration" />
                    </div>
                    <input
                      type="text"
                      value={amlRegistrationNumber}
                      onChange={(e) => setAmlRegistrationNumber(e.target.value)}
                      placeholder="e.g. XAML00000184920"
                      className="w-full min-h-[44px] rounded-xl border border-amber-200 bg-white px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-archivo text-lg font-bold text-[#1E293B] mb-1">
                  3. Standard Agency Fee Rates
                </h2>
                <p className="text-sm text-[#64748B]">
                  Used as smart defaults when onboarding landlords/sellers and calculating expected revenue in your Lettings &amp; Sales Pipeline.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {includesRent && (
                  <div>
                    <label className="block text-sm font-semibold text-[#1E293B] mb-1.5">
                      Rental Management Fee (%)
                    </label>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      max="30"
                      inputMode="decimal"
                      value={rentalManagementFeePct}
                      onChange={(e) => setRentalManagementFeePct(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                    />
                  </div>
                )}

                {includesSale && (
                  <>
                    <div>
                      <div className="flex items-center gap-1 mb-1.5">
                        <label className="text-sm font-semibold text-[#1E293B]">
                          Single-Agent Fee (Exclusive) (%)
                        </label>
                        <InfoButton tipKey="single_vs_multi_agency_fee" />
                      </div>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        inputMode="decimal"
                        value={singleAgentSaleFeePct}
                        onChange={(e) => setSingleAgentSaleFeePct(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#1E293B] mb-1.5">
                        Multiple-Agent Fee (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        inputMode="decimal"
                        value={multiAgentSaleFeePct}
                        onChange={(e) => setMultiAgentSaleFeePct(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3.5 text-base md:text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#136C9E]"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Live Plain-English Fee Preview */}
              <div className="rounded-xl bg-[#E8F3F8]/70 border border-[#136C9E]/20 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#136C9E] font-archivo mb-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  Live Pipeline Commission Preview
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                  {includesRent && (
                    <div className="bg-white rounded-xl border border-[#E2E8F0] p-3">
                      <span className="text-xs text-[#64748B] block">On a £1,850 / month let</span>
                      <strong className="font-archivo text-base text-[#14385C]">
                        £{sampleRentMonthlyFee.toLocaleString()} / month fee
                      </strong>
                    </div>
                  )}
                  {includesSale && (
                    <>
                      <div className="bg-white rounded-xl border border-[#E2E8F0] p-3">
                        <span className="text-xs text-[#64748B] block">Single-Agent on £450,000 sale</span>
                        <strong className="font-archivo text-base text-[#14385C]">
                          £{sampleSingleSaleFee.toLocaleString()} commission
                        </strong>
                      </div>
                      <div className="bg-white rounded-xl border border-[#E2E8F0] p-3">
                        <span className="text-xs text-[#64748B] block">Multiple-Agent on £450,000 sale</span>
                        <strong className="font-archivo text-base text-[#DC5F12]">
                          £{sampleMultiSaleFee.toLocaleString()} commission
                        </strong>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 pt-5 border-t border-[#E2E8F0] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#1E293B] hover:bg-slate-50 inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            ) : (
              <Link
                to="/"
                className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold text-[#64748B] hover:text-[#1E293B] inline-flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                Back to Home
              </Link>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#136C9E] hover:bg-[#0D4D73] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                Launch Estate Agent Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
};

export default AgentOnboardingPage;
