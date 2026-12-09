export type HomeAudience = 'renters' | 'landlords' | 'agents';

interface AudienceTogglePillProps {
  value: HomeAudience;
  onChange: (audience: HomeAudience) => void;
}

const OPTIONS: { value: HomeAudience; label: string }[] = [
  { value: 'renters', label: 'Rent or Buy a Home' },
  { value: 'landlords', label: 'Private Landlords & Sellers' },
  { value: 'agents', label: 'For Estate Agents' },
];

/** Guest-only hero toggle that switches the home hero between renter/buyer, landlord/seller, and estate agent experiences. */
export const AudienceTogglePill = ({ value, onChange }: AudienceTogglePillProps) => (
  <div
    className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-2xl sm:rounded-full bg-black/35 backdrop-blur-md border border-white/20 p-1.5 mb-6 md:mb-8 max-w-full"
    role="tablist"
    aria-label="Who are you?"
    data-testid="home-audience-toggle"
  >
    {OPTIONS.map((option) => {
      const selected = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={selected}
          onClick={() => !selected && onChange(option.value)}
          className={`min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl sm:rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
            selected ? 'bg-white text-[#14385C] shadow-sm' : 'text-white/90 hover:text-white hover:bg-white/10'
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
