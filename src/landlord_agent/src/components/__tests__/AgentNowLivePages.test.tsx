import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('../../hooks/useLandlords', () => ({
  useLandlords: () => ({
    landlords: [
      {
        id: 'll-1',
        name: 'James Whitaker',
        email: 'james@example.com',
        phone: '',
        initials: 'JW',
        propertyCount: 1,
        activeTenants: 0,
        totalValue: '£0',
        status: 'Active',
        lastActive: '2026-01-01',
        joinDate: '2026-01-01',
      },
    ],
    isLoading: false,
    error: null,
    refresh: vi.fn(),
  }),
}));

vi.mock('../../../../services/viewingService', () => ({
  default: {
    getViewingBookings: vi.fn().mockResolvedValue([]),
    updateViewingStatus: vi.fn(),
  },
}));

vi.mock('../../services/agentPortalService', () => ({
  agentPortalService: {
    getDashboardSummary: vi.fn().mockResolvedValue({
      propertyCount: 0,
      rentListingCount: 0,
      saleListingCount: 0,
      rentBookMonthly: 0,
      vacantPropertyCount: 0,
      occupiedPropertyCount: 0,
      clientCount: 0,
      pendingViewingsCount: 0,
      upcomingViewingsCount: 0,
      unreadAlertsCount: 0,
      safetyAttentionCount: 0,
      contractsWaitingCount: 0,
    }),
  },
}));

import { AgentDashboard } from '../AgentDashboard';
import { AgentPropertiesPage } from '../AgentPropertiesPage';
import { AgentClientsPage } from '../AgentClientsPage';
import { AgentViewingsPage } from '../AgentViewingsPage';
import { ComingSoonPanel } from '../ComingSoonPanel';
import { AgentFilesComingSoon, AgentContractsComingSoon } from '../AgentComingSoonScreens';

describe('Agent NOW live pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Dashboard shows Add Property and empty portfolio guidance', async () => {
    const onAddProperty = vi.fn();
    render(
      <AgentDashboard
        userProfile={{ name: 'Olivia Bennett', companyName: 'Bennett & Co', email: 'o@example.com' } as any}
        properties={[]}
        isAuthenticated
        onAddProperty={onAddProperty}
        onViewProperties={vi.fn()}
        onViewClients={vi.fn()}
        onViewViewings={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Add Property/i }).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getAllByRole('button', { name: /Add Property/i })[0]);
    expect(onAddProperty).toHaveBeenCalledTimes(1);
  });

  it('Properties page lists portfolio and Add Property CTA', () => {
    const onAddProperty = vi.fn();
    const onViewProperty = vi.fn();
    render(
      <AgentPropertiesPage
        properties={[
          {
            id: 'p1',
            address: '12 Church Lane, London',
            type: 'Flat',
            bedrooms: 2,
            rent: 1500,
            status: 'vacant',
            amenities: [],
            photos: [],
            documents: [],
            createdAt: new Date(),
            listingKind: 'rent',
            landlordName: 'James Whitaker',
          } as any,
        ]}
        onAddProperty={onAddProperty}
        onViewProperty={onViewProperty}
        onEditProperty={vi.fn()}
      />,
    );

    expect(screen.getAllByText(/12 Church Lane/i).length).toBeGreaterThan(0);
    const addBtns = screen.getAllByRole('button', { name: /Add Property/i });
    expect(addBtns.length).toBeGreaterThan(0);
    fireEvent.click(addBtns[0]);
    expect(onAddProperty).toHaveBeenCalled();
  });

  it('Clients page shows landlord tab and Add Landlord CTA', () => {
    const onAddLandlord = vi.fn();
    render(
      <AgentClientsPage
        tenants={[]}
        properties={[]}
        onAddLandlord={onAddLandlord}
        onAddTenant={vi.fn()}
        onAddBuyer={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Landlords & Owners/i }));
    expect(screen.getByText(/James Whitaker/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add Landlord \/ Owner/i }));
    expect(onAddLandlord).toHaveBeenCalled();
  });

  it('Viewings page renders agent schedule chrome', async () => {
    render(
      <AgentViewingsPage
        properties={[]}
        managerId="agent-1"
        managerEmail="agent@example.com"
        agencyName="Bennett & Co"
        onSchedule={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Viewings/i).length).toBeGreaterThan(0);
    });
  });
});

describe('Agent coming-soon fence', () => {
  it('ComingSoonPanel shows overlay copy over blurred chrome', () => {
    render(
      <ComingSoonPanel
        title="Contracts"
        description="Agent contract workflows are coming soon. Live today: Dashboard, Properties, Clients, and Viewings."
      />,
    );
    expect(screen.getAllByText(/Coming soon/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Live today: Dashboard, Properties, Clients, and Viewings/i)).toBeInTheDocument();
  });

  it('Files and Contracts shells use Coming soon fence', () => {
    const { rerender } = render(<AgentFilesComingSoon />);
    expect(screen.getAllByRole('heading', { name: 'Files' }).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Coming soon/i).length).toBeGreaterThan(0);

    rerender(<AgentContractsComingSoon />);
    expect(screen.getAllByRole('heading', { name: 'Contracts' }).length).toBeGreaterThan(0);
  });
});
