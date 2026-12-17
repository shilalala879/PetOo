import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HeartHandshake,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createCustomPetSpeciesFs,
  createOwnerPetFs,
  updateOwnerPetFs,
  uploadPetPhotoFs,
} from '../../lib/firestore-service';
import {
  PET_WIZARD_CATEGORIES,
  resolveWizardCategory,
  type PetWizardCategoryId,
  type PetWizardCategoryMeta,
} from '../../lib/petoo-catalog';
import {
  PET_STATUS_OPTIONS,
  type PetRecord,
  type PetSpeciesCatalogItem,
  type PetStatus,
} from '../../types/petoo';
import { getCategoryIcon, getSpeciesPhotoUrl } from '../SpeciesIllustration';
import { PetCategoryGrid } from './PetCategoryGrid';

interface PetFormViewProps {
  mode: 'create' | 'edit';
  initialPet?: PetRecord | null;
  initialCategory?: string;
  speciesCatalog: PetSpeciesCatalogItem[];
  onSpeciesAdded: (created: PetSpeciesCatalogItem) => void;
  onSuccess: (petId: string) => void;
  onCancel: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

const WIZARD_STEPS: Array<{ step: WizardStep; num: string; label: string }> = [
  { step: 1, num: '01', label: 'Category' },
  { step: 2, num: '02', label: 'Species & Breed' },
  { step: 3, num: '03', label: 'Pet Details' },
  { step: 4, num: '04', label: 'Review & Save' },
];

const ACQUISITION_TYPES = [
  'Adoption',
  'Rescue',
  'Breeder',
  'Pet Store',
  'Rehomed',
  'Hatched / Bred at Home',
  'Other',
];

const GENDER_OPTIONS = ['Male', 'Female', 'Unknown / Not Sexed'];

const STERILIZATION_OPTIONS = [
  'Spayed',
  'Neutered',
  'Intact',
  'Not Applicable',
  'Unknown',
];

const ACTIVITY_OPTIONS = ['Low / Calm', 'Moderate', 'High / Energetic', 'Nocturnal', 'Seasonal'];

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] placeholder:text-[#876A55]/75 dark:placeholder:text-[#C5A58C]/65 border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

const LABEL_CLASS = 'block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5';

function computeInitialWizardCategoryId(
  mode: 'create' | 'edit',
  initialPet?: PetRecord | null,
  initialCategory?: string,
): PetWizardCategoryId | null {
  if (mode === 'edit' && initialPet?.category) {
    return resolveWizardCategory(initialPet.category).id;
  }
  if (initialCategory && initialCategory.trim()) {
    return resolveWizardCategory(initialCategory).id;
  }
  return null;
}

function computeInitialBreedSelection(
  initialPet: PetRecord | null | undefined,
  speciesCatalog: PetSpeciesCatalogItem[],
  wizardCatId: PetWizardCategoryId | null,
): { breedSelect: string; customBreed: string } {
  const rawBreed = initialPet?.breed ?? '';
  if (!rawBreed) return { breedSelect: '', customBreed: '' };
  if (!wizardCatId) return { breedSelect: '__custom__', customBreed: rawBreed };

  const meta = PET_WIZARD_CATEGORIES.find((c) => c.id === wizardCatId);
  const matchingEntry = speciesCatalog.find(
    (s) =>
      meta?.dbCategories.includes(s.category) &&
      s.speciesName.toLowerCase() === (initialPet?.species ?? '').toLowerCase(),
  );
  if (matchingEntry && matchingEntry.defaultBreeds.includes(rawBreed)) {
    return { breedSelect: rawBreed, customBreed: '' };
  }
  return { breedSelect: '__custom__', customBreed: rawBreed };
}

export function PetFormView({
  mode,
  initialPet,
  initialCategory,
  speciesCatalog,
  onSpeciesAdded,
  onSuccess,
  onCancel,
}: PetFormViewProps) {
  const { profile } = useAuth();
  const uid = profile?.user.firebaseUid ?? '';

  const startWizardCatId = computeInitialWizardCategoryId(mode, initialPet, initialCategory);
  const startWizardMeta = startWizardCatId
    ? PET_WIZARD_CATEGORIES.find((c) => c.id === startWizardCatId) ?? null
    : null;

  const initialSpeciesName = useMemo(() => {
    if (initialPet?.species) return initialPet.species;
    if (!startWizardMeta) return '';
    if (startWizardMeta.allowDirectAnimalType) return '';
    const firstMatch = speciesCatalog.find((s) =>
      startWizardMeta.dbCategories.includes(s.category),
    );
    return firstMatch?.speciesName ?? '';
  }, [initialPet?.species, startWizardMeta, speciesCatalog]);

  const initialIsCustomSpecies = useMemo(() => {
    if (!initialPet?.species || !startWizardMeta) return false;
    if (startWizardMeta.allowDirectAnimalType) return true;
    return !speciesCatalog.some(
      (s) =>
        startWizardMeta.dbCategories.includes(s.category) &&
        s.speciesName.toLowerCase() === initialPet.species.toLowerCase(),
    );
  }, [initialPet?.species, startWizardMeta, speciesCatalog]);

  const initialBreedState = computeInitialBreedSelection(
    initialPet,
    speciesCatalog,
    startWizardCatId,
  );

  // Start on Step 3 in edit mode, Step 2 when arriving with a chosen ?category=, otherwise Step 1
  const [currentStep, setCurrentStep] = useState<WizardStep>(() => {
    if (mode === 'edit') return 3;
    if (startWizardCatId) return 2;
    return 1;
  });

  const [selectedWizardCatId, setSelectedWizardCatId] = useState<PetWizardCategoryId | null>(
    startWizardCatId,
  );
  const [species, setSpecies] = useState<string>(
    initialIsCustomSpecies ? '__other__' : initialSpeciesName,
  );
  const [customSpeciesInput, setCustomSpeciesInput] = useState<string>(
    initialIsCustomSpecies ? (initialPet?.species ?? '') : '',
  );
  const [breedSelect, setBreedSelect] = useState<string>(initialBreedState.breedSelect);
  const [customBreed, setCustomBreed] = useState<string>(initialBreedState.customBreed);
  const [breedSearch, setBreedSearch] = useState('');

  // Step 3 details
  const [name, setName] = useState(initialPet?.name ?? '');
  const [gender, setGender] = useState(initialPet?.gender ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(initialPet?.dateOfBirth ?? '');
  const [approximateAge, setApproximateAge] = useState(initialPet?.approximateAge ?? '');
  const [color, setColor] = useState(initialPet?.color ?? '');
  const [weight, setWeight] = useState(initialPet?.weight ?? '');
  const [microchipId, setMicrochipId] = useState(initialPet?.microchipId ?? '');

  const [acquisitionDate, setAcquisitionDate] = useState(initialPet?.acquisitionDate ?? '');
  const [acquisitionType, setAcquisitionType] = useState(initialPet?.acquisitionType ?? '');
  const [previousOwnerInfo, setPreviousOwnerInfo] = useState(
    initialPet?.previousOwnerInfo ?? '',
  );

  const [foodPreferences, setFoodPreferences] = useState(initialPet?.foodPreferences ?? '');
  const [dietaryRestrictions, setDietaryRestrictions] = useState(
    initialPet?.dietaryRestrictions ?? '',
  );
  const [allergies, setAllergies] = useState(initialPet?.allergies ?? '');
  const [specialCareRequirements, setSpecialCareRequirements] = useState(
    initialPet?.specialCareRequirements ?? '',
  );
  const [activityLevel, setActivityLevel] = useState(initialPet?.activityLevel ?? '');

  const [description, setDescription] = useState(initialPet?.description ?? '');
  const [sterilizationStatus, setSterilizationStatus] = useState(
    initialPet?.sterilizationStatus ?? '',
  );
  const [emergencyContact, setEmergencyContact] = useState(initialPet?.emergencyContact ?? '');
  const [petStatus, setPetStatus] = useState<PetStatus>(initialPet?.petStatus ?? 'Active');

  const [showExtendedSection, setShowExtendedSection] = useState<boolean>(() =>
    Boolean(
      initialPet?.acquisitionDate ||
        initialPet?.acquisitionType ||
        initialPet?.previousOwnerInfo ||
        initialPet?.emergencyContact ||
        initialPet?.description ||
        (initialPet?.petStatus && initialPet.petStatus !== 'Active'),
    ),
  );

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(
    initialPet?.primaryPhotoUrl ?? null,
  );

  const [savingCustomSpecies, setSavingCustomSpecies] = useState(false);
  const [customSpeciesSavedBanner, setCustomSpeciesSavedBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeWizardMeta: PetWizardCategoryMeta | null = useMemo(
    () => PET_WIZARD_CATEGORIES.find((c) => c.id === selectedWizardCatId) ?? null,
    [selectedWizardCatId],
  );

  const speciesInCategory = useMemo(() => {
    if (!activeWizardMeta) return [];
    return speciesCatalog.filter((item) =>
      activeWizardMeta.dbCategories.includes(item.category),
    );
  }, [speciesCatalog, activeWizardMeta]);

  const activeSpeciesEntry = useMemo(() => {
    if (species === '__other__') return null;
    return (
      speciesInCategory.find((s) => s.speciesName === species) ??
      speciesInCategory[0] ??
      null
    );
  }, [speciesInCategory, species]);

  const careHints = useMemo(() => {
    if (species === '__other__' && speciesInCategory[0]) {
      return {
        ...speciesInCategory[0].careHints,
        habitatHint:
          activeWizardMeta?.id === 'other'
            ? 'Custom companion care profile — configure enclosure, diet, and enrichment below.'
            : speciesInCategory[0].careHints.habitatHint,
      };
    }
    return (
      activeSpeciesEntry?.careHints ?? {
        supportsMicrochip: true,
        supportsSterilization: true,
        weightUnit: 'kg',
        activityLabel: 'Activity Level',
      }
    );
  }, [species, speciesInCategory, activeSpeciesEntry, activeWizardMeta?.id]);

  const resolvedDbCategory = useMemo(() => {
    if (activeSpeciesEntry) return activeSpeciesEntry.category;
    return activeWizardMeta?.defaultDbCategory ?? 'Other Companion Animals';
  }, [activeSpeciesEntry, activeWizardMeta]);

  const resolvedSpeciesName = useMemo(() => {
    if (activeWizardMeta?.allowDirectAnimalType || species === '__other__') {
      return customSpeciesInput.trim();
    }
    return species.trim();
  }, [activeWizardMeta?.allowDirectAnimalType, species, customSpeciesInput]);

  const resolvedBreedName = useMemo(() => {
    if (breedSelect === '__custom__') return customBreed.trim();
    return breedSelect.trim();
  }, [breedSelect, customBreed]);

  const isSingleSpeciesCategory =
    !activeWizardMeta?.allowDirectAnimalType && speciesInCategory.length === 1;

  const breedOptions = useMemo(() => {
    const raw = activeSpeciesEntry?.defaultBreeds ?? [];
    if (!breedSearch.trim()) return raw;
    const q = breedSearch.trim().toLowerCase();
    return raw.filter((b) => b.toLowerCase().includes(q));
  }, [activeSpeciesEntry?.defaultBreeds, breedSearch]);

  // Handlers for clean category / species switching without wiping Step 3 user inputs
  const handlePickCategory = (meta: PetWizardCategoryMeta, advanceToStep2 = false) => {
    setError(null);
    setCustomSpeciesSavedBanner(null);

    if (meta.id !== selectedWizardCatId) {
      setSelectedWizardCatId(meta.id);
      setBreedSelect('');
      setCustomBreed('');
      setBreedSearch('');

      if (meta.allowDirectAnimalType) {
        setSpecies('__other__');
        setCustomSpeciesInput('');
      } else {
        const matchingSpecies = speciesCatalog.filter((s) =>
          meta.dbCategories.includes(s.category),
        );
        setSpecies(matchingSpecies[0]?.speciesName ?? '__other__');
        setCustomSpeciesInput('');
      }
    }

    if (advanceToStep2) {
      setCurrentStep(2);
    }
  };

  const handleSelectSpecies = (speciesNameValue: string) => {
    setError(null);
    setCustomSpeciesSavedBanner(null);
    setSpecies(speciesNameValue);
    setBreedSelect('');
    setCustomBreed('');
    setBreedSearch('');
    if (speciesNameValue !== '__other__' && !activeWizardMeta?.allowDirectAnimalType) {
      setCustomSpeciesInput('');
    }
  };

  const handleSaveCustomSpeciesToCatalog = async () => {
    if (!customSpeciesInput.trim()) {
      setError('Enter the species name before saving it to your catalog.');
      return;
    }
    if (!uid || !activeWizardMeta) {
      setError('You must be signed in to add a custom species.');
      return;
    }
    setError(null);
    setSavingCustomSpecies(true);
    try {
      const created = await createCustomPetSpeciesFs(uid, {
        category: activeWizardMeta.defaultDbCategory,
        speciesName: customSpeciesInput.trim(),
        defaultBreeds: resolvedBreedName ? [resolvedBreedName] : [],
      });
      onSpeciesAdded(created);
      setSpecies(created.speciesName);
      if (resolvedBreedName) {
        setBreedSelect(resolvedBreedName);
        setCustomBreed('');
      }
      setCustomSpeciesSavedBanner(`Added "${created.speciesName}" to your PetOo species catalog.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save custom species.'));
    } finally {
      setSavingCustomSpecies(false);
    }
  };

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setError('Please select a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Pet photo must be 5 MB or smaller.');
      return;
    }

    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleClearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreviewUrl(mode === 'edit' ? (initialPet?.primaryPhotoUrl ?? null) : null);
  };

  const validateStep = (targetStep: WizardStep): string | null => {
    if (targetStep >= 2 && !selectedWizardCatId) {
      return 'Please select a pet category to continue.';
    }
    if (targetStep >= 3) {
      if (!resolvedSpeciesName) {
        return activeWizardMeta?.allowDirectAnimalType
          ? 'Please specify what type of companion animal your pet is.'
          : 'Please select a species or enter a custom species name.';
      }
      if (breedSelect === '__custom__' && !customBreed.trim()) {
        return 'Please type your custom breed / variety, or choose a preset option.';
      }
    }
    if (targetStep >= 4 && !name.trim()) {
      return 'Please enter your pet’s name before reviewing.';
    }
    return null;
  };

  const goToStep = (targetStep: WizardStep) => {
    setError(null);
    if (targetStep > currentStep) {
      const validationMsg = validateStep(targetStep);
      if (validationMsg) {
        setError(validationMsg);
        return;
      }
    }
    setCurrentStep(targetStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    if (!uid) {
      setError('You must be signed in to save a pet profile.');
      return;
    }
    const validationErr = validateStep(4);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        category: resolvedDbCategory,
        species: resolvedSpeciesName,
        breed: resolvedBreedName || null,
        gender: gender || null,
        dateOfBirth: dateOfBirth || null,
        approximateAge: approximateAge.trim() || null,
        color: color.trim() || null,
        weight: weight.trim() || null,
        microchipId: careHints.supportsMicrochip ? microchipId.trim() || null : null,
        acquisitionDate: acquisitionDate || null,
        acquisitionType: acquisitionType || null,
        previousOwnerInfo: previousOwnerInfo.trim() || null,
        foodPreferences: foodPreferences.trim() || null,
        dietaryRestrictions: dietaryRestrictions.trim() || null,
        allergies: allergies.trim() || null,
        specialCareRequirements: specialCareRequirements.trim() || null,
        activityLevel: activityLevel || null,
        description: description.trim() || null,
        sterilizationStatus: careHints.supportsSterilization ? sterilizationStatus || null : null,
        emergencyContact: emergencyContact.trim() || null,
        petStatus,
      };

      let savedPetId: string;
      if (mode === 'create') {
        const createdPet = await createOwnerPetFs(uid, payload);
        savedPetId = createdPet.id;
      } else {
        const updated = await updateOwnerPetFs(uid, initialPet!.id, payload);
        savedPetId = updated?.pet.id ?? initialPet!.id;
      }

      if (photoFile) {
        try {
          await uploadPetPhotoFs(uid, savedPetId, photoFile, mode === 'edit');
        } catch (photoErr) {
          throw new Error(
            extractErrorMessage(
              photoErr,
              'Pet saved, but photo upload failed. You can upload it from the profile page.',
            ),
          );
        }
      }

      onSuccess(savedPetId);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save pet profile.'));
      setSubmitting(false);
    }
  };

  const fallbackPhotoUrl = getSpeciesPhotoUrl(
    activeWizardMeta?.id ?? resolvedDbCategory ?? 'other',
  );
  const CategoryIcon = getCategoryIcon(activeWizardMeta?.label ?? resolvedDbCategory);

  return (
    <div className="space-y-6">
      {/* Top Bar + 4-Step Progress Stepper */}
      <div className="earthy-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#D77A42] mb-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {mode === 'edit' ? `Back to ${initialPet?.name ?? 'Pet'} Profile` : 'Back to My Pets'}
            </button>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
              {mode === 'create' ? 'Add a Pet to Your Family' : `Edit ${initialPet?.name ?? 'Pet'}`}
            </h1>
          </div>

          <span className="font-mono text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] tabular-nums">
            Step {currentStep} of 4
          </span>
        </div>

        {/* Interactive 4-Step Stepper */}
        <nav aria-label="Add pet progress" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {WIZARD_STEPS.map((item) => {
            const isCurrent = item.step === currentStep;
            const isCompleted =
              item.step < currentStep ||
              (item.step === 1 && Boolean(selectedWizardCatId) && currentStep !== 1) ||
              (mode === 'edit' && item.step !== currentStep);

            return (
              <button
                key={item.step}
                type="button"
                onClick={() => goToStep(item.step)}
                className={`text-left px-3.5 py-2.5 rounded-2xl border transition-colors duration-150 flex items-center gap-2.5 cursor-pointer ${
                  isCurrent
                    ? 'bg-[#A95025] dark:bg-[#D77A42] text-[#FFF9F2] dark:text-[#21150F] border-[#A95025] dark:border-[#D77A42]'
                    : isCompleted
                      ? 'bg-[#F0DCC8]/75 dark:bg-[#402B1E] text-[#60351F] dark:text-[#FFF1E3] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                      : 'bg-[#F5E6D5]/55 dark:bg-[#21150F] text-[#876A55] dark:text-[#C5A58C] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025]/60 dark:hover:border-[#D77A42]/60'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg font-mono text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                    isCurrent
                      ? 'bg-[#FFF9F2]/20 dark:bg-[#21150F]/20'
                      : isCompleted
                        ? 'bg-[#788653] dark:bg-[#A1AD75] text-[#FFF9F2] dark:text-[#21150F]'
                        : 'bg-[#E8D3BF]/70 dark:bg-[#57402F]/70'
                  }`}
                >
                  {isCompleted && !isCurrent ? <Check className="w-3.5 h-3.5" /> : item.num}
                </span>
                <span className="text-xs font-semibold truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Inline Validation / Save Error */}
      {error && (
        <div
          role="alert"
          className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-2xl px-4 py-3 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1 — CHOOSE PET CATEGORY */}
      {currentStep === 1 && (
        <PetCategoryGrid
          selectedCategoryId={selectedWizardCatId}
          onSelectCategory={(cat) => handlePickCategory(cat, false)}
          onContinue={(cat) => handlePickCategory(cat, true)}
          continueLabel="Continue to Species & Breed"
        />
      )}

      {/* STEP 2 — SPECIES AND BREED */}
      {currentStep === 2 && activeWizardMeta && (
        <div className="space-y-6">
          {/* Selected Category Header Banner */}
          <div className="earthy-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src={fallbackPhotoUrl}
                alt={activeWizardMeta.label}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
              />
              <div>
                <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75] flex items-center gap-1.5">
                  <CategoryIcon className="w-3.5 h-3.5" />
                  Step 2 · {activeWizardMeta.label}
                </p>
                <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                  {activeWizardMeta.speciesSectionTitle}
                </h2>
                <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
                  {activeWizardMeta.allowDirectAnimalType
                    ? 'Tell us what kind of animal your companion is—no standard breed required.'
                    : 'Choose the closest match or pick Other / Not Listed to enter your own.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => goToStep(1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/70 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] self-start sm:self-auto cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Change Category
            </button>
          </div>

          {/* Direct Animal Type Flow (Other Companion Animals) */}
          {activeWizardMeta.allowDirectAnimalType ? (
            <div className="earthy-card rounded-3xl p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F] mb-3">
                  Popular Companion Suggestions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeWizardMeta.popularExamples.map((example) => {
                    const isPicked =
                      customSpeciesInput.trim().toLowerCase() === example.toLowerCase();
                    return (
                      <button
                        key={example}
                        type="button"
                        onClick={() => {
                          setError(null);
                          setSpecies('__other__');
                          setCustomSpeciesInput(example);
                        }}
                        className={`p-4 rounded-2xl text-left border transition-all duration-150 flex items-center justify-between gap-2 cursor-pointer ${
                          isPicked
                            ? 'bg-[#FFF9F2] dark:bg-[#3A271B] border-2 border-[#A95025] dark:border-[#D77A42] text-[#60351F] dark:text-[#FFF1E3]'
                            : 'bg-[#F5E6D5]/55 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] hover:border-[#A95025]/70 dark:hover:border-[#D77A42]/70'
                        }`}
                      >
                        <span className="text-sm font-semibold">{example}</span>
                        {isPicked && (
                          <Check className="w-4 h-4 text-[#A95025] dark:text-[#D77A42] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E8D3BF] dark:border-[#57402F]">
                <div>
                  <label htmlFor="other-animal-type" className={LABEL_CLASS}>
                    Specify Animal Type *
                  </label>
                  <input
                    id="other-animal-type"
                    type="text"
                    value={customSpeciesInput}
                    onChange={(e) => {
                      setSpecies('__other__');
                      setCustomSpeciesInput(e.target.value);
                    }}
                    placeholder="e.g. Sugar Glider, Pygmy Goat, Axolotl, Hermit Crab"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="other-animal-variety" className={LABEL_CLASS}>
                    {activeWizardMeta.varietyLabel}
                  </label>
                  <input
                    id="other-animal-variety"
                    type="text"
                    value={breedSelect === '__custom__' ? customBreed : breedSelect}
                    onChange={(e) => {
                      setBreedSelect('__custom__');
                      setCustomBreed(e.target.value);
                    }}
                    placeholder={activeWizardMeta.varietyPlaceholder}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Species Picker for Multi-Species Categories (Birds, Fish, Small Mammals, Reptiles) */}
              {!isSingleSpeciesCategory && (
                <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
                        1. Choose Species
                      </h3>
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        Select a species under {activeWizardMeta.label} or enter your own.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {speciesInCategory.map((item) => {
                      const isPicked = species === item.speciesName;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSpecies(item.speciesName)}
                          className={`p-4 rounded-2xl text-left border transition-all duration-150 cursor-pointer flex flex-col justify-between gap-1.5 ${
                            isPicked
                              ? 'bg-[#FFF9F2] dark:bg-[#3A271B] border-2 border-[#A95025] dark:border-[#D77A42] ring-1 ring-[#A95025]/20 dark:ring-[#D77A42]/20'
                              : 'bg-[#F5E6D5]/55 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] hover:border-[#A95025]/70 dark:hover:border-[#D77A42]/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-sm font-bold text-[#60351F] dark:text-[#FFF1E3]">
                              {item.speciesName}
                            </span>
                            {isPicked && (
                              <Check className="w-4 h-4 text-[#A95025] dark:text-[#D77A42] shrink-0" />
                            )}
                          </div>
                          {item.defaultBreeds.length > 0 && (
                            <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C] line-clamp-1">
                              {item.defaultBreeds.slice(0, 3).join(' · ')}
                            </p>
                          )}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => handleSelectSpecies('__other__')}
                      className={`p-4 rounded-2xl text-left border transition-all duration-150 cursor-pointer flex flex-col justify-between gap-1.5 ${
                        species === '__other__'
                          ? 'bg-[#FFF9F2] dark:bg-[#3A271B] border-2 border-[#A95025] dark:border-[#D77A42] ring-1 ring-[#A95025]/20 dark:ring-[#D77A42]/20'
                          : 'bg-[#F0DCC8]/45 dark:bg-[#21150F] border-dashed border-[#A95025]/45 dark:border-[#D77A42]/45 hover:border-[#A95025] dark:hover:border-[#D77A42]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-[#A95025] dark:text-[#E9B78F]">
                          Other / Not Listed
                        </span>
                        <Plus className="w-4 h-4 text-[#A95025] dark:text-[#D77A42] shrink-0" />
                      </div>
                      <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                        Specify another {activeWizardMeta.label.toLowerCase()} species
                      </p>
                    </button>
                  </div>

                  {species === '__other__' && (
                    <div className="p-4 rounded-2xl bg-[#F0DCC8]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="custom-species-name" className={LABEL_CLASS}>
                            Custom Species Name *
                          </label>
                          <input
                            id="custom-species-name"
                            type="text"
                            value={customSpeciesInput}
                            onChange={(e) => setCustomSpeciesInput(e.target.value)}
                            placeholder={`Enter species under ${activeWizardMeta.label}`}
                            className={INPUT_CLASS}
                          />
                        </div>
                        <div>
                          <label htmlFor="custom-species-variety" className={LABEL_CLASS}>
                            {activeWizardMeta.varietyLabel}
                          </label>
                          <input
                            id="custom-species-variety"
                            type="text"
                            value={customBreed}
                            onChange={(e) => {
                              setBreedSelect('__custom__');
                              setCustomBreed(e.target.value);
                            }}
                            placeholder={activeWizardMeta.varietyPlaceholder}
                            className={INPUT_CLASS}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                          Optional: save this custom species to reuse across future pets.
                        </p>
                        <button
                          type="button"
                          onClick={handleSaveCustomSpeciesToCatalog}
                          disabled={savingCustomSpecies || !customSpeciesInput.trim()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#FFF9F2] bg-[#788653] hover:bg-[#647043] dark:text-[#21150F] dark:bg-[#A1AD75] dark:hover:bg-[#B2BD88] rounded-xl disabled:opacity-50 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {savingCustomSpecies ? 'Saving...' : 'Save to Species Catalog'}
                        </button>
                      </div>
                    </div>
                  )}

                  {customSpeciesSavedBanner && (
                    <p className="text-xs font-medium text-[#788653] dark:text-[#A1AD75] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {customSpeciesSavedBanner}
                    </p>
                  )}
                </div>
              )}

              {/* Breed / Variety / Morph Picker */}
              {species !== '__other__' && activeSpeciesEntry && (
                <div className="earthy-card rounded-3xl p-6 sm:p-7 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-[#60351F] dark:text-[#FFF1E3]">
                        {isSingleSpeciesCategory
                          ? `Choose ${activeSpeciesEntry.speciesName} ${activeWizardMeta.varietyLabel}`
                          : `2. ${activeWizardMeta.varietyLabel} for ${activeSpeciesEntry.speciesName}`}
                      </h3>
                      <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                        Pick an option below, choose Other / Not Listed, or skip if unknown.
                      </p>
                    </div>

                    {activeSpeciesEntry.defaultBreeds.length > 5 && (
                      <div className="relative w-full sm:w-56">
                        <Search className="w-3.5 h-3.5 text-[#876A55] dark:text-[#C5A58C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={breedSearch}
                          onChange={(e) => setBreedSearch(e.target.value)}
                          placeholder={`Filter ${activeWizardMeta.varietyLabel.toLowerCase()}...`}
                          className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5E6D5]/60 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {breedOptions.map((breedOption) => {
                      const isPicked = breedSelect === breedOption;
                      return (
                        <button
                          key={breedOption}
                          type="button"
                          onClick={() => {
                            setError(null);
                            setBreedSelect(isPicked ? '' : breedOption);
                            if (breedSelect === '__custom__') setCustomBreed('');
                          }}
                          className={`px-4 py-3 rounded-2xl text-left border transition-all duration-150 flex items-center justify-between gap-2 cursor-pointer ${
                            isPicked
                              ? 'bg-[#FFF9F2] dark:bg-[#3A271B] border-2 border-[#A95025] dark:border-[#D77A42] text-[#60351F] dark:text-[#FFF1E3]'
                              : 'bg-[#F5E6D5]/55 dark:bg-[#21150F] border-[#E8D3BF] dark:border-[#57402F] text-[#60351F] dark:text-[#FFF1E3] hover:border-[#A95025]/70 dark:hover:border-[#D77A42]/70'
                          }`}
                        >
                          <span className="text-sm font-medium truncate">{breedOption}</span>
                          {isPicked && (
                            <Check className="w-4 h-4 text-[#A95025] dark:text-[#D77A42] shrink-0" />
                          )}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setBreedSelect('__custom__');
                      }}
                      className={`px-4 py-3 rounded-2xl text-left border transition-all duration-150 flex items-center justify-between gap-2 cursor-pointer ${
                        breedSelect === '__custom__'
                          ? 'bg-[#FFF9F2] dark:bg-[#3A271B] border-2 border-[#A95025] dark:border-[#D77A42] text-[#A95025] dark:text-[#E9B78F]'
                          : 'bg-[#F0DCC8]/40 dark:bg-[#21150F] border-dashed border-[#A95025]/45 dark:border-[#D77A42]/45 text-[#A95025] dark:text-[#E9B78F] hover:border-[#A95025] dark:hover:border-[#D77A42]'
                      }`}
                    >
                      <span className="text-sm font-semibold">Other / Not Listed</span>
                      <Plus className="w-4 h-4 shrink-0" />
                    </button>
                  </div>

                  {breedSelect === '__custom__' && (
                    <div className="pt-2">
                      <label htmlFor="custom-breed-input" className={LABEL_CLASS}>
                        Enter Custom {activeWizardMeta.varietyLabel} *
                      </label>
                      <input
                        id="custom-breed-input"
                        type="text"
                        value={customBreed}
                        onChange={(e) => setCustomBreed(e.target.value)}
                        placeholder={activeWizardMeta.varietyPlaceholder}
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Step 2 Navigation Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] earthy-card rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Category
            </button>

            <button
              type="button"
              onClick={() => goToStep(3)}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:text-[#21150F] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors cursor-pointer"
            >
              <span>Continue to Pet Details</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3 — PET DETAILS */}
      {currentStep === 3 && activeWizardMeta && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            goToStep(4);
          }}
          className="space-y-6"
        >
          {/* Compact Classification Summary Strip */}
          <div className="earthy-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={photoPreviewUrl || fallbackPhotoUrl}
                alt={activeWizardMeta.label}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover border border-[#E8D3BF] dark:border-[#57402F] shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#788653] dark:text-[#A1AD75]">
                  {activeWizardMeta.label}
                </p>
                <p className="text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] truncate">
                  {resolvedSpeciesName || 'Species'}
                  {resolvedBreedName ? ` · ${resolvedBreedName}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              Edit Species / Breed
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Bento Column: Photo + Core Profile */}
            <section className="lg:col-span-7 earthy-card rounded-3xl p-6 sm:p-7 space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
                  Companion Profile &amp; Photo
                </h2>
                <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
                  Only your pet’s name is required. Everything else adapts to{' '}
                  {activeWizardMeta.label.toLowerCase()}.
                </p>
              </div>

              {/* Photographic Upload Bento Block */}
              <div className="p-4 rounded-2xl bg-[#F5E6D5]/55 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-24 h-24 rounded-2xl border border-[#E8D3BF] dark:border-[#57402F] bg-[#FFF9F2] dark:bg-[#302016] overflow-hidden flex items-center justify-center shrink-0">
                  {photoPreviewUrl ? (
                    <img
                      src={photoPreviewUrl}
                      alt="Selected pet preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-7 h-7 text-[#876A55] dark:text-[#C5A58C]" />
                  )}
                </div>
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#60351F] dark:text-[#FFF1E3] bg-[#FFF9F2] dark:bg-[#302016] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#A95025] dark:text-[#D77A42]" />
                      <span>{photoFile ? 'Replace Photo' : photoPreviewUrl ? 'Change Photo' : 'Upload Pet Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </label>
                    {photoFile && (
                      <button
                        type="button"
                        onClick={handleClearPhoto}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#876A55] dark:text-[#C5A58C] hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                    Optional · JPEG, PNG, WebP, or GIF up to 5 MB. If omitted, PetOo displays a
                    {` ${activeWizardMeta.label.toLowerCase()} `}
                    portrait.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="pet-name" className={LABEL_CLASS}>
                    Pet Name *
                  </label>
                  <input
                    id="pet-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Milo, Kiwi, Bubbles, Olive..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pet-dob" className={LABEL_CLASS}>
                    Date of Birth (optional)
                  </label>
                  <input
                    id="pet-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>

                <div>
                  <label htmlFor="pet-age" className={LABEL_CLASS}>
                    Estimated Age (optional)
                  </label>
                  <input
                    id="pet-age"
                    type="text"
                    value={approximateAge}
                    onChange={(e) => setApproximateAge(e.target.value)}
                    placeholder="e.g. 2 years, 6 months"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pet-gender" className={LABEL_CLASS}>
                    Gender (optional)
                  </label>
                  <select
                    id="pet-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Select gender</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pet-weight" className={LABEL_CLASS}>
                    {careHints.weightUnit === 'cm' ? 'Size / Length' : 'Weight'} (
                    {careHints.weightUnit}, optional)
                  </label>
                  <input
                    id="pet-weight"
                    type="text"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                    placeholder={`e.g. ${careHints.weightUnit === 'kg' ? '12 kg' : careHints.weightUnit === 'cm' ? '6 cm' : '140 g'}`}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="pet-color" className={LABEL_CLASS}>
                    Color &amp; Markings (optional)
                  </label>
                  <input
                    id="pet-color"
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder={activeWizardMeta.colorPlaceholder}
                    className={INPUT_CLASS}
                  />
                </div>

                {careHints.supportsMicrochip && (
                  <div>
                    <label htmlFor="pet-microchip" className={LABEL_CLASS}>
                      Microchip ID (optional)
                    </label>
                    <input
                      id="pet-microchip"
                      type="text"
                      value={microchipId}
                      onChange={(e) => setMicrochipId(e.target.value)}
                      placeholder="15-digit ISO microchip ID"
                      className={`${INPUT_CLASS} font-mono`}
                    />
                  </div>
                )}

                {careHints.supportsSterilization && (
                  <div>
                    <label htmlFor="pet-sterile" className={LABEL_CLASS}>
                      Spay / Neuter Status (optional)
                    </label>
                    <select
                      id="pet-sterile"
                      value={sterilizationStatus}
                      onChange={(e) => setSterilizationStatus(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Select status</option>
                      {STERILIZATION_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </section>

            {/* Right Bento Column: Care Preferences, Allergies & Habitat */}
            <div className="lg:col-span-5 space-y-6">
              <section className="earthy-card rounded-3xl p-6 sm:p-7 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#60351F] dark:text-[#FFF1E3]">
                    Care Preferences &amp; Allergies
                  </h2>
                  {careHints.habitatHint && (
                    <p className="mt-2 px-3.5 py-2.5 rounded-xl bg-[#EEF1E7] dark:bg-[#282B20] border border-[#D6DEC8] dark:border-[#494E3B] text-xs font-medium text-[#5B683E] dark:text-[#A1AD75] flex items-start gap-2">
                      <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{careHints.habitatHint}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="pet-food" className={LABEL_CLASS}>
                    Food Preferences
                  </label>
                  <input
                    id="pet-food"
                    type="text"
                    value={foodPreferences}
                    onChange={(e) => setFoodPreferences(e.target.value)}
                    placeholder={activeWizardMeta.foodPlaceholder}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pet-allergies" className={LABEL_CLASS}>
                    Allergies (optional)
                  </label>
                  <input
                    id="pet-allergies"
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="e.g. Chicken protein, cedar bedding, pollen..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pet-diet" className={LABEL_CLASS}>
                    Dietary Restrictions (optional)
                  </label>
                  <input
                    id="pet-diet"
                    type="text"
                    value={dietaryRestrictions}
                    onChange={(e) => setDietaryRestrictions(e.target.value)}
                    placeholder="e.g. Low-sodium, no seeds, measured portions"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label htmlFor="pet-activity" className={LABEL_CLASS}>
                    {careHints.activityLabel}
                  </label>
                  <select
                    id="pet-activity"
                    value={activityLevel}
                    onChange={(e) => setActivityLevel(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Select level (optional)</option>
                    {ACTIVITY_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pet-special" className={LABEL_CLASS}>
                    Care Preferences &amp; Habitat Notes
                  </label>
                  <textarea
                    id="pet-special"
                    rows={3}
                    value={specialCareRequirements}
                    onChange={(e) => setSpecialCareRequirements(e.target.value)}
                    placeholder={activeWizardMeta.habitatPlaceholder}
                    className={INPUT_CLASS}
                  />
                </div>
              </section>

              {/* Collapsible Ownership, Emergency & Notes Panel */}
              <section className="earthy-card rounded-3xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowExtendedSection((prev) => !prev)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F5E6D5]/40 dark:hover:bg-[#402B1E]/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <HeartHandshake className="w-4 h-4 text-[#A95025] dark:text-[#E9B78F]" />
                    <div>
                      <p className="text-sm font-bold text-[#60351F] dark:text-[#FFF1E3]">
                        Ownership, Emergency &amp; Personality Notes
                      </p>
                      <p className="text-[11px] text-[#876A55] dark:text-[#C5A58C]">
                        Optional adoption history, status &amp; emergency contact
                      </p>
                    </div>
                  </div>
                  {showExtendedSection ? (
                    <ChevronUp className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#876A55] dark:text-[#C5A58C]" />
                  )}
                </button>

                {showExtendedSection && (
                  <div className="px-6 pb-6 pt-2 border-t border-[#E8D3BF] dark:border-[#57402F] space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="pet-acq-type" className={LABEL_CLASS}>
                          Acquisition Source
                        </label>
                        <select
                          id="pet-acq-type"
                          value={acquisitionType}
                          onChange={(e) => setAcquisitionType(e.target.value)}
                          className={INPUT_CLASS}
                        >
                          <option value="">Select source</option>
                          {ACQUISITION_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="pet-acq-date" className={LABEL_CLASS}>
                          Adoption / Gotcha Date
                        </label>
                        <input
                          id="pet-acq-date"
                          type="date"
                          value={acquisitionDate}
                          onChange={(e) => setAcquisitionDate(e.target.value)}
                          className={`${INPUT_CLASS} font-mono`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="pet-prev-owner" className={LABEL_CLASS}>
                        Rescue / Breeder / Previous Household
                      </label>
                      <input
                        id="pet-prev-owner"
                        type="text"
                        value={previousOwnerInfo}
                        onChange={(e) => setPreviousOwnerInfo(e.target.value)}
                        placeholder="Shelter name or notes"
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="pet-emergency" className={LABEL_CLASS}>
                          Emergency Contact
                        </label>
                        <input
                          id="pet-emergency"
                          type="text"
                          value={emergencyContact}
                          onChange={(e) => setEmergencyContact(e.target.value)}
                          placeholder="Vet or backup caregiver"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label htmlFor="pet-status" className={LABEL_CLASS}>
                          Pet Status
                        </label>
                        <select
                          id="pet-status"
                          value={petStatus}
                          onChange={(e) => setPetStatus(e.target.value as PetStatus)}
                          className={INPUT_CLASS}
                        >
                          {PET_STATUS_OPTIONS.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="pet-desc" className={LABEL_CLASS}>
                        Personality &amp; Description
                      </label>
                      <textarea
                        id="pet-desc"
                        rows={2}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Favorite toys, gentle habits, or distinguishing marks..."
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Step 3 Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => goToStep(2)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] earthy-card rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Species &amp; Breed
            </button>

            <div className="flex flex-wrap items-center gap-3">
              {mode === 'edit' && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#60351F] dark:text-[#FFF1E3] earthy-card rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#788653] dark:text-[#A1AD75]" />
                  {submitting ? 'Saving...' : 'Save Changes Now'}
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:text-[#21150F] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl transition-colors cursor-pointer"
              >
                <span>Review Pet Profile</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </form>
      )}

      {/* STEP 4 — REVIEW AND SAVE */}
      {currentStep === 4 && activeWizardMeta && (
        <div className="space-y-6">
          {/* Photographic Profile Preview Hero Card */}
          <div className="earthy-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-5 relative aspect-[4/3] lg:aspect-auto lg:min-h-[300px] bg-[#F0DCC8] dark:bg-[#402B1E]">
              <img
                src={photoPreviewUrl || fallbackPhotoUrl}
                alt={`${name.trim() || 'Companion'} preview`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#21150F]/75 via-[#21150F]/15 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute bottom-4 left-4 right-4 text-[#FFF1E3]">
                <p className="text-[11px] font-semibold text-[#E9B78F]">
                  {photoPreviewUrl ? 'Uploaded Companion Photo' : `${activeWizardMeta.label} Portrait`}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold truncate">
                  {name.trim()}
                </h2>
                <p className="text-xs text-[#FFF1E3]/90 truncate">
                  {activeWizardMeta.label} · {resolvedSpeciesName}
                  {resolvedBreedName ? ` · ${resolvedBreedName}` : ''}
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                      Step 4 · Profile Preview
                    </p>
                    <h3 className="font-display text-xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
                      Ready to welcome {name.trim()} to PetOo
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-[#788653] dark:text-[#A1AD75]">
                    Status: {petStatus}
                  </span>
                </div>

                {/* Review Summary Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#876A55] dark:text-[#C5A58C]">
                        Category &amp; Species
                      </span>
                      <button
                        type="button"
                        onClick={() => goToStep(2)}
                        className="text-[11px] font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="text-sm font-bold text-[#60351F] dark:text-[#FFF1E3]">
                      {resolvedSpeciesName}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C]">
                      {activeWizardMeta.label}
                      {resolvedBreedName ? ` · ${resolvedBreedName}` : ' · Variety not specified'}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#876A55] dark:text-[#C5A58C]">
                        Age, Gender &amp; Weight
                      </span>
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="text-[11px] font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                    <p className="text-sm font-bold text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                      {approximateAge.trim() || dateOfBirth || 'Age not specified'}
                    </p>
                    <p className="text-xs text-[#876A55] dark:text-[#C5A58C] tabular-nums">
                      {[
                        gender || null,
                        weight.trim() || null,
                        color.trim() || null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'No optional physical attributes added'}
                    </p>
                  </div>

                  <div className="sm:col-span-2 p-4 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#876A55] dark:text-[#C5A58C]">
                        Care Preferences &amp; Allergies
                      </span>
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="text-[11px] font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <p className="text-[#60351F] dark:text-[#FFF1E3]">
                        <span className="text-[#876A55] dark:text-[#C5A58C]">Food: </span>
                        {foodPreferences.trim() || 'Not specified'}
                      </p>
                      <p className="text-[#60351F] dark:text-[#FFF1E3]">
                        <span className="text-[#876A55] dark:text-[#C5A58C]">Allergies: </span>
                        {allergies.trim() || 'None listed'}
                      </p>
                      <p className="text-[#60351F] dark:text-[#FFF1E3]">
                        <span className="text-[#876A55] dark:text-[#C5A58C]">Activity: </span>
                        {activityLevel || 'Not specified'}
                      </p>
                      <p className="text-[#60351F] dark:text-[#FFF1E3]">
                        <span className="text-[#876A55] dark:text-[#C5A58C]">
                          Dietary Limits:{' '}
                        </span>
                        {dietaryRestrictions.trim() || 'None'}
                      </p>
                    </div>
                    {specialCareRequirements.trim() && (
                      <p className="text-xs text-[#60351F] dark:text-[#FFF1E3] pt-1 border-t border-[#E8D3BF]/70 dark:border-[#57402F]/70">
                        <span className="text-[#876A55] dark:text-[#C5A58C]">Habitat &amp; Care: </span>
                        {specialCareRequirements.trim()}
                      </p>
                    )}
                  </div>

                  {(microchipId.trim() ||
                    sterilizationStatus ||
                    acquisitionType ||
                    acquisitionDate ||
                    emergencyContact.trim() ||
                    description.trim()) && (
                    <div className="sm:col-span-2 p-4 rounded-2xl bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-[#876A55] dark:text-[#C5A58C]">
                          Additional Notes &amp; History
                        </span>
                        <button
                          type="button"
                          onClick={() => goToStep(3)}
                          className="text-[11px] font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                      {careHints.supportsMicrochip && microchipId.trim() && (
                        <p className="text-[#60351F] dark:text-[#FFF1E3] font-mono tabular-nums">
                          Microchip: {microchipId.trim()}
                        </p>
                      )}
                      {careHints.supportsSterilization && sterilizationStatus && (
                        <p className="text-[#60351F] dark:text-[#FFF1E3]">
                          Spay / Neuter: {sterilizationStatus}
                        </p>
                      )}
                      {(acquisitionType || acquisitionDate) && (
                        <p className="text-[#60351F] dark:text-[#FFF1E3] tabular-nums">
                          Ownership: {[acquisitionType, acquisitionDate].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {emergencyContact.trim() && (
                        <p className="text-[#60351F] dark:text-[#FFF1E3]">
                          Emergency Contact: {emergencyContact.trim()}
                        </p>
                      )}
                      {description.trim() && (
                        <p className="text-[#876A55] dark:text-[#C5A58C]">{description.trim()}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Save Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E8D3BF] dark:border-[#57402F]">
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] earthy-card rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Edit Details
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:text-[#21150F] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 transition-colors cursor-pointer shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting
                    ? mode === 'create'
                      ? 'Saving Pet Profile...'
                      : 'Saving Changes...'
                    : mode === 'create'
                      ? 'Save Pet Profile'
                      : 'Save Pet Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
