import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Building2,
  CalendarRange,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileText,
  MapPin,
  MessageSquare,
  Search,
  Star,
  X,
} from 'lucide-react';
import { extractErrorMessage } from '../../lib/firebase';
import {
  fetchMarketplaceBusinesses,
  fetchMarketplaceCategories,
  fetchMarketplaceServices,
  fetchOwnerMarketplaceBookings,
  submitMarketplaceReview,
  updateOwnerMarketplaceBooking,
} from '../../lib/marketplaceApi';
import {
  ALL_PET_SPECIES_OPTIONS,
  formatMoneyFromCents,
  ServiceCategoryVisual,
} from '../../lib/marketplaceCategories';
import type {
  BusinessBookingItem,
  BusinessCategoryItem,
  BusinessServiceItem,
  MarketplaceBusinessListing,
  PetRecord,
} from '../../types/petoo';
import { BusinessMessagesSection } from '../business/BusinessMessagesSection';
import { BusinessPublicProfileView } from './BusinessPublicProfileView';

interface OwnerMarketplaceSectionProps {
  pets: PetRecord[];
  onAddPetFirst: () => void;
}

const INPUT_CLASS =
  'px-3 py-2 text-sm bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] text-[#29243D] dark:text-[#F6F3FF] placeholder-[#77718B] dark:placeholder-[#AAA5C1] rounded-xl focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]';

export function OwnerMarketplaceSection({
  pets,
  onAddPetFirst,
}: OwnerMarketplaceSectionProps) {
  const { businessId } = useParams<{ businessId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTabParam = searchParams.get('tab');
  const [sectionTab, setSectionTab] = useState<'discover' | 'bookings' | 'messages'>(
    initialTabParam === 'bookings' || initialTabParam === 'messages'
      ? initialTabParam
      : 'discover',
  );
  const [discoverMode, setDiscoverMode] = useState<'services' | 'businesses'>('services');

  const [q, setQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [speciesFilter, setSpeciesFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('');
  const [minPriceInr, setMinPriceInr] = useState('');
  const [maxPriceInr, setMaxPriceInr] = useState('');
  const [sortBy, setSortBy] = useState('rating');

  const [categories, setCategories] = useState<BusinessCategoryItem[]>([]);
  const [services, setServices] = useState<BusinessServiceItem[]>([]);
  const [businesses, setBusinesses] = useState<MarketplaceBusinessListing[]>([]);
  const [bookings, setBookings] = useState<BusinessBookingItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() =>
    searchParams.get('conversationId'),
  );

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const convoParam = searchParams.get('conversationId');
    if (tabParam === 'bookings' || tabParam === 'messages' || tabParam === 'discover') {
      setSectionTab(tabParam);
    }
    if (convoParam) {
      setActiveConversationId(convoParam);
    }
  }, [searchParams]);

  const [loadingDiscovery, setLoadingDiscovery] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [rescheduleTarget, setRescheduleTarget] = useState<BusinessBookingItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('10:00');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [reviewTarget, setReviewTarget] = useState<BusinessBookingItem | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    fetchMarketplaceCategories()
      .then((res) => setCategories(res.categories))
      .catch(() => undefined);
  }, []);

  const loadDiscovery = useCallback(async () => {
    setLoadingDiscovery(true);
    setError(null);
    try {
      const [svcRes, bizRes] = await Promise.all([
        fetchMarketplaceServices({
          q: q.trim() || undefined,
          category: categoryFilter,
          species: speciesFilter,
          city: cityFilter.trim() || undefined,
          minPriceInr: minPriceInr.trim() || undefined,
          maxPriceInr: maxPriceInr.trim() || undefined,
          sort: sortBy,
        }),
        fetchMarketplaceBusinesses({
          q: q.trim() || undefined,
          category: categoryFilter,
          species: speciesFilter,
          city: cityFilter.trim() || undefined,
          sort: sortBy === 'price_low' || sortBy === 'price_high' ? 'rating' : sortBy,
        }),
      ]);
      setServices(svcRes.services);
      setBusinesses(bizRes.businesses);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load marketplace listings.'));
    } finally {
      setLoadingDiscovery(false);
    }
  }, [q, categoryFilter, speciesFilter, cityFilter, minPriceInr, maxPriceInr, sortBy]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadDiscovery();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadDiscovery]);

  const loadBookings = useCallback(async () => {
    setLoadingBookings(true);
    try {
      const res = await fetchOwnerMarketplaceBookings();
      setBookings(res.bookings);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load your service bookings.'));
    } finally {
      setLoadingBookings(false);
    }
  }, []);

  useEffect(() => {
    if (sectionTab === 'bookings') {
      loadBookings();
    }
  }, [sectionTab, loadBookings]);

  const handleCancelBooking = async (bookingId: string) => {
    setError(null);
    setSuccess(null);
    setBusyId(bookingId);
    try {
      await updateOwnerMarketplaceBooking(bookingId, {
        action: 'cancel',
        reason: 'Cancelled by pet owner',
      });
      await loadBookings();
      setSuccess('Booking cancelled.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not cancel booking.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRescheduleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setError(null);
    setBusyId(rescheduleTarget.id);
    try {
      await updateOwnerMarketplaceBooking(rescheduleTarget.id, {
        action: 'reschedule',
        bookingDate: rescheduleDate,
        startTime: rescheduleTime,
        reason: rescheduleReason.trim() || null,
      });
      setRescheduleTarget(null);
      await loadBookings();
      setSuccess('Booking rescheduled.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not reschedule booking.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setError(null);
    setBusyId(reviewTarget.id);
    try {
      await submitMarketplaceReview({
        bookingId: reviewTarget.id,
        rating: reviewRating,
        comment: reviewComment.trim() || null,
      });
      setReviewTarget(null);
      setReviewComment('');
      await loadBookings();
      setSuccess('Thank you! Your verified review has been published.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not submit review.'));
    } finally {
      setBusyId(null);
    }
  };

  if (businessId) {
    return (
      <BusinessPublicProfileView
        businessId={businessId}
        pets={pets}
        isAuthenticatedOwner
        onBack={() => navigate('/dashboard/owner/services')}
        onAddPetFirst={onAddPetFirst}
        onBooked={() => {
          setSectionTab('bookings');
          navigate('/dashboard/owner/services');
          loadBookings();
        }}
        onOpenChat={(convoId) => {
          setActiveConversationId(convoId);
          setSectionTab('messages');
          navigate('/dashboard/owner/services');
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Subnavigation */}
      <div className="universe-surface rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8]">
            PetOo Business Marketplace
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-bold text-[#29243D] dark:text-[#F6F3FF]">
            Discover Trusted Pet-Care Services
          </h2>
          <p className="mt-1 text-sm text-[#77718B] dark:text-[#AAA5C1]">
            Compare verified groomers, boarders, trainers, sitters, and transport partners across all pet species.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          {[
            { id: 'discover' as const, label: 'Discover', icon: Compass },
            { id: 'bookings' as const, label: 'My Bookings', icon: CalendarRange },
            { id: 'messages' as const, label: 'Messages', icon: MessageSquare },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSectionTab(t.id);
                  if (t.id === 'discover') {
                    setSearchParams({});
                  } else {
                    setSearchParams({ tab: t.id });
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                  sectionTab === t.id
                    ? 'bg-[#7151D9] text-white border-[#7151D9]'
                    : 'bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] border-[#DDD6FE] dark:border-[#30294B] hover:border-[#7151D9] dark:hover:border-[#66D9E8]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {sectionTab === 'discover' && (
        <div className="space-y-6">
          {/* Category Visual Strip */}
          {categories.length > 0 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-4 py-2.5 text-xs font-semibold rounded-xl border shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === 'all'
                    ? 'bg-[#7151D9] text-white border-[#7151D9]'
                    : 'universe-surface text-[#29243D] dark:text-[#F6F3FF] hover:border-[#7151D9] dark:hover:border-[#66D9E8]'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setCategoryFilter(categoryFilter === cat.name ? 'all' : cat.name)
                  }
                  className={`flex items-center gap-2.5 pr-4 pl-2 py-1.5 text-xs font-semibold rounded-xl border shrink-0 cursor-pointer transition-colors ${
                    categoryFilter === cat.name
                      ? 'bg-[#7151D9] text-white border-[#7151D9]'
                      : 'universe-surface text-[#29243D] dark:text-[#F6F3FF] hover:border-[#7151D9] dark:hover:border-[#66D9E8]'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0">
                    <ServiceCategoryVisual
                      category={cat.name}
                      alt={cat.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span className="whitespace-nowrap">{cat.name}</span>
                </button>
              ))}
            </div>
          )}

          {/* Search & Filters Card */}
          <div className="universe-surface rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <div className="md:col-span-2 relative">
                <Search className="w-4 h-4 text-[#77718B] dark:text-[#AAA5C1] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search grooming, boarding, trainer, studio..."
                  className={`w-full pl-9 pr-3 ${INPUT_CLASS}`}
                />
              </div>

              <select
                value={speciesFilter}
                onChange={(e) => setSpeciesFilter(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="all">All Pet Species</option>
                {ALL_PET_SPECIES_OPTIONS.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                placeholder="City / area"
                className={INPUT_CLASS}
              />

              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={minPriceInr}
                  onChange={(e) => setMinPriceInr(e.target.value)}
                  placeholder="Min ₹"
                  className="w-1/2 px-2.5 py-2 text-xs font-mono bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] text-[#29243D] dark:text-[#F6F3FF] rounded-xl tabular-nums focus:outline-none focus:border-[#7151D9]"
                />
                <input
                  type="number"
                  min={0}
                  value={maxPriceInr}
                  onChange={(e) => setMaxPriceInr(e.target.value)}
                  placeholder="Max ₹"
                  className="w-1/2 px-2.5 py-2 text-xs font-mono bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] text-[#29243D] dark:text-[#F6F3FF] rounded-xl tabular-nums focus:outline-none focus:border-[#7151D9]"
                />
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="rating">Top Rated</option>
                <option value="popular">Most Popular</option>
                <option value="price_low">Price: Low to High</option>
                <option value="price_high">Price: High to Low</option>
                <option value="newest">Newest</option>
              </select>
            </div>

            <div className="flex items-center justify-between text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDiscoverMode('services')}
                  className={`px-3 py-1 font-semibold rounded-lg cursor-pointer transition-colors ${
                    discoverMode === 'services'
                      ? 'bg-[#E7DEFF] dark:bg-[#30294B] text-[#7151D9] dark:text-[#66D9E8]'
                      : 'text-[#77718B] dark:text-[#AAA5C1] hover:text-[#29243D] dark:hover:text-[#F6F3FF]'
                  }`}
                >
                  Services (<span className="font-mono tabular-nums">{services.length}</span>)
                </button>
                <button
                  type="button"
                  onClick={() => setDiscoverMode('businesses')}
                  className={`px-3 py-1 font-semibold rounded-lg cursor-pointer transition-colors ${
                    discoverMode === 'businesses'
                      ? 'bg-[#E7DEFF] dark:bg-[#30294B] text-[#7151D9] dark:text-[#66D9E8]'
                      : 'text-[#77718B] dark:text-[#AAA5C1] hover:text-[#29243D] dark:hover:text-[#F6F3FF]'
                  }`}
                >
                  Verified Businesses (<span className="font-mono tabular-nums">{businesses.length}</span>)
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setCategoryFilter('all');
                  setSpeciesFilter('all');
                  setCityFilter('');
                  setMinPriceInr('');
                  setMaxPriceInr('');
                  setSortBy('rating');
                }}
                className="text-[#7151D9] dark:text-[#66D9E8] font-semibold hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          </div>

          {/* Discovery Grid */}
          {loadingDiscovery ? (
            <div className="universe-surface rounded-2xl p-8 text-center text-sm text-[#77718B] dark:text-[#AAA5C1]">
              Searching verified pet-care listings...
            </div>
          ) : discoverMode === 'services' ? (
            services.length === 0 ? (
              <div className="universe-surface rounded-2xl p-8 text-center text-sm text-[#77718B] dark:text-[#AAA5C1]">
                No verified marketplace services match your current filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className="universe-surface rounded-2xl overflow-hidden flex flex-col hover:border-[#7151D9]/70 dark:hover:border-[#66D9E8]/70 transition-colors"
                  >
                    <div className="aspect-[4/3] bg-[#E7DEFF]/30 dark:bg-[#11101D] overflow-hidden">
                      <ServiceCategoryVisual
                        category={svc.category}
                        imageUrl={svc.primaryImageUrl}
                        alt={svc.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0E9AA7] dark:text-[#66D9E8] truncate">
                            {svc.category}
                          </span>
                          {svc.business?.averageRating !== null &&
                            svc.business?.averageRating !== undefined && (
                              <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                                <Star className="w-3.5 h-3.5 fill-current" />
                                {svc.business.averageRating.toFixed(1)}
                              </span>
                            )}
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                          {svc.name}
                        </h3>
                        <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                          {svc.business?.name}
                          {svc.business?.city ? ` · ${svc.business.city}` : ''}
                        </p>
                        {svc.description && (
                          <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] line-clamp-2">
                            {svc.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#DDD6FE]/60 dark:border-[#30294B]">
                        <div className="tabular-nums">
                          <p className="font-mono text-base font-bold text-[#29243D] dark:text-[#F6F3FF]">
                            {formatMoneyFromCents(svc.priceCents, svc.currency)}
                          </p>
                          <p className="text-[11px] text-[#77718B] dark:text-[#AAA5C1] font-mono">
                            {svc.durationMinutes} mins · {svc.serviceLocation}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/dashboard/owner/services/${svc.businessId}`)
                          }
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl cursor-pointer"
                        >
                          View &amp; Book
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : businesses.length === 0 ? (
            <div className="universe-surface rounded-2xl p-8 text-center text-sm text-[#77718B] dark:text-[#AAA5C1]">
              No verified pet businesses match your filters yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {businesses.map((biz) => (
                <div
                  key={biz.id}
                  className="universe-surface rounded-2xl overflow-hidden flex flex-col hover:border-[#7151D9]/70 dark:hover:border-[#66D9E8]/70 transition-colors"
                >
                  <div className="aspect-[16/9] bg-[#E7DEFF]/30 dark:bg-[#11101D] overflow-hidden">
                    {biz.coverPhotoUrl ? (
                      <img
                        src={biz.coverPhotoUrl}
                        alt={biz.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ServiceCategoryVisual
                        category={biz.businessType}
                        alt={biz.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#0E9AA7] dark:text-[#66D9E8]">
                          {biz.businessType}
                        </span>
                        {biz.averageRating !== null && (
                          <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                            ★ {biz.averageRating.toFixed(1)} ({biz.reviewCount})
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#29243D] dark:text-[#F6F3FF] flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#7151D9] dark:text-[#A78BFA] shrink-0" />
                        <span className="truncate">{biz.name}</span>
                      </h3>
                      {(biz.city || biz.location) && (
                        <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          <span>{[biz.location, biz.city].filter(Boolean).join(', ')}</span>
                        </p>
                      )}
                      <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] line-clamp-2">
                        {biz.description || `Supports ${biz.supportedSpecies.slice(0, 4).join(', ')}`}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#DDD6FE]/60 dark:border-[#30294B]">
                      <span className="text-xs font-mono text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
                        {biz.publishedServiceCount} services
                        {biz.minPriceCents !== null
                          ? ` · From ${formatMoneyFromCents(biz.minPriceCents, biz.currency)}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/dashboard/owner/services/${biz.id}`)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl cursor-pointer"
                      >
                        Open Storefront
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sectionTab === 'bookings' && (
        <div className="space-y-4">
          {loadingBookings ? (
            <div className="universe-surface rounded-2xl p-8 text-center text-sm text-[#77718B] dark:text-[#AAA5C1]">
              Loading your marketplace bookings...
            </div>
          ) : bookings.length === 0 ? (
            <div className="universe-surface rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm text-[#77718B] dark:text-[#AAA5C1]">
                You haven’t booked any pet-care services yet.
              </p>
              <button
                type="button"
                onClick={() => setSectionTab('discover')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl cursor-pointer"
              >
                Explore Services
              </button>
            </div>
          ) : (
            bookings.map((bk) => {
              const canModify =
                bk.status === 'pending' ||
                bk.status === 'confirmed' ||
                bk.status === 'rescheduled';
              return (
                <div
                  key={bk.id}
                  className="universe-surface rounded-2xl p-5 sm:p-6 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold uppercase ${
                            bk.status === 'confirmed'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : bk.status === 'completed'
                                ? 'text-[#0E9AA7] dark:text-[#66D9E8]'
                                : bk.status === 'rejected' || bk.status === 'cancelled'
                                  ? 'text-red-700 dark:text-red-300'
                                  : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {bk.status}
                        </span>
                        <span className="text-[#DDD6FE] dark:text-[#30294B]">·</span>
                        <span className="font-semibold text-[#29243D] dark:text-[#F6F3FF] text-sm">
                          {bk.serviceName}
                        </span>
                        <span className="text-[#DDD6FE] dark:text-[#30294B]">·</span>
                        <span className="font-mono font-bold text-[#29243D] dark:text-[#F6F3FF] tabular-nums">
                          {formatMoneyFromCents(bk.totalPriceCents, bk.currency)}
                        </span>
                      </div>

                      <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
                        {bk.businessName} · Pet: {bk.petName || 'Pet'} ·{' '}
                        <strong className="font-mono text-[#29243D] dark:text-[#F6F3FF]">
                          {bk.bookingDate || bk.scheduledAt.slice(0, 10)} {bk.startTime || ''}
                        </strong>
                        {bk.staffName ? ` · Specialist: ${bk.staffName}` : ''}
                      </p>

                      {bk.rejectionReason && (
                        <p className="text-xs text-red-700 dark:text-red-300">
                          Declined: {bk.rejectionReason}
                        </p>
                      )}

                      {bk.attachments && bk.attachments.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-2">
                          {bk.attachments.map((att) => (
                            <a
                              key={att.storagePath}
                              href={att.signedUrl || '#'}
                              target="_blank"
                              rel="noreferrer"
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border ${
                                att.signedUrl
                                  ? 'text-[#7151D9] dark:text-[#66D9E8] bg-[#F5F2FF] dark:bg-[#11101D] border-[#DDD6FE] dark:border-[#30294B] hover:border-[#7151D9]'
                                  : 'text-[#77718B]/60 border-[#DDD6FE] dark:border-[#30294B] pointer-events-none'
                              }`}
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[180px]">{att.name}</span>
                              {att.signedUrl && <ExternalLink className="w-3 h-3 shrink-0" />}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate(`/dashboard/owner/services/${bk.businessId}`)}
                        className="px-3 py-1.5 text-xs font-medium text-[#29243D] dark:text-[#F6F3FF] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] cursor-pointer"
                      >
                        View Business
                      </button>
                      {canModify && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleTarget(bk);
                              setRescheduleDate(bk.bookingDate || new Date().toISOString().slice(0, 10));
                              setRescheduleTime(bk.startTime || '10:00');
                              setRescheduleReason('');
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-[#7151D9] dark:text-[#A78BFA] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:bg-[#E7DEFF]/50 dark:hover:bg-[#30294B] cursor-pointer"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            disabled={busyId === bk.id}
                            onClick={() => handleCancelBooking(bk.id)}
                            className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {bk.status === 'completed' && !bk.hasReview && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTarget(bk);
                            setReviewRating(5);
                            setReviewComment('');
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                          Leave Review
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {sectionTab === 'messages' && (
        <BusinessMessagesSection
          perspective="owner"
          selectedConversationId={activeConversationId}
        />
      )}

      {/* Owner Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-[#11101D]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRescheduleSubmit}
            className="universe-surface rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                Reschedule {rescheduleTarget.serviceName}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 text-[#77718B] dark:text-[#AAA5C1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                min={new Date().toISOString().slice(0, 10)}
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
              <input
                type="time"
                required
                value={rescheduleTime}
                onChange={(e) => setRescheduleTime(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <input
              type="text"
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
              placeholder="Reason (optional)"
              className={`w-full ${INPUT_CLASS}`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 text-xs text-[#77718B] dark:text-[#AAA5C1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rescheduleTarget.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl cursor-pointer"
              >
                Save New Time
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Owner Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-[#11101D]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleReviewSubmit}
            className="universe-surface rounded-2xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                Review {reviewTarget.businessName}
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1 text-[#77718B] dark:text-[#AAA5C1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className={`p-2 rounded-xl border cursor-pointer ${
                    reviewRating >= star
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-500'
                      : 'border-[#DDD6FE] dark:border-[#30294B] text-[#77718B] dark:text-[#AAA5C1]'
                  }`}
                >
                  <Star className={`w-5 h-5 ${reviewRating >= star ? 'fill-current' : ''}`} />
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share how your pet’s visit went..."
              className={`w-full ${INPUT_CLASS}`}
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 text-xs text-[#77718B] dark:text-[#AAA5C1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === reviewTarget.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl cursor-pointer"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
