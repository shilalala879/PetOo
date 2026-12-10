import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Camera, CheckCircle2, Plus, Upload, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import {
  ANIMAL_CATEGORIES,
  PET_STATUS_OPTIONS,
  type PetRecord,
  type PetSpeciesCatalogItem,
  type PetStatus,
} from '../../types/petoo';

interface PetFormViewProps {
  mode: 'create' | 'edit';
  initialPet?: PetRecord | null;
  speciesCatalog: PetSpeciesCatalogItem[];
  onSpeciesAdded: (created: PetSpeciesCatalogItem) => void;
  onSuccess: (petId: string) => void;
  onCancel: () => void;
}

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

export function PetFormView({
  mode,
  initialPet,
  speciesCatalog,
  onSpeciesAdded,
  onSuccess,
  onCancel,
}: PetFormViewProps) {
  const [name, setName] = useState(initialPet?.name ?? '');
  const [category, setCategory] = useState(initialPet?.category ?? 'Dogs');
  const [species, setSpecies] = useState(initialPet?.species ?? 'Dog');
  const [breedSelect, setBreedSelect] = useState('');
  const [customBreed, setCustomBreed] = useState('');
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

  // Photo upload state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(
    initialPet?.primaryPhotoUrl ?? null,
  );

  // Custom species modal/inline builder
  const [addingCustomSpecies, setAddingCustomSpecies] = useState(false);
  const [newSpeciesName, setNewSpeciesName] = useState('');
  const [newSpeciesBreed, setNewSpeciesBreed] = useState('');
  const [savingCustomSpecies, setSavingCustomSpecies] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const speciesInCategory = useMemo(() => {
    const matches = speciesCatalog.filter((item) => item.category === category);
    return matches;
  }, [speciesCatalog, category]);

  const activeSpeciesEntry = useMemo(() => {
    return (
      speciesInCategory.find((s) => s.speciesName === species) ??
      speciesInCategory[0] ??
      null
    );
  }, [speciesInCategory, species]);

  const careHints = activeSpeciesEntry?.careHints ?? {
    supportsMicrochip: true,
    supportsSterilization: true,
    weightUnit: 'kg',
    activityLabel: 'Activity Level',
  };

  // Sync species when category changes (only when current species doesn't exist in new category)
  useEffect(() => {
    if (speciesInCategory.length > 0) {
      const exists = speciesInCategory.some((s) => s.speciesName === species);
      if (!exists) {
        setSpecies(speciesInCategory[0].speciesName);
      }
    }
  }, [category, speciesInCategory, species]);

  // Initialize breed selection cleanly on load
  useEffect(() => {
    const initialBreed = initialPet?.breed ?? '';
    const available = activeSpeciesEntry?.defaultBreeds ?? [];
    if (!initialBreed) {
      setBreedSelect('');
      setCustomBreed('');
    } else if (available.includes(initialBreed)) {
      setBreedSelect(initialBreed);
      setCustomBreed('');
    } else {
      setBreedSelect('__custom__');
      setCustomBreed(initialBreed);
    }
  }, [initialPet?.breed, activeSpeciesEntry?.speciesName]);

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

  const handleSaveCustomSpecies = async () => {
    if (!newSpeciesName.trim()) {
      setError('Enter a name for your custom species.');
      return;
    }
    setError(null);
    setSavingCustomSpecies(true);
    try {
      const response = await authFetch('/api/pet-species', {
        method: 'POST',
        body: JSON.stringify({
          category,
          speciesName: newSpeciesName.trim(),
          defaultBreeds: newSpeciesBreed.trim() ? [newSpeciesBreed.trim()] : [],
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(body.error || 'Could not add custom species.');
      }
      onSpeciesAdded(body.species);
      setSpecies(body.species.speciesName);
      if (newSpeciesBreed.trim()) {
        setBreedSelect(newSpeciesBreed.trim());
        setCustomBreed('');
      }
      setNewSpeciesName('');
      setNewSpeciesBreed('');
      setAddingCustomSpecies(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save custom species.');
    } finally {
      setSavingCustomSpecies(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please enter your pet’s name.');
      return;
    }
    if (!species.trim()) {
      setError('Please select or add a species.');
      return;
    }

    const resolvedBreed =
      breedSelect === '__custom__' ? customBreed.trim() : breedSelect.trim();

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        species: species.trim(),
        breed: resolvedBreed || null,
        gender: gender || null,
        dateOfBirth: dateOfBirth || null,
        approximateAge: approximateAge.trim() || null,
        color: color.trim() || null,
        weight: weight.trim() || null,
        microchipId: microchipId.trim() || null,
        acquisitionDate: acquisitionDate || null,
        acquisitionType: acquisitionType || null,
        previousOwnerInfo: previousOwnerInfo.trim() || null,
        foodPreferences: foodPreferences.trim() || null,
        dietaryRestrictions: dietaryRestrictions.trim() || null,
        allergies: allergies.trim() || null,
        specialCareRequirements: specialCareRequirements.trim() || null,
        activityLevel: activityLevel || null,
        description: description.trim() || null,
        sterilizationStatus: sterilizationStatus || null,
        emergencyContact: emergencyContact.trim() || null,
        petStatus,
      };

      const endpoint = mode === 'create' ? '/api/pets' : `/api/pets/${initialPet!.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      const res = await authFetch(endpoint, {
        method,
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not save pet profile.');
      }

      const savedPetId: string = body.pet?.id ?? initialPet!.id;

      if (photoFile) {
        const formData = new FormData();
        formData.append('photo', photoFile);
        formData.append('replacePrimary', mode === 'edit' ? 'true' : 'false');

        const photoRes = await authFetch(`/api/pets/${savedPetId}/photos`, {
          method: 'POST',
          body: formData,
        });
        if (!photoRes.ok) {
          const photoErr = await photoRes.json().catch(() => ({}));
          throw new Error(
            photoErr.error || 'Pet saved, but photo upload failed. You can upload it from the profile page.',
          );
        }
      }

      onSuccess(savedPetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pet profile.');
      setSubmitting(false);
    }
  };

  const breedOptions = activeSpeciesEntry?.defaultBreeds ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-teal-800 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to My Pets
          </button>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            {mode === 'create' ? 'Add New Pet' : `Edit ${initialPet?.name ?? 'Pet'}`}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Only pet name, category, and species are required. Leave any non-applicable fields blank.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Basic Information */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              01. Basic Information
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Species-flexible profile fields tailored to your companion animal.
            </p>
          </div>

          {/* Photo Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-100">
            <div className="w-24 h-24 rounded-2xl border border-slate-200 bg-[#FAFBF9] overflow-hidden flex items-center justify-center shrink-0">
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Pet preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="w-7 h-7 text-slate-400" />
              )}
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-[#FAFBF9] border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                <Upload className="w-4 h-4 text-teal-700" />
                <span>{photoPreviewUrl ? 'Change Profile Photo' : 'Upload Profile Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
              <p className="mt-1.5 text-xs text-slate-500">
                Optional · JPEG, PNG, WebP, or GIF up to 5 MB.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pet-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Pet Name *
              </label>
              <input
                id="pet-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Milo, Kiwi, Bubbles..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-category" className="block text-xs font-medium text-slate-700 mb-1.5">
                Animal Category *
              </label>
              <select
                id="pet-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {ANIMAL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="pet-species" className="block text-xs font-medium text-slate-700">
                  Species *
                </label>
                <button
                  type="button"
                  onClick={() => setAddingCustomSpecies((prev) => !prev)}
                  className="text-xs font-medium text-teal-800 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  {addingCustomSpecies ? (
                    <>
                      <X className="w-3 h-3" /> Cancel
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" /> Custom Species
                    </>
                  )}
                </button>
              </div>
              <select
                id="pet-species"
                value={species}
                onChange={(e) => setSpecies(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {speciesInCategory.map((item) => (
                  <option key={item.id} value={item.speciesName}>
                    {item.speciesName}
                    {item.isCustom ? ' (Custom)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {addingCustomSpecies && (
            <div className="p-4 bg-[#F2F6F3] border border-slate-200 rounded-xl space-y-3">
              <p className="text-xs font-semibold text-teal-900">
                Add Custom Species under {category}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={newSpeciesName}
                  onChange={(e) => setNewSpeciesName(e.target.value)}
                  placeholder="Species name (e.g. Sun Conure)"
                  className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <input
                  type="text"
                  value={newSpeciesBreed}
                  onChange={(e) => setNewSpeciesBreed(e.target.value)}
                  placeholder="Optional breed / morph"
                  className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomSpecies}
                  disabled={savingCustomSpecies}
                  className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingCustomSpecies ? 'Saving...' : 'Save Species'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pet-breed" className="block text-xs font-medium text-slate-700 mb-1.5">
                Breed / Variety / Morph (optional)
              </label>
              <select
                id="pet-breed"
                value={breedSelect}
                onChange={(e) => setBreedSelect(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="">Not specified</option>
                {breedOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
                <option value="__custom__">Other / Enter custom breed...</option>
              </select>
              {breedSelect === '__custom__' && (
                <input
                  type="text"
                  value={customBreed}
                  onChange={(e) => setCustomBreed(e.target.value)}
                  placeholder="Enter custom breed or morph"
                  className="mt-2 w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              )}
            </div>

            <div>
              <label htmlFor="pet-gender" className="block text-xs font-medium text-slate-700 mb-1.5">
                Gender (optional)
              </label>
              <select
                id="pet-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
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
              <label htmlFor="pet-color" className="block text-xs font-medium text-slate-700 mb-1.5">
                Color / Markings (optional)
              </label>
              <input
                id="pet-color"
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Golden, Tortoiseshell, Iridescent Blue..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-dob" className="block text-xs font-medium text-slate-700 mb-1.5">
                Date of Birth (optional)
              </label>
              <input
                id="pet-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-age" className="block text-xs font-medium text-slate-700 mb-1.5">
                Approximate Age (optional)
              </label>
              <input
                id="pet-age"
                type="text"
                value={approximateAge}
                onChange={(e) => setApproximateAge(e.target.value)}
                placeholder="e.g. 2 years, 4 months"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-weight" className="block text-xs font-medium text-slate-700 mb-1.5">
                Weight / Size ({careHints.weightUnit}, optional)
              </label>
              <input
                id="pet-weight"
                type="text"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder={`e.g. 12 ${careHints.weightUnit}`}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            {careHints.supportsMicrochip && (
              <div>
                <label htmlFor="pet-microchip" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Microchip ID (optional)
                </label>
                <input
                  id="pet-microchip"
                  type="text"
                  value={microchipId}
                  onChange={(e) => setMicrochipId(e.target.value)}
                  placeholder="15-digit ISO microchip ID"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            )}
          </div>
        </section>

        {/* Section 2: Ownership Information */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              02. Ownership &amp; History
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Optional adoption or purchase details.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pet-acq-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Adoption or Purchase Date
              </label>
              <input
                id="pet-acq-date"
                type="date"
                value={acquisitionDate}
                onChange={(e) => setAcquisitionDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-acq-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                Acquisition Type
              </label>
              <select
                id="pet-acq-type"
                value={acquisitionType}
                onChange={(e) => setAcquisitionType(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="">Select source (optional)</option>
                {ACQUISITION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pet-prev-owner" className="block text-xs font-medium text-slate-700 mb-1.5">
              Previous Owner / Shelter / Breeder Info (optional)
            </label>
            <input
              id="pet-prev-owner"
              type="text"
              value={previousOwnerInfo}
              onChange={(e) => setPreviousOwnerInfo(e.target.value)}
              placeholder="Shelter name, rescue organization, or previous household notes"
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </section>

        {/* Section 3: Care Information */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              03. Care &amp; Nutrition
            </h3>
            {careHints.habitatHint && (
              <p className="text-xs text-teal-800 mt-1">{careHints.habitatHint}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pet-food" className="block text-xs font-medium text-slate-700 mb-1.5">
                Food Preferences
              </label>
              <input
                id="pet-food"
                type="text"
                value={foodPreferences}
                onChange={(e) => setFoodPreferences(e.target.value)}
                placeholder="e.g. Grain-free salmon kibble, Timothy hay, bloodworms"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-diet" className="block text-xs font-medium text-slate-700 mb-1.5">
                Dietary Restrictions
              </label>
              <input
                id="pet-diet"
                type="text"
                value={dietaryRestrictions}
                onChange={(e) => setDietaryRestrictions(e.target.value)}
                placeholder="e.g. Low-sodium, no avocado, measured portions"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-allergies" className="block text-xs font-medium text-slate-700 mb-1.5">
                Known Allergies
              </label>
              <input
                id="pet-allergies"
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="e.g. Chicken protein, cedar bedding, pollen"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-activity" className="block text-xs font-medium text-slate-700 mb-1.5">
                {careHints.activityLabel}
              </label>
              <select
                id="pet-activity"
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="">Select level (optional)</option>
                {ACTIVITY_OPTIONS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pet-special" className="block text-xs font-medium text-slate-700 mb-1.5">
              Special Care Requirements / Habitat Notes
            </label>
            <textarea
              id="pet-special"
              rows={3}
              value={specialCareRequirements}
              onChange={(e) => setSpecialCareRequirements(e.target.value)}
              placeholder="e.g. UVB bulb schedule, water pH 7.0-7.4, gentle ear cleaning, anxiety triggers..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </section>

        {/* Section 4: Additional Information */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">
              04. Additional Details &amp; Status
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {careHints.supportsSterilization && (
              <div>
                <label htmlFor="pet-sterile" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Sterilization Status
                </label>
                <select
                  id="pet-sterile"
                  value={sterilizationStatus}
                  onChange={(e) => setSterilizationStatus(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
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

            <div>
              <label htmlFor="pet-emergency" className="block text-xs font-medium text-slate-700 mb-1.5">
                Emergency Contact
              </label>
              <input
                id="pet-emergency"
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Name & phone of vet or backup caregiver"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="pet-status" className="block text-xs font-medium text-slate-700 mb-1.5">
                Pet Status
              </label>
              <select
                id="pet-status"
                value={petStatus}
                onChange={(e) => setPetStatus(e.target.value as PetStatus)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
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
            <label htmlFor="pet-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              Pet Description &amp; Personality
            </label>
            <textarea
              id="pet-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share personality traits, favorite toys, or distinguishing features..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#FAFBF9] border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
        </section>

        {error && (
          <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting
              ? mode === 'create'
                ? 'Creating Pet Profile...'
                : 'Saving Changes...'
              : mode === 'create'
                ? 'Create Pet Profile'
                : 'Save Pet Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
