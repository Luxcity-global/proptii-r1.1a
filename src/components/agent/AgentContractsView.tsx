import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSignature,
  FolderOpen,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { AgentContractRecord } from '../../types/agentPortal';
import type { AgentNavScreen } from './AgentPortalLayout';

interface AgentContractsViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
}

export const AgentContractsView: React.FC<AgentContractsViewProps> = ({ onNavigate }) => {
  const { state, dispatchAgentContract, signAgentContract } = useAgentPrototypeStore();
  const [tab, setTab] = useState<'all' | 'waiting' | 'signed'>('all');
  const [isSendOpen, setIsSendOpen] = useState(false);
  const [templateType, setTemplateType] = useState<AgentContractRecord['templateType']>(
    'Standard Rental Agreement',
  );
  const [propertyId, setPropertyId] = useState(
    () => state.properties.find((p) => p.id === 'prop-elmwood-29')?.id || state.properties[0]?.id || '',
  );
  const [recipientName, setRecipientName] = useState('Chloe Bennett-Patel');
  const [recipientEmail, setRecipientEmail] = useState('chloe.bp@example.com');
  const [gateError, setGateError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const propertyMap = useMemo(
    () => new Map(state.properties.map((p) => [p.id, p])),
    [state.properties],
  );

  const visibleContracts = state.contracts.filter((c) =>
    tab === 'all' ? true : c.status === tab,
  );

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    const res = dispatchAgentContract({
      templateType,
      propertyId,
      recipientName,
      recipientEmail,
      recipientRole:
        templateType === 'Standard Rental Agreement'
          ? 'tenant'
          : templateType === 'Sale Agreed Summary'
            ? 'lawyers'
            : 'landlord',
    });
    if (res.blocked) {
      setGateError(res.reason || 'Blocked by Safety Certificate Gate.');
      return;
    }
    setToast(`Dispatched ${templateType} to ${recipientName}.`);
    setIsSendOpen(false);
  };

  return (
    <div className="w-full">
      <AgentPageHeader
        title="Contracts &"
        accent="Safety Gate"
        subtitle="Reusable plain-English templates gated on valid Annual Gas Safety Checks and Electrical Safety Reports."
        tipKey="safety_certificate_gate"
        primaryAction={{
          label: 'Send Agreement',
          icon: <Plus className="w-4 h-4" />,
          onClick: () => {
            setGateError(null);
            setIsSendOpen(true);
          },
        }}
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {toast && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg hover:bg-emerald-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="inline-flex bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
          {[
            { id: 'all' as const, label: `All (${state.contracts.length})` },
            { id: 'waiting' as const, label: `Waiting Signature (${state.contracts.filter((c) => c.status === 'waiting').length})` },
            { id: 'signed' as const, label: `Signed & Filed (${state.contracts.filter((c) => c.status === 'signed').length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold ${
                tab === t.id ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visibleContracts.map((c) => {
            const prop = propertyMap.get(c.propertyId);
            return (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#E8F3F8] text-[#136C9E] inline-flex items-center justify-center shrink-0">
                    <FileSignature className="w-5 h-5" />
                  </span>
                  <div>
                    <div className="font-archivo text-sm sm:text-base font-bold text-[#1E293B]">
                      {c.title}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {c.templateType} · {prop?.address || 'Property'} · To: {c.recipientName} ({c.recipientEmail})
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {c.status === 'waiting' ? (
                    <button
                      type="button"
                      onClick={() => {
                        signAgentContract(c.id);
                        setToast(`Marked ${c.title} signed and auto-filed into Property Files.`);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#136C9E] hover:bg-[#0D4D73] text-white font-archivo text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Simulate Sign &amp; File to Vault
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('files')}
                      className="min-h-[40px] px-3 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Signed &amp; Filed
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Send Agreement Modal with Safety Certificate Gate */}
      {isSendOpen && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
          onClick={() => setIsSendOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Send Agreement"
        >
          <form
            onSubmit={handleDispatch}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-archivo text-lg font-bold text-[#14385C]">Send Agreement</h2>
              <button
                type="button"
                onClick={() => setIsSendOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {gateError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-900 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{gateError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsSendOpen(false);
                    onNavigate('files');
                  }}
                  className="min-h-[38px] px-3 rounded-lg bg-rose-700 text-white font-semibold"
                >
                  Upload Renewal in Property Files →
                </button>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">Template *</label>
              <select
                value={templateType}
                onChange={(e) => {
                  setGateError(null);
                  setTemplateType(e.target.value as AgentContractRecord['templateType']);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm"
              >
                <option value="Standard Rental Agreement">Standard Rental Agreement</option>
                <option value="Landlord Management Agreement">Landlord Management Agreement</option>
                <option value="Seller Agency Agreement">Seller Agency Agreement</option>
                <option value="Sale Agreed Summary">Sale Agreed Summary</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">Property *</label>
              <select
                value={propertyId}
                onChange={(e) => {
                  setGateError(null);
                  setPropertyId(e.target.value);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm"
              >
                {state.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.address}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">Recipient Name *</label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  required
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">Recipient Email *</label>
                <input
                  type="email"
                  inputMode="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  required
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsSendOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                Check Safety &amp; Send
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AgentContractsView;
