import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, Link2, X } from 'lucide-react';
import { INFO_TIPS, type AgentInfoTipKey } from '../../data/agentInfoTips';

interface InfoButtonProps {
  tipKey: AgentInfoTipKey;
  label?: string;
  className?: string;
}

/**
 * Mobile-friendly contextual help trigger:
 * - Minimum 44x44px tap/click target (never hover-only).
 * - Desktop (>=768px): viewport-clamped floating popover (<= 340px).
 * - Mobile (<768px): docked bottom sheet with Connected in Proptii callout and Got it CTA.
 */
export const InfoButton: React.FC<InfoButtonProps> = ({
  tipKey,
  label,
  className = '',
}) => {
  const tip = INFO_TIPS[tipKey];
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const headingId = useId();

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      if (!triggerRef.current || window.innerWidth < 768) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const width = Math.min(340, window.innerWidth - 24);
      const estimatedHeight = 210;
      const left = Math.max(
        12,
        Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12),
      );
      const showAbove = rect.bottom + estimatedHeight + 16 > window.innerHeight && rect.top > estimatedHeight;
      const top = showAbove
        ? Math.max(12, rect.top - estimatedHeight - 8)
        : Math.min(rect.bottom + 8, window.innerHeight - estimatedHeight - 12);
      setCoords({ top, left });
    };

    updatePosition();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  if (!tip) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={label || `More information about ${tip.title}`}
        aria-expanded={open}
        className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] -m-2.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#136C9E] ${className}`}
      >
        <span className="w-5 h-5 rounded-full bg-[#E8F3F8] border border-[#136C9E]/25 text-[#136C9E] inline-flex items-center justify-center hover:bg-[#136C9E] hover:text-white transition-colors">
          <Info className="w-3 h-3" aria-hidden="true" />
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          isMobile ? (
            <div
              className="fixed inset-0 z-[1300] flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-labelledby={headingId}
            >
              <div
                ref={popoverRef}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-t-2xl bg-white border-t border-[#E2E8F0] p-5 shadow-2xl"
                style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-4" aria-hidden="true" />
                <div className="flex items-start justify-between gap-3 mb-2">
                  <h4 id={headingId} className="font-archivo text-base font-bold text-[#1E293B] m-0">
                    {tip.title}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close help"
                    className="min-w-[44px] min-h-[44px] -m-2 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="font-nunito-sans text-sm leading-relaxed text-[#334155] mb-3">
                  {tip.body}
                </p>
                {tip.connectedInProptii && (
                  <div className="rounded-xl bg-[#E8F3F8] border border-[#136C9E]/20 p-3 mb-4 flex items-start gap-2.5">
                    <Link2 className="w-4 h-4 text-[#136C9E] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="text-xs leading-relaxed text-[#14385C]">
                      <strong className="font-archivo block text-[11px] uppercase tracking-wider text-[#136C9E] mb-0.5">
                        Connected in Proptii
                      </strong>
                      {tip.connectedInProptii}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-full min-h-[44px] rounded-xl bg-[#136C9E] text-white font-archivo text-sm font-semibold hover:bg-[#0D4D73] transition-colors"
                >
                  Got it
                </button>
              </div>
            </div>
          ) : (
            <div
              ref={popoverRef}
              role="dialog"
              aria-labelledby={headingId}
              className="fixed z-[1300] w-[340px] max-w-[calc(100vw-24px)] rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-4"
              style={{ top: coords.top, left: coords.left }}
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <h4 id={headingId} className="font-archivo text-sm font-bold text-[#1E293B] m-0">
                  {tip.title}
                </h4>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close help"
                  className="min-w-[28px] min-h-[28px] -mr-1 -mt-1 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="font-nunito-sans text-[13px] leading-relaxed text-[#475569] mb-2.5">
                {tip.body}
              </p>
              {tip.connectedInProptii && (
                <div className="rounded-xl bg-[#E8F3F8] border border-[#136C9E]/20 p-2.5 flex items-start gap-2">
                  <Link2 className="w-3.5 h-3.5 text-[#136C9E] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-[11.5px] leading-snug text-[#14385C]">
                    <span className="font-archivo font-bold text-[#136C9E]">Connected in Proptii: </span>
                    {tip.connectedInProptii}
                  </div>
                </div>
              )}
            </div>
          ),
          document.body,
        )}
    </>
  );
};

export default InfoButton;
