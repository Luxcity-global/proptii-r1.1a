import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AgentsController } from './agents.controller';
import { BadRequestException, ForbiddenException } from '@nestjs/common';

const AGENT_REQ = { user: { uid: 'agent-99', email: 'agency@proptii.co', role: 'agent' } };

describe('Section: Agent landlord & property import endpoints', () => {
  let controller: AgentsController;
  let landlordsService: any;
  let invitationsService: any;
  let propertiesService: any;
  let userProfileService: any;
  let viewingRequestService: any;
  let alertsService: any;

  beforeEach(() => {
    landlordsService = {
      importLimit: 200,
      listManagedLandlords: vi.fn(),
      addManagedLandlord: vi.fn(),
      updateManagedLandlord: vi.fn(),
      deleteManagedLandlord: vi.fn(),
      importLandlords: vi.fn(),
      getManagedLandlord: vi.fn(),
      countWaitingContracts: vi.fn(),
    };
    invitationsService = {
      issueInvitation: vi.fn(),
      validateInvitationToken: vi.fn(),
      claimInvitation: vi.fn(),
    };
    propertiesService = {
      importLimit: 500,
      listManagedProperties: vi.fn(),
      listLandlordProperties: vi.fn(),
      createManagedProperty: vi.fn(),
      importProperties: vi.fn(),
      safetyAttentionCount: vi.fn(() => 0),
    };
    userProfileService = {
      getProfile: vi.fn(),
      saveCompanyOnboarding: vi.fn(),
    };
    viewingRequestService = {
      getViewingRequests: vi.fn(),
    };
    alertsService = {
      getAlerts: vi.fn(),
    };
    controller = new AgentsController(
      landlordsService,
      invitationsService,
      propertiesService,
      userProfileService,
      viewingRequestService,
      alertsService,
    );
  });

  it('[GET /agents/landlords] returns landlords managed by the calling agent', async () => {
    landlordsService.listManagedLandlords.mockResolvedValue([{ id: 'll-1', agencyId: 'agent-99' }]);
    const res = await controller.listManagedLandlords(AGENT_REQ);
    expect(landlordsService.listManagedLandlords).toHaveBeenCalledWith('agent-99');
    expect(res.landlords).toHaveLength(1);
  });

  it('[POST /agents/landlords] adds one landlord and surfaces the invitation token for new records', async () => {
    landlordsService.addManagedLandlord.mockResolvedValue({
      status: 'created',
      id: 'll-new',
      invitationToken: 'raw-token',
    });
    const body = { email: 'new.landlord@proptii.co', name: 'New Landlord', sendInvite: true };
    const res = await controller.addManagedLandlord(AGENT_REQ, body as any);
    expect(landlordsService.addManagedLandlord).toHaveBeenCalledWith('agent-99', body, { sendEmail: true });
    expect(res.status).toBe('created');
    expect(res.invitationToken).toBe('raw-token');
  });

  it('[POST /agents/landlords] omits the token for landlords linked to existing accounts', async () => {
    landlordsService.addManagedLandlord.mockResolvedValue({ status: 'linked', id: 'existing-uid' });
    const res = await controller.addManagedLandlord(AGENT_REQ, { email: 'existing@proptii.co' } as any);
    expect(res.status).toBe('linked');
    expect(res.invitationToken).toBeUndefined();
  });

  it('[POST /agents/landlords/import] rejects empty and oversized payloads', async () => {
    await expect(controller.importLandlords(AGENT_REQ, {})).rejects.toThrow(BadRequestException);
    await expect(controller.importLandlords(AGENT_REQ, { landlords: [] })).rejects.toThrow(BadRequestException);
    const tooMany = { landlords: Array.from({ length: 201 }, () => ({ email: 'a@b.co' })) };
    await expect(controller.importLandlords(AGENT_REQ, tooMany)).rejects.toThrow(BadRequestException);
  });

  it('[POST /agents/landlords/import] returns the per-row import summary', async () => {
    const summary = {
      total: 2,
      created: 1,
      linked: 1,
      duplicatesInBatch: 0,
      failed: 0,
      results: [
        { index: 0, email: 'a@proptii.co', status: 'created', id: 'll-1' },
        { index: 1, email: 'b@proptii.co', status: 'linked', id: 'uid-b' },
      ],
    };
    landlordsService.importLandlords.mockResolvedValue(summary);
    const rows = [{ email: 'a@proptii.co' }, { email: 'b@proptii.co' }];
    const res = await controller.importLandlords(AGENT_REQ, { landlords: rows });
    expect(landlordsService.importLandlords).toHaveBeenCalledWith('agent-99', rows, { sendEmails: false });
    expect(res.created).toBe(1);
    expect(res.results).toHaveLength(2);
  });

  it('[POST /agents/landlords/:id/invite] verifies ownership then issues an invitation token', async () => {
    landlordsService.getManagedLandlord.mockResolvedValue({ id: 'll-1', email: 'll@proptii.co' });
    invitationsService.issueInvitation.mockResolvedValue('fresh-token');
    const res = await controller.issueInvitation(AGENT_REQ, 'll-1', { sendEmail: false } as any);
    expect(landlordsService.getManagedLandlord).toHaveBeenCalledWith('agent-99', 'll-1');
    expect(invitationsService.issueInvitation).toHaveBeenCalledWith(
      'agent-99',
      'll-1',
      'll@proptii.co',
      { sendEmail: false },
    );
    expect(res.token).toBe('fresh-token');
  });

  it('[GET /agents/properties] returns the agent-managed portfolio', async () => {
    propertiesService.listManagedProperties.mockResolvedValue([{ id: 'p-1', agencyId: 'agent-99' }]);
    const res = await controller.listManagedProperties(AGENT_REQ);
    expect(propertiesService.listManagedProperties).toHaveBeenCalledWith('agent-99');
    expect(res.properties).toHaveLength(1);
  });

  it('[GET /agents/landlords/:id/properties] returns one managed landlord portfolio', async () => {
    propertiesService.listLandlordProperties.mockResolvedValue([{ id: 'p-1', landlordId: 'll-1' }]);
    const res = await controller.listLandlordProperties(AGENT_REQ, 'll-1');
    expect(propertiesService.listLandlordProperties).toHaveBeenCalledWith('agent-99', 'll-1');
    expect(res.properties).toHaveLength(1);
  });

  it('[POST /agents/landlords/:id/properties] verifies ownership then delegates the property write', async () => {
    const landlord = { id: 'll-1', email: 'client@proptii.co', name: 'Client Landlord' };
    landlordsService.getManagedLandlord.mockResolvedValue(landlord);
    propertiesService.createManagedProperty.mockResolvedValue({ id: 'prop-1' });

    const body = {
      title: 'Managed Flat',
      address: '1 Test Street',
      postcode: 'SW1A 1AA',
      price: 1200,
      // Spoofed ownership fields must never reach the write path unchanged.
      userId: 'victim-uid',
      landlordId: 'victim-uid',
      ownerEmail: 'victim@proptii.co',
    };
    const res = await controller.addLandlordProperty(AGENT_REQ, 'll-1', body as any);

    expect(landlordsService.getManagedLandlord).toHaveBeenCalledWith('agent-99', 'll-1');
    expect(propertiesService.createManagedProperty).toHaveBeenCalledWith(AGENT_REQ.user, landlord, body);
    expect(res.id).toBe('prop-1');
  });

  it('[POST /agents/landlords/:id/properties] blocks landlords the agent does not manage', async () => {
    landlordsService.getManagedLandlord.mockRejectedValue(
      new ForbiddenException('This landlord is not managed by your agency'),
    );
    await expect(
      controller.addLandlordProperty(AGENT_REQ, 'll-foreign', { title: 'X' } as any),
    ).rejects.toThrow(ForbiddenException);
  });

  it('[POST /agents/landlords/:id/properties/import] rejects empty and oversized payloads', async () => {
    landlordsService.getManagedLandlord.mockResolvedValue({ id: 'll-1', email: 'client@proptii.co' });
    await expect(
      controller.importLandlordProperties(AGENT_REQ, 'll-1', {}),
    ).rejects.toThrow(BadRequestException);
    const tooMany = { properties: Array.from({ length: 501 }, () => ({ title: 'T' })) };
    await expect(
      controller.importLandlordProperties(AGENT_REQ, 'll-1', tooMany),
    ).rejects.toThrow(BadRequestException);
  });

  it('[POST /agents/landlords/:id/properties/import] returns the service import summary unchanged', async () => {
    const landlord = { id: 'll-1', email: 'client@proptii.co' };
    landlordsService.getManagedLandlord.mockResolvedValue(landlord);
    const summary = { total: 2, succeeded: 1, failed: 1, results: [{ index: 0, success: true }] };
    propertiesService.importProperties.mockResolvedValue(summary);

    const rows = [{ title: 'A' }, { title: 'B' }];
    const res = await controller.importLandlordProperties(AGENT_REQ, 'll-1', { properties: rows });
    expect(propertiesService.importProperties).toHaveBeenCalledWith(AGENT_REQ.user, landlord, rows);
    expect(res).toEqual(summary);
  });

  it('[GET /agents/invitations/validate] delegates to the invitations service with the raw token', async () => {
    invitationsService.validateInvitationToken.mockResolvedValue({ valid: true, invitation: {} });
    const res = await controller.validateInvitation('tok-123');
    expect(invitationsService.validateInvitationToken).toHaveBeenCalledWith('tok-123');
    expect(res.valid).toBe(true);
  });

  it('[POST /agents/invitations/claim] delegates the authenticated user and token', async () => {
    invitationsService.claimInvitation.mockResolvedValue({
      success: true,
      landlordRecordId: 'll-1',
      message: 'Invitation claimed successfully',
    });
    const res = await controller.claimInvitation(AGENT_REQ, { token: 'tok-123' });
    expect(invitationsService.claimInvitation).toHaveBeenCalledWith(AGENT_REQ.user, 'tok-123');
    expect(res.success).toBe(true);
  });

  it('[GET /agents/onboarding] returns server onboarding status for the calling agent', async () => {
    userProfileService.getProfile.mockResolvedValue({
      uid: 'agent-99',
      role: 'agent',
      onboardingCompleted: true,
      onboardingCompletedAt: '2026-12-16T11:00:00.000Z',
      companyName: 'Oak Lettings',
      operatingTrack: 'both',
      companyProfile: { companyName: 'Oak Lettings', operatingTrack: 'both' },
    });
    const res = await controller.getOnboarding(AGENT_REQ);
    expect(userProfileService.getProfile).toHaveBeenCalledWith('agent-99', 'agent');
    expect(res.onboardingCompleted).toBe(true);
    expect(res.companyName).toBe('Oak Lettings');
    expect(res.operatingTrack).toBe('both');
  });

  it('[PUT /agents/onboarding] persists agency onboarding profile to server', async () => {
    const payload = {
      companyName: 'Oak Lettings',
      operatingTrack: 'rent' as const,
      redressScheme: 'The Property Ombudsman',
      redressNumber: 'TPO-1234',
    };
    userProfileService.saveCompanyOnboarding.mockResolvedValue({
      uid: 'agent-99',
      onboardingCompleted: true,
      onboardingCompletedAt: '2026-12-16T11:10:00.000Z',
      companyName: 'Oak Lettings',
      operatingTrack: 'rent',
      companyProfile: payload,
    });
    const res = await controller.saveOnboarding(AGENT_REQ, payload);
    expect(userProfileService.saveCompanyOnboarding).toHaveBeenCalledWith('agent-99', payload, {
      email: 'agency@proptii.co',
      role: 'agent',
    });
    expect(res.success).toBe(true);
    expect(res.onboardingCompleted).toBe(true);
  });

  it('[PUT/DELETE /agents/landlords/:landlordId] updates and deletes managed landlord records', async () => {
    landlordsService.updateManagedLandlord.mockResolvedValue({ success: true, id: 'll-1' });
    landlordsService.deleteManagedLandlord.mockResolvedValue({ success: true, id: 'll-1' });

    const updated = await controller.updateManagedLandlord(AGENT_REQ, 'll-1', { name: 'Updated' });
    expect(landlordsService.updateManagedLandlord).toHaveBeenCalledWith('agent-99', 'll-1', { name: 'Updated' });
    expect(updated.success).toBe(true);

    const deleted = await controller.deleteManagedLandlord(AGENT_REQ, 'll-1');
    expect(landlordsService.deleteManagedLandlord).toHaveBeenCalledWith('agent-99', 'll-1');
    expect(deleted.success).toBe(true);
  });

  it('[GET /agents/dashboard-summary] composes live counts across properties, clients, viewings, and alerts', async () => {
    propertiesService.listManagedProperties.mockResolvedValue([
      { id: 'p-1', status: 'vacant', price: 1200 },
      { id: 'p-2', status: 'occupied', price: 900, listingKind: 'sale' },
    ]);
    propertiesService.safetyAttentionCount.mockReturnValue(1);
    landlordsService.listManagedLandlords.mockResolvedValue([{ id: 'll-1' }]);
    landlordsService.countWaitingContracts.mockResolvedValue(2);
    viewingRequestService.getViewingRequests.mockResolvedValue([
      { id: 'v-1', status: 'pending' },
      { id: 'v-2', status: 'confirmed' },
    ]);
    alertsService.getAlerts.mockResolvedValue({
      alerts: [
        { id: 'a-1', isRead: false },
        { id: 'a-2', isRead: true },
      ],
    });

    const summary = await controller.getDashboardSummary(AGENT_REQ);
    expect(summary).toEqual({
      propertyCount: 2,
      rentListingCount: 1,
      saleListingCount: 1,
      rentBookMonthly: 1200,
      vacantPropertyCount: 1,
      occupiedPropertyCount: 1,
      clientCount: 1,
      pendingViewingsCount: 1,
      upcomingViewingsCount: 1,
      unreadAlertsCount: 1,
      safetyAttentionCount: 1,
      contractsWaitingCount: 2,
    });
  });
});
