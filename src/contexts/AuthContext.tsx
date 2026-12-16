import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  getRedirectResult,
  GoogleAuthProvider,
  signOut,
  updateProfile,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { auth } from '../config/firebaseConfig';
import SessionManager from '../services/SessionManager';
import { notifyAuthReady } from '../services/authReady';
import userService from '../services/userService';
import EditProfileModal from '../components/profile/EditProfileModal';
import { resolveMockTestUser } from '../data/mockTestUsers';
import { resolveRole } from '../services/roleService';
import { isTrustedOrigin } from '../utils/allowedOrigins';
import { invalidateBillingStatusCache } from '../services/billingService';
import { clearStoredAuthToken } from '../services/msalAccessToken';



export { isAuthReady, waitForAuthReady } from '../services/authReady';

// ─── Types ────────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  email: string;
  givenName?: string;
  familyName?: string;
  name?: string;
  phone?: string;
  photoURL?: string;
  roles: string[];
  role?: string;
  roleResolved: boolean;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  userRole: 'tenant' | 'landlord' | 'agent' | null;
  login: () => Promise<void>;
  signupWithEmail: (email: string, password: string, name?: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  /** Sends a Firebase password-reset email for email/password accounts. */
  resetPassword: (email: string) => Promise<void>;
  loginAsMockUser: (id: string, role: string) => void;
  logout: () => Promise<void>;
  editProfile: () => Promise<void>;
  updateUserProfile: (data: { name: string; phone?: string }) => Promise<void>;
  refreshUserData: () => Promise<void>;
  patchUser: (patch: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
// Property-manager roles (landlord + agent) share the manager portal build,
// but each role keeps its own entry path (/landlord vs /agent).

// ─── AuthProvider ─────────────────────────────────────────────────────────────
export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState<boolean>(false);
  const authStateRef = useRef({ isAuthenticated, user, isLoading });
  authStateRef.current = { isAuthenticated, user, isLoading };
  const sessionManager = SessionManager.getInstance();

  const clearAuthStorage = () => {
    sessionStorage.removeItem('firebase_token');
    sessionStorage.removeItem('user_roles');
    sessionStorage.removeItem('user_email');
    sessionStorage.removeItem('user_id');
    sessionStorage.removeItem('auth_user');
    sessionStorage.removeItem('last_auth_provider');
    clearStoredAuthToken();
    invalidateBillingStatusCache();
  };

  // Listen for global open-edit-profile-modal event
  useEffect(() => {
    const handleOpenEdit = () => {
      setIsEditProfileModalOpen(true);
    };
    window.addEventListener('open-edit-profile-modal', handleOpenEdit);
    return () => {
      window.removeEventListener('open-edit-profile-modal', handleOpenEdit);
    };
  }, []);

  // Primary: Pure Firebase Auth observer
  useEffect(() => {
    let cancelled = false;

    // Surfaces errors for any redirect-based sign-in that was still in flight
    // (e.g. a user mid-redirect when an older build was replaced).
    getRedirectResult(auth).catch((err) => {
      if (cancelled) return;
      // auth/cancelled-popup-request and auth/popup-closed-by-user are user actions, not errors
      const ignoredCodes = ['auth/cancelled-popup-request', 'auth/popup-closed-by-user'];
      if (!ignoredCodes.includes(err?.code)) {
        console.error('[Auth] Redirect sign-in failed:', err);
        window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: false } }));
      }
    });

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        // Check for mock token fallback
        const mockToken = localStorage.getItem('mock_token');
        if (import.meta.env.DEV && mockToken && mockToken.startsWith('mock-token-')) {
          const id = mockToken.replace('mock-token-', '');
          const mockUser = resolveMockTestUser(id);
          if (!cancelled) {
            setUser({
              id: mockUser.id,
              name: mockUser.name,
              givenName: mockUser.givenName,
              familyName: mockUser.familyName,
              email: mockUser.email,
              phone: mockUser.phone,
              roles: [mockUser.role],
              role: mockUser.role,
              roleResolved: true,
            });
            setIsAuthenticated(true);
            setIsLoading(false);
            notifyAuthReady();
            window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: true } }));
          }
          return;
        }

        if (!cancelled) {
          setUser(null);
          setIsAuthenticated(false);
          setIsLoading(false);
          notifyAuthReady();
          window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: false } }));
        }
        return;
      }

      const userId = firebaseUser.uid;
      const email = firebaseUser.email || '';
      let name = firebaseUser.displayName || email.split('@')[0];
      let phone = firebaseUser.phoneNumber || undefined;

      // Check cached profile in localStorage
      try {
        const cached = localStorage.getItem(`proptii_profile_${userId}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed.name) name = parsed.name;
          if (parsed.phone) phone = parsed.phone;
        }
      } catch {}

      // Check if a phone number was captured during registration flow
      const pendingRegistrationPhone = sessionStorage.getItem('pending_registration_phone');
      if (pendingRegistrationPhone) {
        phone = pendingRegistrationPhone;
        sessionStorage.removeItem('pending_registration_phone');
        try {
          localStorage.setItem(`proptii_profile_${userId}`, JSON.stringify({ name, phone }));
        } catch {}
        void userService.updateUser(userId, { name, phone });
      }

      if (!cancelled) {
        setUser({
          id: userId,
          email,
          name,
          givenName: name.split(' ')[0],
          familyName: name.split(' ').slice(1).join(' '),
          phone,
          photoURL: firebaseUser.photoURL || undefined,
          roles: [],
          roleResolved: false,
        });
        setIsAuthenticated(true);
        setIsLoading(false);
        notifyAuthReady();
        window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: true } }));
        sessionManager.updateActivity('authentication', 'Session initialized via Firebase');
      }

      // Resolve role in the background without blocking login.
      // Static import — dynamic import() was failing after Vite HMR/env reloads
      // ("Failed to fetch dynamically imported module: roleService.ts"), which
      // left roles empty and bounced landlords to /select-role.
      void (async () => {
        try {
          const role = await resolveRole(userId, email);
          if (role && !cancelled) {
            setUser((prev) => (prev ? { ...prev, roles: [role], role: role, roleResolved: true } : prev));
          } else if (!cancelled) {
            setUser((prev) => (prev ? { ...prev, roleResolved: true } : prev));
          }
        } catch (err) {
          console.warn('[Auth] Role resolution notice:', err);
          // Prefer cached role over empty so RoleGate doesn't false-redirect
          const cached = localStorage.getItem(`proptii_role_${userId}`);
          if (!cancelled && (cached === 'tenant' || cached === 'landlord' || cached === 'agent')) {
            setUser((prev) =>
              prev ? { ...prev, roles: [cached], role: cached, roleResolved: true } : prev,
            );
          } else if (!cancelled) {
            setUser((prev) => (prev ? { ...prev, roleResolved: true } : prev));
          }
        }
      })();
    });

    const onAuthRequest = (event: MessageEvent) => {
      if (event.data?.type !== 'REQUEST_AUTH_STATE') return;
      if (!isTrustedOrigin(event.origin)) return;
      event.source?.postMessage(
        { type: 'AUTH_STATE', payload: authStateRef.current },
        { targetOrigin: event.origin } as WindowPostMessageOptions,
      );
    };

    const onSessionTimeout = () => logout();
    const onAccountLocked  = () => logout();
    const onSessionExpired = () => {
      setIsAuthenticated(false);
      setUser(null);
    };

    window.addEventListener('message', onAuthRequest);
    sessionManager.on('sessionTimeout', onSessionTimeout);
    sessionManager.on('accountLocked', onAccountLocked);
    sessionManager.on('sessionExpired', onSessionExpired);

    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('message', onAuthRequest);
      sessionManager.off('sessionTimeout', onSessionTimeout);
      sessionManager.off('accountLocked', onAccountLocked);
      sessionManager.off('sessionExpired', onSessionExpired);
    };
  }, []);

  const login = async (): Promise<void> => {
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      // Popup on every browser: signInWithRedirect cannot read its result back on
      // Safari / iOS / iPadOS (and other browsers that partition third-party storage)
      // because authDomain (firebaseapp.com) differs from the app's domain.
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error('[Auth] Login failed:', err);
      window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: false } }));
      if (err?.code === 'auth/popup-blocked') {
        const blocked = new Error(
          'Your browser blocked the Google sign-in window. Please allow pop-ups for this site and try again.',
        ) as Error & { code?: string };
        blocked.code = err.code;
        throw blocked;
      }
      throw err;
    }
  };

  const signupWithEmail = async (email: string, password: string, name?: string): Promise<void> => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name && name.trim()) {
        try {
          await updateProfile(userCredential.user, { displayName: name.trim() });
        } catch (profileErr) {
          console.warn('[Auth] Failed to set display name on signup:', profileErr);
        }
      }
    } catch (err) {
      console.error('[Auth] Signup with email failed:', err);
      window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: false } }));
      throw err;
    }
  };

  const loginWithEmail = async (email: string, password: string): Promise<void> => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      console.error('[Auth] Email login failed:', err);
      window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: false } }));
      throw err;
    }
  };

  const resetPassword = async (email: string): Promise<void> => {
    const trimmed = email.trim();
    if (!trimmed) throw new Error('Please enter your email address.');
    try {
      const continueUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/login`
          : undefined;
      await sendPasswordResetEmail(
        auth,
        trimmed,
        continueUrl
          ? { url: continueUrl, handleCodeInApp: false }
          : undefined,
      );
    } catch (err) {
      console.error('[Auth] Password reset failed:', err);
      throw err;
    }
  };

  const logout = async (): Promise<void> => {
    sessionManager.updateActivity('interaction', 'User logout');
    setIsAuthenticated(false);
    setUser(null);
    clearAuthStorage();
    localStorage.removeItem('mock_token');
    
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('[Auth] Firebase logout threw:', err);
    }
  };

  const loginAsMockUser = (id: string, role: string) => {
    if (import.meta.env.PROD) {
      console.error('[Auth] Mock login is disabled in production environments.');
      return;
    }
    const mockUser = resolveMockTestUser(id);
    const resolvedRole = mockUser.role || role;
    localStorage.setItem('mock_token', `mock-token-${id}`);
    setUser({
      id: mockUser.id,
      name: mockUser.name,
      givenName: mockUser.givenName,
      familyName: mockUser.familyName,
      email: mockUser.email,
      phone: mockUser.phone,
      roles: [resolvedRole],
      role: resolvedRole,
      roleResolved: true,
    });
    setIsAuthenticated(true);
    setIsLoading(false);
    notifyAuthReady();
    window.dispatchEvent(new CustomEvent('auth-state-changed', { detail: { success: true } }));
  };

  const updateUserProfile = async (data: { name: string; phone?: string }): Promise<void> => {
    if (!user) throw new Error('No authenticated user found.');

    const name = data.name.trim();
    const phone = data.phone?.trim() || undefined;

    // 1. Cache immediately in localStorage
    try {
      localStorage.setItem(`proptii_profile_${user.id}`, JSON.stringify({ name, phone }));
    } catch {}

    // 2. Update local state immediately
    const givenName = name.split(' ')[0];
    const familyName = name.split(' ').slice(1).join(' ');
    setUser((prev) => (prev ? { ...prev, name, givenName, familyName, phone } : prev));

    // 3. Update Firebase Auth displayName
    if (auth.currentUser) {
      try {
        await updateProfile(auth.currentUser, { displayName: name });
      } catch (fbErr) {
        console.warn('[Auth] Firebase displayName update notice:', fbErr);
      }
    }

    // 4. Persist to Firestore / backend asynchronously
    void userService.updateUser(user.id, {
      name,
      phone,
    }).catch((apiErr) => {
      console.warn('[Auth] UserService profile update warning:', apiErr);
    });
  };

  const editProfile = async (): Promise<void> => {
    setIsEditProfileModalOpen(true);
  };

  const refreshUserData = async (): Promise<void> => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
    }
  };

  const patchUser = (patch: Partial<User>): void => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const userRole = (user?.roles?.[0] as 'tenant' | 'landlord' | 'agent' | undefined) ?? null;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        userRole,
        login,
        signupWithEmail,
        loginWithEmail,
        resetPassword,
        loginAsMockUser,
        logout,
        editProfile,
        updateUserProfile,
        refreshUserData,
        patchUser,
      }}
    >
      {children}

      {/* Global In-App Edit Profile Modal */}
      {isAuthenticated && (
        <EditProfileModal
          isOpen={isEditProfileModalOpen}
          onClose={() => setIsEditProfileModalOpen(false)}
          initialName={user?.name || user?.givenName || ''}
          initialEmail={user?.email || ''}
          initialPhone={user?.phone || ''}
          onSave={updateUserProfile}
        />
      )}
    </AuthContext.Provider>
  );
};

export default AuthContext;
