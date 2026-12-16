import { AlertTriangle, ArrowRight, PawPrint, Pencil, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { getCategoryIcon, PetAvatar } from '../SpeciesIllustration';
import {
  ANIMAL_CATEGORIES,
  PET_STATUS_OPTIONS,
  type PetRecord,
  type PetsListResponse,
} from '../../types/petoo';

interface MyPetsSectionProps {
  petsData: PetsListResponse | null;
  loading: boolean;
  error: string | null;
  searchQuery: string;
  selectedCategory: string;
  selectedStatus: string;
  onSearchChange: (val: string) => void;
  onCategoryChange: (cat: string) => void;
  onStatusChange: (status: string) => void;
  onResetFilters: () => void;
  onAddPet: () => void;
  onViewPet: (petId: string) => void;
  onEditPet: (pet: PetRecord) => void;
}

export function MyPetsSection({
  petsData,
  loading,
  error,
  searchQuery,
  selectedCategory,
  selectedStatus,
  onSearchChange,
  onCategoryChange,
  onStatusChange,
  onResetFilters,
  onAddPet,
  onViewPet,
  onEditPet,
}: MyPetsSectionProps) {
  const totalPets = petsData?.summary.totalPets ?? 0;
  const categoryCounts = petsData?.summary.categoryCounts ?? {};
  const recentPets = petsData?.summary.recentPets ?? [];
  const petsList = petsData?.pets ?? [];

  const activeCategories = ANIMAL_CATEGORIES.filter((cat) => (categoryCounts[cat] ?? 0) > 0);
  const hasFilters = Boolean(searchQuery.trim() || selectedCategory !== 'All' || selectedStatus !== 'All');

  return (
    <div className="space-y-6">
      {/* Header + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#29243D] dark:text-[#F6F3FF]">My Pets</h2>
          <p className="mt-1 text-sm text-[#77718B] dark:text-[#AAA5C1]">
            Manage multi-species companion profiles, care preferences, photos, and documents.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddPet}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl transition-colors self-start sm:self-auto cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add New Pet
        </button>
      </div>

      {/* Summary & Category Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="universe-surface rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <span className="text-xs font-medium text-[#77718B] dark:text-[#AAA5C1]">Total Registered Pets</span>
            <p className="mt-1 font-mono text-3xl font-bold text-[#29243D] dark:text-[#F6F3FF] tabular-nums">
              {loading ? '—' : totalPets}
            </p>
          </div>
          <p className="mt-3 text-xs text-[#77718B] dark:text-[#AAA5C1] tabular-nums">
            Across {activeCategories.length} animal {activeCategories.length === 1 ? 'category' : 'categories'}
          </p>
        </div>

        <div className="lg:col-span-2 universe-surface rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-[#29243D] dark:text-[#F6F3FF]">
              Pet Categories Summary
            </span>
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => onCategoryChange('All')}
                className="text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] hover:underline cursor-pointer"
              >
                Show All Categories
              </button>
            )}
          </div>

          {totalPets === 0 ? (
            <p className="text-xs text-[#77718B] dark:text-[#AAA5C1]">
              Your category breakdown will appear here once you add your first companion animal.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {ANIMAL_CATEGORIES.map((cat) => {
                const count = categoryCounts[cat] ?? 0;
                const Icon = getCategoryIcon(cat);
                const isSelected = selectedCategory === cat;
                if (count === 0 && !isSelected) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategoryChange(isSelected ? 'All' : cat)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#7151D9] text-white border-[#7151D9]'
                        : 'bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] border-[#DDD6FE] dark:border-[#30294B] hover:border-[#7151D9] dark:hover:border-[#66D9E8]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{cat}</span>
                    <span className="font-mono tabular-nums opacity-85">({count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recently Added Strip */}
      {!hasFilters && recentPets.length > 0 && (
        <div className="universe-surface rounded-2xl p-5">
          <h3 className="font-display text-sm font-semibold text-[#29243D] dark:text-[#F6F3FF] mb-3">
            Recently Added Pets
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentPets.map((pet) => (
              <button
                key={pet.id}
                type="button"
                onClick={() => onViewPet(pet.id)}
                className="flex items-center gap-3 p-2.5 text-left bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-xl hover:border-[#7151D9] dark:hover:border-[#66D9E8] transition-colors cursor-pointer"
              >
                <PetAvatar
                  photoUrl={pet.primaryPhotoUrl}
                  name={pet.name}
                  category={pet.category}
                  className="w-11 h-11 rounded-lg border border-[#DDD6FE] dark:border-[#30294B] shrink-0"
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
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="universe-surface rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#77718B] dark:text-[#AAA5C1] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by pet name, species, breed, or markings..."
            aria-label="Search pets"
            className="w-full pl-10 pr-3.5 py-2 text-sm bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] placeholder-[#77718B] dark:placeholder-[#AAA5C1] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#77718B] dark:text-[#AAA5C1] shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Filter:</span>
          </div>
          <select
            aria-label="Filter by animal category"
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="px-3 py-2 text-sm bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]"
          >
            <option value="All">All Categories</option>
            {ANIMAL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by pet status"
            value={selectedStatus}
            onChange={(e) => onStatusChange(e.target.value)}
            className="px-3 py-2 text-sm bg-[#F5F2FF] dark:bg-[#11101D] text-[#29243D] dark:text-[#F6F3FF] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg focus:outline-none focus:border-[#7151D9] dark:focus:border-[#66D9E8]"
          >
            <option value="All">All Statuses</option>
            {PET_STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3"
        >
          {error}
        </div>
      )}

      {/* Pet Cards Grid or Empty States */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="universe-surface rounded-2xl p-5 h-56 flex items-center justify-center">
              <span className="text-xs font-mono text-[#77718B] dark:text-[#AAA5C1]">Loading companion...</span>
            </div>
          ))}
        </div>
      ) : totalPets === 0 ? (
        <div className="universe-surface rounded-2xl p-10 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-[#E7DEFF] dark:bg-[#30294B] border border-[#DDD6FE] dark:border-[#30294B] text-[#7151D9] dark:text-[#A78BFA] flex items-center justify-center mx-auto">
            <PawPrint className="w-6 h-6" />
          </div>
          <h3 className="mt-4 font-display text-lg font-semibold text-[#29243D] dark:text-[#F6F3FF]">
            No pets added yet
          </h3>
          <p className="mt-1.5 text-sm text-[#77718B] dark:text-[#AAA5C1]">
            Create your first companion profile for a dog, cat, bird, fish, rabbit, small mammal, or
            reptile. Every profile keeps care preferences, allergies, and photos organized.
          </p>
          <button
            type="button"
            onClick={onAddPet}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#7151D9] hover:bg-[#5E41C4] rounded-xl transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Your First Pet
          </button>
        </div>
      ) : petsList.length === 0 ? (
        <div className="universe-surface rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-[#29243D] dark:text-[#F6F3FF]">
            No pets match your current search or filter criteria.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-3 px-4 py-2 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] bg-[#F5F2FF] dark:bg-[#11101D] border border-[#DDD6FE] dark:border-[#30294B] rounded-lg hover:border-[#7151D9] dark:hover:border-[#66D9E8] cursor-pointer"
          >
            Reset Search &amp; Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {petsList.map((pet) => (
            <article
              key={pet.id}
              className="universe-surface rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#7151D9]/70 dark:hover:border-[#66D9E8]/70 transition-colors"
            >
              <div>
                <div className="p-5 flex items-start gap-4">
                  <button
                    type="button"
                    onClick={() => onViewPet(pet.id)}
                    className="shrink-0 cursor-pointer"
                    aria-label={`Open ${pet.name}'s profile`}
                  >
                    <PetAvatar
                      photoUrl={pet.primaryPhotoUrl}
                      name={pet.name}
                      category={pet.category}
                      className="w-20 h-20 rounded-xl border border-[#DDD6FE] dark:border-[#30294B]"
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onViewPet(pet.id)}
                        className="text-left cursor-pointer"
                      >
                        <h3 className="font-display text-lg font-bold text-[#29243D] dark:text-[#F6F3FF] hover:text-[#7151D9] dark:hover:text-[#66D9E8] truncate">
                          {pet.name}
                        </h3>
                      </button>
                      <span
                        className={`text-[11px] font-semibold shrink-0 px-2 py-0.5 rounded-md ${
                          pet.petStatus === 'Active'
                            ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
                            : pet.petStatus === 'In Treatment'
                              ? 'text-amber-700 dark:text-amber-300 bg-amber-500/10'
                              : 'text-[#77718B] dark:text-[#AAA5C1] bg-[#E7DEFF]/50 dark:bg-[#30294B]'
                        }`}
                      >
                        {pet.petStatus}
                      </span>
                    </div>

                    <p className="mt-0.5 text-xs font-semibold text-[#0E9AA7] dark:text-[#66D9E8] truncate">
                      {pet.category} · {pet.species}
                    </p>
                    {pet.breed && (
                      <p className="text-xs text-[#77718B] dark:text-[#AAA5C1] truncate">{pet.breed}</p>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#77718B] dark:text-[#AAA5C1]">
                      {pet.approximateAge && <span>Age: {pet.approximateAge}</span>}
                      {pet.weight && <span className="font-mono tabular-nums">Weight: {pet.weight}</span>}
                      {pet.gender && <span>{pet.gender}</span>}
                    </div>
                  </div>
                </div>

                {pet.allergies && (
                  <div className="mx-5 mb-4 px-3 py-2 bg-[#FFF2E8] dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-lg flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span className="line-clamp-1">Allergy: {pet.allergies}</span>
                  </div>
                )}
              </div>

              <div className="px-5 py-3 bg-[#F5F2FF] dark:bg-[#11101D]/60 border-t border-[#DDD6FE]/70 dark:border-[#30294B] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onViewPet(pet.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7151D9] dark:text-[#66D9E8] hover:underline cursor-pointer"
                >
                  View Profile
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onEditPet(pet)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#77718B] dark:text-[#AAA5C1] hover:text-[#29243D] dark:hover:text-[#F6F3FF] cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
