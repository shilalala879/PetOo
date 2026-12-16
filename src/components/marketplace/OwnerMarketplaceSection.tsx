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
  'px-3.5 py-2.5 text-sm bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] placeholder-[#876A55] dark:placeholder-[#C5A58C] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42] transition-colors';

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

  const handleCancelBooking = async (targetBookingId: string) => {
    setError(null);
    setSuccess(null);
    setBusyId(targetBookingId);
    try {
      await updateOwnerMarketplaceBooking(targetBookingId, {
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
      <div className="earthy-card rounded-3xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
            PetOo Business Marketplace
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            Discover Trusted Pet-Care Services
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C] max-w-2xl">
            Compare verified groomers, boarders, trainers, sitters, and transport partners across
            all companion animal species.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-2xl bg-[#F0DCC8]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] shrink-0 self-start lg:self-auto">
          {[
            { id: 'discover' as const, label: 'Discover', icon: Compass },
            { id: 'bookings' as const, label: 'My Bookings', icon: CalendarRange },
            { id: 'messages' as const, label: 'Messages', icon: MessageSquare },
          ].map((t) => {
            const Icon = t.icon;
            const active = sectionTab === t.id;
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
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-white shadow-sm'
                    : 'text-[#60351F] dark:text-[#FFF1E3] hover:bg-[#FFF9F2] dark:hover:bg-[#302016]'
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
          className="text-sm text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-3"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="text-sm text-[#5B683E] dark:text-[#DDE5C1] bg-[#EEF2E4] dark:bg-[#272D1F] border border-[#D4DEC1] dark:border-[#495438] rounded-2xl px-4 py-3 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#788653] dark:text-[#A1AD75]" />
          <span>{success}</span>
        </p>
      )}

      {sectionTab === 'discover' && (
        <div className="space-y-6">
          {/* Category Visual Strip */}
          {categories.length > 0 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-4 py-2.5 text-xs font-semibold rounded-2xl border shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                  categoryFilter === 'all'
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                    : 'earthy-card text-[#60351F] dark:text-[#FFF1E3] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => {
                const active = categoryFilter === cat.name;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setCategoryFilter(categoryFilter === cat.name ? 'all' : cat.name)
                    }
                    className={`flex items-center gap-2.5 pr-4 pl-2 py-1.5 text-xs font-semibold rounded-2xl border shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#A95025] dark:bg-[#D77A42] text-white border-[#A95025] dark:border-[#D77A42]'
                        : 'earthy-card text-[#60351F] dark:text-[#FFF1E3] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-xl overflow-hidden shrink-0 bg-[#F0DCC8] dark:bg-[#402B1E]">
                      <ServiceCategoryVisual
                        category={cat.name}
                        alt={cat.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Search & Filters Bento Card */}
          <div className="earthy-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <div className="md:col-span-2 relative">
                <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search grooming, boarding, trainer, studio..."
                  className={`w-full pl-10 pr-3.5 ${INPUT_CLASS}`}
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
                  className={`w-1/2 font-mono tabular-nums ${INPUT_CLASS}`}
                />
                <input
                  type="number"
                  min={0}
                  value={maxPriceInr}
                  onChange={(e) => setMaxPriceInr(e.target.value)}
                  placeholder="Max ₹"
                  className={`w-1/2 font-mono tabular-nums ${INPUT_CLASS}`}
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

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
              <div className="inline-flex gap-1.5 p-1 rounded-xl bg-[#F0DCC8]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F]">
                <button
                  type="button"
                  onClick={() => setDiscoverMode('services')}
                  className={`px-3.5 py-1.5 font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                    discoverMode === 'services'
                      ? 'bg-[#FFF9F2] dark:bg-[#402B1E] text-[#A95025] dark:text-[#E9B78F] shadow-sm'
                      : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                  }`}
                >
                  Services (<span className="font-mono tabular-nums">{services.length}</span>)
                </button>
                <button
                  type="button"
                  onClick={() => setDiscoverMode('businesses')}
                  className={`px-3.5 py-1.5 font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                    discoverMode === 'businesses'
                      ? 'bg-[#FFF9F2] dark:bg-[#402B1E] text-[#A95025] dark:text-[#E9B78F] shadow-sm'
                      : 'text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3]'
                  }`}
                >
                  Verified Businesses (
                  <span className="font-mono tabular-nums">{businesses.length}</span>)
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
                className="text-[#A95025] dark:text-[#E9B78F] font-semibold hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          </div>

          {/* Discovery Grid */}
          {loadingDiscovery ? (
            <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
              Searching verified pet-care listings...
            </div>
          ) : discoverMode === 'services' ? (
            services.length === 0 ? (
              <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
                No verified marketplace services match your current filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    className="earthy-card rounded-3xl overflow-hidden flex flex-col hover:border-[#A95025]/60 dark:hover:border-[#D77A42]/60 transition-colors"
                  >
                    <div className="aspect-[4/3] bg-[#F0DCC8] dark:bg-[#402B1E] overflow-hidden">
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
                          <span className="font-semibold text-[#788653] dark:text-[#A1AD75] truncate">
                            {svc.category}
                          </span>
                          {svc.business?.averageRating !== null &&
                            svc.business?.averageRating !== undefined && (
                              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums shrink-0">
                                <Star className="w-3.5 h-3.5 fill-current" />
                                {svc.business.averageRating.toFixed(1)}
                              </span>
                            )}
                        </div>
                        <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          {svc.name}
                        </h3>
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                          {svc.business?.name}
                          {svc.business?.city ? ` · ${svc.business.city}` : ''}
                        </p>
                        {svc.description && (
                          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] line-clamp-2 leading-relaxed">
                            {svc.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#E8D3BF] dark:border-[#57402F]">
                        <div className="tabular-nums">
                          <p className="font-mono text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
                            {formatMoneyFromCents(svc.priceCents, svc.currency)}
                          </p>
                          <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] font-mono">
                            {svc.durationMinutes} mins · {svc.serviceLocation}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/dashboard/owner/services/${svc.businessId}`)
                          }
                          className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors whitespace-nowrap"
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
            <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
              No verified pet businesses match your filters yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {businesses.map((biz) => (
                <div
                  key={biz.id}
                  className="earthy-card rounded-3xl overflow-hidden flex flex-col hover:border-[#A95025]/60 dark:hover:border-[#D77A42]/60 transition-colors"
                >
                  <div className="aspect-[16/9] bg-[#F0DCC8] dark:bg-[#402B1E] overflow-hidden">
                    {biz.coverPhotoUrl ? (
                      <img
                        src={biz.coverPhotoUrl}
                        alt={biz.name}
                        referrerPolicy="no-referrer"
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
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-[#788653] dark:text-[#A1AD75] truncate">
                          {biz.businessType}
                        </span>
                        {biz.averageRating !== null && (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums shrink-0">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            {biz.averageRating.toFixed(1)} ({biz.reviewCount})
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3] flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F] shrink-0" />
                        <span className="truncate">{biz.name}</span>
                      </h3>
                      {(biz.city || biz.location) && (
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C] flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{[biz.location, biz.city].filter(Boolean).join(', ')}</span>
                        </p>
                      )}
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C] line-clamp-2 leading-relaxed">
                        {biz.description ||
                          `Supports ${biz.supportedSpecies.slice(0, 4).join(', ')}`}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E8D3BF] dark:border-[#57402F]">
                      <span className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                        {biz.publishedServiceCount} services
                        {biz.minPriceCents !== null
                          ? ` · From ${formatMoneyFromCents(biz.minPriceCents, biz.currency)}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/dashboard/owner/services/${biz.id}`)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors whitespace-nowrap"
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
            <div className="earthy-card rounded-3xl p-8 text-center text-sm text-[#876A55] dark:text-[#C5A58C]">
              Loading your marketplace bookings...
            </div>
          ) : bookings.length === 0 ? (
            <div className="earthy-card rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
                You haven’t booked any pet-care services yet.
              </p>
              <button
                type="button"
                onClick={() => setSectionTab('discover')}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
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
                  className="earthy-card rounded-3xl p-5 sm:p-6 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold capitalize ${
                            bk.status === 'confirmed' || bk.status === 'completed'
                              ? 'text-[#788653] dark:text-[#A1AD75]'
                              : bk.status === 'rejected' || bk.status === 'cancelled'
                                ? 'text-red-700 dark:text-red-300'
                                : 'text-[#A95025] dark:text-[#E9B78F]'
                          }`}
                        >
                          {bk.status.replace('_', ' ')}
                        </span>
                        <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3] text-sm">
                          {bk.serviceName}
                        </span>
                        <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                          {formatMoneyFromCents(bk.totalPriceCents, bk.currency)}
                        </span>
                      </div>

                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                        {bk.businessName} · Pet: {bk.petName || 'Pet'} ·{' '}
                        <strong className="font-mono text-[#60351F] dark:text-[#FFF1E3]">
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
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors ${
                                att.signedUrl
                                  ? 'text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/65 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                                  : 'text-[#876A55]/60 border-[#E8D3BF] dark:border-[#57402F] pointer-events-none'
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
                        className="px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer transition-colors"
                      >
                        View Business
                      </button>
                      {canModify && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleTarget(bk);
                              setRescheduleDate(
                                bk.bookingDate || new Date().toISOString().slice(0, 10),
                              );
                              setRescheduleTime(bk.startTime || '10:00');
                              setRescheduleReason('');
                            }}
                            className="px-3.5 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:bg-[#F0DCC8]/60 dark:hover:bg-[#402B1E] cursor-pointer transition-colors"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            disabled={busyId === bk.id}
                            onClick={() => handleCancelBooking(bk.id)}
                            className="px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer transition-colors"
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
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
        <div className="fixed inset-0 z-50 bg-[#21150F]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRescheduleSubmit}
            className="earthy-card rounded-3xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                Reschedule {rescheduleTarget.serviceName}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
                aria-label="Close"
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
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
              <input
                type="time"
                required
                value={rescheduleTime}
                onChange={(e) => setRescheduleTime(e.target.value)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <input
              type="text"
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
              placeholder="Reason (optional)"
              className={`w-full ${INPUT_CLASS}`}
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === rescheduleTarget.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
              >
                Save New Time
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Owner Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-[#21150F]/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleReviewSubmit}
            className="earthy-card rounded-3xl p-6 max-w-md w-full space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                Review {reviewTarget.businessName}
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="p-1.5 text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
                aria-label="Close"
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
                  className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                    reviewRating >= star
                      ? 'bg-[#FDF3E3] dark:bg-[#402B1E] border-[#A95025] dark:border-[#D77A42] text-[#A95025] dark:text-[#E9B78F]'
                      : 'border-[#E8D3BF] dark:border-[#57402F] text-[#876A55] dark:text-[#C5A58C]'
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

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === reviewTarget.id}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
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
