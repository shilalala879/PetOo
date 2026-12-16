import {
  AlertTriangle,
  ArrowRight,
  PawPrint,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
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

function getPetStatusTextClass(status: string): string {
  switch (status) {
    case 'Active':
      return 'text-[#788653] dark:text-[#A1AD75]';
    case 'In Treatment':
      return 'text-[#A95025] dark:text-[#D77A42]';
    case 'Recovering':
      return 'text-[#8D5A2B] dark:text-[#E9B78F]';
    default:
      return 'text-[#876A55] dark:text-[#C5A58C]';
  }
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
  const hasFilters = Boolean(
    searchQuery.trim() || selectedCategory !== 'All' || selectedStatus !== 'All',
  );

  return (
    <div className="space-y-6">
      {/* Header + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
            Companion Directory
          </p>
          <h2 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            My Pets
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Manage multi-species companion profiles, care preferences, photos, and documents.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddPet}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors self-start sm:self-auto cursor-pointer whitespace-nowrap shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Add New Pet
        </button>
      </div>

      {/* Bento Summary & Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="earthy-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <span className="text-xs font-medium text-[#876A55] dark:text-[#C5A58C]">
              Total Registered Pets
            </span>
            <p className="mt-1 font-mono text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
              {loading ? '—' : totalPets}
            </p>
          </div>
          <p className="mt-3 text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
            Across {activeCategories.length}{' '}
            {activeCategories.length === 1 ? 'animal category' : 'animal categories'}
          </p>
        </div>

        <div className="lg:col-span-2 earthy-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              Pet Categories Summary
            </span>
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => onCategoryChange('All')}
                className="text-xs font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline cursor-pointer"
              >
                Show All Categories
              </button>
            )}
          </div>

          {totalPets === 0 ? (
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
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
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] border-[#A95025] dark:border-[#D77A42]'
                        : 'bg-[#F5E6D5]/70 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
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
        <div className="earthy-card rounded-2xl p-5">
          <h3 className="font-display text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] mb-3">
            Recently Added Pets
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentPets.map((pet) => (
              <button
                key={pet.id}
                type="button"
                onClick={() => onViewPet(pet.id)}
                className="flex items-center gap-3 p-2.5 text-left bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer"
              >
                <PetAvatar
                  photoUrl={pet.primaryPhotoUrl}
                  name={pet.name}
                  category={pet.category}
                  className="w-11 h-11 rounded-lg border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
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
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="earthy-card rounded-2xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by pet name, species, breed, or markings..."
            aria-label="Search pets"
            className="w-full pl-10 pr-3.5 py-2 text-sm bg-[#F5E6D5]/60 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] placeholder:text-[#876A55]/75 dark:placeholder:text-[#C5A58C]/70 border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#876A55] dark:text-[#C5A58C] shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Filter:</span>
          </div>
          <select
            aria-label="Filter by animal category"
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="px-3 py-2 text-sm bg-[#F5E6D5]/60 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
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
            className="px-3 py-2 text-sm bg-[#F5E6D5]/60 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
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
            <div
              key={idx}
              className="earthy-card rounded-2xl p-5 h-52 flex items-center justify-center"
            >
              <span className="text-xs font-mono text-[#876A55] dark:text-[#C5A58C]">
                Loading companion...
              </span>
            </div>
          ))}
        </div>
      ) : totalPets === 0 ? (
        <div className="earthy-card rounded-3xl p-10 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-[#F0DCC8] dark:bg-[#402B1E] border border-[#E8D3BF] dark:border-[#57402F] text-[#A95025] dark:text-[#E9B78F] flex items-center justify-center mx-auto">
            <PawPrint className="w-6 h-6" />
          </div>
          <h3 className="mt-4 font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
            No pets added yet
          </h3>
          <p className="mt-1.5 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Create your first companion profile for a dog, cat, bird, fish, rabbit, small mammal,
            or reptile. Every profile keeps care preferences, allergies, and photos organized.
          </p>
          <button
            type="button"
            onClick={onAddPet}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Your First Pet
          </button>
        </div>
      ) : petsList.length === 0 ? (
        <div className="earthy-card rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-[#60351F] dark:text-[#FFF1E3]">
            No pets match your current search or filter criteria.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-3 px-4 py-2 text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer"
          >
            Reset Search &amp; Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {petsList.map((pet) => (
            <article
              key={pet.id}
              className="earthy-card rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#A95025]/65 dark:hover:border-[#D77A42]/65 transition-colors"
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
                      className="w-20 h-20 rounded-xl border border-[#E8D3BF] dark:border-[#57402F]"
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onViewPet(pet.id)}
                        className="text-left cursor-pointer min-w-0"
                      >
                        <h3 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3] hover:text-[#A95025] dark:hover:text-[#D77A42] truncate">
                          {pet.name}
                        </h3>
                      </button>
                      <span
                        className={`text-xs font-semibold shrink-0 ${getPetStatusTextClass(pet.petStatus)}`}
                      >
                        {pet.petStatus}
                      </span>
                    </div>

                    <p className="mt-0.5 text-xs font-semibold text-[#788653] dark:text-[#A1AD75] truncate">
                      {pet.category} · {pet.species}
                    </p>
                    {pet.breed && (
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C] truncate">
                        {pet.breed}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-[#876A55] dark:text-[#C5A58C]">
                      {pet.approximateAge && <span>Age: {pet.approximateAge}</span>}
                      {pet.weight && (
                        <span className="font-mono tabular-nums">Weight: {pet.weight}</span>
                      )}
                      {pet.gender && <span>{pet.gender}</span>}
                    </div>
                  </div>
                </div>

                {pet.allergies && (
                  <div className="mx-5 mb-4 px-3 py-2 bg-[#FDF3E3] dark:bg-[#3A2818] border border-[#E9B78F] dark:border-[#7B5434] rounded-xl flex items-start gap-2 text-xs text-[#7D441E] dark:text-[#F2CBA8]">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#A95025] dark:text-[#E9B78F] shrink-0 mt-0.5" />
                    <span className="line-clamp-1">Allergy: {pet.allergies}</span>
                  </div>
                )}
              </div>

              <div className="px-5 py-3 bg-[#F0DCC8]/45 dark:bg-[#21150F]/70 border-t border-[#E8D3BF] dark:border-[#57402F] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onViewPet(pet.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline cursor-pointer"
                >
                  View Profile
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onEditPet(pet)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-[#60351F] dark:hover:text-[#FFF1E3] cursor-pointer"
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
