import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Crosshair,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ALL_PET_SPECIES_OPTIONS } from '../../lib/marketplaceCategories';
import type { DiscoveryCategoryKey, DiscoveryLocationResult } from '../../types/petoo';

export type GeolocationPermissionState =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported';

export interface ActiveLocationState {
  lat: number;
  lng: number;
  label: string;
  approximate: boolean;
  accuracyMeters: number | null;
  source: 'browser_geolocation' | 'manual_search' | 'map_pan';
}

export const DISCOVERY_CATEGORY_OPTIONS: Array<{
  key: DiscoveryCategoryKey;
  label: string;
}> = [
  { key: 'all', label: 'All Pet Care' },
  { key: 'veterinary_clinic', label: 'Veterinary Clinics' },
  { key: 'pet_hospital', label: 'Pet Hospitals' },
  { key: 'grooming', label: 'Grooming' },
  { key: 'boarding', label: 'Boarding' },
  { key: 'daycare', label: 'Daycare' },
  { key: 'training', label: 'Training' },
  { key: 'sitting', label: 'Pet Sitters' },
  { key: 'transport', label: 'Pet Transport' },
  { key: 'walking', label: 'Pet Walking' },
  { key: 'pet_shop', label: 'Pet Shops' },
  { key: 'other', label: 'Other Care' },
];

export const DISTANCE_PRESETS_KM = [2, 5, 10, 25, 50] as const;

const INPUT_CLASS =
  'px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

interface LocationDiscoveryControlsProps {
  activeLocation: ActiveLocationState | null;
  geoState: GeolocationPermissionState;
  geoMessage: string | null;
  onRequestCurrentLocation: () => void;
  manualQuery: string;
  onManualQueryChange: (val: string) => void;
  onManualLocationSubmit: (e: FormEvent) => void;
  manualCandidates: DiscoveryLocationResult[];
  manualSearching: boolean;
  onSelectManualCandidate: (loc: DiscoveryLocationResult) => void;
  onClearLocation: () => void;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  category: DiscoveryCategoryKey;
  onCategoryChange: (cat: DiscoveryCategoryKey) => void;
  species: string;
  onSpeciesChange: (sp: string) => void;
  radiusKm: number;
  onRadiusChange: (km: number) => void;
  sortBy: 'nearest' | 'rating' | 'relevant';
  onSortChange: (sort: 'nearest' | 'rating' | 'relevant') => void;
  verifiedOnly: boolean;
  onVerifiedOnlyChange: (val: boolean) => void;
  openNow: boolean;
  onOpenNowChange: (val: boolean) => void;
  viewMode: 'split' | 'list' | 'map';
  onViewModeChange: (mode: 'split' | 'list' | 'map') => void;
  onResetAll: () => void;
}

export function LocationDiscoveryControls({
  activeLocation,
  geoState,
  geoMessage,
  onRequestCurrentLocation,
  manualQuery,
  onManualQueryChange,
  onManualLocationSubmit,
  manualCandidates,
  manualSearching,
  onSelectManualCandidate,
  onClearLocation,
  searchQuery,
  onSearchQueryChange,
  category,
  onCategoryChange,
  species,
  onSpeciesChange,
  radiusKm,
  onRadiusChange,
  sortBy,
  onSortChange,
  verifiedOnly,
  onVerifiedOnlyChange,
  openNow,
  onOpenNowChange,
  viewMode,
  onViewModeChange,
  onResetAll,
}: LocationDiscoveryControlsProps) {
  const [customDistanceMode, setCustomDistanceMode] = useState(
    !DISTANCE_PRESETS_KM.includes(radiusKm as (typeof DISTANCE_PRESETS_KM)[number]),
  );
  const [customDistanceInput, setCustomDistanceInput] = useState(String(radiusKm));
  const [showFilters, setShowFilters] = useState(true);

  const handleApplyCustomDistance = () => {
    const parsed = Number(customDistanceInput);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
      onRadiusChange(Math.round(parsed));
    }
  };

  return (
    <div className="space-y-4">
      {/* Location Permission & Manual Location Card */}
      <div className="earthy-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
              <LocateFixed className="w-4 h-4 shrink-0" />
              <span>Location-Aware Pet Care Finder</span>
            </div>
            <p className="text-xs sm:text-sm text-[#876A55] dark:text-[#C5A58C] max-w-2xl leading-relaxed">
              We request your location only when you choose to share it so we can measure accurate
              distances to nearby veterinarians and pet-care providers. Your live coordinates stay
              in your active session and are never stored permanently.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={geoState === 'requesting'}
              onClick={onRequestCurrentLocation}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 cursor-pointer transition-colors shadow-sm"
            >
              <Crosshair className="w-4 h-4 shrink-0" />
              <span>
                {geoState === 'requesting'
                  ? 'Detecting Location...'
                  : 'Find pet care near me'}
              </span>
            </button>

            {activeLocation && (
              <button
                type="button"
                onClick={onClearLocation}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] rounded-xl cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear Location</span>
              </button>
            )}
          </div>
        </div>

        {/* Manual City / Locality / PIN Search */}
        <form onSubmit={onManualLocationSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <MapPin className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => onManualQueryChange(e.target.value)}
              placeholder="Or enter city, locality, neighborhood, or PIN / postal code (e.g. Indiranagar Bengaluru, 560038)..."
              aria-label="Enter city, locality, or PIN code"
              className={`w-full pl-10 pr-3.5 ${INPUT_CLASS}`}
            />
          </div>
          <button
            type="submit"
            disabled={manualSearching || manualQuery.trim().length < 2}
            className="px-4 py-2.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8] dark:bg-[#402B1E] hover:bg-[#E8D3BF] dark:hover:bg-[#57402F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap"
          >
            {manualSearching ? 'Locating...' : 'Set Area'}
          </button>
        </form>

        {/* Disambiguation candidates if geocoder returned multiple areas */}
        {manualCandidates.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#876A55] dark:text-[#C5A58C] font-medium">
              Select matching area:
            </span>
            {manualCandidates.slice(0, 4).map((cand, idx) => (
              <button
                key={`${cand.formattedAddress}-${idx}`}
                type="button"
                onClick={() => onSelectManualCandidate(cand)}
                className="px-3 py-1.5 rounded-xl bg-[#F5E6D5] dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] hover:border-[#A95025] cursor-pointer transition-colors"
              >
                {cand.formattedAddress}
              </button>
            ))}
          </div>
        )}

        {/* Active Location & Geolocation Feedback Banner */}
        {(activeLocation || geoMessage) && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            {activeLocation ? (
              <div className="flex flex-wrap items-center gap-2 text-[#60351F] dark:text-[#FFF1E3]">
                <MapPin className="w-3.5 h-3.5 text-[#788653] dark:text-[#A1AD75] shrink-0" />
                <span>
                  Searching within{' '}
                  <strong className="font-mono tabular-nums">{radiusKm} km</strong> of{' '}
                  <strong>{activeLocation.label}</strong>
                </span>
                {activeLocation.approximate && (
                  <span className="inline-flex items-center gap-1 text-[#A95025] dark:text-[#E9B78F] font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Approximate location
                    {activeLocation.accuracyMeters
                      ? ` (±${(activeLocation.accuracyMeters / 1000).toFixed(1)} km accuracy)`
                      : ''}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[#876A55] dark:text-[#C5A58C]">
                No location selected yet — enter a city/PIN or click &ldquo;Find pet care near
                me&rdquo; to see distances and local map pins.
              </span>
            )}

            {geoMessage && (
              <span
                role="status"
                className="text-xs text-[#A95025] dark:text-[#E9B78F] font-medium"
              >
                {geoMessage}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Category Chips Strip */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {DISCOVERY_CATEGORY_OPTIONS.map((cat) => {
          const active = category === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => onCategoryChange(cat.key)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-2xl border shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42] shadow-sm'
                  : 'earthy-card text-[#60351F] dark:text-[#FFF1E3] hover:border-[#A95025] dark:hover:border-[#D77A42]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Search, Distance, Sort & View Controls Card */}
      <div className="earthy-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search veterinarians or pet services near you..."
              aria-label="Search veterinarians or pet services near you"
              className={`w-full pl-10 pr-3.5 ${INPUT_CLASS}`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={species}
              onChange={(e) => onSpeciesChange(e.target.value)}
              aria-label="Filter by pet species"
              className={INPUT_CLASS}
            >
              <option value="all">All Pet Species</option>
              {ALL_PET_SPECIES_OPTIONS.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) =>
                onSortChange(e.target.value as 'nearest' | 'rating' | 'relevant')
              }
              aria-label="Sort results"
              className={INPUT_CLASS}
            >
              <option value="nearest">Nearest first</option>
              <option value="rating">Highest rated</option>
              <option value="relevant">Most relevant</option>
            </select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl cursor-pointer hover:border-[#A95025]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="pt-3 border-t border-[#E8D3BF] dark:border-[#57402F] flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
            {/* Distance Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3] mr-1">
                Distance:
              </span>
              {DISTANCE_PRESETS_KM.map((km) => {
                const active = !customDistanceMode && radiusKm === km;
                return (
                  <button
                    key={km}
                    type="button"
                    onClick={() => {
                      setCustomDistanceMode(false);
                      setCustomDistanceInput(String(km));
                      onRadiusChange(km);
                    }}
                    className={`px-2.5 py-1.5 font-mono font-semibold rounded-xl border tabular-nums cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                        : 'bg-[#F5E6D5]/65 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025]'
                    }`}
                  >
                    {km} km
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setCustomDistanceMode((v) => !v)}
                className={`px-2.5 py-1.5 font-semibold rounded-xl border cursor-pointer transition-colors ${
                  customDistanceMode
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                    : 'bg-[#F5E6D5]/65 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025]'
                }`}
              >
                Custom
              </button>

              {customDistanceMode && (
                <div className="inline-flex items-center gap-1.5 ml-1">
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={customDistanceInput}
                    onChange={(e) => setCustomDistanceInput(e.target.value)}
                    aria-label="Custom radius in kilometers"
                    className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-lg text-[#60351F] dark:text-[#FFF1E3]"
                  />
                  <span className="text-[#876A55] dark:text-[#C5A58C]">km</span>
                  <button
                    type="button"
                    onClick={handleApplyCustomDistance}
                    className="px-2.5 py-1 font-semibold bg-[#788653] text-white rounded-lg cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              )}
            </div>

            {/* Toggles & Map/List Switcher */}
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#60351F] dark:text-[#FFF1E3] font-medium">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => onVerifiedOnlyChange(e.target.checked)}
                  className="accent-[#788653] rounded"
                />
                <ShieldCheck className="w-3.5 h-3.5 text-[#788653] dark:text-[#A1AD75]" />
                <span>PetOo Verified Only</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#60351F] dark:text-[#FFF1E3] font-medium">
                <input
                  type="checkbox"
                  checked={openNow}
                  onChange={(e) => onOpenNowChange(e.target.checked)}
                  className="accent-[#A95025] rounded"
                />
                <span>Open Now</span>
              </label>

              {/* Map / Split / List Switch */}
              <div className="inline-flex p-0.5 rounded-xl bg-[#F0DCC8]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F]">
                {(
                  [
                    { id: 'split', label: 'Map + List', icon: MapIcon },
                    { id: 'list', label: 'List', icon: List },
                    { id: 'map', label: 'Map', icon: MapIcon },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = viewMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onViewModeChange(m.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FFF9F2] dark:bg-[#402B1E] text-[#A95025] dark:text-[#E9B78F] shadow-sm'
                          : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onResetAll}
                className="text-[#A95025] dark:text-[#E9B78F] font-semibold hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
