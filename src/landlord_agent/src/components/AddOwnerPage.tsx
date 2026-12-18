import type { Property } from '../App';
import type { Landlord } from '../hooks/useLandlords';
import { AddAgentClientModal, type EditingLandlord } from './AddAgentClientModal';

interface AddOwnerPageProps {
  properties: Property[];
  onBack: () => void;
  onSaved?: (updated?: EditingLandlord) => void;
  /** When set, opens the owner form in edit mode (PUT /agents/landlords/:id). */
  editingLandlord?: Landlord | null;
}

/**
 * Full-page Add/Edit Owner flow (same UI as the agent design), routed like Add Tenant.
 * Create: POST /api/agents/landlords. Edit: PUT /api/agents/landlords/:id.
 */
export function AddOwnerPage({ properties, onBack, onSaved, editingLandlord = null }: AddOwnerPageProps) {
  return (
    <AddAgentClientModal
      open
      asPage
      initialRole="landlord"
      editingLandlord={editingLandlord}
      properties={properties}
      onClose={onBack}
      onLandlordSaved={onSaved}
      onSuccess={() => {
        /* toast optional — page navigates back on save */
      }}
    />
  );
}

export default AddOwnerPage;
