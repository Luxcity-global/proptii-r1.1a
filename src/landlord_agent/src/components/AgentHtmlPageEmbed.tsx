import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type AgentHtmlScreen =
  | 'dashboard'
  | 'pipeline'
  | 'properties'
  | 'documents'
  | 'viewings'
  | 'contracts'
  | 'offers'
  | 'clients'
  | 'referencing'
  | 'messages'
  | 'insights'
  | 'settings';

/** Maps agent portal screens → static HTML page filenames (agent-dashboard-html). */
export const AGENT_HTML_PAGES: Record<AgentHtmlScreen, string> = {
  dashboard: '01-dashboard.html',
  pipeline: '02-pipeline.html',
  properties: '03-properties.html',
  documents: '04-files.html',
  viewings: '05-viewings.html',
  contracts: '06-contracts.html',
  offers: '07-offers.html',
  clients: '08-clients.html',
  referencing: '09-referencing.html',
  messages: '10-messages.html',
  insights: '11-analytics.html',
  settings: '12-settings.html',
};

const VALID_SCREENS = new Set<string>(Object.keys(AGENT_HTML_PAGES));

interface AgentHtmlPageEmbedProps {
  screen: AgentHtmlScreen;
  onNavigate: (screen: AgentHtmlScreen) => void;
}

/**
 * Renders the matching agent-dashboard-html page inside an iframe so the UI
 * matches the HTML export exactly. Sidebar stays in React (MainLayout); the
 * HTML sidebar is hidden via embed.js.
 */
export function AgentHtmlPageEmbed({ screen, onNavigate }: AgentHtmlPageEmbedProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(900);

  const src = useMemo(() => {
    const page = AGENT_HTML_PAGES[screen];
    // Unified SPA serves this pack from root public/; legacy landlord build also
    // copies it under BASE_URL when present.
    const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
    if (base === '/' || base === '') {
      return `/agent-dashboard-html/${page}?embed=1`;
    }
    return `${base}agent-dashboard-html/${page}?embed=1`;
  }, [screen]);

  const onMessage = useCallback(
    (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'agent-html-height' && typeof data.height === 'number') {
        const next = Math.max(640, Math.ceil(data.height));
        setHeight((prev) => (Math.abs(prev - next) > 8 ? next : prev));
        return;
      }
      if (data.type === 'agent-html-nav' && typeof data.screen === 'string') {
        if (VALID_SCREENS.has(data.screen)) {
          onNavigate(data.screen as AgentHtmlScreen);
        }
      }
    },
    [onNavigate],
  );

  useEffect(() => {
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onMessage]);

  useEffect(() => {
    setHeight(900);
  }, [screen]);

  return (
    <div className="agent-html-embed w-full" style={{ background: '#F4F6FB', minHeight: '100%' }}>
      <iframe
        ref={iframeRef}
        key={screen}
        title={`Agent ${screen}`}
        src={src}
        className="w-full border-0 block"
        style={{ height, minHeight: 'calc(100dvh - 0px)', background: '#F4F6FB' }}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
      />
    </div>
  );
}

export default AgentHtmlPageEmbed;
