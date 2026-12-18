import { ComingSoonPanel } from './ComingSoonPanel';

/** HTML-styled Coming soon shells for agent screens outside the NOW live set. */

export function AgentPipelinePageShell({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Sales Pipeline"
      subtitle="Track instructions from valuation through to exchange."
      description="Pipeline stages will connect to sales instructions when the agents sales API is available. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}

export function AgentOffersPageShell({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Offers & Sales"
      subtitle="Review and respond to offers on your sales listings."
      description="Offer negotiation will use the agents offers API when it ships. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}

export function AgentReferencingPageShell({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Referencing"
      subtitle="Tenant and guarantor checks for your lettings applicants."
      description="Referencing status will sync from the referencing provider API. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}

export function AgentAnalyticsPageShell({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Analytics"
      subtitle="Branch performance across lettings and sales."
      description="Full analytics charts need dedicated reporting endpoints. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}

export function AgentFilesComingSoon({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Files"
      subtitle="Agency document vault and property packs."
      description="The agent Files workspace is coming soon. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}

export function AgentContractsComingSoon({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Contracts"
      subtitle="Agency agreements and tenancy paperwork."
      description="Agent contract workflows are coming soon. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}

export function AgentMessagesComingSoon({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Messages"
      subtitle="Inbox for landlords, tenants, and buyers."
      description="Agent messaging is coming soon. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}

export function AgentSettingsComingSoon({ onBack }: { onBack?: () => void }) {
  return (
    <ComingSoonPanel
      title="Settings"
      subtitle="Agency profile, branding, and preferences."
      description="Full agent settings are coming soon. Live today: Dashboard, Properties, Clients, and Viewings."
      onBack={onBack}
    />
  );
}
