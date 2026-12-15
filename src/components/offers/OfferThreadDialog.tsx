import React, { useState } from 'react';
import { X } from 'lucide-react';
import { postOfferThreadMessage, useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { OfferThread } from '../../types/agentPortal';

export type OfferMessageViewer = 'applicant' | 'agent' | 'landlord';

export function offerHasUnread(threads: OfferThread[] | undefined, offerId: string, viewer: OfferMessageViewer) {
  return (threads || []).some((thread) => {
    if (thread.offerId !== offerId) return false;
    if (viewer === 'applicant' && thread.channel !== 'applicant') return false;
    if (viewer === 'landlord' && thread.channel !== 'landlord') return false;
    const last = thread.messages[thread.messages.length - 1];
    if (!last) return false;
    return viewer === 'agent' ? last.senderRole !== 'agent' : last.senderRole === 'agent';
  });
}

export function OfferThreadDialog({
  viewer,
  senderName,
  offerId,
  offerKind,
  propertyAddress,
  onClose,
}: {
  viewer: OfferMessageViewer;
  senderName: string;
  offerId: string;
  offerKind: 'sale' | 'rent';
  propertyAddress: string;
  onClose: () => void;
}) {
  const { state } = useAgentPrototypeStore();
  const [channel, setChannel] = useState<'applicant' | 'landlord'>(viewer === 'landlord' ? 'landlord' : 'applicant');
  const [draft, setDraft] = useState('');
  const activeChannel = viewer === 'agent' ? channel : viewer === 'landlord' ? 'landlord' : 'applicant';
  const thread = (state.offerThreads || []).find(
    (item) => item.offerId === offerId && item.channel === activeChannel && item.offerKind === offerKind,
  );
  const note = viewer === 'agent'
    ? 'These are two separate conversations. The applicant and the landlord do not see each other.'
    : viewer === 'applicant'
      ? 'This conversation is only with your agent. The landlord is not on it.'
      : 'This conversation is only with your agent, about this offer. The applicant is not on it.';

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    postOfferThreadMessage({
      offerId,
      offerKind,
      channel: activeChannel,
      senderRole: viewer,
      senderName,
      text: draft,
      propertyAddress,
    });
    setDraft('');
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-900/40 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] flex flex-col max-h-[80vh] font-nunito-sans"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label="Offer messages"
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <h2 className="font-archivo text-base font-bold text-[#1E293B] m-0">Message about this offer</h2>
            <p className="text-xs text-[#64748B] mt-1 mb-0">{propertyAddress}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full text-[#64748B]">
            <X className="w-4 h-4 mx-auto" />
          </button>
        </div>
        <p className="px-4 pt-3 text-xs text-[#475569] m-0">{note}</p>
        {viewer === 'agent' && (
          <div className="px-4 pt-3 flex gap-2">
            {(['applicant', 'landlord'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setChannel(id)}
                className={`h-9 px-3 rounded-full text-xs font-archivo font-semibold ${activeChannel === id ? 'bg-[#136C9E] text-white' : 'border border-[#E2E8F0] text-[#334155]'}`}
              >
                {id === 'applicant' ? 'Applicant' : 'Landlord'}
              </button>
            ))}
          </div>
        )}
        <div className="px-4 py-3 space-y-2 overflow-y-auto flex-1 min-h-[140px]">
          {(thread?.messages || []).length === 0 && (
            <p className="text-sm text-[#94A3B8] m-0">No messages yet.</p>
          )}
          {(thread?.messages || []).map((message) => {
            const mine = message.senderRole === viewer;
            return (
              <div key={message.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? 'ml-auto bg-[#E8F3F8] text-[#0F3A5C]' : 'bg-[#F8FAFC] text-[#1E293B]'}`}>
                <div className="text-[11px] font-archivo font-semibold text-[#64748B] mb-0.5">{message.senderName}</div>
                {message.text}
              </div>
            );
          })}
        </div>
        <form className="p-3 border-t border-[#E2E8F0] flex gap-2" onSubmit={send}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={viewer === 'agent' ? (activeChannel === 'landlord' ? 'Message the landlord' : 'Message the applicant') : 'Message your agent'}
            className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-sm"
            aria-label="Message"
          />
          <button type="submit" className="min-h-[44px] px-4 rounded-full bg-[#136C9E] text-white font-archivo text-sm font-semibold">
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
