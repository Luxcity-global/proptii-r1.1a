import apiService from './api';

export interface LandlordUser {
  id: string;
  email: string;
  name: string;
  role: 'landlord' | 'agent';
  phone?: string;
  companyName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

class LandlordUserService {
  async isLandlordOrAgent(email: string): Promise<{ 
    isLandlord: boolean; 
    user?: LandlordUser;
    error?: string 
  }> {
    try {
      const response = await apiService.get(`/landlords/check?email=${encodeURIComponent(email.toLowerCase())}`);
      const payload = response?.data && typeof response.data === 'object' && 'exists' in (response.data as object)
        ? response.data as { exists?: boolean; id?: string; role?: string; user?: LandlordUser }
        : response as { exists?: boolean; id?: string; role?: string; user?: LandlordUser };
      if (payload.exists) {
        // The backend returns a minimal { exists, id, role } projection; the
        // legacy full-user shape is still honoured for older deployments.
        const legacy = payload.user;
        const user: LandlordUser = {
          id: String(legacy?.id || payload.id || ''),
          email: String(legacy?.email || email),
          name: String(legacy?.name || ''),
          role: (legacy?.role || payload.role || 'landlord') as LandlordUser['role'],
        };
        return { isLandlord: true, user };
      }
      return { isLandlord: false };
    } catch (error: any) {
      console.error('❌ Error checking landlord/agent status:', error);
      return { isLandlord: false, error: error.message };
    }
  }

  async registerLandlordUser(userData: Omit<LandlordUser, 'id' | 'createdAt' | 'updatedAt'>): Promise<{
    success: boolean;
    userId?: string;
    error?: string;
  }> {
    try {
      const response = await apiService.post('/landlords/register', userData);
      return { success: true, userId: response.id };
    } catch (error: any) {
      console.error('❌ Error registering landlord/agent user:', error);
      return { success: false, error: error.message };
    }
  }

  async getLandlordUserByEmail(email: string): Promise<{
    success: boolean;
    user?: LandlordUser;
    error?: string;
  }> {
    try {
      const result = await this.isLandlordOrAgent(email);
      if (result.isLandlord && result.user) {
        return { success: true, user: result.user };
      } else {
        return { success: false, error: result.error || 'User not found' };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  async getAllLandlordUsers(): Promise<{
    success: boolean;
    users?: LandlordUser[];
    error?: string;
  }> {
    try {
      const response = await apiService.get('/landlords');
      const users = (response.users || []).map((u: any) => ({
        ...u,
        createdAt: u.createdAt ? new Date(u.createdAt) : undefined,
        updatedAt: u.updatedAt ? new Date(u.updatedAt) : undefined
      }));
      return { success: true, users };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }
}

export default new LandlordUserService();
