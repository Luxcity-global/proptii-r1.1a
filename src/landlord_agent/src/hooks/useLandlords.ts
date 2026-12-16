import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import { landlordService, type LandlordRecord } from '../services/landlordService';
import { getAgentDummyLandlords, isAgentTestAccount } from '../data/agentTestPersona';

export interface Landlord {
  id: string;
  name: string;
  email: string;
  phone: string;
  initials: string;
  propertyCount: number;
  activeTenants: number;
  totalValue: string;
  status: 'Active' | 'Inactive' | 'Pending';
  lastActive: string;
  joinDate: string;
  notes?: string;
  company?: string;
}

function toInitials(name: string, email: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length > 0) {
    return ((parts[0][0] || '') + (parts[1]?.[0] || '')).toUpperCase();
  }
  return (email || '?').slice(0, 2).toUpperCase();
}

function mapRecordToLandlord(record: LandlordRecord & Record<string, any>): Landlord {
  const displayName = record.name || record.displayName || record.email || 'Landlord';
  const rawStatus = String(record.status || '').toLowerCase();
  const status: Landlord['status'] =
    rawStatus === 'invited' || rawStatus === 'pending'
      ? 'Pending'
      : rawStatus === 'inactive'
        ? 'Inactive'
        : 'Active';
  const created = record.createdAt ? new Date(record.createdAt) : new Date();
  const joinDate = isNaN(created.getTime()) ? new Date().toISOString().slice(0, 10) : created.toISOString().slice(0, 10);

  return {
    id: record.id,
    name: displayName,
    email: record.email || '',
    phone: record.phone || '',
    initials: toInitials(displayName, record.email || ''),
    propertyCount: record.portfolio?.totalProperties ?? 0,
    activeTenants: record.activeTenants ?? 0,
    totalValue: record.portfolio?.totalValue ? `£${Number(record.portfolio.totalValue).toLocaleString()}` : '£0',
    status,
    lastActive: joinDate,
    joinDate,
    notes: record.notes || record.agencyNotes,
    company: record.company || record.companyName,
  };
}

export function useLandlords() {
  const [landlords, setLandlords] = useState<Landlord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { isAuthenticated, user } = useAuth();

  /** Call this after adding/deleting a landlord to force a re-fetch. */
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;

    const fetchLandlords = async () => {
      const agentTest = isAgentTestAccount(user?.id, user?.email);
      if (agentTest) {
        setLandlords(getAgentDummyLandlords());
        setIsLoading(false);
        setError(null);
        return;
      }

      if (!isAuthenticated) {
        setLandlords([]);
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        const records = await landlordService.getLandlords();
        if (!cancelled) {
          setLandlords(records.map(mapRecordToLandlord));
          setError(null);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'An error occurred fetching landlords');
          console.error('Error fetching landlords:', err);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchLandlords();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id, user?.email, refreshKey]);

  return { landlords, isLoading, error, refresh };
}
