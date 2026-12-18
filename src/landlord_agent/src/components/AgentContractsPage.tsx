import { useMemo, useState } from 'react';
import { FilePenLine } from 'lucide-react';
import type { Property } from '../App';
import { AgentEmptyPanel, AgentPageHeader } from './AgentPageHeader';

type Tab = 'unsigned' | 'signed' | 'templates';

interface ContractRow {
  id: string;
  title: string;
  address: string;
  party: string;
  status: 'unsigned' | 'signed' | 'blocked';
  note: string;
}

interface AgentContractsPageProps {
  properties: Property[];
  waitingCount?: number;
  onSendContract?: () => void;
}

const TEMPLATES = ['Standard Rental Agreement', 'Sale Agreed Summary', 'Holding Deposit Receipt'];

export function AgentContractsPage({
  properties,
  waitingCount = 0,
  onSendContract,
}: AgentContractsPageProps) {
  const [tab, setTab] = useState<Tab>('unsigned');

  // Live contracts list is not yet exposed via agents API — show empty / waiting count only.
  const contracts = useMemo<ContractRow[]>(() => {
    if (waitingCount > 0) {
      return [
        {
          id: 'waiting',
          title: 'Agreements awaiting signature',
          address: `${waitingCount} pack${waitingCount === 1 ? '' : 's'} in flight`,
          party: 'See Contracts queue',
          status: 'unsigned',
          note: 'Open Send Contract to continue e-sign.',
        },
      ];
    }
    return [];
  }, [waitingCount]);

  const unsigned = contracts.filter((c) => c.status !== 'signed');
  const signed = contracts.filter((c) => c.status === 'signed');

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'unsigned', label: 'Unsigned', count: unsigned.length },
    { id: 'signed', label: 'Signed', count: signed.length },
    { id: 'templates', label: 'Templates', count: TEMPLATES.length },
  ];

  const list = tab === 'signed' ? signed : unsigned;

  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <AgentPageHeader
        title="Contracts"
        subtitle="Send agreements here. Signed copies show on the tenant and landlord contracts pages, and in your Files."
        actions={
          <button
            type="button"
            onClick={onSendContract}
            className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
          >
            <FilePenLine className="w-4 h-4" />
            Send Contract
          </button>
        }
      />
      <div className="agent-page-inset space-y-4">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-archivo font-semibold inline-flex items-center gap-2 border ${
                tab === t.id
                  ? 'bg-[#136C9E] text-white border-[#136C9E]'
                  : 'bg-white text-[#475569] border-[#E2E8F0]'
              }`}
            >
              {t.label}
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  tab === t.id ? 'bg-white/20' : 'bg-slate-100'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {tab === 'templates' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {TEMPLATES.map((name) => (
              <div key={name} className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm">
                <div className="font-archivo font-bold text-[#1E293B]">{name}</div>
                <p className="text-xs text-[#64748B] mt-1 mb-3">Branch template</p>
                <button
                  type="button"
                  onClick={onSendContract}
                  className="min-h-[40px] px-3 rounded-xl bg-[#DC5F12] text-white text-xs font-semibold"
                >
                  Use template
                </button>
              </div>
            ))}
          </div>
        ) : list.length === 0 ? (
          <AgentEmptyPanel
            title={tab === 'signed' ? 'No signed contracts yet' : 'Nothing awaiting signature'}
            description={
              properties.length === 0
                ? 'Add properties and clients first, then send a Standard Rental Agreement or Sale Agreed Summary.'
                : 'When you send a pack for e-sign, unsigned items appear here.'
            }
            action={
              <button
                type="button"
                onClick={onSendContract}
                className="min-h-[44px] px-5 rounded-full bg-[#DC5F12] text-white font-archivo text-sm font-semibold"
              >
                Send Contract
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {list.map((c) => (
              <div
                key={c.id}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="font-archivo font-bold text-[#1E293B]">{c.title}</div>
                  <div className="text-xs text-[#64748B]">
                    {c.address} · {c.party}
                  </div>
                  <div className="text-xs mt-1 text-[#64748B]">{c.note}</div>
                </div>
                <button
                  type="button"
                  onClick={onSendContract}
                  className="min-h-[40px] px-3 rounded-xl bg-[#136C9E] text-white text-xs font-semibold h-fit"
                >
                  Send Contract
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default AgentContractsPage;
