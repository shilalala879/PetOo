import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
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
import { getCategoryIcon, PetAvatar } from '../../components/SpeciesIllustration';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  getFirestoreDashboardOverview,
  getOwnerPetByIdFs,
  listOwnerPetsFs,
  listPetSpeciesCatalogFs,
  listPlatformSpeciesFs,
} from '../../lib/firestore-service';
import {
  fetchPortalNotifications,
  markAllPortalNotificationsReadApi,
  syncOwnerPetsToPostgres,
} from '../../lib/vetPortalApi';
import {
  ANIMAL_CATEGORIES,
  type DashboardOverviewData,
  type NotificationItem,
  type PetRecord,
  type PetsListResponse,
  type PetSpeciesCatalogItem,
  type SpeciesItem,
} from '../../types/petoo';

const LivingPetMascot3D = lazy(() => import('../../components/three/LivingPetMascot3D'));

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

const SPECIES_ACCENT_CARDS = [
  'from-[#E7DEFF]/80 via-white to-white dark:from-[#30294B]/80 dark:via-[#201C35] dark:to-[#201C35] border-[#7151D9]/20 dark:border-[#A78BFA]/25',
  'from-[#B9E9EC]/55 via-white to-white dark:from-[#0E9AA7]/20 dark:via-[#201C35] dark:to-[#201C35] border-[#0E9AA7]/25 dark:border-[#66D9E8]/25',
  'from-[#FFF2E8]/90 via-white to-white dark:from-[#2B233D]/85 dark:via-[#201C35] dark:to-[#201C35] border-[#F4A28C]/30 dark:border-[#A78BFA]/25',
  'from-[#F5F2FF] via-white to-white dark:from-[#272042]/90 dark:via-[#201C35] dark:to-[#201C35] border-[#7151D9]/20 dark:border-[#A78BFA]/25',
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
      <div className="universe-surface rounded-2xl p-8 text-center">
        <p className="text-sm text-[#77718B] dark:text-[#AAA5C1]">
          Loading pet details for editing...
        </p>
      </div>
    );
  }

  if (error || !pet) {
    return (
      <div className="universe-surface rounded-2xl p-8 space-y-4">
        <p className="text-sm text-red-700 dark:text-red-300">{error || 'Pet not found.'}</p>
        <button
          type="button"
          onClick={() => onCancel(petId)}
          className="px-4 py-2 text-sm font-medium text-[#29243D] dark:text-[#F6F3FF] bg-[#F5F2FF] dark:bg-[#30294B] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-xl hover:bg-[#E7DEFF] dark:hover:bg-[#3B335C] cursor-pointer"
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
      <div className="universe-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8]">
            Unified Messaging Center
          </p>
          <h2 className="mt-0.5 font-display text-xl font-bold text-[#29243D] dark:text-[#F6F3FF]">
            Messages with Care Partners
          </h2>
          <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] mt-1">
            Switch between private veterinary consultation chats and pet-care business inquiries.
          </p>
        </div>
        <div className="flex items-center gap-2 p-1 rounded-xl bg-[#F5F2FF] dark:bg-[#11101D] border border-[#7151D9]/15 dark:border-[#A78BFA]/20 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setChannel('vets')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              channel === 'vets'
                ? 'bg-[#7151D9] text-white shadow-sm'
                : 'text-[#77718B] dark:text-[#AAA5C1] hover:text-[#29243D] dark:hover:text-[#F6F3FF]'
            }`}
          >
            Veterinarians
          </button>
          <button
            type="button"
            onClick={() => setChannel('businesses')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              channel === 'businesses'
                ? 'bg-[#7151D9] text-white shadow-sm'
                : 'text-[#77718B] dark:text-[#AAA5C1] hover:text-[#29243D] dark:hover:text-[#F6F3FF]'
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

  // My Pets state & server filters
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

  const loadFoundationData = useCallback(async () => {
    if (!ownerUser || !uid) return;
    try {
      const [ovData, spList, catalogList, allPetsResult, notifRes] = await Promise.all([
        getFirestoreDashboardOverview(ownerUser),
        listPlatformSpeciesFs(),
        listPetSpeciesCatalogFs(uid),
        listOwnerPetsFs(uid),
        fetchPortalNotifications().catch(() => ({ notifications: [] as NotificationItem[] })),
      ]);
      setOverview(ovData);
      setSpeciesList(spList);
      setSpeciesCatalog(catalogList);
      setAllPets(allPetsResult.pets);
      setPortalNotifications(notifRes.notifications);
      if (allPetsResult.pets.length > 0) {
        syncOwnerPetsToPostgres(allPetsResult.pets).catch(() => undefined);
      }
    } catch (err) {
      console.error('Failed to load owner dashboard overview:', err);
    } finally {
      setLoadingOverview(false);
    }
  }, [ownerUser, uid]);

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
            <div className="space-y-8">
              {/* Personalized Living Universe Welcome Hero + 3D Mascot */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="relative overflow-hidden universe-surface rounded-3xl p-6 sm:p-8"
              >
                <div className="pointer-events-none absolute -right-24 -top-24 w-72 h-72 rounded-full bg-gradient-to-br from-[#A78BFA]/20 via-[#66D9E8]/15 to-transparent blur-3xl" />
                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
                    <Suspense
                      fallback={
                        <div className="w-[108px] h-[108px] rounded-3xl bg-gradient-to-br from-[#7151D9] via-[#A78BFA] to-[#66D9E8] flex items-center justify-center text-white shrink-0">
                          <PawPrint className="w-9 h-9" />
                        </div>
                      }
                    >
                      <LivingPetMascot3D size={108} />
                    </Suspense>

                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] tabular-nums">
                        Pet Owner Workspace · {formattedDateTime}
                      </p>
                      <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#29243D] dark:text-[#F6F3FF]">
                        Welcome back, {user?.fullName}
                      </h2>
                      <p className="mt-2 text-sm text-[#77718B] dark:text-[#AAA5C1] max-w-2xl leading-relaxed">
                        Manage your companion profiles, Smart Care Planner routines, veterinary
                        health records, and trusted marketplace bookings in one unified universe.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/planner')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#7151D9] dark:text-[#C4B5FD] bg-[#F5F2FF] dark:bg-[#30294B] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-xl hover:bg-[#E7DEFF] dark:hover:bg-[#3B335C] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CalendarClock className="w-4 h-4" />
                      Smart Care Planner
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/assistant')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0E9AA7] dark:text-[#66D9E8] bg-[#B9E9EC]/35 dark:bg-[#0E9AA7]/15 border border-[#0E9AA7]/25 dark:border-[#66D9E8]/25 rounded-xl hover:bg-[#B9E9EC]/55 dark:hover:bg-[#0E9AA7]/25 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4" />
                      PetOo AI
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/pets/new')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#7151D9] rounded-xl hover:bg-[#5E41C4] transition-colors shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Add New Pet
                    </button>
                  </div>
                </div>

                {/* Live Telemetry Strip */}
                <div className="relative mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-[#7151D9]/12 dark:border-[#A78BFA]/15">
                  <div className="p-4 rounded-2xl bg-[#F5F2FF]/80 dark:bg-[#11101D]/60 border border-[#7151D9]/12 dark:border-[#A78BFA]/15">
                    <span className="text-xs text-[#77718B] dark:text-[#AAA5C1] block">
                      Registered Pets
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-[#29243D] dark:text-[#F6F3FF] tabular-nums block">
                      {loadingOverview && loadingPets ? '—' : totalPets}
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F5F2FF]/80 dark:bg-[#11101D]/60 border border-[#7151D9]/12 dark:border-[#A78BFA]/15">
                    <span className="text-xs text-[#77718B] dark:text-[#AAA5C1] block">
                      Supported Species
                    </span>
                    <span className="mt-1 font-mono text-2xl font-bold text-[#7151D9] dark:text-[#66D9E8] tabular-nums block">
                      {loadingOverview ? '—' : speciesCatalog.length || overview?.speciesCount || 9}
                    </span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F5F2FF]/80 dark:bg-[#11101D]/60 border border-[#7151D9]/12 dark:border-[#A78BFA]/15">
                    <span className="text-xs text-[#77718B] dark:text-[#AAA5C1] block">
                      Account Status
                    </span>
                    <span className="mt-1 text-base font-semibold text-emerald-700 dark:text-emerald-400 capitalize block">
                      {user?.accountStatus ?? 'active'}
                    </span>
                  </div>
                </div>
              </motion.section>

              {/* Companion Summary & Pet Category Cards */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.05 }}
                className="universe-surface rounded-3xl p-6 sm:p-8 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#29243D] dark:text-[#F6F3FF]">
                      Your Companion Summary
                    </h3>
                    <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                      Category breakdown and quick jump to your registered companion profiles.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard/owner/pets')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    <span>Open Full Pet Manager</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {totalPets === 0 && !loadingPets ? (
                  <div className="bg-[#F5F2FF]/80 dark:bg-[#11101D]/65 border border-[#7151D9]/18 dark:border-[#A78BFA]/20 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                        You haven’t added any pets yet
                      </p>
                      <p className="mt-1 text-xs text-[#77718B] dark:text-[#AAA5C1]">
                        Start by creating your first pet profile with species-tailored care notes
                        and photos.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/pets/new')}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#7151D9] rounded-xl hover:bg-[#5E41C4] self-start sm:self-auto cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Your First Pet
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {ANIMAL_CATEGORIES.map((cat, idx) => {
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
                            className={`text-left p-4 rounded-2xl border bg-gradient-to-br transition-transform hover:-translate-y-0.5 cursor-pointer ${
                              SPECIES_ACCENT_CARDS[idx % SPECIES_ACCENT_CARDS.length]
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="w-9 h-9 rounded-xl bg-white/80 dark:bg-[#11101D]/70 border border-[#7151D9]/15 dark:border-[#A78BFA]/20 flex items-center justify-center text-[#7151D9] dark:text-[#66D9E8]">
                                <Icon className="w-4 h-4" />
                              </div>
                              <span className="font-mono text-lg font-bold text-[#29243D] dark:text-[#F6F3FF] tabular-nums">
                                {count}
                              </span>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-[#29243D] dark:text-[#F6F3FF] truncate">
                              {cat}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {recentPets.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-2">
                        {recentPets.map((pet) => (
                          <button
                            key={pet.id}
                            type="button"
                            onClick={() => navigate(`/dashboard/owner/pets/${pet.id}`)}
                            className="flex items-center gap-3 p-3 text-left bg-[#F5F2FF]/70 dark:bg-[#11101D]/65 border border-[#7151D9]/14 dark:border-[#A78BFA]/20 rounded-2xl hover:border-[#7151D9] dark:hover:border-[#66D9E8] transition-colors cursor-pointer"
                          >
                            <PetAvatar
                              photoUrl={pet.primaryPhotoUrl}
                              name={pet.name}
                              category={pet.category}
                              className="w-12 h-12 rounded-xl border border-[#7151D9]/15 dark:border-[#A78BFA]/20 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] truncate">
                                {pet.name}
                              </p>
                              <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] truncate">
                                {pet.species}
                                {pet.breed ? ` · ${pet.breed}` : ''}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </motion.section>

              {/* Supported Species Directory */}
              <motion.section
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1 }}
                className="universe-surface rounded-3xl p-6 sm:p-8"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#29243D] dark:text-[#F6F3FF]">
                      Supported Species Directory
                    </h3>
                    <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
                      Species-flexible categories synced across your workspace, plus custom species
                      support.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard/owner/settings')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    <span>Update Profile Settings</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {speciesList.map((sp, idx) => {
                    const Icon = getCategoryIcon(sp.category);
                    return (
                      <div
                        key={sp.id}
                        className={`rounded-2xl p-4 border bg-gradient-to-br ${
                          SPECIES_ACCENT_CARDS[idx % SPECIES_ACCENT_CARDS.length]
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#0E9AA7] dark:text-[#66D9E8]">
                            {sp.category}
                          </span>
                          <Icon className="w-4 h-4 text-[#7151D9] dark:text-[#A78BFA] shrink-0" />
                        </div>
                        <p className="mt-1.5 font-display text-sm font-bold text-[#29243D] dark:text-[#F6F3FF]">
                          {sp.name}
                        </p>
                        <p className="mt-1 text-xs text-[#77718B] dark:text-[#AAA5C1] line-clamp-2">
                          {sp.careDomain}
                        </p>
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
              onViewPet={(id) => navigate(`/dashboard/owner/pets/${id}`)}
              onEditPet={(pet) => navigate(`/dashboard/owner/pets/${pet.id}/edit`)}
            />
          }
        />

        <Route
          path="pets/new"
          element={
            <PetFormView
              mode="create"
              speciesCatalog={speciesCatalog}
              onSpeciesAdded={handleSpeciesAdded}
              onSuccess={(newPetId) => {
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
            <div className="universe-surface rounded-3xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#29243D] dark:text-[#F6F3FF]">
                    Notifications
                  </h2>
                  <p className="mt-1 text-sm text-[#77718B] dark:text-[#AAA5C1]">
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#7151D9] dark:text-[#C4B5FD] bg-[#F5F2FF] dark:bg-[#30294B] border border-[#7151D9]/20 dark:border-[#A78BFA]/25 rounded-xl hover:bg-[#E7DEFF] dark:hover:bg-[#3B335C] cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark All Read
                  </button>
                )}
              </div>
              <div className="mt-6 divide-y divide-[#7151D9]/10 dark:divide-[#A78BFA]/15">
                {notifications.length === 0 ? (
                  <p className="text-sm text-[#77718B] dark:text-[#AAA5C1] py-4">
                    No notifications yet.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="py-4">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF]">
                          {n.title}
                        </p>
                        <span className="text-xs font-mono text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
                          {new Date(n.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#77718B] dark:text-[#AAA5C1]">{n.message}</p>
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
