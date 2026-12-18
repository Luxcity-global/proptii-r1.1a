import { Clock3, ArrowLeft } from 'lucide-react';
import { AgentPageHeader } from './AgentPageHeader';
import '../styles/agentPageShell.css';

interface ComingSoonPanelProps {
  title: string;
  subtitle?: string;
  description?: string;
  onBack?: () => void;
}

const LIVE_AREAS = 'Dashboard, Properties, Clients, and Viewings';

/**
 * Agent fence for screens not live in the NOW sprint.
 * Shows a blurred page chrome underneath with Coming soon on top.
 */
export function ComingSoonPanel({
  title,
  subtitle = 'This area is not live for agents yet.',
  description = `Coming soon. Live today: ${LIVE_AREAS}.`,
  onBack,
}: ComingSoonPanelProps) {
  return (
    <div className="w-full font-nunito-sans bg-[#F4F6FB] min-h-full">
      <AgentPageHeader title={title} subtitle={subtitle} />
      <div className="agent-page-inset relative min-h-[min(70vh,640px)] py-6">
        {/* Blurred placeholder chrome */}
        <div
          className="pointer-events-none select-none blur-[6px] opacity-55"
          aria-hidden="true"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl border border-[#E2E8F0] bg-white shadow-sm"
              />
            ))}
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
            <div className="h-12 border-b border-[#E2E8F0] bg-[#F8FAFC]" />
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-14 border-b border-[#E2E8F0] last:border-b-0 flex items-center px-4 gap-3"
              >
                <div className="h-3 w-28 rounded bg-[#E2E8F0]" />
                <div className="h-3 w-40 rounded bg-[#F1F5F9]" />
                <div className="ml-auto h-3 w-16 rounded bg-[#E2E8F0]" />
              </div>
            ))}
          </div>
        </div>

        {/* Frosted overlay + Coming soon */}
        <div className="absolute inset-0 flex items-center justify-center px-4 bg-[#F4F6FB]/55 backdrop-blur-[3px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white/95 p-6 sm:p-8 shadow-[0_20px_45px_-12px_rgba(19,108,158,0.18)] text-center">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E8F3F8] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#136C9E] font-archivo">
              <Clock3 className="w-3.5 h-3.5" aria-hidden />
              Coming soon
            </div>
            <h2 className="mt-4 font-archivo text-xl sm:text-2xl font-bold text-[#1E293B] tracking-tight m-0">
              {title}
            </h2>
            <p className="mt-3 text-sm text-[#64748B] leading-relaxed m-0">{description}</p>
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="mt-6 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border border-[#136C9E] text-[#136C9E] font-archivo text-sm font-semibold hover:bg-[#E8F3F8] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden />
                Back to Dashboard
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ComingSoonPanel;
