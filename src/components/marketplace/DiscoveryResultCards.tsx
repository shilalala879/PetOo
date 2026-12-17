import {
  Award,
  Building2,
  Clock,
  Info,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Star,
  Stethoscope,
} from 'lucide-react';
import { formatMoneyFromCents, ServiceCategoryVisual } from '../../lib/marketplaceCategories';
import type { DiscoveryPhotoAttribution, DiscoveryProviderItem } from '../../types/petoo';

export function DiscoveryVerificationBadge({
  item,
}: {
  item: Pick<DiscoveryProviderItem, 'verificationTier'>;
}) {
  if (item.verificationTier === 'petoo_verified') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B683E] dark:text-[#A1AD75]">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>PetOo Verified</span>
      </span>
    );
  }
  if (item.verificationTier === 'petoo_registered') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>Registered on PetOo · Verification Pending</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#876A55] dark:text-[#C5A58C]">
      <Info className="w-3.5 h-3.5 shrink-0" />
      <span>Google Maps Listing · Credentials Not Verified</span>
    </span>
  );
}

function PhotoAttributionOverlay({
  attributions,
}: {
  attributions: DiscoveryPhotoAttribution[];
}) {
  if (!attributions || attributions.length === 0) return null;
  return (
    <div className="px-2.5 py-1 bg-[#21150F]/75 backdrop-blur-xs text-[10px] text-[#FFF1E3] flex flex-wrap items-center gap-1">
      <span>Photo:</span>
      {attributions.map((attr, idx) => (
        <span key={`${attr.displayName}-${idx}`} className="inline-flex items-center gap-1">
          {attr.uri ? (
            <a
              href={attr.uri}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="underline hover:text-[#E9B78F]"
            >
              {attr.displayName}
            </a>
          ) : (
            <span>{attr.displayName}</span>
          )}
          {idx < attributions.length - 1 ? <span>,</span> : null}
        </span>
      ))}
    </div>
  );
}

function DistanceReadout({
  distanceKm,
  approximateLocation,
}: {
  distanceKm: number | null;
  approximateLocation?: boolean;
}) {
  if (distanceKm === null) {
    return (
      <span className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
        Distance unavailable
      </span>
    );
  }
  const formatted =
    distanceKm < 1
      ? `${Math.max(50, Math.round(distanceKm * 1000))} m`
      : `${distanceKm.toFixed(1)} km`;
  return (
    <span className="font-mono font-semibold text-xs text-[#A95025] dark:text-[#E9B78F] tabular-nums">
      {approximateLocation ? `~${formatted}` : formatted} away
    </span>
  );
}

function OpenHoursLine({ item }: { item: DiscoveryProviderItem }) {
  if (item.openNow === null && !item.openingHoursSummary) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <Clock className="w-3.5 h-3.5 text-[#876A55] dark:text-[#C5A58C] shrink-0" />
      {item.openNow === true && (
        <span className="font-semibold text-[#5B683E] dark:text-[#A1AD75]">Open now</span>
      )}
      {item.openNow === false && (
        <span className="font-semibold text-red-700 dark:text-red-300">Closed now</span>
      )}
      {item.openNow !== null && item.openingHoursSummary && (
        <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
          ·
        </span>
      )}
      {item.openingHoursSummary && (
        <span className="text-[#876A55] dark:text-[#C5A58C] truncate">
          {item.openingHoursSummary}
        </span>
      )}
    </div>
  );
}

export interface DiscoveryCardProps {
  item: DiscoveryProviderItem;
  isSelected?: boolean;
  approximateLocation?: boolean;
  onSelect: (item: DiscoveryProviderItem) => void;
  onOpenDetail: (item: DiscoveryProviderItem) => void;
}

export function VeterinarianDiscoveryCard({
  item,
  isSelected = false,
  approximateLocation = false,
  onSelect,
  onOpenDetail,
}: DiscoveryCardProps) {
  return (
    <article
      onClick={() => onSelect(item)}
      className={`earthy-card rounded-3xl overflow-hidden flex flex-col cursor-pointer transition-all ${
        isSelected
          ? 'ring-2 ring-[#A95025] dark:ring-[#D77A42] border-[#A95025] dark:border-[#D77A42] shadow-md'
          : 'hover:border-[#A95025]/60 dark:hover:border-[#D77A42]/60'
      }`}
    >
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          {/* Top row: Category + Verification */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
              <Stethoscope className="w-3.5 h-3.5 shrink-0" />
              <span>{item.categoryLabel}</span>
            </span>
            <DiscoveryVerificationBadge item={item} />
          </div>

          {/* Vet Photo + Name + Clinic */}
          <div className="flex items-start gap-3.5">
            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] shrink-0 relative">
              {item.photoUrl ? (
                <img
                  src={item.photoUrl}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <ServiceCategoryVisual
                  category="Veterinary services"
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3] leading-snug truncate">
                {item.entityKind === 'veterinarian' && !/^dr\.?\s/i.test(item.name)
                  ? `Dr. ${item.name}`
                  : item.name}
              </h3>

              {(item.specialization || item.qualification) && (
                <p className="text-xs font-medium text-[#788653] dark:text-[#A1AD75] truncate">
                  {[item.specialization, item.qualification].filter(Boolean).join(' · ')}
                </p>
              )}

              {item.clinicName && item.clinicName !== item.name && (
                <p className="text-xs text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-1 truncate">
                  <Building2 className="w-3.5 h-3.5 text-[#876A55] dark:text-[#C5A58C] shrink-0" />
                  <span className="truncate">{item.clinicName}</span>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                <DistanceReadout
                  distanceKm={item.distanceKm}
                  approximateLocation={approximateLocation}
                />
                {item.averageRating !== null && (
                  <>
                    <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {item.averageRating.toFixed(1)}
                      {item.reviewCount !== null ? ` (${item.reviewCount})` : ''}
                    </span>
                  </>
                )}
                {typeof item.yearsExperience === 'number' && item.yearsExperience > 0 && (
                  <>
                    <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#876A55] dark:text-[#C5A58C] font-mono tabular-nums">
                      <Award className="w-3 h-3" />
                      {item.yearsExperience} yrs
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {item.photoAttributions.length > 0 && (
            <div className="rounded-xl overflow-hidden">
              <PhotoAttributionOverlay attributions={item.photoAttributions} />
            </div>
          )}

          {/* Address, Hours, Phone, Species */}
          <div className="space-y-1.5 text-xs text-[#876A55] dark:text-[#C5A58C]">
            {item.address && (
              <p className="flex items-start gap-1.5 leading-relaxed">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{item.address}</span>
              </p>
            )}

            <OpenHoursLine item={item} />

            {item.phone && (
              <p className="flex items-center gap-1.5 font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <a
                  href={`tel:${item.phone}`}
                  onClick={(e) => e.stopPropagation()}
                  className="hover:text-[#A95025] dark:hover:text-[#E9B78F] hover:underline"
                >
                  {item.phone}
                </a>
              </p>
            )}

            {item.supportedSpecies.length > 0 && (
              <p className="text-[11px] text-[#60351F]/80 dark:text-[#FFF1E3]/80">
                Species: {item.supportedSpecies.slice(0, 5).join(', ')}
              </p>
            )}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="pt-3 border-t border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            {typeof item.consultationFeeCents === 'number' ? (
              <p className="font-mono text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                {formatMoneyFromCents(item.consultationFeeCents, item.currency || 'USD')}{' '}
                <span className="font-sans text-[11px] font-normal text-[#876A55] dark:text-[#C5A58C]">
                  consult
                </span>
              </p>
            ) : (
              <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] truncate">
                {item.dataSourceLabel}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {item.directionsUrl && (
              <a
                href={item.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] rounded-xl transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Directions</span>
              </a>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(item);
              }}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors whitespace-nowrap"
            >
              {item.isBookableOnPetoo ? 'View & Book' : 'View Profile'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export function PetServiceDiscoveryCard({
  item,
  isSelected = false,
  approximateLocation = false,
  onSelect,
  onOpenDetail,
}: DiscoveryCardProps) {
  return (
    <article
      onClick={() => onSelect(item)}
      className={`earthy-card rounded-3xl overflow-hidden flex flex-col cursor-pointer transition-all ${
        isSelected
          ? 'ring-2 ring-[#A95025] dark:ring-[#D77A42] border-[#A95025] dark:border-[#D77A42] shadow-md'
          : 'hover:border-[#A95025]/60 dark:hover:border-[#D77A42]/60'
      }`}
    >
      <div className="aspect-[16/9] bg-[#F0DCC8] dark:bg-[#402B1E] overflow-hidden relative">
        <ServiceCategoryVisual
          category={item.categoryLabel}
          imageUrl={item.photoUrl}
          alt={item.name}
          className="w-full h-full object-cover"
        />
        {item.photoAttributions.length > 0 && (
          <div className="absolute bottom-0 inset-x-0">
            <PhotoAttributionOverlay attributions={item.photoAttributions} />
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#788653] dark:text-[#A1AD75] truncate">
              {item.categoryLabel}
            </span>
            {item.averageRating !== null && (
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums shrink-0">
                <Star className="w-3.5 h-3.5 fill-current" />
                {item.averageRating.toFixed(1)}
                {item.reviewCount !== null ? ` (${item.reviewCount})` : ''}
              </span>
            )}
          </div>

          <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3] leading-snug">
            {item.name}
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <DiscoveryVerificationBadge item={item} />
          </div>

          <div className="space-y-1.5 pt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
            <div className="flex flex-wrap items-center gap-2">
              <DistanceReadout
                distanceKm={item.distanceKm}
                approximateLocation={approximateLocation}
              />
              {item.city && (
                <>
                  <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                    ·
                  </span>
                  <span>{item.city}</span>
                </>
              )}
            </div>

            {item.address && (
              <p className="flex items-start gap-1.5 leading-relaxed">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{item.address}</span>
              </p>
            )}

            <OpenHoursLine item={item} />

            {item.phone && (
              <p className="flex items-center gap-1.5 font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <a
                  href={`tel:${item.phone}`}
                  onClick={(e) => e.stopPropagation()}
                  className="hover:text-[#A95025] dark:hover:text-[#E9B78F] hover:underline"
                >
                  {item.phone}
                </a>
              </p>
            )}

            {item.supportedSpecies.length > 0 && (
              <p className="text-[11px] text-[#60351F]/80 dark:text-[#FFF1E3]/80">
                Supports: {item.supportedSpecies.slice(0, 5).join(', ')}
              </p>
            )}

            {item.servicesPreview && item.servicesPreview.length > 0 && (
              <p className="text-[11px] text-[#60351F] dark:text-[#FFF1E3] line-clamp-1">
                Services: {item.servicesPreview.map((s) => s.name).join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            {typeof item.minPriceCents === 'number' ? (
              <p className="font-mono text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                From {formatMoneyFromCents(item.minPriceCents, item.currency || 'INR')}
              </p>
            ) : (
              <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] truncate">
                {item.source === 'google_places' ? 'Google Maps result' : 'PetOo Care Partner'}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {item.directionsUrl && (
              <a
                href={item.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/80 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] rounded-xl transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Directions</span>
              </a>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetail(item);
              }}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors whitespace-nowrap"
            >
              {item.isPetooVerified && item.entityKind === 'business'
                ? 'Open Storefront'
                : 'View Details'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
