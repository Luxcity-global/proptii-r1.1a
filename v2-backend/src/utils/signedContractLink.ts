import { portalUrl } from './portalLinks';

/** Landlord/agent page that lists contracts the tenant has already signed. */
export function signedContractReviewUrl(
  frontendUrl = process.env.FRONTEND_URL || 'https://proptii.co',
  role: string | null = 'landlord',
): string {
  return portalUrl(role, '/contracts?tab=signed', frontendUrl);
}
