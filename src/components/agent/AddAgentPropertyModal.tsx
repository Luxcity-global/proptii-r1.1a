import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { InfoButton } from '../common/InfoButton';
import { useAgentPrototypeStore } from '../../services/agentPrototypeStore';
import type { AgentProperty } from '../../types/agentPortal';

interface AddAgentPropertyModalProps {
  open: boolean;
  initialProperty?: AgentProperty | null;
  onClose: () => void;
  onSaved?: (property: AgentProperty) => void;
}

export const AddAgentPropertyModal: React.FC<AddAgentPropertyModalProps> = ({
  open,
  initialProperty,
  onClose,
  onSaved,
}) => {
  const { state, upsertAgentProperty } = useAgentPrototypeStore();

  const [listingKind, setListingKind] = useState<'rent' | 'sale'>('rent');
  const [ownerId, setOwnerId] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Manchester');
  const [postcode, setPostcode] = useState('');
  const [propertyType, setPropertyType] = useState('2-Bed Apartment');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('1');
  const [canonicalPrice, setCanonicalPrice] = useState('1750');
  const [occupancy, setOccupancy] = useState<'vacant' | 'occupied'>('vacant');
  const [ownershipType, setOwnershipType] = useState<'Full Ownership' | 'Long-Lease Ownership'>(
    'Full Ownership',
  );
  const [leaseYearsRemaining, setLeaseYearsRemaining] = useState('115');
  const [annualServiceCharge, setAnnualServiceCharge] = useState('2200');
  const [councilTaxBand, setCouncilTaxBand] = useState('C');
  const [energyRating, setEnergyRating] = useState('B');
  const [keyFactsSummary, setKeyFactsSummary] = useState('');
  const [gasSafetyExpiry, setGasSafetyExpiry] = useState('');
  const [electricalReportExpiry, setElectricalReportExpiry] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialProperty) {
      setListingKind(initialProperty.listingKind);
      setOwnerId(initialProperty.ownerId);
      setAddress(initialProperty.address);
      setCity(initialProperty.city);
      setPostcode(initialProperty.postcode || '');
      setPropertyType(initialProperty.propertyType);
      setBedrooms(String(initialProperty.bedrooms));
      setBathrooms(String(initialProperty.bathrooms));
      setCanonicalPrice(String(initialProperty.canonicalPrice));
      setOccupancy(initialProperty.occupancy);
      setOwnershipType(initialProperty.ownershipType || 'Full Ownership');
      setLeaseYearsRemaining(String(initialProperty.leaseYearsRemaining ?? 115));
      setAnnualServiceCharge(String(initialProperty.annualServiceCharge ?? 2200));
      setCouncilTaxBand(initialProperty.councilTaxBand || 'C');
      setEnergyRating(initialProperty.energyRating || 'B');
      setKeyFactsSummary(initialProperty.keyFactsSummary || '');
      setGasSafetyExpiry(initialProperty.gasSafetyExpiry || '');
      setElectricalReportExpiry(initialProperty.electricalReportExpiry || '');
    } else {
      setListingKind('rent');
      setOwnerId(state.owners[0]?.id || '');
      setAddress('');
      setCity(state.agencyProfile.branchCity || 'Manchester');
      setPostcode('');
      setPropertyType('2-Bed Apartment');
      setBedrooms('2');
      setBathrooms('1');
      setCanonicalPrice('1750');
      setOccupancy('vacant');
      setOwnershipType('Full Ownership');
      setLeaseYearsRemaining('115');
      setAnnualServiceCharge('2200');
      setCouncilTaxBand('C');
      setEnergyRating('B');
      setKeyFactsSummary('');
      const nextYear = new Date();
      nextYear.setUTCFullYear(nextYear.getUTCFullYear() + 1);
      const iso = nextYear.toISOString().slice(0, 10);
      setGasSafetyExpiry(iso);
      setElectricalReportExpiry(iso);
    }
  }, [open, initialProperty, state.owners, state.agencyProfile.branchCity]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim() || !ownerId) return;

    const { property } = upsertAgentProperty({
      id: initialProperty?.id,
      ownerId,
      address: address.trim(),
      city: city.trim() || 'Manchester',
      postcode: postcode.trim() || undefined,
      propertyType: propertyType.trim() || 'Residential Home',
      bedrooms: Number(bedrooms) || 1,
      bathrooms: Number(bathrooms) || 1,
      listingKind,
      canonicalPrice: Number(canonicalPrice) || 0,
      occupancy,
      currentTenantId: occupancy === 'occupied' ? initialProperty?.currentTenantId ?? null : null,
      ownershipType: listingKind === 'sale' ? ownershipType : undefined,
      saleStatus: listingKind === 'sale' ? (initialProperty?.saleStatus || 'Available') : undefined,
      leaseYearsRemaining:
        listingKind === 'sale' && ownershipType === 'Long-Lease Ownership'
          ? Number(leaseYearsRemaining) || undefined
          : undefined,
      annualServiceCharge:
        listingKind === 'sale' && ownershipType === 'Long-Lease Ownership'
          ? Number(annualServiceCharge) || undefined
          : undefined,
      councilTaxBand: councilTaxBand.trim() || undefined,
      energyRating: energyRating.trim() || undefined,
      keyFactsSummary: listingKind === 'sale' ? keyFactsSummary.trim() || undefined : undefined,
      gasSafetyExpiry: gasSafetyExpiry || undefined,
      electricalReportExpiry: electricalReportExpiry || undefined,
      coverImage: initialProperty?.coverImage,
    });

    onSaved?.(property);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-[2px] flex items-end md:items-center justify-center md:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={initialProperty ? 'Edit Property' : 'Add Property'}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-t-2xl md:rounded-2xl border border-[#E2E8F0] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-archivo text-lg font-bold text-[#14385C]">
              {initialProperty ? 'Edit Property Details' : 'Add Rent or Sale Home'}
            </h2>
            <p className="text-xs text-[#64748B]">
              Sets one canonical price and occupancy rule across Viewings, Clients, and Pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property modal"
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Listing Track Toggle */}
          <div>
            <label className="block text-sm font-semibold text-[#1E293B] mb-1.5">
              Listing Track *
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setListingKind('rent');
                  if (!initialProperty) setCanonicalPrice('1750');
                }}
                className={`min-h-[44px] rounded-xl border text-sm font-archivo font-semibold ${
                  listingKind === 'rent'
                    ? 'bg-[#E8F3F8] border-[#136C9E] text-[#136C9E]'
                    : 'bg-white border-[#E2E8F0] text-[#475569]'
                }`}
              >
                To Rent (Lettings)
              </button>
              <button
                type="button"
                onClick={() => {
                  setListingKind('sale');
                  if (!initialProperty) setCanonicalPrice('425000');
                }}
                className={`min-h-[44px] rounded-xl border text-sm font-archivo font-semibold ${
                  listingKind === 'sale'
                    ? 'bg-orange-50 border-[#DC5F12] text-[#DC5F12]'
                    : 'bg-white border-[#E2E8F0] text-[#475569]'
                }`}
              >
                For Sale (Property Sales)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Landlord / Property Owner *
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
              >
                {state.owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.entityType})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Property Street Address *
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                placeholder="e.g. 18 Portland Street, Manchester"
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                City *
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                {listingKind === 'rent' ? 'Monthly Rent (£ / month) *' : 'Guide Price (£) *'}
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={canonicalPrice}
                onChange={(e) => setCanonicalPrice(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Property Style
              </label>
              <input
                type="text"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                placeholder="e.g. 2-Bed Apartment"
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">Beds</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={bedrooms}
                  onChange={(e) => setBedrooms(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1E293B] mb-1">Baths</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={bathrooms}
                  onChange={(e) => setBathrooms(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
                />
              </div>
            </div>
          </div>

          {/* Occupancy */}
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2">
            <div className="flex items-center gap-1.5">
              <label className="text-sm font-semibold text-[#1E293B]">
                Current Occupancy Status
              </label>
              <InfoButton tipKey="occupied_24h_notice" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setOccupancy('vacant')}
                className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold px-3 ${
                  occupancy === 'vacant'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-white border-[#E2E8F0] text-[#475569]'
                }`}
              >
                Empty (1-Click Viewings)
              </button>
              <button
                type="button"
                onClick={() => setOccupancy('occupied')}
                className={`min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold px-3 ${
                  occupancy === 'occupied'
                    ? 'bg-amber-50 border-amber-400 text-amber-900'
                    : 'bg-white border-[#E2E8F0] text-[#475569]'
                }`}
              >
                Currently Lived In (24h Notice)
              </button>
            </div>
          </div>

          {/* Sale Specific Fields */}
          {listingKind === 'sale' && (
            <div className="rounded-xl bg-orange-50/50 border border-orange-200 p-4 space-y-4">
              <div className="flex items-center gap-1.5">
                <span className="font-archivo text-sm font-bold text-[#14385C]">
                  Key Property Facts for Buyers
                </span>
                <InfoButton tipKey="key_facts_for_buyers" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <div className="flex items-center gap-1.5 mb-1">
                    <label className="text-sm font-semibold text-[#1E293B]">
                      Ownership Type
                    </label>
                    <InfoButton tipKey="full_vs_long_lease_ownership" />
                  </div>
                  <select
                    value={ownershipType}
                    onChange={(e) =>
                      setOwnershipType(
                        e.target.value as 'Full Ownership' | 'Long-Lease Ownership',
                      )
                    }
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                  >
                    <option value="Full Ownership">Full Ownership</option>
                    <option value="Long-Lease Ownership">Long-Lease Ownership</option>
                  </select>
                </div>

                {ownershipType === 'Long-Lease Ownership' && (
                  <>
                    <div>
                      <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                        Years Remaining on Lease
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={leaseYearsRemaining}
                        onChange={(e) => setLeaseYearsRemaining(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                        Annual Service Charge (£)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={annualServiceCharge}
                        onChange={(e) => setAnnualServiceCharge(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                    Council Tax Band
                  </label>
                  <input
                    type="text"
                    value={councilTaxBand}
                    onChange={(e) => setCouncilTaxBand(e.target.value)}
                    placeholder="e.g. D"
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                    Energy Efficiency Rating
                  </label>
                  <select
                    value={energyRating}
                    onChange={(e) => setEnergyRating(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3 text-base md:text-sm text-[#1E293B]"
                  >
                    {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((band) => (
                      <option key={band} value={band}>
                        Band {band}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                    Buyer Key Facts Summary
                  </label>
                  <textarea
                    rows={2}
                    value={keyFactsSummary}
                    onChange={(e) => setKeyFactsSummary(e.target.value)}
                    placeholder="Parking, garden, restrictions, or shared access notes for buyers..."
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 text-base md:text-sm text-[#1E293B]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Safety Certificates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Annual Gas Safety Check Expiry
              </label>
              <input
                type="date"
                value={gasSafetyExpiry}
                onChange={(e) => setGasSafetyExpiry(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#1E293B] mb-1">
                Electrical Safety Report Expiry
              </label>
              <input
                type="date"
                value={electricalReportExpiry}
                onChange={(e) => setElectricalReportExpiry(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 text-base md:text-sm text-[#1E293B]"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#E2E8F0] flex gap-3 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-[#E2E8F0] text-sm font-semibold text-[#475569]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[44px] rounded-xl bg-[#DC5F12] hover:bg-[#BA4E0B] text-white font-archivo text-sm font-semibold"
          >
            {initialProperty ? 'Save Changes' : 'Save Property'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AddAgentPropertyModal;
