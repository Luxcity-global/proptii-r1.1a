import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ProtectedRoute } from '../ProtectedRoute';

const mockAuthState = {
  isAuthenticated: true,
  isLoading: false,
  user: null as any,
};

vi.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../../../router/TrialExpiredGuard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const LocationDisplay = () => {
  const loc = useLocation();
  return <div data-testid="loc">{JSON.stringify({ pathname: loc.pathname, search: loc.search })}</div>;
};

describe('ProtectedRoute role portal redirects', () => {
  beforeEach(() => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.isLoading = false;
  });

  it('redirects an agent visiting /landlord/viewings?id=42 to /agent/viewings?id=42', () => {
    mockAuthState.user = {
      id: 'agent-1',
      email: 'agent@proptii.co',
      roles: ['agent'],
      roleResolved: true,
    };

    render(
      <MemoryRouter initialEntries={['/landlord/viewings?id=42']}>
        <Routes>
          <Route
            path="/landlord/*"
            element={
              <ProtectedRoute requiredRoles={['landlord']}>
                <div>Landlord Portal</div>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>,
    );

    const loc = JSON.parse(screen.getByTestId('loc').textContent || '{}');
    expect(loc.pathname).toBe('/agent/viewings');
    expect(loc.search).toBe('?id=42');
  });

  it('redirects a landlord visiting /agent/properties to /landlord/properties', () => {
    mockAuthState.user = {
      id: 'll-1',
      email: 'll@proptii.co',
      roles: ['landlord'],
      roleResolved: true,
    };

    render(
      <MemoryRouter initialEntries={['/agent/properties']}>
        <Routes>
          <Route
            path="/agent/*"
            element={
              <ProtectedRoute requiredRoles={['agent']}>
                <div>Agent Portal</div>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>,
    );

    const loc = JSON.parse(screen.getByTestId('loc').textContent || '{}');
    expect(loc.pathname).toBe('/landlord/properties');
  });
});
