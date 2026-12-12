import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  Compass,
  FileHeart,
  LayoutDashboard,
  PawPrint,
  Plus,
  Settings,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { AccountSettingsPanel, PhaseModuleNotice } from '../../components/AccountSettingsPanel';
import { PetOoAssistantSection } from '../../components/ai/PetOoAssistantSection';
import { CarePlannerSection } from '../../components/care/CarePlannerSection';
import { DashboardShell, type DashboardNavItem } from '../../components/DashboardShell';
import { OwnerAppointmentsSection } from '../../components/owner/OwnerAppointmentsSection';
import { OwnerHealthRecordsSection } from '../../components/owner/OwnerHealthRecordsSection';
import { MyPetsSection } from '../../components/pets/MyPetsSection';
import { PetFormView } from '../../components/pets/PetFormView';
import { PetProfileView } from '../../components/pets/PetProfileView';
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

const OWNER_NAV: DashboardNavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'pets', label: 'My Pets', icon: PawPrint },
  { id: 'planner', label: 'Smart Care Planner', icon: CalendarClock },
  { id: 'records', label: 'Health Records', icon: FileHeart },
  { id: 'appointments', label: 'Appointments', icon: Stethoscope },
  { id: 'assistant', label: 'PetOo AI Assistant', icon: Sparkles },
  { id: 'services', label: 'Discover Services', icon: Compass },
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
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <p className="text-sm text-slate-600">Loading pet details for editing...</p>
      </div>
    );
  }

  if (error || !pet) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
        <p className="text-sm text-red-700">{error || 'Pet not found.'}</p>
        <button
          type="button"
          onClick={() => onCancel(petId)}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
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

export function PetOwnerDashboard() {
  const { profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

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

  // Load initial overview + species directory + Phase 2 dynamic species catalog + unfiltered pets for planner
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

  // Load owner pets whenever filters or refreshTick change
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
  const totalPets = petsData?.summary.totalPets ?? overview?.petCount ?? 0;
  const categoryCounts = petsData?.summary.categoryCounts ?? {};
  const recentPets = petsData?.summary.recentPets ?? [];

  return (
    <DashboardShell navItems={OWNER_NAV} activeTab={activeTab} onSelectTab={handleSelectTab}>
      <Routes>
        <Route
          index
          element={
            <div className="space-y-8">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-teal-800">Pet Owner Workspace</p>
                    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
                      Welcome back, {user?.fullName}
                    </h2>
                    <p className="mt-2 text-sm text-slate-600 max-w-2xl">
                      Manage all of your companion animals—from dogs and cats to birds, aquatic
                      pets, rabbits, small mammals, and reptiles—in one structured workspace.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/planner')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-teal-800 bg-[#FAFBF9] border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CalendarClock className="w-4 h-4 text-teal-700" />
                      Smart Care Planner
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/pets/new')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Add New Pet
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/pets')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-[#FAFBF9] border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      My Pets
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-200/80">
                  <div>
                    <span className="text-xs text-slate-500 block">Registered Pets</span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {loadingOverview && loadingPets ? '—' : totalPets}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Supported Species</span>
                    <span className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {loadingOverview ? '—' : speciesCatalog.length || overview?.speciesCount || 9}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">Account Status</span>
                    <span className="mt-1 text-base font-semibold text-emerald-700 capitalize block">
                      {user?.accountStatus ?? 'active'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Pet Category Summary & Recently Added */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      Your Companion Summary
                    </h3>
                    <p className="text-xs text-slate-500">
                      Category breakdown and recently added pets.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard/owner/pets')}
                    className="text-xs font-semibold text-teal-800 hover:text-teal-900 self-start sm:self-auto cursor-pointer"
                  >
                    Open Full Pet Manager &rarr;
                  </button>
                </div>

                {totalPets === 0 && !loadingPets ? (
                  <div className="bg-[#FAFBF9] border border-slate-200/90 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        You haven’t added any pets yet
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        Start by creating your first pet profile with species-tailored care notes and photos.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard/owner/pets/new')}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 self-start sm:self-auto cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Your First Pet
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2.5">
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
                            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#FAFBF9] border border-slate-200 rounded-lg hover:border-teal-600 text-slate-800 cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-teal-700" />
                            <span>{cat}</span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {count}
                            </span>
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
                            className="flex items-center gap-3 p-3 text-left bg-[#FAFBF9] border border-slate-200/90 rounded-xl hover:border-teal-600 transition-colors cursor-pointer"
                          >
                            <PetAvatar
                              photoUrl={pet.primaryPhotoUrl}
                              name={pet.name}
                              category={pet.category}
                              className="w-12 h-12 rounded-lg border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {pet.name}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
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
              </div>

              {/* Supported Species Directory */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      Supported Species Directory
                    </h3>
                    <p className="text-xs text-slate-500">
                      Species-flexible categories synced across your workspace, plus custom species support.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard/owner/settings')}
                    className="text-xs font-semibold text-teal-800 hover:text-teal-900 self-start sm:self-auto cursor-pointer"
                  >
                    Update Profile Settings &rarr;
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {speciesList.map((sp) => (
                    <div key={sp.id} className="bg-[#FAFBF9] border border-slate-200/90 rounded-xl p-4">
                      <span className="text-xs font-medium text-teal-800">{sp.category}</span>
                      <p className="mt-1 font-display text-sm font-semibold text-slate-900">{sp.name}</p>
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">{sp.careDomain}</p>
                    </div>
                  ))}
                </div>
              </div>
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
          path="services"
          element={
            <PhaseModuleNotice
              title="Discover Services"
              description="Browse verified local grooming studios, boarding facilities, and species-specific sitters."
              databaseModel="businesses + services + bookings"
            />
          }
        />

        <Route
          path="notifications"
          element={
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900">Notifications</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Appointment updates, consultations, prescriptions, vet messages, and account alerts.
                  </p>
                </div>
                {notifications.some((n) => !n.isRead) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markAllPortalNotificationsReadApi().catch(() => undefined);
                      await loadFoundationData();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark All Read
                  </button>
                )}
              </div>
              <div className="mt-6 divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">No notifications yet.</p>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="py-4">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                        <span className="text-xs font-mono text-slate-400">
                          {new Date(n.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">{n.message}</p>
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
