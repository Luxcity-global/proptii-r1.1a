import apiService from '../../../services/api';

export type OperatingTrack = 'rent' | 'sale' | 'both';

export interface AgentOnboardingState {
  onboardingCompleted: boolean;
  onboardingCompletedAt?: string | null;
  companyName?: string;
  operatingTrack?: OperatingTrack | null;
  companyProfile?: Record<string, unknown> | null;
}

export interface AgentOnboardingPayload {
  companyName: string;
  companyDescription?: string;
  website?: string;
  officeAddress?: string;
  officePhone?: string;
  officeEmail?: string;
  logo?: string;
  brandColor?: string;
  vatNumber?: string;
  registrationNumber?: string;
  operatingTrack?: OperatingTrack;
  redressScheme?: string;
  redressNumber?: string;
  cmpProvider?: string;
  cmpNumber?: string;
  amlNumber?: string;
  companyNumber?: string;
  branchCity?: string;
  rentalManagementFeePct?: number;
  singleAgentSaleFeePct?: number;
  multiAgentSaleFeePct?: number;
}

export interface AgentDashboardSummary {
  propertyCount: number;
  rentListingCount: number;
  saleListingCount: number;
  rentBookMonthly: number;
  vacantPropertyCount: number;
  occupiedPropertyCount: number;
  clientCount: number;
  pendingViewingsCount: number;
  upcomingViewingsCount: number;
  unreadAlertsCount: number;
  safetyAttentionCount: number;
  contractsWaitingCount: number;
}

export interface ManagedLandlordPayload {
  name?: string;
  email: string;
  phone?: string;
  company?: string;
  companyName?: string;
  notes?: string;
  sendInvite?: boolean;
  [key: string]: unknown;
}

function unwrapData<T>(response: any): T {
  if (response && typeof response === 'object' && 'data' in response) {
    return response.data as T;
  }
  return response as T;
}

/**
 * Frontend client for the ~15 agent portal endpoints documented in
 * `v2-backend/src/agents/README.md` (+ company-profile / clients aliases).
 */
export const agentPortalService = {
  // ── Onboarding ──────────────────────────────────────────────────────────
  async getOnboarding(): Promise<AgentOnboardingState> {
    const response = await apiService.get('/agents/onboarding');
    return unwrapData<AgentOnboardingState>(response);
  },

  async saveOnboarding(payload: AgentOnboardingPayload): Promise<AgentOnboardingState> {
    const response = await apiService.put('/agents/onboarding', payload);
    return unwrapData<AgentOnboardingState>(response);
  },

  // ── Dashboard ───────────────────────────────────────────────────────────
  async getDashboardSummary(): Promise<AgentDashboardSummary> {
    const response = await apiService.get('/agents/dashboard-summary');
    return unwrapData<AgentDashboardSummary>(response);
  },

  // ── Managed landlords ───────────────────────────────────────────────────
  async listLandlords(): Promise<any[]> {
    const response = await apiService.get('/agents/landlords');
    const data = unwrapData<any>(response);
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.landlords)) return data.landlords;
    return [];
  },

  async addLandlord(payload: ManagedLandlordPayload): Promise<any> {
    const response = await apiService.post('/agents/landlords', payload);
    return unwrapData(response);
  },

  async updateLandlord(
    landlordId: string,
    payload: Omit<Partial<ManagedLandlordPayload>, 'email' | 'sendInvite'>,
  ): Promise<any> {
    // Backend UpdateManagedLandlordDto rejects `email` / `sendInvite` (forbidNonWhitelisted).
    const { email: _email, sendInvite: _sendInvite, ...safe } = payload as ManagedLandlordPayload;
    const response = await apiService.put(`/agents/landlords/${landlordId}`, safe);
    return unwrapData(response);
  },

  async deleteLandlord(landlordId: string): Promise<void> {
    await apiService.delete(`/agents/landlords/${landlordId}`);
  },

  async importLandlords(
    landlords: ManagedLandlordPayload[],
    sendEmails = false,
  ): Promise<any> {
    const response = await apiService.post('/agents/landlords/import', { landlords, sendEmails });
    return unwrapData(response);
  },

  async inviteLandlord(landlordId: string, body: Record<string, unknown> = {}): Promise<any> {
    const response = await apiService.post(`/agents/landlords/${landlordId}/invite`, body);
    return unwrapData(response);
  },

  // ── Managed properties ──────────────────────────────────────────────────
  async listProperties(): Promise<any[]> {
    const response = await apiService.get('/agents/properties');
    const data = unwrapData<any>(response);
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.properties)) return data.properties;
    return [];
  },

  async listLandlordProperties(landlordId: string): Promise<any[]> {
    const response = await apiService.get(`/agents/landlords/${landlordId}/properties`);
    const data = unwrapData<any>(response);
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.properties)) return data.properties;
    return [];
  },

  async createLandlordProperty(landlordId: string, property: Record<string, unknown>): Promise<any> {
    const response = await apiService.post(`/agents/landlords/${landlordId}/properties`, property);
    return unwrapData(response);
  },

  async importLandlordProperties(landlordId: string, properties: Record<string, unknown>[]): Promise<any> {
    const response = await apiService.post(`/agents/landlords/${landlordId}/properties/import`, {
      properties,
    });
    return unwrapData(response);
  },

  // ── Invitations (public / claim) ────────────────────────────────────────
  async validateInvitation(token: string): Promise<any> {
    const response = await apiService.get('/agents/invitations/validate', { token });
    return unwrapData(response);
  },

  async claimInvitation(payload: { token: string; [key: string]: unknown }): Promise<any> {
    const response = await apiService.post('/agents/invitations/claim', payload);
    return unwrapData(response);
  },
};

export default agentPortalService;
