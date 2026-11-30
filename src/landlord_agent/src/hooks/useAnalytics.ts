import { useState, useEffect } from 'react';
import { useAuth } from '../../../contexts/AuthContext';
import apiService from '../../../services/api';

export interface PortfolioSummary {
  totalProperties: number;
  occupiedProperties: number;
  vacantProperties: number;
  occupancyRate: number;
  monthlyRent: number;
  annualRent: number;
  averageRent: number;
  tenantsCount: number;
  cachedAt: string;
}

export interface AnalyticsData {
  summary?: PortfolioSummary;
  revenue: {
    totalMonthly: number;
    outstandingRent: number;
    momGrowth: number;
    avgRentPerUnit: number;
    revenueTrendData: any[];
    revenueByProperty: any[];
  };
  occupancy: {
    rate: number;
    vacantUnits: number;
    avgDaysVacant: number;
    renewalRate: number;
  };
  tenants: {
    totalActive: number;
    satisfactionScore: number;
    avgTenancyMonths: number;
    openRequests: number;
    overview: any[];
    payments: any[];
  };
}

export function useAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const fetchAnalytics = async () => {
      try {
        setIsLoading(true);
        const response = await apiService.get<PortfolioSummary>('/insights/portfolio-summary');
        const summary = response?.data;

        if (!cancelled && summary) {
          setData({
            summary,
            revenue: {
              totalMonthly: summary.monthlyRent || 0,
              outstandingRent: 0,
              momGrowth: 0,
              avgRentPerUnit: summary.averageRent || 0,
              revenueTrendData: [],
              revenueByProperty: [],
            },
            occupancy: {
              rate: summary.occupancyRate || 0,
              vacantUnits: summary.vacantProperties || 0,
              avgDaysVacant: 0,
              renewalRate: 100,
            },
            tenants: {
              totalActive: summary.tenantsCount || 0,
              satisfactionScore: 95,
              avgTenancyMonths: 12,
              openRequests: 0,
              overview: [],
              payments: [],
            },
          });
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || 'An error occurred fetching analytics');
          console.warn('Using client fallback for analytics:', err?.message || err);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchAnalytics();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  return { data, isLoading, error };
}
