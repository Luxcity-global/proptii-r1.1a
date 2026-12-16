import React from 'react';
import { InfoButton } from '../common/InfoButton';
import type { AgentInfoTipKey } from '../../data/agentInfoTips';

interface AgentPageHeaderProps {
  title: string;
  accent?: string;
  subtitle?: string;
  tipKey?: AgentInfoTipKey;
  badge?: string;
  /** One line naming the tenant or landlord screen that shares this record. */
  handoff?: string;
  primaryAction?: {
    label: string;
    icon?: React.ReactNode;
    onClick: () => void;
  };
  secondaryAction?: {
    label: string;
    icon?: React.ReactNode;
    onClick: () => void;
  };
}

/**
 * Matches Proptii's established `.ll-header-bar` and `TenantPageHeader` anatomy:
 * sticky crisp white top bar, Archivo title with #136C9E accent, Nunito Sans subtitle,
 * and right-aligned pill CTAs with >= 44px touch targets.
 */
export const AgentPageHeader: React.FC<AgentPageHeaderProps> = ({
  title,
  accent,
  subtitle,
  tipKey,
  badge,
  handoff,
  primaryAction,
  secondaryAction,
}) => {
  return (
    <header className="bg-white border-b border-[#E2E8F0] sticky top-[60px] md:top-0 z-20 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-archivo text-lg sm:text-xl font-bold text-[#1E293B] tracking-tight m-0">
              {title}{' '}
              {accent && <span className="text-[#136C9E]">{accent}</span>}
            </h1>
            {badge && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F3F8] text-[#136C9E] font-archivo">
                {badge}
              </span>
            )}
            {tipKey && <InfoButton tipKey={tipKey} />}
          </div>
          {subtitle && (
            <p className="font-nunito-sans text-xs sm:text-sm text-[#64748B] mt-0.5 mb-0">
              {subtitle}
            </p>
          )}
          {handoff && (
            <p className="font-nunito-sans text-xs text-[#136C9E] mt-1.5 mb-0 line-clamp-2 max-w-xl">
              {handoff}
            </p>
          )}
        </div>

        {(primaryAction || secondaryAction) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {secondaryAction && (
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="min-h-[44px] px-4 py-2 rounded-full border border-[#136C9E] bg-white hover:bg-[#E8F3F8] text-[#136C9E] font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                {secondaryAction.icon}
                {secondaryAction.label}
              </button>
            )}
            {primaryAction && (
              <button
                type="button"
                onClick={primaryAction.onClick}
                className="min-h-[44px] px-5 py-2 rounded-full bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
              >
                {primaryAction.icon}
                {primaryAction.label}
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

export default AgentPageHeader;
