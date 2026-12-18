import type { Property } from '../App';
import { AddAgentClientModal } from './AddAgentClientModal';
import { appendSessionBuyer, type SessionBuyer } from '../utils/agentSessionBuyers';

interface AddBuyerPageProps {
  properties: Property[];
  onBack: () => void;
  onSaved?: (buyer: SessionBuyer) => void;
}

/**
 * Full-page Add Property Buyer flow (same two-column design as Add Owner).
 * Buyers have no live API yet — saved to session for the Clients directory.
 */
export function AddBuyerPage({ properties, onBack, onSaved }: AddBuyerPageProps) {
  return (
    <AddAgentClientModal
      open
      asPage
      initialRole="buyer"
      properties={properties}
      onClose={onBack}
      onBuyerSaved={(buyer) => {
        appendSessionBuyer(buyer);
        onSaved?.(buyer);
      }}
    />
  );
}

export default AddBuyerPage;
