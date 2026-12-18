import { useState } from 'react';
import { AgentEmptyPanel, AgentPageHeader } from './AgentPageHeader';

type Category = 'external' | 'tenants' | 'owners';

interface AgentMessagesPageProps {
  onOpenInbox?: () => void;
}

const CATS: { id: Category; label: string }[] = [
  { id: 'external', label: 'External Contacts (Lawyers & Trades)' },
  { id: 'tenants', label: 'Tenants & Buyers' },
  { id: 'owners', label: 'Landlords & Sellers' },
];

/**
 * HTML-matched Messages shell. Live threads use the shared messaging inbox when available;
 * until category-scoped agent threads exist, show an empty state per category.
 */
export function AgentMessagesPage({ onOpenInbox }: AgentMessagesPageProps) {
  const [category, setCategory] = useState<Category>('external');

  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <AgentPageHeader
        title="Messages"
        subtitle="A reply here appears in the other person's Messages."
      />
      <div className="agent-page-inset space-y-4">
        <div className="inline-flex flex-wrap bg-white rounded-2xl border border-[#E2E8F0] p-1.5 gap-1.5 shadow-sm">
          {CATS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-archivo font-semibold ${
                category === c.id ? 'bg-[#136C9E] text-white' : 'text-[#475569] hover:bg-slate-100'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
          <div className="bg-white rounded-2xl border border-dashed border-[#E2E8F0] p-6 text-center text-sm text-[#64748B] shadow-sm">
            No threads in this category.
          </div>
          <AgentEmptyPanel
            title="No conversation selected"
            description="Agency message threads with lawyers, trades, tenants, and landlord clients will appear here."
            action={
              onOpenInbox ? (
                <button
                  type="button"
                  onClick={onOpenInbox}
                  className="min-h-[44px] px-5 rounded-full border border-[#136C9E] text-[#136C9E] font-archivo text-sm font-semibold hover:bg-[#E8F3F8]"
                >
                  Open shared inbox
                </button>
              ) : null
            }
          />
        </div>
      </div>
    </div>
  );
}

export default AgentMessagesPage;
