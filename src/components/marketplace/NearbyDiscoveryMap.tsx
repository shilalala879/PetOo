import { useCallback, useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Building2,
  LocateFixed,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Stethoscope,
} from 'lucide-react';
import type { DiscoveryCategoryKey, DiscoveryProviderItem } from '../../types/petoo';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
const MAPS_MAP_ID =
  (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined)?.trim() || 'DEMO_MAP_ID';
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 };

function approxDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const val =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(val), Math.sqrt(1 - val));
}

function getMarkerAppearance(item: DiscoveryProviderItem): {
  background: string;
  borderColor: string;
  glyphColor: string;
  glyphText: string;
} {
  if (item.isPetooVerified) {
    if (item.categoryKey === 'veterinary_clinic' || item.categoryKey === 'pet_hospital') {
      return {
        background: '#A95025',
        borderColor: '#60351F',
        glyphColor: '#FFF9F2',
        glyphText: item.categoryKey === 'pet_hospital' ? 'H+' : 'Rx',
      };
    }
    return {
      background: '#788653',
      borderColor: '#495438',
      glyphColor: '#FFF9F2',
      glyphText: getCategoryGlyph(item.categoryKey),
    };
  }

  if (item.verificationTier === 'petoo_registered') {
    return {
      background: '#C98A3F',
      borderColor: '#60351F',
      glyphColor: '#FFF9F2',
      glyphText: getCategoryGlyph(item.categoryKey),
    };
  }

  // External Google Maps listing
  return {
    background: '#60351F',
    borderColor: '#D8B995',
    glyphColor: '#F5E6D5',
    glyphText: getCategoryGlyph(item.categoryKey),
  };
}

function getCategoryGlyph(cat: Exclude<DiscoveryCategoryKey, 'all'>): string {
  switch (cat) {
    case 'veterinary_clinic':
      return 'V';
    case 'pet_hospital':
      return 'H';
    case 'grooming':
      return 'G';
    case 'boarding':
      return 'B';
    case 'daycare':
      return 'D';
    case 'training':
      return 'T';
    case 'sitting':
      return 'S';
    case 'transport':
      return 'R';
    case 'walking':
      return 'W';
    case 'pet_shop':
      return 'P';
    default:
      return '•';
  }
}

interface MapInnerProps {
  center: { lat: number; lng: number };
  userLocation: { lat: number; lng: number; approximate: boolean } | null;
  items: DiscoveryProviderItem[];
  selectedItem: DiscoveryProviderItem | null;
  onSelectItem: (item: DiscoveryProviderItem | null) => void;
  onOpenDetail: (item: DiscoveryProviderItem) => void;
  onSearchThisArea: (newCenter: { lat: number; lng: number }, suggestedRadiusKm: number) => void;
}

function MapViewportController({
  center,
  userLocation,
  items,
  selectedItem,
  onSelectItem,
  onOpenDetail,
  onSearchThisArea,
}: MapInnerProps) {
  const map = useMap();
  const status = useApiLoadingStatus();
  const [cameraMovedFar, setCameraMovedFar] = useState(false);
  const [pendingCameraCenter, setPendingCameraCenter] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [pendingRadiusKm, setPendingRadiusKm] = useState<number>(10);

  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [status]);

  // Recenter smoothly when explicit location center changes
  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    setCameraMovedFar(false);
  }, [map, center.lat, center.lng]);

  // Center on selected item if it has coordinates
  useEffect(() => {
    if (!map || !selectedItem?.latitude || !selectedItem?.longitude) return;
    map.panTo({ lat: selectedItem.latitude, lng: selectedItem.longitude });
  }, [map, selectedItem?.id, selectedItem?.latitude, selectedItem?.longitude]);

  const handleIdle = useCallback(() => {
    if (!map) return;
    const c = map.getCenter();
    if (!c) return;
    const nextCenter = { lat: c.lat(), lng: c.lng() };
    const shift = approxDistanceKm(center, nextCenter);
    if (shift >= 1.2) {
      const bounds = map.getBounds();
      let estRadius = 10;
      if (bounds) {
        const ne = bounds.getNorthEast();
        estRadius = Math.max(2, Math.min(50, Math.round(approxDistanceKm(nextCenter, { lat: ne.lat(), lng: ne.lng() }))));
      }
      setPendingCameraCenter(nextCenter);
      setPendingRadiusKm(estRadius);
      setCameraMovedFar(true);
    } else {
      setCameraMovedFar(false);
    }
  }, [map, center]);

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('idle', handleIdle);
    return () => {
      listener.remove();
    };
  }, [map, handleIdle]);

  const handleZoomIn = () => {
    if (!map) return;
    const z = map.getZoom() ?? 12;
    map.setZoom(Math.min(19, z + 1));
  };

  const handleZoomOut = () => {
    if (!map) return;
    const z = map.getZoom() ?? 12;
    map.setZoom(Math.max(4, z - 1));
  };

  const handleRecenter = () => {
    if (!map) return;
    map.panTo(userLocation ?? center);
    map.setZoom(13);
    setCameraMovedFar(false);
  };

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-[#F0DCC8]/60 dark:bg-[#21150F] rounded-3xl">
        <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
          Interactive map unavailable right now
        </p>
        <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] max-w-sm">
          Nearby PetOo verified veterinarians and businesses remain fully searchable in the list
          alongside direct Directions links.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      <GoogleMap
        mapId={MAPS_MAP_ID}
        defaultCenter={center}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={false}
        internalUsageAttributionIds={ATTRIBUTION_IDS}
        className="w-full h-full rounded-3xl overflow-hidden"
      >
        {/* User Location Pin */}
        {userLocation && (
          <AdvancedMarker
            position={{ lat: userLocation.lat, lng: userLocation.lng }}
            title={
              userLocation.approximate
                ? 'Your approximate location'
                : 'Your selected search location'
            }
          >
            <div className="relative flex items-center justify-center">
              <span className="w-6 h-6 rounded-full bg-[#A95025]/25 animate-ping absolute" />
              <span className="w-4 h-4 rounded-full bg-[#A95025] border-2 border-[#FFF9F2] shadow-md relative" />
            </div>
          </AdvancedMarker>
        )}

        {/* Nearby Business & Veterinarian Markers */}
        {items
          .filter(
            (item) =>
              typeof item.latitude === 'number' && typeof item.longitude === 'number',
          )
          .map((item) => {
            const appearance = getMarkerAppearance(item);
            const isSelected = selectedItem?.id === item.id;
            return (
              <AdvancedMarker
                key={item.id}
                position={{ lat: item.latitude!, lng: item.longitude! }}
                title={`${item.name} (${item.categoryLabel})`}
                zIndex={isSelected ? 50 : item.isPetooVerified ? 20 : 10}
                onClick={() => onSelectItem(item)}
              >
                <Pin
                  background={appearance.background}
                  borderColor={appearance.borderColor}
                  glyphColor={appearance.glyphColor}
                  scale={isSelected ? 1.32 : 1.05}
                >
                  <span className="text-[10px] font-bold font-mono">{appearance.glyphText}</span>
                </Pin>
              </AdvancedMarker>
            );
          })}

        {/* Selected Provider InfoWindow */}
        {selectedItem &&
          typeof selectedItem.latitude === 'number' &&
          typeof selectedItem.longitude === 'number' && (
            <InfoWindow
              position={{ lat: selectedItem.latitude, lng: selectedItem.longitude }}
              onCloseClick={() => onSelectItem(null)}
              pixelOffset={[0, -34]}
            >
              <div className="max-w-[240px] p-1 space-y-1.5 text-[#60351F]">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  {selectedItem.entityKind === 'veterinarian' ? (
                    <Stethoscope className="w-3.5 h-3.5 text-[#A95025] shrink-0" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-[#788653] shrink-0" />
                  )}
                  <span className="truncate">{selectedItem.categoryLabel}</span>
                </div>

                <p className="font-bold text-sm leading-snug text-[#60351F]">
                  {selectedItem.name}
                </p>

                {selectedItem.isPetooVerified ? (
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5B683E]">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>PetOo Verified</span>
                  </p>
                ) : selectedItem.isPetooRegistered ? (
                  <p className="text-[11px] font-medium text-[#A95025]">
                    Registered on PetOo (Verification Pending)
                  </p>
                ) : (
                  <p className="text-[11px] text-[#876A55]">
                    Google Maps Listing · Credentials Not Verified
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#876A55] font-mono tabular-nums">
                  {selectedItem.distanceKm !== null && (
                    <span>{selectedItem.distanceKm.toFixed(1)} km</span>
                  )}
                  {selectedItem.averageRating !== null && (
                    <span className="inline-flex items-center gap-0.5 text-[#A95025] font-semibold">
                      <Star className="w-3 h-3 fill-current" />
                      {selectedItem.averageRating.toFixed(1)}
                    </span>
                  )}
                </div>

                {selectedItem.address && (
                  <p className="text-[11px] text-[#876A55] line-clamp-2">
                    {selectedItem.address}
                  </p>
                )}

                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(selectedItem)}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-[#A95025] text-white rounded-lg cursor-pointer hover:bg-[#8E411C]"
                  >
                    Details
                  </button>
                  {selectedItem.directionsUrl && (
                    <a
                      href={selectedItem.directionsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-[#E8D3BF] text-[#60351F] rounded-lg hover:bg-[#F5E6D5]"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>Directions</span>
                    </a>
                  )}
                </div>
              </div>
            </InfoWindow>
          )}
      </GoogleMap>

      {/* Search This Area CTA */}
      {cameraMovedFar && pendingCameraCenter && (
        <button
          type="button"
          onClick={() => {
            setCameraMovedFar(false);
            onSearchThisArea(pendingCameraCenter, pendingRadiusKm);
          }}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFF9F2] dark:bg-[#302016] text-[#A95025] dark:text-[#E9B78F] border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl shadow-lg hover:border-[#A95025] cursor-pointer transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Search this area</span>
        </button>
      )}

      {/* Custom Map Zoom & Recenter Controls */}
      <div className="absolute bottom-4 right-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in"
          className="w-9 h-9 rounded-xl bg-[#FFF9F2]/95 dark:bg-[#302016]/95 border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] flex items-center justify-center shadow-md hover:border-[#A95025] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          className="w-9 h-9 rounded-xl bg-[#FFF9F2]/95 dark:bg-[#302016]/95 border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] flex items-center justify-center shadow-md hover:border-[#A95025] cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="Recenter map"
          className="w-9 h-9 rounded-xl bg-[#FFF9F2]/95 dark:bg-[#302016]/95 border border-[#E8D3BF] dark:border-[#57402F] text-[#A95025] dark:text-[#E9B78F] flex items-center justify-center shadow-md hover:border-[#A95025] cursor-pointer"
        >
          <LocateFixed className="w-4 h-4" />
        </button>
      </div>

      {/* Category Marker Legend */}
      <div className="hidden sm:flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-xl bg-[#FFF9F2]/92 dark:bg-[#302016]/92 border border-[#E8D3BF] dark:border-[#57402F] text-[11px] text-[#60351F] dark:text-[#FFF1E3] shadow-sm absolute bottom-4 left-3 z-10">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#A95025]" />
          <span>PetOo Verified Vet</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#788653]" />
          <span>PetOo Verified Service</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#60351F]" />
          <span>Google Maps Listing</span>
        </span>
      </div>
    </div>
  );
}

interface NearbyDiscoveryMapProps {
  center: { lat: number; lng: number } | null;
  userLocation: { lat: number; lng: number; approximate: boolean } | null;
  items: DiscoveryProviderItem[];
  selectedItem: DiscoveryProviderItem | null;
  onSelectItem: (item: DiscoveryProviderItem | null) => void;
  onOpenDetail: (item: DiscoveryProviderItem) => void;
  onSearchThisArea: (newCenter: { lat: number; lng: number }, suggestedRadiusKm: number) => void;
}

export function NearbyDiscoveryMap({
  center,
  userLocation,
  items,
  selectedItem,
  onSelectItem,
  onOpenDetail,
  onSearchThisArea,
}: NearbyDiscoveryMapProps) {
  const effectiveCenter = center ?? DEFAULT_CENTER;

  if (!MAPS_API_KEY) {
    return (
      <div className="earthy-card rounded-3xl h-[440px] lg:h-[600px] flex flex-col items-center justify-center p-6 text-center space-y-2">
        <p className="font-display text-base font-semibold text-[#60351F] dark:text-[#FFF1E3]">
          Google Maps Preview Key Pending
        </p>
        <p className="text-xs text-[#876A55] dark:text-[#C5A58C] max-w-sm leading-relaxed">
          Configure <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> to render the
          interactive nearby map. Distance filtering and PetOo provider discovery continue to work
          in list view.
        </p>
      </div>
    );
  }

  return (
    <div className="earthy-card rounded-3xl overflow-hidden h-[440px] lg:h-[600px] relative">
      <APIProvider apiKey={MAPS_API_KEY} libraries={['marker']}>
        <MapViewportController
          center={effectiveCenter}
          userLocation={userLocation}
          items={items}
          selectedItem={selectedItem}
          onSelectItem={onSelectItem}
          onOpenDetail={onOpenDetail}
          onSearchThisArea={onSearchThisArea}
        />
      </APIProvider>
    </div>
  );
}
