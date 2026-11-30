import apiService from './api';
export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserServiceResponse {
  success: boolean;
  users?: User[];
  user?: User;
  error?: string;
}

class UserService {

  /**
   * Get all users from the authentication table
   */
  async getAllUsers(): Promise<UserServiceResponse> {
    try {
      console.log('🔄 UserService - Fetching all users from API...');
      
      const response = await apiService.get('/users');
      const users = response.data as User[];
      console.log('✅ UserService - Successfully loaded users:', users.length);
      
      return {
        success: true,
        users: users
      };
    } catch (error: any) {
      console.error('❌ UserService - Error fetching users:', error);
      return {
        success: false,
        error: error.message || 'Unknown error occurred'
      };
    }
  }

  /**
   * Get a specific user by ID
   */
  async getUserById(userId: string): Promise<UserServiceResponse> {
    try {
      console.log('🔄 UserService - Fetching user by ID:', userId);
      
      const response = await apiService.get(`/users/${userId}`);
      const user = response.data as User;
      console.log('✅ UserService - Successfully loaded user:', user.name);
      
      return {
        success: true,
        user: user
      };
    } catch (error: any) {
      if (error.status === 404) {
        console.log('⚠️ UserService - User not found:', userId);
        return {
          success: false,
          error: 'User not found'
        };
      }
      console.error('❌ UserService - Error fetching user:', error);
      return {
        success: false,
        error: error.message || 'Unknown error occurred'
      };
    }
  }

  /**
   * Check whether an email belongs to a registered account.
   * Returns exists:false only after a completed lookup. uncertain means the
   * caller should not label the address as unregistered.
   */
  async checkRegisteredEmail(email: string): Promise<{
    success: boolean;
    exists: boolean;
    name?: string;
    uncertain?: boolean;
    error?: string;
  }> {
    const normalized = email.trim().toLowerCase();
    if (!normalized.includes('@')) {
      return { success: true, exists: false };
    }

    try {
      const response = await apiService.get<{ exists?: boolean; name?: string; uncertain?: boolean }>(
        '/users/check',
        { email: normalized },
      );
      const data = response.data || {};
      return {
        success: true,
        exists: !!data.exists,
        name: data.name,
        uncertain: !!data.uncertain,
      };
    } catch (error: any) {
      return {
        success: false,
        exists: false,
        uncertain: true,
        error: error?.message || 'Unable to check registration',
      };
    }
  }

  /**
   * Look up whether a user exists by email via the indexed server endpoint
   * instead of downloading the entire users collection.
   */
  async getUserByEmail(email: string): Promise<UserServiceResponse> {
    try {
      const normalized = email.trim().toLowerCase();
      if (!normalized.includes('@')) {
        return { success: false, error: 'Invalid email address' };
      }

      const check = await this.checkRegisteredEmail(normalized);
      if (check.success && check.exists) {
        return {
          success: true,
          user: {
            id: normalized,
            email: normalized,
            name: check.name || normalized.split('@')[0],
            roles: [],
          },
        };
      }

      return {
        success: false,
        error: check.error || 'User not found',
      };
    } catch (error: any) {
      console.error('❌ UserService - Error searching user by email:', error);
      return {
        success: false,
        error: error.message || 'Unknown error occurred',
      };
    }
  }

  /**
   * Create a new user
   */
  async createUser(userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserServiceResponse> {
    try {
      console.log('🔄 UserService - Creating new user:', userData.email);
      
      const response = await apiService.post('/users', userData);
      const user = response.data as User;
      console.log('✅ UserService - Successfully created user:', user.name);
      
      return {
        success: true,
        user: user
      };
    } catch (error: any) {
      console.error('❌ UserService - Error creating user:', error);
      return {
        success: false,
        error: error.message || 'Unknown error occurred'
      };
    }
  }

  /**
   * Update an existing user
   */
  async updateUser(userId: string, userData: Partial<User>): Promise<UserServiceResponse> {
    try {
      console.log('🔄 UserService - Updating user:', userId);
      
      const response = await apiService.put(`/users/${userId}`, userData);
      const user = response.data as User;
      console.log('✅ UserService - Successfully updated user:', user.name);
      
      return {
        success: true,
        user: user
      };
    } catch (error: any) {
      console.error('❌ UserService - Error updating user:', error);
      return {
        success: false,
        error: error.message || 'Unknown error occurred'
      };
    }
  }

  /**
   * Delete a user
   */
  async deleteUser(userId: string): Promise<UserServiceResponse> {
    try {
      console.log('🔄 UserService - Deleting user:', userId);
      
      await apiService.delete(`/users/${userId}`);
      console.log('✅ UserService - Successfully deleted user:', userId);
      
      return {
        success: true
      };
    } catch (error: any) {
      console.error('❌ UserService - Error deleting user:', error);
      return {
        success: false,
        error: error.message || 'Unknown error occurred'
      };
    }
  }
}

// Export singleton instance
export default new UserService();
