import type { ReactNode } from 'react';

interface AgentPageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

/** Sticky page header matching agent-dashboard-html shells. */
export function AgentPageHeader({ title, subtitle, actions }: AgentPageHeaderProps) {
  return (
    <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
      <div className="agent-page-inset agent-page-inset--header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0">
              {title}
            </h1>
          </div>
          {subtitle ? (
            <p className="font-nunito-sans text-xs sm:text-sm text-[#64748B] mt-0.5 mb-0">{subtitle}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

export function AgentEmptyPanel({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 sm:p-12 text-center shadow-sm">
      <h2 className="font-archivo text-lg font-bold text-[#1E293B] m-0">{title}</h2>
      <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto m-0">{description}</p>
      {action ? <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function AgentComingSoonBanner({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#E8F3F8] px-4 py-3 text-sm text-[#0F567E] font-medium">
      Coming soon — {message}
    </div>
  );
}
