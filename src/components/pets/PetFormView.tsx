import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Camera, CheckCircle2, Plus, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../lib/firebase';
import {
  createCustomPetSpeciesFs,
  createOwnerPetFs,
  updateOwnerPetFs,
  uploadPetPhotoFs,
} from '../../lib/firestore-service';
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

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 text-sm bg-[#F5E6D5]/55 dark:bg-[#21150F] text-[#60351F] dark:text-[#FFF1E3] placeholder:text-[#876A55]/75 dark:placeholder:text-[#C5A58C]/65 border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]';

const LABEL_CLASS = 'block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3] mb-1.5';

export function PetFormView({
  mode,
  initialPet,
  speciesCatalog,
  onSpeciesAdded,
  onSuccess,
  onCancel,
}: PetFormViewProps) {
  const { profile } = useAuth();
  const uid = profile?.user.firebaseUid ?? '';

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

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(
    initialPet?.primaryPhotoUrl ?? null,
  );

  const [addingCustomSpecies, setAddingCustomSpecies] = useState(false);
  const [newSpeciesName, setNewSpeciesName] = useState('');
  const [newSpeciesBreed, setNewSpeciesBreed] = useState('');
  const [savingCustomSpecies, setSavingCustomSpecies] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const speciesInCategory = useMemo(() => {
    return speciesCatalog.filter((item) => item.category === category);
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

  useEffect(() => {
    if (speciesInCategory.length > 0) {
      const exists = speciesInCategory.some((s) => s.speciesName === species);
      if (!exists) {
        setSpecies(speciesInCategory[0].speciesName);
      }
    }
  }, [category, speciesInCategory, species]);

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
    if (!uid) {
      setError('You must be signed in to add a custom species.');
      return;
    }
    setError(null);
    setSavingCustomSpecies(true);
    try {
      const created = await createCustomPetSpeciesFs(uid, {
        category,
        speciesName: newSpeciesName.trim(),
        defaultBreeds: newSpeciesBreed.trim() ? [newSpeciesBreed.trim()] : [],
      });
      onSpeciesAdded(created);
      setSpecies(created.speciesName);
      if (newSpeciesBreed.trim()) {
        setBreedSelect(newSpeciesBreed.trim());
        setCustomBreed('');
      }
      setNewSpeciesName('');
      setNewSpeciesBreed('');
      setAddingCustomSpecies(false);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to save custom species.'));
    } finally {
      setSavingCustomSpecies(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!uid) {
      setError('You must be signed in to save a pet profile.');
      return;
    }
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

  const breedOptions = activeSpeciesEntry?.defaultBreeds ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#876A55] dark:text-[#C5A58C] hover:text-[#A95025] dark:hover:text-[#D77A42] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to My Pets
          </button>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#60351F] dark:text-[#FFF1E3]">
            {mode === 'create' ? 'Add New Pet' : `Edit ${initialPet?.name ?? 'Pet'}`}
          </h2>
          <p className="mt-1 text-sm text-[#876A55] dark:text-[#C5A58C]">
            Only pet name, category, and species are required. Leave any non-applicable fields
            blank.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Basic Information */}
        <section className="earthy-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              <span className="font-mono text-[#A95025] dark:text-[#D77A42] mr-1.5">01.</span>
              Basic Information
            </h3>
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
              Species-flexible profile fields tailored to your companion animal.
            </p>
          </div>

          {/* Photo Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-[#E8D3BF] dark:border-[#57402F]">
            <div className="w-24 h-24 rounded-2xl border border-[#E8D3BF] dark:border-[#57402F] bg-[#F5E6D5]/65 dark:bg-[#21150F] overflow-hidden flex items-center justify-center shrink-0">
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Pet preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="w-7 h-7 text-[#876A55] dark:text-[#C5A58C]" />
              )}
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] bg-[#F5E6D5]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] transition-colors cursor-pointer">
                <Upload className="w-4 h-4 text-[#A95025] dark:text-[#D77A42]" />
                <span>{photoPreviewUrl ? 'Change Profile Photo' : 'Upload Profile Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
              <p className="mt-1.5 text-xs text-[#876A55] dark:text-[#C5A58C]">
                Optional · JPEG, PNG, WebP, or GIF up to 5 MB.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pet-name" className={LABEL_CLASS}>
                Pet Name *
              </label>
              <input
                id="pet-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Milo, Kiwi, Bubbles..."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="pet-category" className={LABEL_CLASS}>
                Animal Category *
              </label>
              <select
                id="pet-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={INPUT_CLASS}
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
                <label
                  htmlFor="pet-species"
                  className="block text-xs font-medium text-[#60351F] dark:text-[#FFF1E3]"
                >
                  Species *
                </label>
                <button
                  type="button"
                  onClick={() => setAddingCustomSpecies((prev) => !prev)}
                  className="text-xs font-semibold text-[#A95025] dark:text-[#D77A42] hover:underline inline-flex items-center gap-1 cursor-pointer"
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
                className={INPUT_CLASS}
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
            <div className="p-4 bg-[#F0DCC8]/65 dark:bg-[#21150F] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl space-y-3">
              <p className="text-xs font-semibold text-[#A95025] dark:text-[#E9B78F]">
                Add Custom Species under {category}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={newSpeciesName}
                  onChange={(e) => setNewSpeciesName(e.target.value)}
                  placeholder="Species name (e.g. Sun Conure)"
                  className="px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                />
                <input
                  type="text"
                  value={newSpeciesBreed}
                  onChange={(e) => setNewSpeciesBreed(e.target.value)}
                  placeholder="Optional breed / morph"
                  className="px-3 py-2 text-sm bg-[#FFF9F2] dark:bg-[#302016] text-[#60351F] dark:text-[#FFF1E3] border border-[#E8D3BF] dark:border-[#57402F] rounded-xl focus:outline-none focus:border-[#A95025] dark:focus:border-[#D77A42]"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomSpecies}
                  disabled={savingCustomSpecies}
                  className="px-4 py-2 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {savingCustomSpecies ? 'Saving...' : 'Save Species'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="pet-breed" className={LABEL_CLASS}>
                Breed / Variety / Morph (optional)
              </label>
              <select
                id="pet-breed"
                value={breedSelect}
                onChange={(e) => setBreedSelect(e.target.value)}
                className={INPUT_CLASS}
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
                  className={`mt-2 ${INPUT_CLASS}`}
                />
              )}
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
              <label htmlFor="pet-color" className={LABEL_CLASS}>
                Color / Markings (optional)
              </label>
              <input
                id="pet-color"
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Golden, Tortoiseshell, Iridescent Blue..."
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
                Approximate Age (optional)
              </label>
              <input
                id="pet-age"
                type="text"
                value={approximateAge}
                onChange={(e) => setApproximateAge(e.target.value)}
                placeholder="e.g. 2 years, 4 months"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="pet-weight" className={LABEL_CLASS}>
                Weight / Size ({careHints.weightUnit}, optional)
              </label>
              <input
                id="pet-weight"
                type="text"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder={`e.g. 12 ${careHints.weightUnit}`}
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
          </div>
        </section>

        {/* Section 2: Ownership Information */}
        <section className="earthy-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              <span className="font-mono text-[#A95025] dark:text-[#D77A42] mr-1.5">02.</span>
              Ownership &amp; History
            </h3>
            <p className="text-xs text-[#876A55] dark:text-[#C5A58C] mt-0.5">
              Optional adoption or purchase details.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pet-acq-date" className={LABEL_CLASS}>
                Adoption or Purchase Date
              </label>
              <input
                id="pet-acq-date"
                type="date"
                value={acquisitionDate}
                onChange={(e) => setAcquisitionDate(e.target.value)}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div>
              <label htmlFor="pet-acq-type" className={LABEL_CLASS}>
                Acquisition Type
              </label>
              <select
                id="pet-acq-type"
                value={acquisitionType}
                onChange={(e) => setAcquisitionType(e.target.value)}
                className={INPUT_CLASS}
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
            <label htmlFor="pet-prev-owner" className={LABEL_CLASS}>
              Previous Owner / Shelter / Breeder Info (optional)
            </label>
            <input
              id="pet-prev-owner"
              type="text"
              value={previousOwnerInfo}
              onChange={(e) => setPreviousOwnerInfo(e.target.value)}
              placeholder="Shelter name, rescue organization, or previous household notes"
              className={INPUT_CLASS}
            />
          </div>
        </section>

        {/* Section 3: Care Information */}
        <section className="earthy-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              <span className="font-mono text-[#A95025] dark:text-[#D77A42] mr-1.5">03.</span>
              Care &amp; Nutrition
            </h3>
            {careHints.habitatHint && (
              <p className="text-xs font-medium text-[#788653] dark:text-[#A1AD75] mt-1">
                {careHints.habitatHint}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pet-food" className={LABEL_CLASS}>
                Food Preferences
              </label>
              <input
                id="pet-food"
                type="text"
                value={foodPreferences}
                onChange={(e) => setFoodPreferences(e.target.value)}
                placeholder="e.g. Grain-free salmon kibble, Timothy hay, bloodworms"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="pet-diet" className={LABEL_CLASS}>
                Dietary Restrictions
              </label>
              <input
                id="pet-diet"
                type="text"
                value={dietaryRestrictions}
                onChange={(e) => setDietaryRestrictions(e.target.value)}
                placeholder="e.g. Low-sodium, no avocado, measured portions"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="pet-allergies" className={LABEL_CLASS}>
                Known Allergies
              </label>
              <input
                id="pet-allergies"
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder="e.g. Chicken protein, cedar bedding, pollen"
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
          </div>

          <div>
            <label htmlFor="pet-special" className={LABEL_CLASS}>
              Special Care Requirements / Habitat Notes
            </label>
            <textarea
              id="pet-special"
              rows={3}
              value={specialCareRequirements}
              onChange={(e) => setSpecialCareRequirements(e.target.value)}
              placeholder="e.g. UVB bulb schedule, water pH 7.0-7.4, gentle ear cleaning, anxiety triggers..."
              className={INPUT_CLASS}
            />
          </div>
        </section>

        {/* Section 4: Additional Information */}
        <section className="earthy-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#60351F] dark:text-[#FFF1E3]">
              <span className="font-mono text-[#A95025] dark:text-[#D77A42] mr-1.5">04.</span>
              Additional Details &amp; Status
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {careHints.supportsSterilization && (
              <div>
                <label htmlFor="pet-sterile" className={LABEL_CLASS}>
                  Sterilization Status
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

            <div>
              <label htmlFor="pet-emergency" className={LABEL_CLASS}>
                Emergency Contact
              </label>
              <input
                id="pet-emergency"
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Name & phone of vet or backup caregiver"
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
              Pet Description &amp; Personality
            </label>
            <textarea
              id="pet-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share personality traits, favorite toys, or distinguishing features..."
              className={INPUT_CLASS}
            />
          </div>
        </section>

        {error && (
          <p
            role="alert"
            className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3"
          >
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 text-sm font-medium text-[#60351F] dark:text-[#FFF1E3] earthy-card rounded-xl hover:border-[#A95025] dark:hover:border-[#D77A42] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-[#FFF9F2] bg-[#A95025] hover:bg-[#8E411C] dark:bg-[#D77A42] dark:hover:bg-[#E28B56] rounded-xl disabled:opacity-60 transition-colors cursor-pointer"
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
