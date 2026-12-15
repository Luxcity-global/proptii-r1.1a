import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Clock,
  FileText,
  FolderOpen,
  Search,
  Send,
  X,
} from 'lucide-react';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { AgentContractRecord } from '../../types/agentPortal';
import type { AgentNavScreen } from './AgentPortalLayout';
import { AgentPageHeader } from './AgentPageHeader';
import '../../landlord_agent/src/styles/contractsPage.css';
import './agentPageShell.css';

interface AgentContractsViewProps {
  onNavigate: (screen: AgentNavScreen) => void;
}

type ContractFilter = 'all' | 'waiting' | 'signed' | 'blocked';

const AVATAR_TONES = ['blue', 'teal', 'violet', 'amber', 'rose'];

function initials(name: string) {
  const parts = name.split(' ').filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'C';
}

function statusChip(status: AgentContractRecord['status']) {
  if (status === 'signed') return { key: 'signed', label: 'Signed & Active' };
  if (status === 'blocked') return { key: 'expiring', label: 'Safety blocked' };
  return { key: 'pending', label: 'Pending Signature' };
}

export const AgentContractsView: React.FC<AgentContractsViewProps> = ({ onNavigate }) => {
  const { state, dispatchAgentContract, signAgentContract } = useAgentPrototypeStore();
  const [filter, setFilter] = useState<ContractFilter>('all');
  const [search, setSearch] = useState('');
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
    () => new Map(state.properties.map((property) => [property.id, property])),
    [state.properties],
  );

  const waiting = state.contracts.filter((contract) => contract.status === 'waiting');
  const signed = state.contracts.filter((contract) => contract.status === 'signed');
  const blocked = state.contracts.filter((contract) => contract.status === 'blocked');

  const visibleContracts = state.contracts.filter((contract) => {
    if (filter !== 'all' && contract.status !== filter) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    const property = propertyMap.get(contract.propertyId);
    return (
      contract.title.toLowerCase().includes(query) ||
      contract.recipientName.toLowerCase().includes(query) ||
      contract.recipientEmail.toLowerCase().includes(query) ||
      (property?.address || '').toLowerCase().includes(query)
    );
  });

  const handleDispatch = (event: React.FormEvent) => {
    event.preventDefault();
    setGateError(null);
    const result = dispatchAgentContract({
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
    if (result.blocked) {
      setGateError(result.reason || 'Blocked by the safety certificate gate.');
      return;
    }
    setToast(`Sent ${templateType} to ${recipientName}.`);
    setIsSendOpen(false);
  };

  const tabs: { id: ContractFilter; label: string; count: number; icon: React.ReactNode }[] = [
    { id: 'waiting', label: 'Unsigned', count: waiting.length, icon: <Clock size={16} /> },
    { id: 'signed', label: 'Signed', count: signed.length, icon: <CheckCircle size={16} /> },
    { id: 'blocked', label: 'Blocked', count: blocked.length, icon: <AlertCircle size={16} /> },
    { id: 'all', label: 'All', count: state.contracts.length, icon: null },
  ];

  return (
    <div className="w-full font-nunito-sans">
      <AgentPageHeader
        title="Contracts"
        subtitle="Send agreements here. Signed copies show on the tenant and landlord contracts pages, and in your Files."
        primaryAction={{
          label: 'Send Contract',
          icon: <Send className="w-4 h-4" />,
          onClick: () => { setGateError(null); setIsSendOpen(true); },
        }}
      />
      <div className="ll-ct agent-page-shell">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="ll-ct-body">
        {toast && (
          <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center justify-between gap-3">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss"><X size={14} /></button>
          </div>
        )}

        <div className="ll-ct-subtabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`ll-ct-subtab${filter === tab.id ? ' active' : ''}`}
              onClick={() => setFilter(tab.id)}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span className="ll-ct-subtab-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <section className="ll-ct-kpi-grid">
          <button type="button" className="ll-ct-kpi" onClick={() => setFilter('all')}>
            <div className="ll-ct-kpi-icon blue"><FileText size={22} /></div>
            <div>
              <div className="ll-ct-kpi-label">All agreements</div>
              <div className="ll-ct-kpi-value">{state.contracts.length}</div>
              <div className="ll-ct-kpi-sub">Rentals, owners, and sales</div>
            </div>
          </button>
          <button type="button" className="ll-ct-kpi pending" onClick={() => setFilter('waiting')}>
            <div className="ll-ct-kpi-icon amber"><Clock size={22} /></div>
            <div>
              <div className="ll-ct-kpi-label">Pending Signature</div>
              <div className="ll-ct-kpi-value amber">{waiting.length}</div>
              <div className="ll-ct-kpi-sub">Awaiting a signature</div>
            </div>
          </button>
          <button type="button" className="ll-ct-kpi signed" onClick={() => setFilter('signed')}>
            <div className="ll-ct-kpi-icon emerald"><CheckCircle size={22} /></div>
            <div>
              <div className="ll-ct-kpi-label">Signed & Active</div>
              <div className="ll-ct-kpi-value emerald">{signed.length}</div>
              <div className="ll-ct-kpi-sub">Filed in Property Files</div>
            </div>
          </button>
          <button type="button" className="ll-ct-kpi expiring" onClick={() => setFilter('blocked')}>
            <div className="ll-ct-kpi-icon rose"><AlertCircle size={22} /></div>
            <div>
              <div className="ll-ct-kpi-label">Safety blocked</div>
              <div className="ll-ct-kpi-value rose">{blocked.length}</div>
              <div className="ll-ct-kpi-sub">Certificate gate stopped send</div>
            </div>
          </button>
        </section>

        <div className="ll-ct-filters">
          <div className="ll-ct-filters-row">
            <div className="ll-ct-search">
              <Search size={16} />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by recipient, property, or title..."
                aria-label="Search contracts"
              />
            </div>
          </div>
        </div>

        <div className="ll-ct-table-wrap">
          <div className="ll-ct-table-scroll">
            <table className="ll-ct-table">
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Property</th>
                  <th>Contract Title</th>
                  <th>Status</th>
                  <th>Sent</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleContracts.length === 0 ? (
                  <tr className="ll-ct-empty-row">
                    <td colSpan={6}>
                      <div className="ll-ct-empty">
                        <div className="ll-ct-empty-icon"><FileText size={28} /></div>
                        <h4>No contracts found</h4>
                        <p>{search ? 'Nothing matches this search.' : 'Send a contract to start tracking agreements here.'}</p>
                        <button type="button" onClick={() => setIsSendOpen(true)}>Send Contract</button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleContracts.map((contract) => {
                    const property = propertyMap.get(contract.propertyId);
                    const chip = statusChip(contract.status);
                    const sent = new Date(contract.createdAt);
                    const sentLabel = Number.isNaN(sent.getTime())
                      ? 'Today'
                      : sent.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
                    return (
                      <tr key={contract.id}>
                        <td>
                          <div className="ll-ct-tenant">
                            <div className={`ll-ct-avatar ${AVATAR_TONES[contract.recipientName.length % AVATAR_TONES.length]}`}>
                              {initials(contract.recipientName)}
                            </div>
                            <div>
                              <div className="ll-ct-tenant-name">{contract.recipientName}</div>
                              <div className="ll-ct-muted">{contract.recipientEmail}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="ll-ct-prop">{property?.address.split(',')[0] || 'Property'}</div>
                          <div className="ll-ct-muted">{property?.city || contract.templateType}</div>
                        </td>
                        <td><span title={contract.title}>{contract.title}</span></td>
                        <td>
                          <span className={`ll-ct-status is-${chip.key}`}>
                            <span className="dot" aria-hidden />
                            {chip.label}
                          </span>
                        </td>
                        <td>{sentLabel}</td>
                        <td className="right">
                          {contract.status === 'waiting' ? (
                            <button
                              type="button"
                              className="ll-ct-btn-send"
                              onClick={() => {
                                signAgentContract(contract.id);
                                setToast(`Marked ${contract.title} signed and filed in Property Files.`);
                              }}
                            >
                              <CheckCircle size={14} /> Mark signed
                            </button>
                          ) : (
                            <button type="button" className="ll-ct-action" onClick={() => onNavigate('files')} title="Open files">
                              <FolderOpen size={16} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {isSendOpen && (
        <div
          className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
          onClick={() => setIsSendOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Send Contract"
        >
          <form
            onSubmit={handleDispatch}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 space-y-4 font-nunito-sans"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-archivo text-lg font-bold text-[#0F172A]">Send Contract</h2>
              <button type="button" onClick={() => setIsSendOpen(false)} aria-label="Close" className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full text-[#64748B]">
                <X className="w-5 h-5" />
              </button>
            </div>
            {gateError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-900 space-y-2">
                <div className="flex items-start gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{gateError}</span>
                </div>
                <button type="button" onClick={() => { setIsSendOpen(false); onNavigate('files'); }} className="min-h-[38px] px-3 rounded-lg bg-rose-700 text-white font-archivo font-semibold">
                  Upload renewal in Property Files
                </button>
              </div>
            )}
            <label className="block">
              <span className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">Template</span>
              <select value={templateType} onChange={(event) => { setGateError(null); setTemplateType(event.target.value as AgentContractRecord['templateType']); }} className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm font-nunito-sans">
                <option value="Standard Rental Agreement">Standard Rental Agreement</option>
                <option value="Landlord Management Agreement">Landlord Management Agreement</option>
                <option value="Seller Agency Agreement">Seller Agency Agreement</option>
                <option value="Sale Agreed Summary">Sale Agreed Summary</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">Property</span>
              <select value={propertyId} onChange={(event) => { setGateError(null); setPropertyId(event.target.value); }} className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm font-nunito-sans">
                {state.properties.map((property) => (
                  <option key={property.id} value={property.id}>{property.address}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">Recipient name</span>
                <input type="text" required value={recipientName} onChange={(event) => setRecipientName(event.target.value)} className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-sm font-nunito-sans" />
              </label>
              <label className="block">
                <span className="block text-sm font-archivo font-semibold text-[#1E293B] mb-1">Recipient email</span>
                <input type="email" required value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-sm font-nunito-sans" />
              </label>
            </div>
            <div className="flex gap-2.5 pt-2">
              <button type="button" onClick={() => setIsSendOpen(false)} className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-archivo font-semibold text-[#475569]">Cancel</button>
              <button type="submit" className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] text-white font-archivo text-sm font-semibold inline-flex items-center justify-center gap-2">
                <Send className="w-4 h-4" /> Check safety and send
              </button>
            </div>
          </form>
        </div>
      )}
        </div>
      </div>
    </div>
  );
};

export default AgentContractsView;
