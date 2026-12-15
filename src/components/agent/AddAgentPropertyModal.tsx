import React, { useMemo, useState } from 'react';
import {
  AddPropertyWizard,
  type WizardPropertyData,
} from '../../landlord_agent/src/components/AddPropertyWizard';
import { subtypeLabel } from '../../shared/propertyCatalogue';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { AgentProperty } from '../../types/agentPortal';
import { AgentBulkPropertyImport } from './AgentBulkPropertyImport';

interface AddAgentPropertyModalProps {
  open: boolean;
  initialProperty?: AgentProperty | null;
  onClose: () => void;
  onSaved?: (property: AgentProperty) => void;
}

function toWizardData(property: AgentProperty): Partial<WizardPropertyData> {
  const address = [property.address, property.city, property.postcode].filter(Boolean).join(', ');
  return {
    address,
    monthlyRent: String(property.canonicalPrice || ''),
    bedrooms: String(property.bedrooms ?? ''),
    bathrooms: String(property.bathrooms ?? ''),
    description: `${property.address}. ${property.propertyType}.`,
    listingKind: property.listingKind,
    ownerId: property.ownerId,
    status: property.occupancy === 'occupied' ? 'occupied' : 'vacant',
    ownershipType: property.ownershipType || 'Full Ownership',
    leaseYearsRemaining: property.leaseYearsRemaining != null ? String(property.leaseYearsRemaining) : '',
    annualServiceCharge: property.annualServiceCharge != null ? String(property.annualServiceCharge) : '',
    councilTaxBand: property.councilTaxBand || '',
    epcRating: property.energyRating || '',
    keyFactsSummary: property.keyFactsSummary || '',
    gasSafetyExpiry: property.gasSafetyExpiry || '',
    electricalReportExpiry: property.electricalReportExpiry || '',
    images: property.coverImage ? [property.coverImage] : [],
  };
}

export const AddAgentPropertyModal: React.FC<AddAgentPropertyModalProps> = ({
  open,
  initialProperty,
  onClose,
  onSaved,
}) => {
  const { state, upsertAgentProperty } = useAgentPrototypeStore();
  const [screen, setScreen] = useState<'wizard' | 'bulk'>('wizard');
  const owners = useMemo(
    () => state.owners.map((owner) => ({ id: owner.id, name: owner.name })),
    [state.owners],
  );

  if (!open) return null;

  const handlePublish = async (data: WizardPropertyData) => {
    const listingKind = data.listingKind === 'sale' ? 'sale' : 'rent';
    const typeId = data.propertySubtype || data.propertyType || '';
    const typeLabel = (typeId && subtypeLabel(typeId)) || typeId || 'Residential Home';
    const address = data.address.trim();
    const postcodeMatch = address.match(/([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\s*$/i);
    const longLease = listingKind === 'sale' && data.ownershipType === 'Long-Lease Ownership';

    const { property } = upsertAgentProperty({
      id: initialProperty?.id,
      ownerId: data.ownerId || owners[0]?.id || '',
      address,
      city: initialProperty?.city || state.agencyProfile.branchCity || 'Manchester',
      postcode: postcodeMatch?.[1]?.toUpperCase() || initialProperty?.postcode,
      propertyType: typeLabel,
      bedrooms: Number(data.bedrooms) || 0,
      bathrooms: Number(data.bathrooms) || 1,
      listingKind,
      canonicalPrice: Number(data.monthlyRent) || 0,
      occupancy: data.status === 'occupied' ? 'occupied' : 'vacant',
      currentTenantId: data.status === 'occupied' ? initialProperty?.currentTenantId ?? null : null,
      ownershipType: listingKind === 'sale' ? data.ownershipType || 'Full Ownership' : undefined,
      saleStatus: listingKind === 'sale' ? initialProperty?.saleStatus || 'Available' : undefined,
      leaseYearsRemaining: longLease ? Number(data.leaseYearsRemaining) || undefined : undefined,
      annualServiceCharge: longLease ? Number(data.annualServiceCharge) || undefined : undefined,
      councilTaxBand: data.councilTaxBand?.trim() || undefined,
      energyRating: data.epcRating?.trim() || undefined,
      keyFactsSummary: listingKind === 'sale' ? data.keyFactsSummary?.trim() || undefined : undefined,
      gasSafetyExpiry: data.gasSafetyExpiry || undefined,
      electricalReportExpiry: data.electricalReportExpiry || undefined,
      coverImage: data.images?.[0] || initialProperty?.coverImage,
    });

    onSaved?.(property);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[1200] overflow-y-auto bg-white">
      {screen === 'bulk' ? (
        <AgentBulkPropertyImport onBack={() => setScreen('wizard')} onComplete={onClose} />
      ) : (
        <AddPropertyWizard
          key={initialProperty?.id || 'new-agent-property'}
          variant="agent"
          owners={owners}
          isEditing={Boolean(initialProperty)}
          initialData={initialProperty ? toWizardData(initialProperty) : undefined}
          onBack={onClose}
          onBulkImport={initialProperty ? undefined : () => setScreen('bulk')}
          onPublish={handlePublish}
        />
      )}
    </div>
  );
};

export default AddAgentPropertyModal;
