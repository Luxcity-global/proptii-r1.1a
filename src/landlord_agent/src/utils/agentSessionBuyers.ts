/** Session-only buyer directory until a buyers API exists. */

export interface SessionBuyer {
  id: string;
  name: string;
  email: string;
  phone: string;
  interestedPropertyId: string | null;
  maxBudget: number;
  fundingType: string;
  chainStatus: string;
  lawyerFirm: string;
  fundsVerified: boolean;
}

const KEY = 'proptii-agent-session-buyers';

export function loadSessionBuyers(): SessionBuyer[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendSessionBuyer(buyer: SessionBuyer): void {
  const next = [buyer, ...loadSessionBuyers().filter((b) => b.id !== buyer.id)];
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
}
