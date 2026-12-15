import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  useAgentPrototypeStore,
  submitApplicantOffer,
} from '../../services/agentPrototypeStore';

export function ApplicantOfferModal({
  open,
  onClose,
  initialPropertyId,
  presetAmount,
}: {
  open: boolean;
  onClose: () => void;
  initialPropertyId?: string;
  presetAmount?: number;
}) {
  const { user } = useAuth();
  const { state } = useAgentPrototypeStore();
  const [propertyId, setPropertyId] = useState(initialPropertyId || state.properties[0]?.id || '');
  const selected = state.properties.find((item) => item.id === propertyId);
  const [amount, setAmount] = useState(String(presetAmount || selected?.canonicalPrice || ''));
  const [note, setNote] = useState<string | null>(null);
  const propertiesRef = useRef(state.properties);
  propertiesRef.current = state.properties;

  useEffect(() => {
    if (!open) return;
    const list = propertiesRef.current;
    const id = initialPropertyId || list[0]?.id || '';
    setPropertyId(id);
    const home = list.find((item) => item.id === id);
    setAmount(String(presetAmount || home?.canonicalPrice || ''));
    setNote(null);
  }, [open, initialPropertyId, presetAmount]);

  if (!open) return null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = submitApplicantOffer({
      propertyId,
      amount: Number(amount) || 0,
      applicantName: user?.name || 'Applicant',
      applicantEmail: user?.email || '',
    });
    setNote(result.summary);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/40 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <form
        className="w-full max-w-lg bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4 font-nunito-sans"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
      >
        <div>
          <h2 className="font-archivo text-lg font-bold text-[#1E293B] m-0">Make an offer</h2>
          <p className="text-sm text-[#64748B] mt-1 mb-0">
            This goes to {state.agencyProfile.name}. Your agent sends it to the landlord after the check.
          </p>
        </div>
        {note ? (
          <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900">{note}</p>
        ) : (
          <>
            <label className="block text-sm font-archivo font-semibold text-[#1E293B]">
              Home
              <select
                value={propertyId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  setPropertyId(nextId);
                  const home = state.properties.find((item) => item.id === nextId);
                  if (home) setAmount(String(home.canonicalPrice));
                }}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 font-nunito-sans font-normal"
              >
                {state.properties.map((property) => (
                  <option key={property.id} value={property.id}>
                    {property.address} ({property.listingKind === 'sale' ? 'for sale' : 'to rent'})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-archivo font-semibold text-[#1E293B]">
              {selected?.listingKind === 'sale' ? 'Offer price (£)' : 'Monthly rent (£)'}
              <input
                type="number"
                min="1"
                required
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 font-nunito-sans font-normal"
              />
            </label>
          </>
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 min-h-[44px] rounded-full border border-[#E2E8F0] font-archivo font-semibold text-[#475569]">
            {note ? 'Close' : 'Cancel'}
          </button>
          {!note && (
            <button type="submit" className="flex-1 min-h-[44px] rounded-full bg-[#DC5F12] text-white font-archivo font-semibold">
              Send offer
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export function SaleDecisionActions({ offerId }: { offerId: string }) {
  const { respondToSaleOfferAsSeller } = useAgentPrototypeStore();
  const [asking, setAsking] = useState(false);
  const [amount, setAmount] = useState('');
  if (!asking) {
    return (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Ask for more
        </button>
        <button
          type="button"
          onClick={() => respondToSaleOfferAsSeller(offerId, 'accepted')}
          className="min-h-[40px] px-4 rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white text-xs font-semibold"
        >
          Accept offer
        </button>
      </div>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        respondToSaleOfferAsSeller(offerId, 'declined', Number(amount));
        setAsking(false);
      }}
    >
      <input
        type="number"
        min="1"
        required
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        placeholder="Counter amount"
        aria-label="Counter amount"
        className="min-h-[40px] w-36 rounded-xl border border-slate-300 px-3 text-sm"
      />
      <button type="submit" className="min-h-[40px] px-3 rounded-xl bg-[#DC5F12] text-white text-xs font-semibold">
        Send counter
      </button>
      <button type="button" onClick={() => setAsking(false)} className="min-h-[40px] px-3 text-xs font-semibold text-slate-600">
        Cancel
      </button>
    </form>
  );
}

export function AgentDiaryStrip() {
  const { state } = useAgentPrototypeStore();
  const rows = state.viewings.filter((item) => item.status === 'pending' || item.status === 'upcoming');
  if (!rows.length) return null;
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 mb-4">
      <p className="font-archivo text-sm font-bold text-[#1E293B] m-0">From your agent</p>
      <ul className="mt-2 space-y-1 text-sm text-[#475569]">
        {rows.map((item) => {
          const property = state.properties.find((home) => home.id === item.propertyId);
          return (
            <li key={item.id}>
              {item.status === 'pending' ? 'Awaiting confirmation' : 'Confirmed'}: {property?.address || 'Property'} · {item.requestedSlot} · {item.applicantName}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SharedContractList({ audience }: { audience: 'tenant' | 'landlord' }) {
  const { user } = useAuth();
  const { state, signAgentContract } = useAgentPrototypeStore();
  const email = user?.email?.toLowerCase() || '';
  const rows = state.contracts.filter((contract) => {
    if (audience === 'landlord') return contract.recipientRole === 'landlord' || contract.recipientRole === 'seller';
    return contract.recipientRole === 'tenant' || (email && contract.recipientEmail.toLowerCase() === email);
  });
  if (!rows.length) return null;
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-4 mb-4 font-nunito-sans">
      <p className="font-archivo text-sm font-bold text-[#1E293B] m-0">Agreements from your agent</p>
      <ul className="mt-3 space-y-2">
        {rows.map((contract) => {
          const property = state.properties.find((item) => item.id === contract.propertyId);
          return (
            <li key={contract.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                <strong className="font-archivo text-[#1E293B]">{contract.title}</strong>
                <span className="block text-[#64748B]">{property?.address} · {contract.status === 'signed' ? 'Signed' : contract.status === 'blocked' ? 'Blocked' : 'Waiting for a signature'}</span>
              </span>
              {contract.status === 'waiting' && (
                <button
                  type="button"
                  onClick={() => signAgentContract(contract.id)}
                  className="min-h-[40px] px-4 rounded-full bg-[#DC5F12] text-white font-archivo text-xs font-semibold"
                >
                  Sign
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function PassportStatusStrip() {
  const { state } = useAgentPrototypeStore();
  if (!state.passportInvites.length) return null;
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 mb-4">
      <p className="font-archivo text-sm font-bold text-[#1E293B] m-0">Passport status from the agent</p>
      <ul className="mt-2 space-y-1 text-sm text-[#475569]">
        {state.passportInvites.map((invite) => (
          <li key={invite.id}>
            {invite.tenantName}: {invite.status === 'shared' ? 'Passport shared' : 'Waiting for the passport'}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ApplicantOfferUpdates() {
  const { user } = useAuth();
  const { state } = useAgentPrototypeStore();
  const email = user?.email?.toLowerCase() || '';
  const updates = (state.offerUpdates || []).filter((item) => item.applicantEmail && item.applicantEmail === email).slice(0, 3);
  if (!updates.length) return null;
  return (
    <div className="rounded-2xl border border-[#BFDBFE] bg-[#E8F3F8] px-4 py-3 mb-3">
      {updates.map((item) => (
        <p key={item.id} className="text-sm text-[#0F3A5C] m-0 mb-1 last:mb-0">{item.text}</p>
      ))}
    </div>
  );
}
