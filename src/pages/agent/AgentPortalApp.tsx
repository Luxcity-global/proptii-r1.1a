import React, { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import { AgentPortalLayout, type AgentNavScreen } from '../../components/agent/AgentPortalLayout';
import { AgentDashboardView } from '../../components/agent/AgentDashboardView';
import { AgentPipelineView } from '../../components/agent/AgentPipelineView';
import { AgentPropertiesView } from '../../components/agent/AgentPropertiesView';
import { AgentClientsView } from '../../components/agent/AgentClientsView';
import { AgentViewingsView } from '../../components/agent/AgentViewingsView';
import { AgentReferencingView } from '../../components/agent/AgentReferencingView';
import { AgentOffersView } from '../../components/agent/AgentOffersView';
import { AgentContractsView } from '../../components/agent/AgentContractsView';
import { AgentSecondaryViews } from '../../components/agent/AgentSecondaryViews';
import { AddAgentPropertyModal } from '../../components/agent/AddAgentPropertyModal';
import {
  AddAgentClientModal,
  type AddClientRoleType,
} from '../../components/agent/AddAgentClientModal';

const SLUG_TO_SCREEN: Record<string, AgentNavScreen> = {
  '': 'dashboard',
  dashboard: 'dashboard',
  pipeline: 'pipeline',
  properties: 'properties',
  clients: 'clients',
  viewings: 'viewings',
  referencing: 'referencing',
  offers: 'offers',
  contracts: 'contracts',
  files: 'files',
  documents: 'files',
  messages: 'messages',
  analytics: 'analytics',
  insights: 'analytics',
  settings: 'settings',
};

const SCREEN_TO_PATH: Record<AgentNavScreen, string> = {
  dashboard: '/agent',
  pipeline: '/agent/pipeline',
  properties: '/agent/properties',
  clients: '/agent/clients',
  viewings: '/agent/viewings',
  referencing: '/agent/referencing',
  offers: '/agent/offers',
  contracts: '/agent/contracts',
  files: '/agent/files',
  messages: '/agent/messages',
  analytics: '/agent/analytics',
  settings: '/agent/settings',
};

export const AgentPortalApp: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { state } = useAgentPrototypeStore();

  const [quickAddPropertyOpen, setQuickAddPropertyOpen] = React.useState(false);
  const [quickClientModal, setQuickClientModal] = React.useState<{
    open: boolean;
    role: AddClientRoleType;
  }>({ open: false, role: 'tenant' });

  useEffect(() => {
    document.title = 'Estate Agent Portal | Proptii';
  }, []);

  const currentScreen = useMemo<AgentNavScreen>(() => {
    const rest = location.pathname.replace(/^\/agent\/?/i, '').split('/')[0].toLowerCase();
    return SLUG_TO_SCREEN[rest] || 'dashboard';
  }, [location.pathname]);

  const handleNavigate = (screen: AgentNavScreen) => {
    navigate(SCREEN_TO_PATH[screen]);
  };

  const handleQuickAction = (
    action: 'add-property' | 'add-tenant' | 'add-landlord' | 'add-buyer' | 'new-deal',
  ) => {
    if (action === 'add-property') {
      setQuickAddPropertyOpen(true);
      return;
    }
    if (action === 'add-tenant') {
      setQuickClientModal({ open: true, role: 'tenant' });
      return;
    }
    if (action === 'add-landlord') {
      setQuickClientModal({ open: true, role: 'landlord' });
      return;
    }
    if (action === 'add-buyer') {
      setQuickClientModal({ open: true, role: 'buyer' });
      return;
    }
    navigate('/agent/pipeline');
  };

  const searchParams = new URLSearchParams(location.search);
  const openAddOnLoad = searchParams.get('add') === '1';

  const badges: Partial<Record<AgentNavScreen, number>> = {
    pipeline: state.pipelineDeals.length,
    viewings: state.viewings.filter((v) => v.status === 'pending').length,
    offers: state.saleOffers.filter((o) => o.sellerDecision === 'waiting_seller').length,
    contracts: state.contracts.filter((c) => c.status === 'waiting').length,
  };

  return (
    <AgentPortalLayout
      currentScreen={currentScreen}
      onNavigate={handleNavigate}
      onQuickAction={handleQuickAction}
      agencyName={state.agencyProfile.name}
      userName={user?.name || 'Olivia Bennett'}
      userEmail={user?.email || 'agent@test.proptii.co'}
      userPhoto={user?.photoURL}
      badges={badges}
    >
      {currentScreen === 'dashboard' && (
        <AgentDashboardView
          onNavigate={handleNavigate}
          onOpenOnboarding={() => navigate('/agent/onboarding')}
          onQuickAction={handleQuickAction}
        />
      )}
      {currentScreen === 'pipeline' && <AgentPipelineView />}
      {currentScreen === 'properties' && (
        <AgentPropertiesView
          onOpenPipeline={() => handleNavigate('pipeline')}
          openAddInitially={openAddOnLoad}
        />
      )}
      {currentScreen === 'clients' && (
        <AgentClientsView
          onOpenPipeline={() => handleNavigate('pipeline')}
          openAddInitially={openAddOnLoad}
        />
      )}
      {currentScreen === 'viewings' && <AgentViewingsView onNavigate={handleNavigate} />}
      {currentScreen === 'referencing' && <AgentReferencingView onNavigate={handleNavigate} />}
      {currentScreen === 'offers' && <AgentOffersView onNavigate={handleNavigate} />}
      {currentScreen === 'contracts' && <AgentContractsView onNavigate={handleNavigate} />}
      {(currentScreen === 'files' ||
        currentScreen === 'messages' ||
        currentScreen === 'analytics' ||
        currentScreen === 'settings') && (
        <AgentSecondaryViews
          screen={currentScreen}
          onNavigate={handleNavigate}
          onOpenOnboarding={() => navigate('/agent/onboarding')}
        />
      )}

      <AddAgentPropertyModal
        open={quickAddPropertyOpen}
        onClose={() => setQuickAddPropertyOpen(false)}
      />

      <AddAgentClientModal
        open={quickClientModal.open}
        initialRole={quickClientModal.role}
        onClose={() => setQuickClientModal((prev) => ({ ...prev, open: false }))}
      />
    </AgentPortalLayout>
  );
};

export default AgentPortalApp;
