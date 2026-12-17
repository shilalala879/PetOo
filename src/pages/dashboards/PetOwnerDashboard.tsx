import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Compass,
  FileHeart,
  LayoutDashboard,
  MessageSquare,
  PawPrint,
  Plus,
  Settings,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import earthyHeroCompanions from '../../assets/images/earthy_hero_companions_1797430208459.jpg';
import { AccountSettingsPanel } from '../../components/AccountSettingsPanel';
import { PetOoAssistantSection } from '../../components/ai/PetOoAssistantSection';
import { BusinessMessagesSection } from '../../components/business/BusinessMessagesSection';
import { CarePlannerSection } from '../../components/care/CarePlannerSection';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { OwnerMarketplaceSection } from '../../components/marketplace/OwnerMarketplaceSection';
import { OwnerAppointmentsSection } from '../../components/owner/OwnerAppointmentsSection';
import { OwnerHealthRecordsSection } from '../../components/owner/OwnerHealthRecordsSection';
import { MyPetsSection } from '../../components/pets/MyPetsSection';
import { PetFormView } from '../../components/pets/PetFormView';
import { PetProfileView } from '../../components/pets/PetProfileView';
import { PortalMessagesSection } from '../../components/shared/PortalMessagesSection';
import {
  getCategoryIcon,
  getSpeciesPhotoUrl,
  PetAvatar,
} from '../../components/SpeciesIllustration';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  getCarePlannerDashboardFs,
  getFirestoreDashboardOverview,
  getOwnerPetByIdFs,
  listOwnerPetsFs,
  listPetSpeciesCatalogFs,
  listPlatformSpeciesFs,
} from '../../lib/firestore-service';
import { fetchOwnerMarketplaceBookings } from '../../lib/marketplaceApi';
import { formatMoneyFromCents } from '../../lib/marketplaceCategories';
import { PET_WIZARD_CATEGORIES } from '../../lib/petoo-catalog';
import {
  fetchOwnerAppointments,
  fetchPortalNotifications,
  markAllPortalNotificationsReadApi,
  syncOwnerPetsToPostgres,
} from '../../lib/vetPortalApi';
import {
  ANIMAL_CATEGORIES,
  type BusinessBookingItem,
  type CarePlannerDashboardResponse,
  type DashboardOverviewData,
  type NotificationItem,
  type PetRecord,
  type PetsListResponse,
  type PetSpeciesCatalogItem,
  type PortalAppointmentItem,
  type SpeciesItem,
} from '../../types/petoo';

const OWNER_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'pets', label: 'My Pets', icon: PawPrint },
  { id: 'planner', label: 'Smart Care Planner', icon: CalendarClock },
  { id: 'records', label: 'Health Records', icon: FileHeart },
  { id: 'appointments', label: 'Appointments', icon: Stethoscope },
  { id: 'assistant', label: 'PetOo AI Assistant', icon: Sparkles },
  { id: 'services', label: 'Discover Services', icon: Compass },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function EditPetRoute({
  speciesCatalog,
  onSpeciesAdded,
  onSaved,
  onCancel,
}: {
  speciesCatalog: PetSpeciesCatalogItem[];
  onSpeciesAdded: (created: PetSpeciesCatalogItem) => void;
  onSaved: (petId: string) => void;
  onCancel: (petId: string) => void;
}) {
  const { petId } = useParams<{ petId: string }>();
  const { profile } = useAuth();
  const uid = profile?.user.firebaseUid;
  const [pet, setPet] = useState<PetRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!petId || !uid) return;
    let active = true;
    setLoading(true);
    setError(null);
    getOwnerPetByIdFs(uid, petId)
      .then((detail) => {
        if (!active) return;
        if (!detail) {
          setError('Pet profile could not be found.');
        } else {
          setPet(detail.pet);
        }
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Unable to load pet.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [petId, uid]);

  if (!petId) {
    return <Navigate to="/dashboard/owner/pets" replace />;
  }

  if (loading) {
    return (
      <div className="earthy-card rounded-3xl p-8 text-center">
        <p className="text-sm text-[#876A55] dark:text-[#C5A58C]">
          Loading pet details for editing...
        </p>
      </div>
    );
  }

  if (error || !pet) {
    return (
      <div className="earthy-card rounded-3xl p-8 space-y-4">
        <p className="text-sm text-red-700 dark:text-red-300">{error || 'Pet not found.'}</p>
        <button
          type="button"
          onClick={() => onCancel(petId)}
          className="px-4 py-2 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer"
        >
          Back to My Pets
        </button>
      </div>
    );
  }

  return (
    <PetFormView
      mode="edit"
      initialPet={pet}
      speciesCatalog={speciesCatalog}
      onSpeciesAdded={onSpeciesAdded}
      onSuccess={onSaved}
      onCancel={() => onCancel(pet.id)}
    />
  );
}

function NewPetRoute({
  speciesCatalog,
  onSpeciesAdded,
  onSaved,
  onCancel,
}: {
  speciesCatalog: PetSpeciesCatalogItem[];
  onSpeciesAdded: (created: PetSpeciesCatalogItem) => void;
  onSaved: (petId: string) => void;
  onCancel: () => void;
}) {
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') ?? undefined;

  return (
    <PetFormView
      mode="create"
      initialCategory={initialCategory}
      speciesCatalog={speciesCatalog}
      onSpeciesAdded={onSpeciesAdded}
      onSuccess={onSaved}
      onCancel={onCancel}
    />
  );
}

function PetProfileRoute({
  onBack,
  onEdit,
  onDeleted,
  onUpdated,
}: {
  onBack: () => void;
  onEdit: (pet: PetRecord) => void;
  onDeleted: () => void;
  onUpdated: () => void;
}) {
  const { petId } = useParams<{ petId: string }>();
  if (!petId) {
    return <Navigate to="/dashboard/owner/pets" replace />;
  }
  return (
    <PetProfileView
      petId={petId}
      onBack={onBack}
      onEdit={onEdit}
      onDeleted={onDeleted}
      onUpdated={onUpdated}
    />
  );
}

function OwnerMessagesHub({ currentUserUid }: { currentUserUid: string }) {
  const [channel, setChannel] = useState<'vets' | 'businesses'>('vets');
  return (
    <div className="space-y-4">
      <div className="earthy-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
            Unified Messaging Center
          </p>
          <h2 className="mt-0.5 font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            Messages with Care Partners
          </h2>
          <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-1">
            Switch between private veterinary consultation chats and pet-care business inquiries.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-[#F0DCC8]/75 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setChannel('vets')}
            className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              channel === 'vets'
                ? 'bg-[#A95025] dark:bg-[#D77A42] text-white shadow-sm'
                : 'text-[#60351F] dark:text-[#FFF1E3] hover:bg-[#FFF9F2] dark:hover:bg-[#302016]'
            }`}
          >
            Veterinarians
          </button>
          <button
            type="button"
            onClick={() => setChannel('businesses')}
            className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              channel === 'businesses'
                ? 'bg-[#A95025] dark:bg-[#D77A42] text-white shadow-sm'
                : 'text-[#60351F] dark:text-[#FFF1E3] hover:bg-[#FFF9F2] dark:hover:bg-[#302016]'
            }`}
          >
            Pet Businesses
          </button>
        </div>
      </div>

      {channel === 'vets' ? (
        <PortalMessagesSection role="pet_owner" currentUserUid={currentUserUid} />
      ) : (
        <BusinessMessagesSection perspective="owner" />
      )}
    </div>
  );
}

export function PetOwnerDashboard() {
  const { profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [speciesList, setSpeciesList] = useState<SpeciesItem[]>([]);
  const [speciesCatalog, setSpeciesCatalog] = useState<PetSpeciesCatalogItem[]>([]);
  const [loadingOverview, setLoadingOverview] = useState(true);

  const [plannerSnapshot, setPlannerSnapshot] = useState<CarePlannerDashboardResponse | null>(
    null,
  );
  const [upcomingVisits, setUpcomingVisits] = useState<
    Array<{
      id: string;
      kind: 'vet' | 'marketplace';
      title: string;
      provider: string;
      petName: string;
      dateLabel: string;
      status: string;
      priceLabel?: string;
    }>
  >([]);
  const [loadingWidgets, setLoadingWidgets] = useState(true);

  // My Pets state & filters
  const [allPets, setAllPets] = useState<PetRecord[]>([]);
  const [petsData, setPetsData] = useState<PetsListResponse | null>(null);
  const [loadingPets, setLoadingPets] = useState(true);
  const [petsError, setPetsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [refreshTick, setRefreshTick] = useState(0);
  const [portalNotifications, setPortalNotifications] = useState<NotificationItem[]>([]);

  const activeTab = useMemo(() => {
    const sub = location.pathname.replace(/^\/dashboard\/owner\/?/, '');
    if (!sub || sub === 'overview') return 'overview';
    if (sub.startsWith('pets')) return 'pets';
    const segment = sub.split('/')[0];
    return OWNER_NAV.some((item) => item.id === segment) ? segment : 'overview';
  }, [location.pathname]);

  const handleSelectTab = (tabId: string) => {
    if (tabId === 'overview') {
      navigate('/dashboard/owner');
    } else {
      navigate(`/dashboard/owner/${tabId}`);
    }
  };

  const ownerUser = profile?.user;
  const uid = ownerUser?.firebaseUid;
  const browserTimezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    [],
  );

  const loadFoundationData = useCallback(async () => {
    if (!ownerUser || !uid) return;
    setLoadingWidgets(true);
    try {
      const [ovData, spList, catalogList, allPetsResult, notifRes, plannerRes, apptRes, bookRes] =
        await Promise.all([
          getFirestoreDashboardOverview(ownerUser),
          listPlatformSpeciesFs(),
          listPetSpeciesCatalogFs(uid),
          listOwnerPetsFs(uid),
          fetchPortalNotifications().catch(() => ({ notifications: [] as NotificationItem[] })),
          getCarePlannerDashboardFs(uid, { timezone: browserTimezone }).catch(() => null),
          fetchOwnerAppointments().catch(() => ({
            appointments: [] as PortalAppointmentItem[],
          })),
          fetchOwnerMarketplaceBookings().catch(() => ({
            bookings: [] as BusinessBookingItem[],
          })),
        ]);
      setOverview(ovData);
      setSpeciesList(spList);
      setSpeciesCatalog(catalogList);
      setAllPets(allPetsResult.pets);
      setPortalNotifications(notifRes.notifications);
      setPlannerSnapshot(plannerRes);

      const combinedVisits = [
        ...apptRes.appointments
          .filter((a) => a.status !== 'cancelled' && a.status !== 'rejected')
          .map((a) => ({
            id: `vet-${a.id}`,
            kind: 'vet' as const,
            title: a.reason || 'Veterinary Consultation',
            provider: a.vetClinicName || `Dr. ${a.vetName || 'Veterinarian'}`,
            petName: a.petName || 'Pet',
            dateLabel: `${a.appointmentDate} · ${a.startTime}`,
            sortKey: `${a.appointmentDate} ${a.startTime}`,
            status: a.status,
          })),
        ...bookRes.bookings
          .filter((b) => b.status !== 'cancelled' && b.status !== 'rejected')
          .map((b) => ({
            id: `biz-${b.id}`,
            kind: 'marketplace' as const,
            title: b.serviceName,
            provider: b.businessName || 'Verified Business',
            petName: b.petName || 'Pet',
            dateLabel: `${b.bookingDate || b.scheduledAt.slice(0, 10)}${
              b.startTime ? ` · ${b.startTime}` : ''
            }`,
            sortKey: `${b.bookingDate || b.scheduledAt.slice(0, 10)} ${b.startTime || '00:00'}`,
            status: b.status,
            priceLabel: formatMoneyFromCents(b.totalPriceCents, b.currency),
          })),
      ]
        .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
        .slice(0, 4)
        .map(({ sortKey: _omit, ...rest }) => rest);

      setUpcomingVisits(combinedVisits);

      if (allPetsResult.pets.length > 0) {
        syncOwnerPetsToPostgres(allPetsResult.pets).catch(() => undefined);
      }
    } catch (err) {
      console.error('Failed to load owner dashboard overview:', err);
    } finally {
      setLoadingOverview(false);
      setLoadingWidgets(false);
    }
  }, [ownerUser, uid, browserTimezone]);

  useEffect(() => {
    loadFoundationData();
  }, [loadFoundationData, refreshTick]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    const timer = window.setTimeout(
      async () => {
        setLoadingPets(true);
        setPetsError(null);
        try {
          const hasFilter =
            Boolean(searchQuery.trim()) ||
            selectedCategory !== 'All' ||
            selectedStatus !== 'All';
          const typed = await listOwnerPetsFs(uid, {
            search: searchQuery.trim() || undefined,
            category: selectedCategory !== 'All' ? selectedCategory : undefined,
            status: selectedStatus !== 'All' ? selectedStatus : undefined,
          });
          if (active) {
            setPetsData(typed);
            if (!hasFilter) {
              setAllPets(typed.pets);
            }
          }
        } catch (err) {
          if (active) {
            setPetsError(extractErrorMessage(err, 'Unable to load pets.'));
          }
        } finally {
          if (active) setLoadingPets(false);
        }
      },
      searchQuery ? 180 : 0,
    );

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [uid, searchQuery, selectedCategory, selectedStatus, refreshTick]);

  const triggerRefresh = () => setRefreshTick((t) => t + 1);

  const handleSpeciesAdded = (created: PetSpeciesCatalogItem) => {
    setSpeciesCatalog((prev) => {
      if (prev.some((s) => s.id === created.id)) return prev;
      return [...prev, created];
    });
  };

  const user = profile?.user;
  const notifications = useMemo(() => {
    const merged = [...portalNotifications, ...(profile?.notifications ?? [])];
    const seen = new Set<string>();
    return merged
      .filter((n) => {
        const key = `${n.id}:${n.title}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [portalNotifications, profile?.notifications]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications],
  );

  const navItemsWithBadges = useMemo(
    () =>
      OWNER_NAV.map((item) =>
        item.id === 'notifications' && unreadNotificationsCount > 0
          ? { ...item, badgeCount: unreadNotificationsCount }
          : item,
      ),
    [unreadNotificationsCount],
  );

  const totalPets = petsData?.summary.totalPets ?? overview?.petCount ?? 0;
  const categoryCounts = petsData?.summary.categoryCounts ?? {};
  const recentPets = petsData?.summary.recentPets ?? [];

  const formattedDateTime = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    [],
  );

  const plannerSummary = plannerSnapshot?.summary;
  const todayCompletionPct =
    plannerSummary && plannerSummary.todayCount > 0
      ? Math.round((plannerSummary.todayCompletedCount / plannerSummary.todayCount) * 100)
      : 0;
  const previewTasks = useMemo(() => {
    if (!plannerSnapshot?.tasks) return [];
    return plannerSnapshot.tasks
      .filter((t) => t.status === 'pending')
      .slice(0, 3);
  }, [plannerSnapshot]);

  return (
    <DashboardShell
      navItems={navItemsWithBadges}
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      unreadNotificationsCount={unreadNotificationsCount}
      onOpenNotifications={() => navigate('/dashboard/owner/notifications')}
    >
      <Routes>
        <Route
          index
          element={
            <div className="space-y-6">
              {/* Row 1: Warm Earthy Bento Hero Card */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="earthy-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
              >
                <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                      Pet Owner Workspace · {formattedDateTime}
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3] text-balance">
                      Welcome back, {user?.fullName}
                    </h2>
                    <p className="text-sm text-[#876A55] dark:text-[#C5A58C] max-w-2xl leading-relaxed">
                      Manage companion profiles, Smart Care Planner schedules, veterinary health
                      records, and verified service bookings from one calm workspace.
                    </p>

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard/owner/pets/new')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        Add New Pet
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard/owner/planner')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F0DCC8]/80 dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <CalendarClock className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
                        Smart Care Planner
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard/owner/services')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Compass className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
                        Discover Services
                      </button>
                    </div>
                  </div>

                  {/* 3-Cell Key Metrics Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-5 border-t border-[#E8D3BF] dark:border-[#57402F]">
                    <div className="p-3.5 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F]">
                      <span className="text-xs text-[#876A55] dark:text-[#C5A58C] block">
                        Registered Pets
                      </span>
                      <span className="mt-1 font-mono text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums block">
                        {loadingOverview && loadingPets ? '—' : totalPets}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F]">
                      <span className="text-xs text-[#876A55] dark:text-[#C5A58C] block">
                        Supported Species
                      </span>
                      <span className="mt-1 font-mono text-2xl font-bold text-[#A95025] dark:text-[#E9B78F] tabular-nums block">
                        {loadingOverview ? '—' : speciesCatalog.length || overview?.speciesCount || 9}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F]">
                      <span className="text-xs text-[#876A55] dark:text-[#C5A58C] block">
                        Account Status
                      </span>
                      <span className="mt-1 text-base font-semibold text-[#788653] dark:text-[#A1AD75] capitalize block">
                        {user?.accountStatus ?? 'active'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Companion Hero Photography */}
                <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#F0DCC8] dark:bg-[#402B1E]">
                  <img
                    src={earthyHeroCompanions}
                    alt="Warm golden light portrait of companion dog and tabby cat"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#21150F]/80 via-[#21150F]/20 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 text-[#FFF1E3]">
                    <p className="text-xs font-medium text-[#E9B78F]">
                      One Platform · Every Pet · Smarter Care
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold leading-snug">
                      All routines, clinical history, and trusted care partners in sync.
                    </p>
                  </div>
                </div>
              </motion.section>

              {/* Row 2 Bento Split: Companion Summary (7 cols) + Smart Care Planner Snapshot (5 cols) */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.05 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Companion Summary */}
                <div className="lg:col-span-7 earthy-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
                        Your Companion Summary
                      </h3>
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        Category breakdown and quick jump to your registered companion profiles.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/pets')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline self-start sm:self-auto cursor-pointer"
                    >
                      <span>Open Pet Manager</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {totalPets === 0 && !loadingPets ? (
                    <div className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#60351F] dark:text-[#FFF1E3]">
                            Who is your companion?
                          </p>
                          <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                            Pick a companion category below to start your pet’s tailored profile.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {PET_WIZARD_CATEGORIES.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() =>
                              navigate(`/dashboard/owner/pets/new?category=${encodeURIComponent(cat.id)}`)
                            }
                            className="group text-left rounded-2xl overflow-hidden bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42] transition-all duration-150 cursor-pointer"
                          >
                            <div className="aspect-[4/3] w-full overflow-hidden bg-[#F0DCC8] dark:bg-[#402B1E]">
                              <img
                                src={getSpeciesPhotoUrl(cat.id)}
                                alt={cat.label}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.04]"
                              />
                            </div>
                            <div className="p-2.5 flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                                {cat.label}
                              </span>
                              <ArrowRight className="w-3 h-3 text-[#A95025] dark:text-[#D77A42] shrink-0" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {ANIMAL_CATEGORIES.map((cat) => {
                          const count = categoryCounts[cat] ?? 0;
                          if (count === 0) return null;
                          const Icon = getCategoryIcon(cat);
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setSelectedCategory(cat);
                                navigate('/dashboard/owner/pets');
                              }}
                              className="text-left p-4 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer"
                            >
                              <div className="flex items-center justify-between">
                                <div className="w-9 h-9 rounded-xl bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-center text-[#A95025] dark:text-[#E9B78F]">
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="font-mono text-lg font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                                  {count}
                                </span>
                              </div>
                              <p className="mt-3 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                                {cat}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {recentPets.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {recentPets.map((pet) => (
                            <button
                              key={pet.id}
                              type="button"
                              onClick={() => navigate(`/dashboard/owner/pets/${pet.id}`)}
                              className="flex items-center gap-3 p-3 text-left bg-[#F5E6D5]/55 dark:bg-[#21150F]/80 border border-[#E8D3BF] dark:border-[#57402F] rounded-2xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer"
                            >
                              <PetAvatar
                                photoUrl={pet.primaryPhotoUrl}
                                name={pet.name}
                                category={pet.category}
                                className="w-12 h-12 rounded-xl border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                                  {pet.name}
                                </p>
                                <p className="text-xs text-[#876A55] dark:text-[#C5A58C] truncate">
                                  {pet.species}
                                  {pet.breed ? ` · ${pet.breed}` : ''}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Smart Care Planner Snapshot */}
                <div className="lg:col-span-5 earthy-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
                          Today’s Care Planner
                        </h3>
                        <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                          Live routine completion &amp; overdue checks
                        </p>
                      </div>
                      <CalendarClock className="w-5 h-5 text-[#A95025] dark:text-[#E9B78F] shrink-0" />
                    </div>

                    {loadingWidgets ? (
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        Loading care schedule...
                      </p>
                    ) : plannerSummary ? (
                      <div className="space-y-4">
                        <div className="p-4 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#60351F] dark:text-[#FFF1E3]">
                              Daily progress
                            </span>
                            <span className="font-mono font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
                              {plannerSummary.todayCompletedCount} / {plannerSummary.todayCount}{' '}
                              done
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#E8D3BF] dark:bg-[#402B1E] overflow-hidden">
                            <div
                              className="h-full bg-[#788653] dark:bg-[#A1AD75] transition-all"
                              style={{ width: `${todayCompletionPct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#876A55] dark:text-[#C5A58C]">
                            <span>{plannerSummary.activeSchedulesCount} active routines</span>
                            {plannerSummary.overdueCount > 0 ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-red-700 dark:text-red-300">
                                <AlertCircle className="w-3 h-3" />
                                {plannerSummary.overdueCount} overdue
                              </span>
                            ) : (
                              <span className="text-[#788653] dark:text-[#A1AD75]">On track</span>
                            )}
                          </div>
                        </div>

                        {previewTasks.length > 0 ? (
                          <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                            {previewTasks.map((task) => (
                              <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                                    {task.title}
                                  </p>
                                  <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] truncate">
                                    {task.petName} · {task.taskType}
                                  </p>
                                </div>
                                <span className="text-[11px] font-mono text-[#A95025] dark:text-[#E9B78F] shrink-0 tabular-nums">
                                  {task.scheduledTime || task.scheduledDate}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                            All scheduled tasks are complete or ready to plan for today.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        Create daily or weekly routines tailored to each companion species.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/dashboard/owner/planner')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
                  >
                    <span>Open Smart Care Planner</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.section>

              {/* Row 3 Bento Split: Upcoming Visits & Bookings (7 cols) + Dedicated Dark Espresso AI Studio (5 cols) */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.08 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                {/* Upcoming Visits & Marketplace Bookings */}
                <div className="lg:col-span-7 earthy-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
                        Upcoming Visits &amp; Service Bookings
                      </h3>
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        Combined veterinary clinic visits and marketplace care bookings
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard/owner/appointments')}
                        className="text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                      >
                        Vet Visits
                      </button>
                      <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard/owner/services?tab=bookings')}
                        className="text-[#A95025] dark:text-[#E9B78F] hover:underline cursor-pointer"
                      >
                        Service Bookings
                      </button>
                    </div>
                  </div>

                  {loadingWidgets ? (
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] py-4">
                      Checking upcoming clinic and marketplace schedules...
                    </p>
                  ) : upcomingVisits.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          No active visits or bookings scheduled
                        </p>
                        <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
                          Book a verified veterinarian consultation or explore local grooming,
                          boarding, and walking providers.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/dashboard/owner/appointments')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] shrink-0 cursor-pointer"
                      >
                        <Stethoscope className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F]" />
                        Book Vet Visit
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                      {upcomingVisits.map((visit) => (
                        <div
                          key={visit.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`font-semibold capitalize ${
                                  visit.status === 'confirmed' || visit.status === 'completed'
                                    ? 'text-[#788653] dark:text-[#A1AD75]'
                                    : 'text-[#A95025] dark:text-[#E9B78F]'
                                }`}
                              >
                                {visit.status.replace('_', ' ')}
                              </span>
                              <span className="text-[#E8D3BF] dark:text-[#57402F]" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-semibold text-[#60351F] dark:text-[#FFF1E3] truncate">
                                {visit.title}
                              </span>
                            </div>
                            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5 truncate">
                              {visit.provider} · {visit.petName}
                            </p>
                          </div>
                          <div className="text-left sm:text-right shrink-0">
                            <p className="text-xs font-mono font-semibold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                              {visit.dateLabel}
                            </p>
                            {visit.priceLabel && (
                              <p className="text-[11px] font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                                {visit.priceLabel}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Dedicated Dark Espresso PetOo AI Studio Bento Highlight */}
                <div className="lg:col-span-5 rounded-3xl bg-[#21150F] border border-[#57402F] p-6 sm:p-7 text-[#FFF1E3] flex flex-col justify-between space-y-5 shadow-[0_20px_44px_-24px_rgba(33,21,15,0.65)]">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E9B78F]">
                        <Sparkles className="w-3.5 h-3.5" />
                        PetOo AI Studio
                      </span>
                      <span className="text-[11px] font-medium text-[#A1AD75]">
                        Companion-Aware
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#FFF1E3]">
                      Species-Aware Care &amp; Nutrition Guidance
                    </h3>
                    <p className="text-xs text-[#C5A58C] leading-relaxed">
                      Ask about habitat temperatures, feeding portions, allergies, or symptom red
                      flags using your selected pet’s saved profile and verified vet records.
                    </p>
                    <div className="p-3.5 rounded-2xl bg-[#302016] border border-[#57402F] text-xs text-[#C5A58C]">
                      <p className="text-[#E9B78F] font-medium mb-1">Example prompt</p>
                      “Build a balanced weekly feeding and enrichment plan tailored to my pet’s
                      age and allergies.”
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/dashboard/owner/assistant')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#D77A42] hover:bg-[#E28B56] rounded-xl cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Open PetOo AI Studio</span>
                  </button>
                </div>
              </motion.section>

              {/* Row 4: Supported Species Directory with Real Companion Photography */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.1 }}
                className="earthy-card rounded-3xl p-6 sm:p-7"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
                      Supported Species Directory
                    </h3>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                      Species-flexible categories synced across your workspace, plus custom species
                      support.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard/owner/settings')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    <span>Update Profile Settings</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {speciesList.map((sp) => {
                    const photoUrl = getSpeciesPhotoUrl(sp.category);
                    return (
                      <div
                        key={sp.id}
                        className="rounded-2xl p-4 bg-[#F5E6D5]/60 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] flex items-start gap-3"
                      >
                        <img
                          src={photoUrl}
                          alt={sp.category}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-11 h-11 rounded-xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold text-[#788653] dark:text-[#A1AD75] block truncate">
                            {sp.category}
                          </span>
                          <p className="mt-0.5 font-display text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] truncate">
                            {sp.name}
                          </p>
                          <p className="mt-1 text-xs text-[#876A55] dark:text-[#C5A58C] line-clamp-2 leading-relaxed">
                            {sp.careDomain}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.section>
            </div>
          }
        />

        <Route
          path="pets"
          element={
            <MyPetsSection
              petsData={petsData}
              loading={loadingPets}
              error={petsError}
              searchQuery={searchQuery}
              selectedCategory={selectedCategory}
              selectedStatus={selectedStatus}
              onSearchChange={setSearchQuery}
              onCategoryChange={setSelectedCategory}
              onStatusChange={setSelectedStatus}
              onResetFilters={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setSelectedStatus('All');
              }}
              onAddPet={() => navigate('/dashboard/owner/pets/new')}
              onAddPetWithCategory={(categoryId) =>
                navigate(`/dashboard/owner/pets/new?category=${encodeURIComponent(categoryId)}`)
              }
              onViewPet={(id) => navigate(`/dashboard/owner/pets/${id}`)}
              onEditPet={(pet) => navigate(`/dashboard/owner/pets/${pet.id}/edit`)}
            />
          }
        />

        <Route
          path="pets/new"
          element={
            <NewPetRoute
              speciesCatalog={speciesCatalog}
              onSpeciesAdded={handleSpeciesAdded}
              onSaved={(newPetId) => {
                triggerRefresh();
                navigate(`/dashboard/owner/pets/${newPetId}`);
              }}
              onCancel={() => navigate('/dashboard/owner/pets')}
            />
          }
        />

        <Route
          path="pets/:petId"
          element={
            <PetProfileRoute
              onBack={() => navigate('/dashboard/owner/pets')}
              onEdit={(pet) => navigate(`/dashboard/owner/pets/${pet.id}/edit`)}
              onDeleted={() => {
                triggerRefresh();
                navigate('/dashboard/owner/pets', { replace: true });
              }}
              onUpdated={triggerRefresh}
            />
          }
        />

        <Route
          path="pets/:petId/edit"
          element={
            <EditPetRoute
              speciesCatalog={speciesCatalog}
              onSpeciesAdded={handleSpeciesAdded}
              onSaved={(savedId) => {
                triggerRefresh();
                navigate(`/dashboard/owner/pets/${savedId}`);
              }}
              onCancel={(id) => navigate(`/dashboard/owner/pets/${id}`)}
            />
          }
        />

        <Route
          path="planner"
          element={
            <CarePlannerSection
              pets={allPets}
              onAddPetFirst={() => navigate('/dashboard/owner/pets/new')}
            />
          }
        />

        <Route
          path="records"
          element={
            <OwnerHealthRecordsSection
              pets={allPets}
              onAddPetFirst={() => navigate('/dashboard/owner/pets/new')}
            />
          }
        />

        <Route
          path="appointments"
          element={
            <OwnerAppointmentsSection
              pets={allPets}
              onAddPetFirst={() => navigate('/dashboard/owner/pets/new')}
            />
          }
        />

        <Route
          path="assistant"
          element={
            <PetOoAssistantSection
              pets={allPets}
              onBackToDashboard={() => navigate('/dashboard/owner')}
              onAddPet={() => navigate('/dashboard/owner/pets/new')}
            />
          }
        />

        <Route
          path="services/*"
          element={
            <OwnerMarketplaceSection
              pets={allPets}
              onAddPetFirst={() => navigate('/dashboard/owner/pets/new')}
            />
          }
        />

        <Route
          path="messages"
          element={<OwnerMessagesHub currentUserUid={uid ?? ''} />}
        />

        <Route
          path="notifications"
          element={
            <div className="earthy-card rounded-3xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                    Notifications
                  </h2>
                  <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
                    Appointment updates, consultations, prescriptions, vet messages, and account
                    alerts.
                  </p>
                </div>
                {notifications.some((n) => !n.isRead) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markAllPortalNotificationsReadApi().catch(() => undefined);
                      await loadFoundationData();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark All Read
                  </button>
                )}
              </div>
              <div className="mt-6 divide-y divide-[#E8D3BF] dark:divide-[#57402F]">
                {notifications.length === 0 ? (
                  <p className="text-sm text-[#876A55] dark:text-[#C5A58C] py-4">
                    No notifications yet.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="py-4">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3]">
                          {n.title}
                        </p>
                        <span className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                          {new Date(n.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          }
        />

        <Route path="settings" element={<AccountSettingsPanel />} />
        <Route path="*" element={<Navigate to="/dashboard/owner" replace />} />
      </Routes>
    </DashboardShell>
  );
}
